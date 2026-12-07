#include "telemetry.h"
#include "control.h"
#include "connection.h"
#include "catalog.h"
#include "options.h"
#include "cJSON.h"
#include "json_input.h"
#include <stdatomic.h>
#include <stdio.h>
#include <string.h>
#include "sdkconfig.h"
#include "esp_event.h"
#include "esp_attr.h"
#include "esp_heap_caps.h"
#include "esp_netif.h"
#include "esp_wifi.h"
#include "esp_http_client.h"
#include "esp_timer.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/queue.h"
#include <stdlib.h>
#include "freertos/task.h"
#include "freertos/semphr.h"

#define MAX_STATUS 4096
#define MAX_OPENAPI (96 * 1024)
static SemaphoreHandle_t mutex;
static protonlink_status_t latest;
static int64_t received_us;
static const char *TAG = "protonlink";
static atomic_bool connected;
static atomic_bool unlocked;
static QueueHandle_t requests;
static atomic_uint lock_epoch;
static atomic_bool busy;
static atomic_int command_result;
typedef struct { pl_action_t action; int channel; int target; bool volume; bool select_track; bool option; pl_option_t option_id; unsigned epoch; protonlink_status_t before; } command_request_t;
static char response[MAX_STATUS + 1];
static char status_url[sizeof(((pl_connection_t *)0)->status_url)];
#define ENDPOINT_SIZE (sizeof(status_url) + 32)
static EXT_RAM_BSS_ATTR char song_response[PL_SONG_LIST_SIZE+2048], songs[PL_SONG_LIST_SIZE];
static pl_sync_state_t song_state;
static int song_first, song_last;
static atomic_uint connection_generation;
static unsigned capabilities_generation;
static uint32_t advertised_options;
static bool modern_pack;
static bool pack_generation_known, modern_wand, wand_generation_known;
static enum { PROBE_ROUTES, PROBE_DEVICE, PROBE_REQUEST_PACK, PROBE_READ_PACK, PROBE_REQUEST_WAND, PROBE_READ_WAND, PROBE_COMPLETE } probe_phase;
static unsigned probe_attempts;
static unsigned received_generation;
static atomic_bool scan_pending, scan_running, wifi_ready;
static pl_wifi_scan_t scan_result;
static esp_netif_t *station_netif;
static atomic_bool discovery_pending;
static char discovered_url[256];
static atomic_int discovery_state;
enum { WIFI_IDLE, WIFI_JOINING, WIFI_WAIT_IP, WIFI_READY, WIFI_STOPPING };
static atomic_int wifi_phase, wifi_reason;
static atomic_uint wifi_phase_ms, retry_ms;
static atomic_uint reconnect_attempts, disconnect_count, http_failures;
static atomic_bool telemetry_suspect;
/* Zero means no active interruption; timestamp is encoded as ms + 1. */
static atomic_uint outage_start;
#define PL_RECONNECT_GRACE_MS 3000u
static atomic_int signal_dbm;
static atomic_bool signal_known;
bool pl_wifi_signal(int *dbm) {
    if(!dbm || !atomic_load(&connected) || !atomic_load(&signal_known)) return false;
    *dbm=atomic_load(&signal_dbm); return true;
}
#define PL_STATUS_MAX_AGE_US 6000000LL
static unsigned retry_delay_ms(void) {
    unsigned n=atomic_fetch_add(&reconnect_attempts,1);
    return n==0?500:n==1?1000:n==2?2000:n==3?4000:n==4?8000:15000;
}
static bool wifi_configured;
static unsigned now_ms(void) { return (unsigned)(esp_timer_get_time()/1000); }
static void begin_outage(void)
{
    atomic_store(&telemetry_suspect,true);
    unsigned expected=0;
    if(atomic_compare_exchange_strong(&outage_start,&expected,now_ms()+1))
        atomic_fetch_add(&lock_epoch,1); /* invalidate all old requests immediately */
}
static void expire_outage(void)
{
    unsigned start=atomic_load(&outage_start);
    if(start && now_ms()-(start-1)>=PL_RECONNECT_GRACE_MS && atomic_load(&unlocked)) {
        pl_set_unlocked(false);
        ESP_LOGW(TAG,"Reconnect grace expired; controls disarmed");
    }
}
bool pl_reconnecting(void)
{
    unsigned start=atomic_load(&outage_start);
    return start && now_ms()-(start-1)<PL_RECONNECT_GRACE_MS;
}
static void wifi_transition(int phase) { atomic_store(&wifi_phase_ms,now_ms()); atomic_store(&wifi_phase,phase); }
pl_link_stage_t pl_link_stage(void)
{
    if(!atomic_load(&wifi_ready)) return PL_LINK_UNAVAILABLE;
    if(atomic_load(&scan_running) || atomic_load(&scan_pending)) return PL_LINK_SCANNING;
    if(!wifi_configured) return PL_LINK_NOT_CONFIGURED;
    switch(atomic_load(&wifi_phase)) {
    case WIFI_JOINING: return PL_LINK_JOINING;
    case WIFI_WAIT_IP: return PL_LINK_WAIT_IP;
    case WIFI_READY: return PL_LINK_READY;
    default: return PL_LINK_RETRY_WIFI;
    }
}
bool pl_last_status_age(unsigned *seconds)
{
    if(!mutex || !seconds) return false;
    xSemaphoreTake(mutex,portMAX_DELAY);
    int64_t last=received_us;
    xSemaphoreGive(mutex);
    if(last<=0) return false;
    int64_t age=(esp_timer_get_time()-last)/1000000;
    *seconds=age<0?0:age>=3600?3600:(unsigned)age;
    return true;
}
const char *pl_wifi_status_text(void)
{
    if(!atomic_load(&wifi_ready)) return "WI-FI UNAVAILABLE";
    if(atomic_load(&scan_running)||atomic_load(&scan_pending)) return "SCANNING WI-FI";
    if(!wifi_configured) return "SELECT A WI-FI NETWORK";
    switch(atomic_load(&wifi_phase)) {
    case WIFI_JOINING: return "JOINING WI-FI";
    case WIFI_WAIT_IP: return "WAITING FOR IP";
    case WIFI_READY: return atomic_load(&telemetry_suspect)?"WI-FI OK / RETRYING PACK":"WI-FI OK / TESTING PACK";
    case WIFI_STOPPING: return "RESETTING WI-FI LINK";
    default: switch(atomic_load(&wifi_reason)) {
        case WIFI_REASON_NO_AP_FOUND: return "NETWORK NOT FOUND / RETRY";
        case WIFI_REASON_AUTH_FAIL: case WIFI_REASON_HANDSHAKE_TIMEOUT: case WIFI_REASON_4WAY_HANDSHAKE_TIMEOUT: return "AUTH FAILED / CHECK PASSWORD";
        default: return "OFFLINE / RETRY PENDING";
    }
    }
}


static bool endpoint_url(const char *path, char url[ENDPOINT_SIZE])
{
    const char *base=status_url;
    size_t length=strlen(base);
    if(length<7 || strcmp(base+length-7,"/status") || strncmp(base,"http://",7) ||
       length-7+strlen(path)>=ENDPOINT_SIZE) return false;
    snprintf(url,ENDPOINT_SIZE,"%.*s%s",(int)(length-7),base,path);
    return true;
}

static bool fetch_json(const char *url, char *buffer, size_t capacity)
{
    esp_http_client_config_t cfg={.url=url,.timeout_ms=2500,.disable_auto_redirect=true};
    esp_http_client_handle_t client=esp_http_client_init(&cfg);
    if(!client) return false;
    bool ok=false;
    if(esp_http_client_open(client,0)==ESP_OK) {
        int64_t length=esp_http_client_fetch_headers(client);
        if(length>=0 && (uint64_t)length<capacity && esp_http_client_get_status_code(client)==200) {
            size_t used=0;
            while(used<capacity) {
                int n=esp_http_client_read(client,buffer+used,capacity-used);
                if(n<=0) break;
                used+=(size_t)n;
            }
            if(used<capacity && esp_http_client_is_complete_data_received(client)) {
                buffer[used]=0;
                ok=true;
            }
        }
        esp_http_client_close(client);
    }
    esp_http_client_cleanup(client);
    return ok;
}

bool protonlink_request_song_list(void)
{
    protonlink_status_t s;
    if(!protonlink_snapshot(&s) || !pl_catalog_range(s.track_first,s.track_last)) return false;
    xSemaphoreTake(mutex,portMAX_DELAY);
    song_state=PL_SYNC_PENDING;
    xSemaphoreGive(mutex);
    return true;
}

pl_sync_state_t protonlink_song_list(char *out, size_t capacity, int *first, int *last)
{
    if(!mutex) return PL_SYNC_UNAVAILABLE;
    xSemaphoreTake(mutex,portMAX_DELAY);
    pl_sync_state_t state=song_state;
    if(state==PL_SYNC_READY && out) {
        size_t length=strlen(songs);
        if(length>=capacity) state=PL_SYNC_UNAVAILABLE;
        else {
            memcpy(out,songs,length+1);
            *first=song_first;
            *last=song_last;
        }
        song_state=PL_SYNC_IDLE;
    }
    xSemaphoreGive(mutex);
    return state;
}

static void sync_songs(const protonlink_status_t *sample)
{
    char url[ENDPOINT_SIZE];
    unsigned generation=atomic_load(&connection_generation);
    cJSON *root=NULL;
    if(pl_catalog_range(sample->track_first,sample->track_last) &&
       endpoint_url("/config/device",url) && fetch_json(url,song_response,sizeof(song_response)))
        root=pl_json_depth_ok(song_response)?cJSON_ParseWithOpts(song_response,NULL,true):NULL;
    const cJSON *list=cJSON_GetObjectItemCaseSensitive(root,"songList");
    xSemaphoreTake(mutex,portMAX_DELAY);
    size_t length=cJSON_IsString(list)?strlen(list->valuestring):0;
    song_state=PL_SYNC_UNAVAILABLE;
    if(connected && generation==atomic_load(&connection_generation) && length && length<sizeof(songs)) {
        memcpy(songs,list->valuestring,length+1);
        song_first=sample->track_first;
        song_last=sample->track_last;
        song_state=PL_SYNC_READY;
    }
    xSemaphoreGive(mutex);
    cJSON_Delete(root);
}

static void probe_capabilities(void)
{
    unsigned generation=atomic_load(&connection_generation);
    if(capabilities_generation!=generation) {
        capabilities_generation=generation;
        advertised_options=0;
        modern_pack=false;
        pack_generation_known=false;
        modern_wand=false;
        wand_generation_known=false;
        probe_phase=PROBE_ROUTES;
    }
    char url[ENDPOINT_SIZE];
    switch(probe_phase) {
    case PROBE_ROUTES: {
        char *api = heap_caps_malloc(MAX_OPENAPI, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
        if (api && endpoint_url("/openapi.json",url) && fetch_json(url,api,MAX_OPENAPI))
            advertised_options = pl_options_from_openapi(api);
        free(api);
        if (!advertised_options) ESP_LOGI(TAG, "No compatible optional routes discovered");
        probe_phase=PROBE_DEVICE;
        break;
    }
    case PROBE_DEVICE:
        if (endpoint_url("/config/device",url) && fetch_json(url,song_response,sizeof(song_response))) {
            cJSON *root=pl_json_depth_ok(song_response)?cJSON_ParseWithOpts(song_response,NULL,true):NULL;
            if(root) advertised_options=pl_options_filter_device(song_response,advertised_options);
            cJSON_Delete(root);
        }
        probe_phase=PROBE_REQUEST_PACK;
        break;
    case PROBE_REQUEST_PACK:
        if(endpoint_url("/settings/pack",url)) fetch_json(url,song_response,sizeof(song_response));
        probe_attempts=0;
        probe_phase=PROBE_READ_PACK;
        break;
    case PROBE_READ_PACK:
        if(endpoint_url("/config/pack",url) && fetch_json(url,song_response,sizeof(song_response))) {
            cJSON *root=pl_json_depth_ok(song_response)?cJSON_ParseWithOpts(song_response,NULL,true):NULL;
            if(cJSON_IsTrue(cJSON_GetObjectItemCaseSensitive(root,"prefsAvailable"))) {
                const cJSON *esp32=cJSON_GetObjectItemCaseSensitive(root,"esp32Pack");
                if(cJSON_IsBool(esp32)) {
                    pack_generation_known=true;
                    modern_pack=cJSON_IsTrue(esp32);
                }
                probe_phase=PROBE_REQUEST_WAND;
            }
            cJSON_Delete(root);
        }
        if(++probe_attempts>=3) probe_phase=PROBE_REQUEST_WAND;
        break;
    case PROBE_REQUEST_WAND:
        if(endpoint_url("/settings/wand",url)) fetch_json(url,song_response,sizeof(song_response));
        probe_attempts=0;
        probe_phase=PROBE_READ_WAND;
        break;
    case PROBE_READ_WAND:
        if(endpoint_url("/config/wand",url) && fetch_json(url,song_response,sizeof(song_response))) {
            cJSON *root=pl_json_depth_ok(song_response)?cJSON_ParseWithOpts(song_response,NULL,true):NULL;
            if(cJSON_IsTrue(cJSON_GetObjectItemCaseSensitive(root,"prefsAvailable"))) {
                const cJSON *esp32=cJSON_GetObjectItemCaseSensitive(root,"esp32Wand");
                if(cJSON_IsBool(esp32)) {
                    wand_generation_known=true;
                    modern_wand=cJSON_IsTrue(esp32);
                }
                probe_phase=PROBE_COMPLETE;
            }
            cJSON_Delete(root);
        }
        if(++probe_attempts>=3) probe_phase=PROBE_COMPLETE;
        break;
    default: break;
    }
}
static void wifi_event(void *arg, esp_event_base_t base, int32_t id, void *data)
{
    (void)arg;
    if(base==WIFI_EVENT && id==WIFI_EVENT_STA_DISCONNECTED) {
        const wifi_event_sta_disconnected_t *event=data;
        connected=false;
        atomic_fetch_add(&connection_generation,1);
        begin_outage();
        atomic_store(&wifi_reason,event?event->reason:0);
        atomic_store(&signal_known,false);
        atomic_store(&telemetry_suspect,true);
        unsigned delay=retry_delay_ms();
        atomic_store(&retry_ms,now_ms()+delay);
        wifi_transition(WIFI_IDLE);
        unsigned drops=atomic_fetch_add(&disconnect_count,1)+1;
        ESP_LOGW(TAG,"Wi-Fi disconnected: reason=%d; retry in %u ms; disconnects=%u",atomic_load(&wifi_reason),delay,drops);
    } else if(base==WIFI_EVENT && id==WIFI_EVENT_STA_CONNECTED) {
        wifi_transition(WIFI_WAIT_IP);
        ESP_LOGI(TAG,"Wi-Fi associated; waiting for IP");
    } else if(base==IP_EVENT && id==IP_EVENT_STA_GOT_IP) {
        const ip_event_got_ip_t *event=data;
        connected=true;
        atomic_store(&reconnect_attempts,0);
        atomic_store(&http_failures,0);
        atomic_store(&telemetry_suspect,true);
        atomic_store(&wifi_reason,0);
        wifi_transition(WIFI_READY);
        if(event) ESP_LOGI(TAG,"Wi-Fi address " IPSTR "; checking equipment",IP2STR(&event->ip_info.ip));
    } else if(base==IP_EVENT && id==IP_EVENT_STA_LOST_IP) {
        connected=false;
        atomic_fetch_add(&connection_generation,1);
        begin_outage();
        wifi_transition(WIFI_WAIT_IP);
        atomic_store(&telemetry_suspect,true);
        atomic_store(&signal_known,false);
        ESP_LOGW(TAG,"Wi-Fi lost IP address");
    }
}
static bool fetch_status(protonlink_status_t *out)
{
    unsigned generation=atomic_load(&connection_generation);
    if(!fetch_json(status_url,response,sizeof(response)) || !protonlink_decode(response,out) ||
       !connected || generation!=atomic_load(&connection_generation)) {
        // The pack can change behind the same Attenuator without a Wi-Fi reconnect.
        // Do not reuse its identity or capabilities after a lost status stream.
        if(capabilities_generation==generation) capabilities_generation=generation-1u;
        return false;
    }
    if(probe_phase==PROBE_COMPLETE && capabilities_generation==generation) {
        out->advertised_options=advertised_options;
        out->modern_pack=modern_pack;
        out->pack_generation_known=pack_generation_known;
        out->modern_wand=modern_wand;
        out->wand_generation_known=wand_generation_known;
    }
    return true;
}
bool pl_is_unlocked(void) { expire_outage(); return atomic_load(&unlocked) && connected && !atomic_load(&telemetry_suspect); }
void pl_set_unlocked(bool value)
{
#ifdef CONFIG_PROTONLINK_ENABLE_CONTROL
    protonlink_status_t fresh;
    if (value && protonlink_snapshot(&fresh)) { atomic_store(&unlocked, true); return; }
#else
    (void)value;
#endif
    atomic_store(&unlocked, false);
    atomic_fetch_add(&lock_epoch, 1);
}
bool pl_busy(void) { return atomic_load(&busy); }
static bool enqueue(command_request_t *request)
{
    if (atomic_exchange(&busy,true)) return false;
    if (xQueueSend(requests,request,0)==pdTRUE) return true;
    atomic_store(&busy,false);
    return false;
}
bool pl_request(pl_action_t action)
{
    command_request_t request = {.action=action,.epoch=atomic_load(&lock_epoch)};
    if (!requests || !pl_is_unlocked() || !protonlink_snapshot(&request.before) ||
        !pl_command_path(action, &request.before)) return false;
    return enqueue(&request);
}
bool pl_request_volume(int channel, int target)
{
    command_request_t req={.volume=true,.channel=channel,.target=target,.epoch=atomic_load(&lock_epoch)};
    if (!requests || !pl_is_unlocked() || !protonlink_snapshot(&req.before) || !pl_volume_step(&req.before,channel,target)) return false;
    return enqueue(&req);
}
bool pl_request_track(int track)
{
    command_request_t req={.select_track=true,.target=track,.epoch=atomic_load(&lock_epoch)};
    if (!requests || !pl_is_unlocked() || !protonlink_snapshot(&req.before) || !pl_track_allowed(&req.before,track)) return false;
    return enqueue(&req);
}
bool pl_request_option(pl_option_t option)
{
    command_request_t req={.option=true,.option_id=option,.epoch=atomic_load(&lock_epoch)};
    if(!requests || !pl_is_unlocked() || !protonlink_snapshot(&req.before) ||
       !pl_option_path(option,&req.before)) return false;
    return enqueue(&req);
}

pl_command_result_t pl_take_command_result(void)
{
    return atomic_exchange(&command_result, PL_RESULT_NONE);
}

static pl_command_result_t send_path(command_request_t *req,const char *path)
{
    if (!path || !pl_is_unlocked() || req->epoch != atomic_load(&lock_epoch) || !connected)
        return PL_RESULT_BLOCKED;
    char url[ENDPOINT_SIZE];
    if (!endpoint_url(path,url)) return PL_RESULT_BLOCKED;
    esp_http_client_config_t cfg = {.url=url,.timeout_ms=2500,.disable_auto_redirect=true,.method=HTTP_METHOD_PUT};
    esp_http_client_handle_t client=esp_http_client_init(&cfg);
    if (!client) return PL_RESULT_BLOCKED;

    pl_command_result_t result = PL_RESULT_BLOCKED;
    if (pl_is_unlocked() && connected && req->epoch == atomic_load(&lock_epoch)) {
        result = PL_RESULT_UNKNOWN;
        if (esp_http_client_perform(client) == ESP_OK) {
            int status = esp_http_client_get_status_code(client);
            result = status == 200 ? PL_RESULT_ACKNOWLEDGED : PL_RESULT_REJECTED;
        }
    }
    esp_http_client_cleanup(client);
    return result;
}
static void publish(const protonlink_status_t *sample, unsigned generation)
{
    xSemaphoreTake(mutex,portMAX_DELAY);
    if(connected && generation==atomic_load(&connection_generation)) {
        expire_outage();
        latest=*sample;
        received_us=esp_timer_get_time();
        received_generation=generation;
        atomic_store(&outage_start,0);
        atomic_store(&telemetry_suspect,false);
    }
    xSemaphoreGive(mutex);
}
static const char *request_path(const command_request_t *req, const protonlink_status_t *fresh,
                                char track_path[48])
{
    if (req->option) {
        const char *before = pl_option_path(req->option_id, &req->before);
        const char *path = pl_option_path(req->option_id, fresh);
        return before && path && !strcmp(before, path) ? path : NULL;
    }
    if (req->select_track) {
        if (!pl_track_allowed(fresh, req->target)) return NULL;
        snprintf(track_path, 48, "/music/select?track=%d", req->target);
        return track_path;
    }
    if ((req->action == PL_PLAY_STOP || req->action == PL_PAUSE_RESUME) &&
        (fresh->playing != req->before.playing || fresh->paused != req->before.paused)) return NULL;
    return pl_command_path(req->action, fresh);
}

static bool request_confirmed(const command_request_t *req, const protonlink_status_t *before,
                              const protonlink_status_t *after)
{
    if (req->option) return pl_option_confirmed(req->option_id, before, after);
    if (req->select_track) return after->track == req->target;
    return pl_command_confirmed(req->action, before, after);
}

static void execute_request(command_request_t *req)
{
    protonlink_status_t fresh;
    unsigned generation=atomic_load(&connection_generation);
    if (!pl_is_unlocked() || atomic_load(&telemetry_suspect) || req->epoch!=atomic_load(&lock_epoch)) {
        if (!req->volume) atomic_store(&command_result, PL_RESULT_BLOCKED);
        return;
    }
    if (!fetch_status(&fresh)) {
        begin_outage();
        if (!req->volume) atomic_store(&command_result, PL_RESULT_BLOCKED);
        return;
    }
    publish(&fresh,generation);
    if (!req->volume) {
        char track_path[48];
        pl_command_result_t result = send_path(req, request_path(req, &fresh, track_path));
        if (result == PL_RESULT_ACKNOWLEDGED) {
            protonlink_status_t observed;
            vTaskDelay(pdMS_TO_TICKS(200));
            if (generation == atomic_load(&connection_generation) && fetch_status(&observed)) {
                publish(&observed, generation);
                if (request_confirmed(req, &fresh, &observed)) result = PL_RESULT_CONFIRMED;
            } else begin_outage();
        }
        atomic_store(&command_result, result);
        return;
    }
    /* Each confirmed step changes the integer percentage toward the target. */
    for (int step=0;step<100;step++) {
        int prior=pl_volume_value(&fresh,req->channel);
        const char *path=pl_volume_step(&fresh,req->channel,req->target);
        if (send_path(req,path) != PL_RESULT_ACKNOWLEDGED) break;
        bool advanced=false;
        for (int attempt=0;attempt<4;attempt++) {
            vTaskDelay(pdMS_TO_TICKS(200));
            if (!pl_is_unlocked() || req->epoch!=atomic_load(&lock_epoch) || !connected) return;
            if (!fetch_status(&fresh)) { begin_outage(); pl_set_unlocked(false); return; }
            publish(&fresh,generation);
            int current=pl_volume_value(&fresh,req->channel);
            if (current!=prior) {
                advanced=abs(current-req->target)<abs(prior-req->target) &&
                    ((prior<req->target && current<=req->target) || (prior>req->target && current>=req->target));
                break;
            }
        }
        if (!advanced) break;
    }
}
bool pl_wifi_scan_request(void)
{
    if(!atomic_load(&wifi_ready) || !mutex || pl_busy() || atomic_load(&scan_running)) return false;
    pl_set_unlocked(false);
    atomic_store(&scan_pending,true);
    return true;
}
bool pl_wifi_scan_snapshot(pl_wifi_scan_t *out)
{
    if(!mutex || !out) return false;
    xSemaphoreTake(mutex,portMAX_DELAY);
    *out=scan_result;
    xSemaphoreGive(mutex);
    out->running=atomic_load(&scan_pending)||atomic_load(&scan_running);
    return true;
}
static void perform_scan(void)
{
    atomic_store(&scan_running,true);
    pl_wifi_scan_t result={0};
    wifi_scan_config_t config={.show_hidden=false};
    esp_err_t err=esp_wifi_scan_start(&config,true);
    if(err==ESP_OK) {
        wifi_ap_record_t *aps=calloc(16,sizeof(*aps));
        uint16_t count=16;
        if(aps && esp_wifi_scan_get_ap_records(&count,aps)==ESP_OK) {
            for(unsigned i=0;i<count && result.count<PL_WIFI_SCAN_MAX;i++) {
                if(!aps[i].ssid[0]) continue;
                bool duplicate=false;
                for(unsigned j=0;j<result.count;j++) if(!strcmp(result.entries[j].ssid,(char *)aps[i].ssid)) duplicate=true;
                if(duplicate) continue;
                pl_wifi_entry_t *entry=&result.entries[result.count++];
                snprintf(entry->ssid,sizeof(entry->ssid),"%.*s",32,(char *)aps[i].ssid);
                entry->rssi=aps[i].rssi;
                entry->secured=aps[i].authmode!=WIFI_AUTH_OPEN;
            }
            result.ok=true;
        }
        esp_wifi_clear_ap_list();
        free(aps);
    }
    xSemaphoreTake(mutex,portMAX_DELAY);
    result.generation=scan_result.generation+1;
    scan_result=result;
    xSemaphoreGive(mutex);
    atomic_store(&scan_running,false);
}
bool pl_discovery_request(void)
{
    if(!mutex || !connected || pl_busy()) return false;
    pl_set_unlocked(false);
    atomic_store(&discovery_state,1);
    atomic_store(&discovery_pending,true);
    return true;
}
int pl_discovery_snapshot(char *out,size_t cap)
{
    int state=atomic_load(&discovery_state);
    if(state==2 && mutex && out && cap) {
        xSemaphoreTake(mutex,portMAX_DELAY);
        snprintf(out,cap,"%s",discovered_url);
        xSemaphoreGive(mutex);
    }
    return state;
}
static void discover_equipment(void)
{
    unsigned generation=atomic_load(&connection_generation);
    esp_netif_ip_info_t ip={0};
    char candidate[256];
    protonlink_status_t status={0};
    bool ok=false;
    /* First try the configured endpoint; then the DHCP gateway, often the
       Attenuator itself in AP mode. No subnet sweep or control requests. */
    snprintf(candidate,sizeof(candidate),"%s",status_url);
    if(fetch_json(candidate,response,sizeof(response)) && protonlink_decode(response,&status)) ok=true;
    if(!ok && station_netif && esp_netif_get_ip_info(station_netif,&ip)==ESP_OK && ip.gw.addr) {
        snprintf(candidate,sizeof(candidate),"http://" IPSTR "/status",IP2STR(&ip.gw));
        ok=fetch_json(candidate,response,sizeof(response)) && protonlink_decode(response,&status);
    }
    if(!connected || generation!=atomic_load(&connection_generation)) ok=false;
    if(ok) {
        xSemaphoreTake(mutex,portMAX_DELAY);
        snprintf(discovered_url,sizeof(discovered_url),"%s",candidate);
        xSemaphoreGive(mutex);
    }
    atomic_store(&discovery_state,ok?2:3);
}
static void poll_task(void *arg)
{
    (void)arg;
    unsigned last_signal=0, last_poll=0;
    for (;;) {
        expire_outage();
        int phase=atomic_load(&wifi_phase);
        unsigned age=now_ms()-atomic_load(&wifi_phase_ms);
        bool scanning=atomic_load(&scan_pending);
        if((phase==WIFI_JOINING || phase==WIFI_WAIT_IP) && (scanning || age>=30000)) {
            wifi_transition(WIFI_STOPPING);
            ESP_LOGI(TAG,"%s; disconnecting before retry or scan",scanning?"Scan requested":"Wi-Fi connection timed out");
            esp_err_t err=esp_wifi_disconnect();
            if(err!=ESP_OK) {
                ESP_LOGW(TAG,"Wi-Fi disconnect: %s",esp_err_to_name(err));
                atomic_store(&retry_ms,now_ms()+5000);
                wifi_transition(WIFI_IDLE);
            }
        } else if(phase==WIFI_STOPPING && age>=5000) {
            atomic_store(&retry_ms,now_ms()+5000);
            wifi_transition(WIFI_IDLE);
        } else if(scanning && (phase==WIFI_IDLE || phase==WIFI_READY)) {
            if(atomic_exchange(&scan_pending,false)) perform_scan();
        }
        if(atomic_exchange(&discovery_pending,false)) discover_equipment();
        if (!connected) {
            command_request_t abandoned;
            if (requests && xQueueReceive(requests,&abandoned,0)==pdTRUE) {
                if (!abandoned.volume) atomic_store(&command_result, PL_RESULT_BLOCKED);
                atomic_store(&busy,false);
            }
            xSemaphoreTake(mutex,portMAX_DELAY);
            if(song_state==PL_SYNC_PENDING || song_state==PL_SYNC_READY) song_state=PL_SYNC_UNAVAILABLE;
            xSemaphoreGive(mutex);
            if(wifi_configured && !atomic_load(&scan_pending) && atomic_load(&wifi_phase)==WIFI_IDLE &&
               (int32_t)(now_ms()-atomic_load(&retry_ms))>=0) {
                wifi_transition(WIFI_JOINING);
                esp_err_t err=esp_wifi_connect();
                if(err==ESP_OK) ESP_LOGI(TAG,"Joining configured Wi-Fi; awaiting association event");
                else {
                    ESP_LOGW(TAG,"Wi-Fi connect request failed: %s",esp_err_to_name(err));
                    atomic_store(&retry_ms,now_ms()+retry_delay_ms());
                    wifi_transition(WIFI_IDLE);
                }
            }
        } else {
            command_request_t request;
            if (requests && xQueueReceive(requests,&request,0)==pdTRUE) { execute_request(&request); atomic_store(&busy,false); }
            if(!atomic_load(&signal_known) || now_ms()-last_signal>=3000) {
                wifi_ap_record_t ap;
                if(esp_wifi_sta_get_ap_info(&ap)==ESP_OK) {
                    atomic_store(&signal_dbm,ap.rssi); atomic_store(&signal_known,true);
                    ESP_LOGI(TAG,"Wi-Fi RSSI %d dBm; channel %u",ap.rssi,(unsigned)ap.primary);
                }
                last_signal=now_ms();
            }
            if(now_ms()-last_poll<(atomic_load(&telemetry_suspect)?500u:1500u)) {
                vTaskDelay(pdMS_TO_TICKS(100)); continue;
            }
            last_poll=now_ms();
            protonlink_status_t sample;
            unsigned generation=atomic_load(&connection_generation);
            if (fetch_status(&sample)) {
                unsigned failed=atomic_exchange(&http_failures,0);
                if(failed) ESP_LOGI(TAG,"Equipment telemetry restored after %u failed polls",failed);
                publish(&sample,generation);
                pl_sync_state_t track_sync=protonlink_song_list(NULL,0,NULL,NULL);
                if(track_sync==PL_SYNC_PENDING) sync_songs(&sample);
                else if(probe_phase!=PROBE_COMPLETE || capabilities_generation!=generation) probe_capabilities();
            } else {
                xSemaphoreTake(mutex, portMAX_DELAY);
                begin_outage();
                bool expired=received_us<=0 || esp_timer_get_time()-received_us>=PL_STATUS_MAX_AGE_US;
                if(expired && (song_state==PL_SYNC_PENDING || song_state==PL_SYNC_READY)) song_state=PL_SYNC_UNAVAILABLE;
                xSemaphoreGive(mutex);
                unsigned failed=atomic_fetch_add(&http_failures,1)+1;
                if(failed==1 || failed%10==0) ESP_LOGW(TAG,"Equipment HTTP/status failure %u; Wi-Fi %s; RSSI %d dBm",failed,connected?"connected":"offline",atomic_load(&signal_dbm));
                /* No reconnect or radio reset for an application-layer error. */
                expire_outage();
            }
        }
        vTaskDelay(pdMS_TO_TICKS(100));
    }
}
bool protonlink_snapshot(protonlink_status_t *out)
{
    if (!mutex || !out || !connected || atomic_load(&telemetry_suspect)) return false;
    xSemaphoreTake(mutex, portMAX_DELAY);
    bool fresh=connected && received_generation==atomic_load(&connection_generation) && received_us>0 && esp_timer_get_time()-received_us<PL_STATUS_MAX_AGE_US && !atomic_load(&telemetry_suspect);
    if (fresh) *out = latest;
    xSemaphoreGive(mutex);
    return fresh;
}
/* A network startup failure must leave Field Lock alive, not reboot the display. */
#define PL_NET_TRY(expr) do { esp_err_t e=(expr); if(e!=ESP_OK) { ESP_LOGE(TAG, "%s failed: %s; remaining offline", #expr, esp_err_to_name(e)); pl_set_unlocked(false); return; } } while(0)
void protonlink_network_start(void)
{
    pl_connection_t config;
    pl_connection_load(&config);
    wifi_configured=config.ssid[0]!=0;
    if (!config.ssid[0]) ESP_LOGI(TAG, "Wi-Fi not configured; starting discovery-capable station");
    mutex = xSemaphoreCreateMutex();
    if (!mutex) return;
    requests = xQueueCreate(1,sizeof(command_request_t));
    if(!requests) { ESP_LOGE(TAG, "Command queue allocation failed; remaining offline"); return; }
    PL_NET_TRY(esp_netif_init());
    PL_NET_TRY(esp_event_loop_create_default());
    if(!(station_netif=esp_netif_create_default_wifi_sta())) { ESP_LOGE(TAG, "STA allocation failed; remaining offline"); return; }
    wifi_init_config_t init = WIFI_INIT_CONFIG_DEFAULT();
    PL_NET_TRY(esp_wifi_init(&init));
    PL_NET_TRY(esp_wifi_set_storage(WIFI_STORAGE_RAM));
    PL_NET_TRY(esp_event_handler_register(WIFI_EVENT, ESP_EVENT_ANY_ID, wifi_event, NULL));
    PL_NET_TRY(esp_event_handler_register(IP_EVENT, IP_EVENT_STA_GOT_IP, wifi_event, NULL));
    PL_NET_TRY(esp_event_handler_register(IP_EVENT, IP_EVENT_STA_LOST_IP, wifi_event, NULL));
    wifi_config_t wifi = {0};
    memcpy(wifi.sta.ssid, config.ssid, strlen(config.ssid));
    memcpy(wifi.sta.password, config.password, strlen(config.password));
    /* Scan every 2.4 GHz channel; do not pin a BSSID or channel. */
    wifi.sta.scan_method = WIFI_ALL_CHANNEL_SCAN;
    wifi.sta.sort_method = WIFI_CONNECT_AP_BY_SIGNAL;
    wifi.sta.threshold.rssi = -127;
    wifi.sta.threshold.authmode = config.password[0] ? WIFI_AUTH_WPA2_PSK : WIFI_AUTH_OPEN;
    wifi.sta.pmf_cfg.capable = true;
    wifi.sta.pmf_cfg.required = false;
    ESP_LOGI(TAG,"Configured SSID: [%s]; security: %s; all-channel scan",config.ssid,config.password[0]?"WPA2-Personal minimum":"open");
    strcpy(status_url, config.status_url);
    PL_NET_TRY(esp_wifi_set_mode(WIFI_MODE_STA));
    if(wifi_configured) PL_NET_TRY(esp_wifi_set_config(WIFI_IF_STA, &wifi));
    PL_NET_TRY(esp_wifi_start());
    /* Responsiveness profile for a dedicated local controller. Avoid modem
       sleep latency and missed AP traffic; battery policy can revisit this. */
    esp_err_t ps=esp_wifi_set_ps(WIFI_PS_NONE);
    if(ps!=ESP_OK) ESP_LOGW(TAG,"Could not disable Wi-Fi power save: %s",esp_err_to_name(ps));
    atomic_store(&retry_ms,now_ms());
    wifi_transition(WIFI_IDLE);
    atomic_store(&wifi_ready,true);
    if (xTaskCreate(poll_task, "gpstar_poll", 6144, NULL, 4, NULL) != pdPASS)
        ESP_LOGE(TAG, "Unable to start telemetry task");
}

#undef PL_NET_TRY
