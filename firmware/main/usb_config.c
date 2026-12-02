#include "connection.h"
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
        usb_serial_jtag_write_bytes("\nPLCFG ",7,pdMS_TO_TICKS(100));
        usb_serial_jtag_write_bytes(json,strlen(json),pdMS_TO_TICKS(100));
        usb_serial_jtag_write_bytes("\n",1,pdMS_TO_TICKS(100));
        free(json);
    }
    cJSON_Delete(root);
}
static bool copy_field(char *dst,size_t cap,const cJSON *obj)
{
    if(!cJSON_IsString(obj) || strlen(obj->valuestring)>=cap) return false;
    strcpy(dst,obj->valuestring); return true;
}
static void handle(const char *line)
{
    if(strncmp(line,"PLCFG ",6)) return;
    cJSON *root=cJSON_Parse(line+6);
    if(!root) return;
    const cJSON *id=cJSON_GetObjectItemCaseSensitive(root,"id");
    const cJSON *op=cJSON_GetObjectItemCaseSensitive(root,"op");
    if(!cJSON_IsString(id)||strlen(id->valuestring)>40||!cJSON_IsString(op)) goto done;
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
    if(xTaskCreate(config_task,"usb_config",4096,NULL,2,NULL)!=pdPASS) {
        usb_serial_jtag_driver_uninstall();
        ESP_LOGW("usb_config","USB configuration task allocation failed");
    }
}
