#include "options.h"
#include "cJSON.h"
#include "json_input.h"
#include <string.h>

typedef struct { const char *path, *alternate, *label, *alternate_label, *value; } option_t;
static const option_t options[PL_OPT_COUNT]={
    [PL_OPT_MUTE]={"/volume/mute","/volume/unmute","MUTE","UNMUTE"},
    [PL_OPT_REPEAT]={"/music/loop/one","/music/loop/all","REPEAT ALL","REPEAT ONE"},
    [PL_OPT_SHUFFLE]={"/music/shuffle/on","/music/shuffle/off","SHUFFLE OFF","SHUFFLE ON"},
    [PL_OPT_SMOKE]={"/pack/smoke/on","/pack/smoke/off","SMOKE OFF","SMOKE ON"},
    [PL_OPT_VIBRATION]={"/pack/vibration/on","/pack/vibration/off","VIBRATION OFF","VIBRATION ON"},
    [PL_OPT_DIRECTION]={"/pack/cyclotron/clockwise","/pack/cyclotron/counterclockwise","COUNTERCLOCKWISE","CLOCKWISE"},
    [PL_OPT_1984]={"/pack/theme/1984",NULL,"1984 / ORIGINAL",NULL,"1984"},
    [PL_OPT_1989]={"/pack/theme/1989",NULL,"1989 / GHOSTBUSTERS II",NULL,"1989"},
    [PL_OPT_2021]={"/pack/theme/2021",NULL,"2021 / AFTERLIFE",NULL,"2021"},
    [PL_OPT_2024]={"/pack/theme/2024",NULL,"2024 / FROZEN EMPIRE",NULL,"2024"},
    [PL_OPT_PROTON]={"/pack/stream/proton",NULL,"PROTON STREAM",NULL,"Proton Stream"},
    [PL_OPT_STASIS]={"/pack/stream/stasis",NULL,"STASIS STREAM",NULL,"Stasis Stream"},
    [PL_OPT_SLIME]={"/pack/stream/slime",NULL,"SLIME TETHER",NULL,"Slime Tether"},
    [PL_OPT_MESON]={"/pack/stream/meson",NULL,"MESON COLLIDER",NULL,"Meson Collider"},
    [PL_OPT_SPECTRAL]={"/pack/stream/spectral",NULL,"SPECTRAL STREAM",NULL,"Spectral Stream"},
    [PL_OPT_HALLOWEEN]={"/pack/stream/holiday/halloween",NULL,"HALLOWEEN",NULL,"Halloween"},
    [PL_OPT_CHRISTMAS]={"/pack/stream/holiday/christmas",NULL,"CHRISTMAS",NULL,"Christmas"},
    [PL_OPT_CUSTOM]={"/pack/stream/spectral/custom",NULL,"CUSTOM SPECTRAL",NULL,"Custom Spectral"}
};

const char *pl_option_candidate(pl_option_t o,bool second)
{
    if(o<0 || o>=PL_OPT_COUNT) return NULL;
    return second?options[o].alternate:options[o].path;
}

const char *pl_option_label(pl_option_t o,const protonlink_status_t *s)
{
    if(o<0 || o>=PL_OPT_COUNT) return "";
    const option_t *entry=&options[o];
    return entry->alternate_label && (s->option_values & (1u<<o))?entry->alternate_label:entry->label;
}

const char *pl_option_lock_reason(pl_option_t o,const protonlink_status_t *s)
{
    if(!s || !s->online) return "NO LINK";
    if(o<0 || o>=PL_OPT_COUNT) return "INVALID";
    if(!(s->advertised_options & (1u<<o))) return "NO API";
    if(o<=PL_OPT_SHUFFLE)
        return (s->known_options & (1u<<o)) ? NULL : "NO STATUS";
    /* Pack-side controls must know the hardware generation, but GPStar I
       supports shared routes too. Do not treat GPStar I as GPStar II. */
    if(!s->pack_generation_known) return "PACK UNKNOWN";
    if(o<=PL_OPT_DIRECTION) {
        if(!(s->known_options & (1u<<o))) return "NO STATUS";
        if(!s->transition_known || s->ramping || s->firing || s->lockout ||
           strcmp(s->temperature,"Normal")) return "PACK BUSY";
        return NULL;
    }
    if(!s->transition_known || s->ramping || s->firing || s->lockout ||
       strcmp(s->temperature,"Normal")) return "PACK BUSY";
    const option_t *entry=&options[o];
    if(o<=PL_OPT_2024) {
        /* GPStar I and II both have the firmware's movie-era routes. */
        if(s->pack_on || strcmp(s->wand_power,"Idle")) return "MUST BE IDLE";
        if(!strcmp(s->theme,"Unknown")) return "NO THEME";
        if(!strcmp(s->theme,entry->value)) return "ALREADY SET";
    } else {
        if(!s->pack_on) return "PACK OFF";
        if(!s->stream_change_known || !s->stream_change_reported) return "STREAM LOCK";
        if(!s->vg_mode || strcmp(s->cable,"Connected") ||
           (strcmp(s->mode,"Super Hero") && strcmp(s->mode,"Upgraded")) ||
           (strcmp(s->cyclotron,"Normal") && strcmp(s->cyclotron,"Active"))) return "MODE LOCK";
        if(!strcmp(s->stream,"Unknown")) return "NO STREAM";
        if(!strcmp(s->stream,entry->value)) return "ALREADY SET";
    }
    return NULL;
}

const char *pl_option_path(pl_option_t o,const protonlink_status_t *s)
{
    if(pl_option_lock_reason(o,s)) return NULL;
    const option_t *entry=&options[o];
    return o<=PL_OPT_DIRECTION && (s->option_values & (1u<<o)) ?
        entry->alternate : entry->path;
}

bool pl_option_confirmed(pl_option_t option, const protonlink_status_t *before,
                         const protonlink_status_t *after)
{
    if (!after->online || option < 0 || option >= PL_OPT_COUNT) return false;
    if (option <= PL_OPT_DIRECTION) {
        const uint32_t bit = 1u << option;
        return (after->known_options & bit) && ((before->option_values ^ after->option_values) & bit);
    }
    const char *value = option <= PL_OPT_2024 ? after->theme : after->stream;
    return !strcmp(value, options[option].value);
}

static bool has_put(const cJSON *paths, const char *path)
{
    const cJSON *route = cJSON_GetObjectItemCaseSensitive(paths, path);
    return cJSON_IsObject(cJSON_GetObjectItemCaseSensitive(route, "put"));
}

uint32_t pl_options_filter_device(const char *json, uint32_t advertised)
{
    cJSON *root = json && pl_json_depth_ok(json) ? cJSON_ParseWithOpts(json,NULL,true) : NULL;
    const cJSON *modes=cJSON_GetObjectItemCaseSensitive(root,"streamModes");
    if(cJSON_IsArray(modes)) {
        for(int i=PL_OPT_PROTON;i<PL_OPT_COUNT;i++) {
            const char *path=pl_option_candidate((pl_option_t)i,false);
            const char *mode=path+strlen("/pack/stream/");
            bool found=false;
            const cJSON *item=NULL;
            cJSON_ArrayForEach(item,modes) {
                const cJSON *value=cJSON_GetObjectItemCaseSensitive(item,"value");
                if(cJSON_IsString(value) && !strcmp(value->valuestring,mode)) {
                    found=true;
                    break;
                }
            }
            if(!found) advertised &= ~(1u<<i);
        }
    }
    cJSON_Delete(root);
    return advertised;
}

uint32_t pl_options_from_openapi(const char *json)
{
    cJSON *document = pl_json_depth_ok(json) ? cJSON_ParseWithOpts(json, NULL, true) : NULL;
    const cJSON *paths = cJSON_GetObjectItemCaseSensitive(document, "paths");
    uint32_t supported = 0;
    for (int i = 0; i < PL_OPT_COUNT; ++i) {
        const option_t *option = &options[i];
        if (has_put(paths, option->path) && (!option->alternate || has_put(paths, option->alternate)))
            supported |= 1u << i;
    }
    cJSON_Delete(document);
    return supported;
}
