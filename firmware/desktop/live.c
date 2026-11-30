#include "live.h"
#include "SDL.h"
#include "curl/curl.h"
#include "cJSON.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAX_REPLY (1024u * 1024u)
#define FRESH_MS 6000u

typedef enum { JOB_NONE, JOB_ACTION, JOB_TRACK, JOB_OPTION, JOB_VOLUME } job_kind_t;
typedef struct { job_kind_t kind; int value; int channel; } job_t;
typedef struct { char *data; size_t len; size_t limit; } reply_t;

static SDL_mutex *mutex;
static SDL_Thread *thread;
static bool active, stopping, control_allowed, unlocked, busy;
static bool has_status;
static uint32_t last_status, available_options;
static bool modern_pack_supported, pack_generation_known;
static bool modern_wand_supported, wand_generation_known;
static protonlink_status_t current;
static job_t pending;
static pl_command_result_t outcome = PL_RESULT_NONE;
static char base[64], origin[64];

static bool fresh_locked(void)
{
    return has_status && SDL_GetTicks() - last_status < FRESH_MS;
}

static bool stopped(void)
{
    SDL_LockMutex(mutex);
    bool value = stopping;
    SDL_UnlockMutex(mutex);
    return value;
}

static size_t receive(char *buffer, size_t size, size_t count, void *user)
{
    reply_t *reply = user;
    if (size && count > SIZE_MAX / size) return 0;
    size_t bytes = size * count;
    if (bytes > reply->limit - reply->len) return 0;
    char *expanded = realloc(reply->data, reply->len + bytes + 1);
    if (!expanded) return 0;
    reply->data = expanded;
    memcpy(reply->data + reply->len, buffer, bytes);
    reply->len += bytes;
    reply->data[reply->len] = 0;
    return bytes;
}

static bool request(const char *route, bool put, size_t limit, char **body)
{
    char url[256];
    if (snprintf(url, sizeof(url), "%s%s", base, route) >= (int)sizeof(url)) return false;
    CURL *curl = curl_easy_init();
    if (!curl) return false;
    reply_t reply = {.limit = limit};
    struct curl_slist *headers = NULL;
    headers = curl_slist_append(headers, "Accept: application/json");
    if (put) {
        char value[96];
        snprintf(value, sizeof(value), "Origin: %s", origin);
        headers = curl_slist_append(headers, value);
        headers = curl_slist_append(headers, "X-ProtonLink-Command: 1");
        headers = curl_slist_append(headers, "Content-Length: 0");
        curl_easy_setopt(curl, CURLOPT_CUSTOMREQUEST, "PUT");
    }
    curl_easy_setopt(curl, CURLOPT_URL, url);
    curl_easy_setopt(curl, CURLOPT_HTTPHEADER, headers);
    curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, receive);
    curl_easy_setopt(curl, CURLOPT_WRITEDATA, &reply);
    curl_easy_setopt(curl, CURLOPT_CONNECTTIMEOUT_MS, 1200L);
    curl_easy_setopt(curl, CURLOPT_TIMEOUT_MS, 2500L);
    curl_easy_setopt(curl, CURLOPT_FOLLOWLOCATION, 0L);
    curl_easy_setopt(curl, CURLOPT_NOSIGNAL, 1L);
    long status = 0;
    CURLcode result = curl_easy_perform(curl);
    curl_easy_getinfo(curl, CURLINFO_RESPONSE_CODE, &status);
    curl_slist_free_all(headers);
    curl_easy_cleanup(curl);
    bool ok = result == CURLE_OK && status == 200;
    if (body && ok) *body = reply.data;
    else free(reply.data);
    return ok;
}

static bool status_read(protonlink_status_t *out)
{
    char *body = NULL;
    bool ok = request("/bridge/status", false, MAX_REPLY, &body) &&
              protonlink_decode(body, out);
    free(body);
    if (ok) {
        SDL_LockMutex(mutex);
        out->advertised_options = available_options;
        out->modern_pack = modern_pack_supported;
        out->pack_generation_known = pack_generation_known;
        out->modern_wand = modern_wand_supported;
        out->wand_generation_known = wand_generation_known;
        current = *out;
        has_status = true;
        last_status = SDL_GetTicks();
        SDL_UnlockMutex(mutex);
    }
    return ok;
}

static bool command_accepted(const char *path)
{
    char route[256], *body = NULL;
    if (snprintf(route, sizeof(route), "/bridge%s", path) >= (int)sizeof(route)) return false;
    if (!request(route, true, 16384, &body)) return false;
    cJSON *response = cJSON_Parse(body);
    const cJSON *success = cJSON_GetObjectItemCaseSensitive(response, "success");
    const cJSON *status = cJSON_GetObjectItemCaseSensitive(response, "status");
    bool accepted = cJSON_IsTrue(success) ||
        (cJSON_IsString(status) && !strcmp(status->valuestring, "success"));
    cJSON_Delete(response);
    free(body);
    return accepted;
}

static bool still_unlocked(void)
{
    SDL_LockMutex(mutex);
    bool ok = !stopping && unlocked && control_allowed && fresh_locked();
    SDL_UnlockMutex(mutex);
    return ok;
}

static pl_command_result_t execute(job_t job)
{
    protonlink_status_t before, after;
    if (!still_unlocked() || !status_read(&before) || !still_unlocked())
        return PL_RESULT_BLOCKED;
    const char *path = NULL;
    char track_route[64];
    if (job.kind == JOB_ACTION)
        path = pl_command_path((pl_action_t)job.value, &before);
    else if (job.kind == JOB_OPTION)
        path = pl_option_path((pl_option_t)job.value, &before);
    else if (job.kind == JOB_TRACK && pl_track_allowed(&before, job.value)) {
        snprintf(track_route, sizeof(track_route), "/music/select?track=%d", job.value);
        path = track_route;
    }
    if (job.kind != JOB_VOLUME) {
        if (!path) return PL_RESULT_BLOCKED;
        if (!command_accepted(path)) return PL_RESULT_UNKNOWN;
        SDL_Delay(250);
        if (!status_read(&after)) return PL_RESULT_ACKNOWLEDGED;
        bool confirmed = job.kind == JOB_ACTION ?
            pl_command_confirmed((pl_action_t)job.value, &before, &after) :
            job.kind == JOB_OPTION ?
            pl_option_confirmed((pl_option_t)job.value, &before, &after) :
            after.track == job.value;
        return confirmed ? PL_RESULT_CONFIRMED : PL_RESULT_ACKNOWLEDGED;
    }

    int channel = job.channel, target = job.value;
    for (int step = 0; step < 100 && !stopped(); ++step) {
        if (!still_unlocked() || !status_read(&before)) return PL_RESULT_BLOCKED;
        int old = pl_volume_value(&before, channel);
        if (old == target) return PL_RESULT_CONFIRMED;
        path = pl_volume_step(&before, channel, target);
        if (!path) return PL_RESULT_BLOCKED;
        if (!command_accepted(path)) return PL_RESULT_UNKNOWN;
        SDL_Delay(300);
        if (!status_read(&after)) return PL_RESULT_UNKNOWN;
        int updated = pl_volume_value(&after, channel);
        if ((target > old && (updated <= old || updated > target)) ||
            (target < old && (updated >= old || updated < target)))
            return PL_RESULT_ACKNOWLEDGED;
    }
    return PL_RESULT_ACKNOWLEDGED;
}

static int worker(void *unused)
{
    (void)unused;
    char *info = NULL;
    bool command_bridge = false;
    if (request("/bridge/info", false, 4096, &info)) {
        cJSON *root = cJSON_Parse(info);
        const cJSON *mode = cJSON_GetObjectItemCaseSensitive(root, "mode");
        command_bridge = cJSON_IsString(mode) && !strcmp(mode->valuestring, "control");
        cJSON_Delete(root);
    }
    free(info);
    SDL_LockMutex(mutex);
    control_allowed = control_allowed && command_bridge;
    SDL_UnlockMutex(mutex);
    if (!command_bridge)
        fprintf(stderr, "ProtonLink: bridge is read-only or unavailable; live commands disabled.\n");

    char *spec = NULL;
    if (request("/bridge/openapi.json", false, MAX_REPLY, &spec)) {
        uint32_t flags = pl_options_from_openapi(spec);
        SDL_LockMutex(mutex);
        available_options = flags;
        SDL_UnlockMutex(mutex);
    }
    free(spec);
    char *device = NULL;
    if(request("/bridge/config/device",false,65536,&device)) {
        SDL_LockMutex(mutex);
        available_options=pl_options_filter_device(device,available_options);
        SDL_UnlockMutex(mutex);
        free(device);
    }
    /* New Attenuator firmware does not prove the pack uses an ESP32.
       Discover pack type independently before offering pack-side optional writes. */
    /* Preference reads may arrive after the Attenuator acknowledges the
       settings request. Retry the read but never guess a hardware version. */
    const char *kind[] = {"pack","wand"};
    for(int device=0;device<2 && !stopped();device++) {
        char route[64], *response=NULL;
        snprintf(route,sizeof(route),"/bridge/settings/%s",kind[device]);
        if(request(route,false,4096,&response)) free(response);
        snprintf(route,sizeof(route),"/bridge/config/%s",kind[device]);
        for(int attempt=0;attempt<4 && !stopped();attempt++) {
            SDL_Delay(350);
            response=NULL;
            if(!request(route,false,65536,&response)) continue;
            cJSON *config=cJSON_Parse(response);
            const cJSON *prefs=cJSON_GetObjectItemCaseSensitive(config,"prefsAvailable");
            const cJSON *modern=cJSON_GetObjectItemCaseSensitive(config,
                device==0?"esp32Pack":"esp32Wand");
            bool known=cJSON_IsTrue(prefs) && cJSON_IsBool(modern);
            if(known) {
                SDL_LockMutex(mutex);
                if(device==0) {
                    pack_generation_known=true;
                    modern_pack_supported=cJSON_IsTrue(modern);
                } else {
                    wand_generation_known=true;
                    modern_wand_supported=cJSON_IsTrue(modern);
                }
                SDL_UnlockMutex(mutex);
            }
            cJSON_Delete(config);
            free(response);
            if(known) break;
        }
    }

    while (!stopped()) {
        protonlink_status_t status;
        bool online = status_read(&status);
        if (!online) {
            SDL_LockMutex(mutex);
            if (!fresh_locked()) {
                has_status = false;
                unlocked = false;
            }
            SDL_UnlockMutex(mutex);
        }
        job_t job = {0};
        SDL_LockMutex(mutex);
        if (pending.kind) {
            job = pending;
            pending.kind = JOB_NONE;
        }
        SDL_UnlockMutex(mutex);
        if (job.kind) {
            pl_command_result_t result = execute(job);
            SDL_LockMutex(mutex);
            outcome = result;
            busy = false;
            SDL_UnlockMutex(mutex);
        }
        for (int i = 0; i < 20 && !stopped(); ++i) {
            SDL_LockMutex(mutex);
            bool queued = pending.kind != JOB_NONE;
            SDL_UnlockMutex(mutex);
            if (queued) break;
            SDL_Delay(100);
        }
    }
    return 0;
}

bool live_start(int bridge_port, bool enable_commands)
{
    if (bridge_port < 1 || bridge_port > 65535 || active) return false;
    snprintf(origin, sizeof(origin), "http://127.0.0.1:%d", bridge_port);
    snprintf(base, sizeof(base), "%s", origin);
    if (curl_global_init(CURL_GLOBAL_DEFAULT) != CURLE_OK) return false;
    mutex = SDL_CreateMutex();
    if (!mutex) { curl_global_cleanup(); return false; }
    control_allowed = enable_commands;
    active = true;
    thread = SDL_CreateThread(worker, "protonlink-live", NULL);
    if (!thread) {
        active = false;
        SDL_DestroyMutex(mutex);
        mutex = NULL;
        curl_global_cleanup();
        return false;
    }
    return true;
}

void live_stop(void)
{
    if (!active) return;
    SDL_LockMutex(mutex);
    stopping = true;
    unlocked = false;
    SDL_UnlockMutex(mutex);
    SDL_WaitThread(thread, NULL);
    SDL_DestroyMutex(mutex);
    mutex = NULL;
    active = false;
    curl_global_cleanup();
}

bool live_active(void) { return active; }

bool live_snapshot(protonlink_status_t *out)
{
    if (!out) return false;
    SDL_LockMutex(mutex);
    bool ok = fresh_locked();
    if (ok) *out = current;
    SDL_UnlockMutex(mutex);
    return ok;
}

void live_set_unlocked(bool value)
{
    SDL_LockMutex(mutex);
    unlocked = value && fresh_locked();
    SDL_UnlockMutex(mutex);
}

bool live_is_unlocked(void)
{
    SDL_LockMutex(mutex);
    bool value = unlocked && fresh_locked();
    SDL_UnlockMutex(mutex);
    return value;
}

bool live_busy(void)
{
    SDL_LockMutex(mutex);
    bool value = busy;
    SDL_UnlockMutex(mutex);
    return value;
}

pl_command_result_t live_take_result(void)
{
    SDL_LockMutex(mutex);
    pl_command_result_t result = outcome;
    outcome = PL_RESULT_NONE;
    SDL_UnlockMutex(mutex);
    return result;
}

static bool queue(job_kind_t kind, int value, int channel)
{
    SDL_LockMutex(mutex);
    bool ok = control_allowed && unlocked && fresh_locked() && !busy;
    if (ok) {
        pending = (job_t){.kind=kind, .value=value, .channel=channel};
        busy = true;
    }
    SDL_UnlockMutex(mutex);
    return ok;
}

bool live_request_action(pl_action_t action)
{
    protonlink_status_t status;
    return live_snapshot(&status) && pl_command_path(action, &status) &&
        queue(JOB_ACTION, action, 0);
}

bool live_request_track(int track)
{
    protonlink_status_t status;
    return live_snapshot(&status) && pl_track_allowed(&status, track) &&
        queue(JOB_TRACK, track, 0);
}

bool live_request_option(pl_option_t option)
{
    protonlink_status_t status;
    return live_snapshot(&status) && pl_option_path(option, &status) &&
        queue(JOB_OPTION, option, 0);
}

bool live_request_volume(int channel, int target)
{
    protonlink_status_t status;
    return live_snapshot(&status) && pl_volume_step(&status, channel, target) &&
        queue(JOB_VOLUME, target, channel);
}
