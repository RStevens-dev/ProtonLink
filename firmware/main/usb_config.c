#include "connection.h"
#include "catalog.h"
#include "faces.h"
#include "json_input.h"
#include "nvs.h"
#include "esp_heap_caps.h"
#include "bsp/display.h"
#include "control.h"
#include "cJSON.h"
#include "esp_log.h"
#include "driver/usb_serial_jtag.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include <string.h>
#include <stdio.h>
#include <stdlib.h>

#define FRAME_MAX 1024
static void send_json(const char *json)
{
    usb_serial_jtag_write_bytes("\nPLCFG ",7,pdMS_TO_TICKS(100));
    usb_serial_jtag_write_bytes(json,strlen(json),pdMS_TO_TICKS(100));
    usb_serial_jtag_write_bytes("\n",1,pdMS_TO_TICKS(100));
}
static void reply(const char *id,const char *state,const pl_connection_t *cfg)
{
    cJSON *root=cJSON_CreateObject();
    if(!root) return;
    cJSON_AddStringToObject(root,"id",id);
    cJSON_AddStringToObject(root,"state",state);
    if(cfg) {
        cJSON_AddStringToObject(root,"ssid",cfg->ssid);
        cJSON_AddStringToObject(root,"url",cfg->status_url);
        cJSON_AddBoolToObject(root,"password_saved",cfg->password[0]!=0);
    }
    char *json=cJSON_PrintUnformatted(root);
    if(json) {
        send_json(json);
        free(json);
    }
    cJSON_Delete(root);
}
static bool copy_field(char *dst,size_t cap,const cJSON *obj)
{
    if(!cJSON_IsString(obj) || strlen(obj->valuestring)>=cap) return false;
    strcpy(dst,obj->valuestring); return true;
}
#define PORTABLE_MAX 45000
#define PORTABLE_CHUNK 384
#define PORTABLE_IDLE_MS 15000
#define PORTABLE_FORMAT "protonlink-watch-settings"

static char *portable_data;
static size_t portable_size, portable_used;
static bool portable_write;
static int portable_slot;
static TickType_t portable_seen;

static void portable_clear(void)
{
    free(portable_data);
    portable_data=NULL;
    portable_size=portable_used=0;
    portable_write=false;
}

static bool portable_uint(const cJSON *item,size_t max,size_t *out)
{
    if(!cJSON_IsNumber(item)||item->valuedouble<0||item->valuedouble>max||
       item->valuedouble!=item->valueint) return false;
    *out=(size_t)item->valueint; return true;
}

static uint32_t portable_face_flags(void)
{
    nvs_handle_t nvs;
    uint32_t flags=0;
    if(nvs_open("pl_display",NVS_READONLY,&nvs)==ESP_OK) {
        nvs_get_u32(nvs,"settings",&flags); nvs_close(nvs);
    }
    return flags;
}

static bool portable_set_face(size_t face)
{
    uint32_t flags=portable_face_flags();
    if((flags&15u)==face) return true;
    nvs_handle_t nvs;
    if(nvs_open("pl_display",NVS_READWRITE,&nvs)!=ESP_OK) return false;
    flags=(flags&~15u)|(uint32_t)face;
    bool saved=nvs_set_u32(nvs,"settings",flags)==ESP_OK && nvs_commit(nvs)==ESP_OK;
    nvs_close(nvs);
    return saved;
}

static bool portable_has_nul_escape(const char *input)
{
    for(const char *p=input;*p;p++) {
        if(*p!='\\') continue;
        p++;
        if(!*p) return false;
        if(!strncmp(p,"u0000",5)) return true;
    }
    return false;
}

static void portable_send(const char *id,const char *state,int length,const char *hex)
{
    cJSON *result=cJSON_CreateObject();
    if(!result) return;
    if(cJSON_AddStringToObject(result,"id",id) &&
       cJSON_AddStringToObject(result,"state",state) &&
       (length<0 || cJSON_AddNumberToObject(result,"size",length)) &&
       (!hex || cJSON_AddStringToObject(result,"hex",hex))) {
        char *json=cJSON_PrintUnformatted(result);
        if(json) { send_json(json); free(json); }
    }
    cJSON_Delete(result);
}

static void portable_handle(const char *id,const char *op,const cJSON *root)
{
    const char *state="invalid"; int length=-1;
    char out[PORTABLE_CHUNK*2+1];
    const char *response_hex=NULL;
    const char *digits="0123456789abcdef";
    size_t offset;
    if(!strcmp(op,"portable_abort")) { portable_clear(); state="ok"; }
    else if(!strcmp(op,"portable_read_begin")) {
        portable_clear();
        if(!bsp_display_lock(500)) goto busy;
        cJSON *snapshot=cJSON_CreateObject(), *profile=pl_catalog_portable_export();
        uint32_t face=portable_face_flags()&15u;
        if(face>=PL_FACE_COUNT) face=PL_FACE_PKE;
        bsp_display_unlock();
        if(snapshot&&profile) {
            cJSON_AddItemToObject(snapshot,"activeProfile",profile); profile=NULL;
            if(cJSON_AddStringToObject(snapshot,"format",PORTABLE_FORMAT) &&
               cJSON_AddNumberToObject(snapshot,"version",1) &&
               cJSON_AddNumberToObject(snapshot,"watchFace",face)) {
                portable_data=heap_caps_malloc(PORTABLE_MAX+1,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT);
                if(portable_data && !cJSON_PrintPreallocated(snapshot,portable_data,PORTABLE_MAX+1,false)) {
                    portable_clear(); state="too_large";
                }
            }
        }
        cJSON_Delete(snapshot); cJSON_Delete(profile);
        if(!portable_data) {if(strcmp(state,"too_large")) state="unavailable"; goto done;}
        portable_size=strlen(portable_data);
        if(portable_size>PORTABLE_MAX) {portable_clear(); state="too_large"; goto done;}
        length=(int)portable_size; state="ok";
    } else if(!strcmp(op,"portable_read")) {
        if(!portable_data||portable_write ||
           !portable_uint(cJSON_GetObjectItemCaseSensitive(root,"offset"),portable_size,&offset) ||
           offset>=portable_size) goto done;
        size_t count=portable_size-offset;
        if(count>PORTABLE_CHUNK) count=PORTABLE_CHUNK;
        for(size_t i=0;i<count;i++) {
            unsigned char b=(unsigned char)portable_data[offset+i];
            out[i*2]=digits[b>>4]; out[i*2+1]=digits[b&15];
        }
        out[count*2]=0; state="ok"; response_hex=out;
    } else if(!strcmp(op,"portable_write_begin")) {
        portable_clear();
        if(!portable_uint(cJSON_GetObjectItemCaseSensitive(root,"size"),PORTABLE_MAX,&offset)||!offset) goto done;
        if(!bsp_display_lock(500)) goto busy;
        portable_slot=pl_catalog_profile();
        bsp_display_unlock();
        portable_data=heap_caps_malloc(offset+1,MALLOC_CAP_SPIRAM|MALLOC_CAP_8BIT);
        if(!portable_data) {if(strcmp(state,"too_large")) state="unavailable"; goto done;}
        portable_size=offset; portable_write=true; state="ok";
    } else if(!strcmp(op,"portable_write")) {
        if(!portable_data||!portable_write ||
           !portable_uint(cJSON_GetObjectItemCaseSensitive(root,"offset"),portable_size,&offset) ||
           offset!=portable_used) goto done;
        const cJSON *item=cJSON_GetObjectItemCaseSensitive(root,"hex");
        if(!cJSON_IsString(item)) goto done;
        const char *hex=item->valuestring;
        size_t count=strlen(hex);
        if(!count || count%2 || count/2>PORTABLE_CHUNK || count/2>portable_size-portable_used) goto done;
        for(size_t i=0;i<count;i+=2) {
            const char *hi=strchr(digits,hex[i]), *lo=strchr(digits,hex[i+1]);
            if(!hi||!lo) goto done;
            const char b=(char)((hi-digits)*16+(lo-digits));
            if(!b) goto done;
            portable_data[offset+i/2]=b;
        }
        portable_used+=count/2; state="ok";
    } else if(!strcmp(op,"portable_write_commit")) {
        if(!portable_data||!portable_write||portable_used!=portable_size) goto done;
        portable_data[portable_used]=0;
        if(portable_has_nul_escape(portable_data)||!pl_json_depth_ok(portable_data)) {portable_clear(); goto done;}
        cJSON *file=cJSON_ParseWithOpts(portable_data,NULL,true);
        portable_clear();
        const cJSON *format=cJSON_GetObjectItemCaseSensitive(file,"format");
        const cJSON *profile=cJSON_GetObjectItemCaseSensitive(file,"activeProfile");
        size_t version,face;
        if(cJSON_IsObject(file)&&cJSON_GetArraySize(file)==4 && cJSON_IsString(format) &&
           !strcmp(format->valuestring,PORTABLE_FORMAT) &&
           portable_uint(cJSON_GetObjectItemCaseSensitive(file,"version"),1,&version)&&version==1 &&
           portable_uint(cJSON_GetObjectItemCaseSensitive(file,"watchFace"),PL_FACE_COUNT-1,&face)) {
            if(!bsp_display_lock(500)) state="busy";
            else {
                if(portable_slot!=pl_catalog_profile()) state="profile_changed";
                else if(pl_catalog_portable_valid(profile)) {
                    if(!pl_catalog_portable_apply(profile)) state="save_failed";
                    else state=portable_set_face(face)?"saved_restart_required":"catalog_saved_face_failed";
                }
                bsp_display_unlock();
            }
        }
        cJSON_Delete(file);
    } else state="unknown_operation";
    goto done;
busy:
    state="busy";
done:
    portable_seen=xTaskGetTickCount();
    portable_send(id,state,length,response_hex);
}

static void handle(const char *line)
{
    if(strncmp(line,"PLCFG ",6)) return;
    if(!pl_json_depth_ok(line+6)) return;
    cJSON *root=cJSON_ParseWithOpts(line+6,NULL,true);
    if(!root) return;
    const cJSON *id=cJSON_GetObjectItemCaseSensitive(root,"id");
    const cJSON *op=cJSON_GetObjectItemCaseSensitive(root,"op");
    if(!cJSON_IsString(id)||strlen(id->valuestring)>40||!cJSON_IsString(op)) goto done;
    if(!strncmp(op->valuestring,"portable_",9)) {portable_handle(id->valuestring,op->valuestring,root); goto done;}
    pl_connection_t cfg;
    pl_connection_load(&cfg);
    if(!strcmp(op->valuestring,"get")) reply(id->valuestring,"ok",&cfg);
    else if(!strcmp(op->valuestring,"set")) {
        const cJSON *ssid=cJSON_GetObjectItemCaseSensitive(root,"ssid");
        const cJSON *url=cJSON_GetObjectItemCaseSensitive(root,"url");
        const cJSON *password=cJSON_GetObjectItemCaseSensitive(root,"password");
        const cJSON *mode=cJSON_GetObjectItemCaseSensitive(root,"password_mode");
        char previous[33]; memcpy(previous,cfg.ssid,sizeof(previous));
        bool valid=copy_field(cfg.ssid,sizeof(cfg.ssid),ssid)&&copy_field(cfg.status_url,sizeof(cfg.status_url),url)&&cJSON_IsString(mode);
        if(valid) {
            if(!strcmp(mode->valuestring,"keep")) valid=!strcmp(previous,cfg.ssid);
            else if(!strcmp(mode->valuestring,"clear")) cfg.password[0]=0;
            else if(!strcmp(mode->valuestring,"replace")) valid=copy_field(cfg.password,sizeof(cfg.password),password)&&cfg.password[0];
            else valid=false;
        }
        if(!valid||!pl_connection_valid(&cfg)) reply(id->valuestring,"invalid",NULL);
        else {
            pl_set_unlocked(false);
            reply(id->valuestring,pl_connection_save(&cfg)?"saved_restart_required":"save_failed",NULL);
        }
    } else if(!strcmp(op->valuestring,"restart")) {
        pl_set_unlocked(false); reply(id->valuestring,"restarting",NULL);
        vTaskDelay(pdMS_TO_TICKS(500)); pl_connection_restart();
    } else reply(id->valuestring,"unknown_operation",NULL);
    memset(&cfg,0,sizeof(cfg));
done:
    cJSON_Delete(root);
}
static void config_task(void *arg)
{
    (void)arg; char line[FRAME_MAX]; size_t used=0; bool discard=false;
    for(;;) {
        if(portable_data && xTaskGetTickCount()-portable_seen>pdMS_TO_TICKS(PORTABLE_IDLE_MS)) portable_clear();
        unsigned char ch;
        if(usb_serial_jtag_read_bytes(&ch,1,pdMS_TO_TICKS(200))!=1) continue;
        if(ch=='\n') {
            if(!discard) { line[used]=0; handle(line); }
            memset(line,0,sizeof(line)); used=0; discard=false;
        } else if(ch!='\r') {
            if(used+1<sizeof(line)&&!discard) line[used++]=(char)ch; else discard=true;
        }
    }
}
void pl_usb_config_start(void)
{
    usb_serial_jtag_driver_config_t cfg={.tx_buffer_size=1024,.rx_buffer_size=1024};
    esp_err_t err=usb_serial_jtag_driver_install(&cfg);
    if(err!=ESP_OK) { ESP_LOGW("usb_config","USB configuration unavailable: %s",esp_err_to_name(err)); return; }
    if(xTaskCreate(config_task,"usb_config",6144,NULL,2,NULL)!=pdPASS) {
        usb_serial_jtag_driver_uninstall();
        ESP_LOGW("usb_config","USB configuration task allocation failed");
    }
}
