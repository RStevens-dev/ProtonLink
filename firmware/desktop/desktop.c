#include "lvgl.h"
#include "src/drivers/sdl/lv_sdl_window.h"
#include "src/drivers/sdl/lv_sdl_mouse.h"
#include "ui.h"
#include "mock.h"
#include "live.h"
#include "control.h"
#include "connection.h"
#include "catalog.h"
#include "faces.h"
#include "options.h"
#include "gpstar_status_fixture.h"
#include <SDL.h>
#include <stdbool.h>
#include <string.h>
#include <stdio.h>
#include <stdlib.h>

/* Render headlessly in CI; SDL dummy video is not a portable renderer. */
static uint32_t smoke_buffer[410 * 32];
static unsigned smoke_flushes;
static void smoke_flush(lv_display_t *display, const lv_area_t *area, uint8_t *pixels)
{
    (void)area;
    (void)pixels;
    ++smoke_flushes;
    lv_display_flush_ready(display);
}
static lv_point_t touch_point;
static bool touch_pressed;
static void smoke_read(lv_indev_t *indev,lv_indev_data_t *data)
{
    (void)indev; data->point=touch_point; data->state=touch_pressed?LV_INDEV_STATE_PRESSED:LV_INDEV_STATE_RELEASED;
}
static void advance(unsigned ms)
{
    for(unsigned t=0;t<ms;t+=5) { lv_tick_inc(5); lv_timer_handler(); }
}
static void touch(int x,int y,bool pressed,unsigned ms)
{
    touch_point=(lv_point_t){x,y}; touch_pressed=pressed; advance(ms);
}
static lv_obj_t *find_visible_button(lv_obj_t *obj,const char *name)
{
    if(lv_obj_has_flag(obj,LV_OBJ_FLAG_HIDDEN)) return NULL;
    if(lv_obj_check_type(obj,&lv_button_class)) {
        lv_obj_t *child=lv_obj_get_child(obj,0);
        if(child && lv_obj_check_type(child,&lv_label_class) &&
           !strcmp(lv_label_get_text(child),name)) return obj;
    }
    for(uint32_t i=lv_obj_get_child_count(obj);i>0;i--) {
        lv_obj_t *found=find_visible_button(lv_obj_get_child(obj,i-1),name);
        if(found) return found;
    }
    return NULL;
}
static lv_obj_t *find_visible_label(lv_obj_t *obj,const char *text)
{
    if(lv_obj_has_flag(obj,LV_OBJ_FLAG_HIDDEN)) return NULL;
    if(lv_obj_check_type(obj,&lv_label_class) && !strcmp(lv_label_get_text(obj),text)) return obj;
    for(uint32_t i=0;i<lv_obj_get_child_count(obj);i++) {
        lv_obj_t *result=find_visible_label(lv_obj_get_child(obj,i),text);
        if(result) return result;
    }
    return NULL;
}

static bool check_pack_readout(const char *status,const char *caption)
{
    lv_obj_t *screen=lv_screen_active();
    lv_obj_t *primary=find_visible_label(screen,status);
    lv_obj_t *secondary=find_visible_label(screen,caption);
    if(!primary || !secondary) {
        fprintf(stderr,"Pack readout text missing: %s / %s\n",status,caption);
        return false;
    }
    lv_obj_update_layout(screen);
    /* Approved Pack CRT interior on the 410 x 502 stock artwork. */
    const lv_area_t readout={141,83,368,174};
    lv_area_t bounds[2];
    lv_obj_t *labels[]={primary,secondary};
    for(int i=0;i<2;i++) {
        lv_obj_t *label=labels[i];
        lv_obj_get_coords(label,&bounds[i]);
        lv_point_t size;
        lv_text_get_size(&size,lv_label_get_text(label),lv_obj_get_style_text_font(label,0),
                         lv_obj_get_style_text_letter_space(label,0),
                         lv_obj_get_style_text_line_space(label,0),LV_COORD_MAX,LV_TEXT_FLAG_NONE);
        if(bounds[i].x1<readout.x1 || bounds[i].x2>readout.x2 ||
           bounds[i].y1<readout.y1 || bounds[i].y2>readout.y2 ||
           size.x>lv_obj_get_width(label) || size.y>lv_obj_get_height(label)) {
            fprintf(stderr,"Pack readout text does not fit: %s\n",lv_label_get_text(label));
            return false;
        }
    }
    if(bounds[0].y2>=bounds[1].y1) {
        fprintf(stderr,"Pack status overlaps its caption\n");
        return false;
    }
    return true;
}

static bool press_button(const char *name, unsigned duration)
{
    lv_obj_t *button=find_visible_button(lv_screen_active(),name);
    if(!button) {
        fprintf(stderr,"Missing visible button: %s\n",name);
        return false;
    }
    lv_area_t area;
    lv_obj_get_coords(button,&area);
    int x=(area.x1+area.x2)/2, y=(area.y1+area.y2)/2;
    touch(x,y,true,duration);
    touch(x,y,false,350);
    return true;
}

static lv_obj_t *find_visible_slider(lv_obj_t *obj)
{
    if(lv_obj_has_flag(obj,LV_OBJ_FLAG_HIDDEN)) return NULL;
    if(lv_obj_check_type(obj,&lv_slider_class)) return obj;
    for(uint32_t i=0;i<lv_obj_get_child_count(obj);i++) {
        lv_obj_t *found=find_visible_slider(lv_obj_get_child(obj,i));
        if(found) return found;
    }
    return NULL;
}

static bool check_volume_drag(void)
{
    lv_obj_t *slider=find_visible_slider(lv_screen_active());
    protonlink_status_t s;
    if(!slider || !protonlink_snapshot(&s)) return false;
    int original=s.master;
    lv_area_t area;
    lv_obj_get_coords(slider,&area);
    int y=(area.y1+area.y2)/2, width=lv_area_get_width(&area);
    touch(area.x1+width*original/100,y,true,80);
    touch(area.x1+width*72/100,y,true,90);
    touch(area.x1+width*72/100,y,false,250);
    int target=lv_slider_get_value(slider);
    if(target<=original || target%5 || !protonlink_snapshot(&s) || s.master!=original) { fprintf(stderr,"Volume before settling: %d -> %d, reported %d\n",original,target,s.master); return false; }
    advance(1000);
    if(!pl_busy() || !protonlink_snapshot(&s) || s.master<=original || s.master>=target ||
       lv_slider_get_value(slider)!=target) { fprintf(stderr,"Volume while settling: busy=%d reported=%d displayed=%d target=%d\n",pl_busy(),s.master,(int)lv_slider_get_value(slider),target); return false; }
    advance(4000);
    return !pl_busy() && protonlink_snapshot(&s) && s.master==target && lv_slider_get_value(slider)==target;
}

static bool check_pack_temperature_display(void)
{
    lv_obj_t *root=lv_screen_active();
    mock_pack_temperature(false,true); // Pending identity, even if a reading is available.
    advance(400);
    if(find_visible_label(root,"PACK TEMP")) return false;
    mock_pack_temperature(true,false);
    advance(400);
    if(find_visible_label(root,"PACK TEMP")) return false;

    lv_obj_t *battery=find_visible_label(root,"PACK BATTERY");
    if(!battery) return false;
    lv_area_t before,after;
    lv_obj_get_coords(battery,&before);
    mock_pack_temperature(true,true);
    advance(400);
    if(!find_visible_label(root,"PACK TEMP") || !find_visible_label(root,"0.0 C")) return false;
    lv_obj_get_coords(battery,&after);
    if(before.x1!=after.x1 || before.x2!=after.x2 || before.y1!=after.y1 || before.y2!=after.y2 ||
       !press_button("NEXT SENSOR PAGE",100)) return false;
    if(!find_visible_label(root,"PACK TEMP C") || !find_visible_label(root,"32.0 F")) return false;
    mock_pack_temperature(true,false);
    advance(400);
    if(find_visible_label(root,"PACK TEMP C") || find_visible_label(root,"PACK TEMP F") ||
       !find_visible_label(root,"VENT STATE")) return false;
    mock_pack_temperature(true,true);
    return press_button("PREVIOUS SENSOR PAGE",100);
}

static bool check_consolidated_navigation(void)
{
    protonlink_status_t s;
    if(!press_button("AUDIO",100) || !press_button("QUIET",100)) return false;
    advance(11000);
    if(!protonlink_snapshot(&s) || s.master!=20 || s.effects!=25 || s.music!=15 ||
       !press_button("50% AUDIO REDUCTION",100)) return false;
    advance(4200);
    if(!press_button("RESTORE PREVIOUS AUDIO",100)) return false;
    advance(4200);
    if(!protonlink_snapshot(&s) || s.master!=20 || s.effects!=25 || s.music!=15) return false;
    if(!press_button("BACK TO MIXER",100) || !find_visible_slider(lv_screen_active()) ||
       !press_button("MORE",100) || find_visible_button(lv_screen_active(),"CONNECTION") ||
       !press_button("POWER",100) ||
       !find_visible_label(lv_screen_active(),"3 / 3") ||
       !press_button("PREVIOUS SENSOR PAGE",100) || !find_visible_label(lv_screen_active(),"2 / 3") ||
       !press_button("PREVIOUS SENSOR PAGE",100) || !find_visible_label(lv_screen_active(),"1 / 3") ||
       !check_pack_temperature_display() || !press_button("NEXT SENSOR PAGE",100) || !find_visible_label(lv_screen_active(),"2 / 3") ||
       !press_button("NEXT SENSOR PAGE",100) || !find_visible_label(lv_screen_active(),"3 / 3") ||
       !press_button("MORE",100) || !press_button("SETUP",100) || !press_button("BACK",100) ||
       !press_button("PACK",100) || find_visible_button(lv_screen_active(),"PACK SETTINGS") ||
       !press_button("MUSIC",100) || !press_button("REPEAT ALL",100) ||
       !find_visible_button(lv_screen_active(),"REPEAT ONE") ||
       !press_button("MUTE",100) || !find_visible_button(lv_screen_active(),"UNMUTE") ||
       !press_button("SHUFFLE OFF",100) || !find_visible_button(lv_screen_active(),"SHUFFLE ON") ||
       !press_button("PLAY / PAUSE",100) || !protonlink_snapshot(&s) || !s.playing ||
       !press_button("STOP",100) || !protonlink_snapshot(&s) || s.playing) return false;
    return true;
}

static bool check_track_formats(void)
{
    char fallback[24];
    pl_catalog_load();
    pl_catalog_switch_profile();
    if(!pl_catalog_import("999 Firehouse\r\n501 Proton",500,505,true) ||
       strcmp(pl_catalog_title(500,500,fallback),"Firehouse") ||
       !pl_catalog_import("id,title\r\n502,\"Night, shift\"",500,505,false) ||
       strcmp(pl_catalog_title(502,500,fallback),"Night, shift") ||
       !pl_catalog_import("{\"tracks\":[{\"id\":503,\"title\":\"Ecto Patrol\"}]}",500,505,false) ||
       !pl_catalog_match(503,500,"ecto pa") ||
       !pl_catalog_import("#EXTM3U\n#EXTINF:120,March\n/music/001.ogg",500,505,false) ||
       strcmp(pl_catalog_title(500,500,fallback),"March") ||
       pl_catalog_import("500,Duplicate\n500,Again",500,505,false) ||
       pl_catalog_import("[{\"id\":506,\"title\":\"Invalid\"}]",500,505,false) ||
       strcmp(pl_catalog_title(500,500,fallback),"March") ||
       !pl_catalog_save_playlist(0,"Night Patrol","503,500,503,502",500,505) ||
       pl_catalog_playlist_track(0,0)!=503 || pl_catalog_playlist_track(0,1)!=500 ||
       pl_catalog_playlist_track(0,2)!=502 || pl_catalog_playlist_track(0,3)!=0) return false;
    for(int i=1;i<PL_PROFILE_COUNT;i++) pl_catalog_switch_profile();
    if(strcmp(pl_catalog_title(500,500,fallback),"Track 1") || *pl_catalog_playlist_name(0)) return false;
    pl_catalog_switch_profile();
    pl_catalog_load();
    if(strcmp(pl_catalog_title(500,500,fallback),"March") ||
       strcmp(pl_catalog_title(501,500,fallback),"Proton") ||
       strcmp(pl_catalog_playlist_name(0),"Night Patrol")) return false;
    for(int i=1;i<PL_PROFILE_COUNT;i++) pl_catalog_switch_profile();
    return !strcmp(pl_catalog_title(500,500,fallback),"Track 1");
}

static bool check_optional_telemetry(void)
{
    protonlink_status_t s;
    const char *status="{\"pack\":\"Idle\",\"firing\":\"Idle\",\"volMaster\":20,\"volEffects\":25,\"volMusic\":15,"
                       "\"power\":\"4\",\"musicLooping\":false,\"musicShuffled\":true,\"vgMode\":true,"
                       "\"canChangeStream\":true,\"battVoltage\":\"5.21\",\"packTempC\":\"0\",\"theme\":\"1984\"}";
    if(!protonlink_decode(status,&s) || s.power_level!=4 || !s.vg_mode || !s.stream_change_reported ||
       !s.battery_voltage_known || s.battery_voltage!=5.21 ||
       !s.pack_temp_c_known || s.pack_temp_c!=0 || s.pack_temp_f_known) return false;
    return s.known_options==((1u<<PL_OPT_REPEAT)|(1u<<PL_OPT_SHUFFLE)) &&
           s.option_values==(1u<<PL_OPT_SHUFFLE) && !s.advertised_options;
}

static bool check_connection_settings(void)
{
    pl_connection_t settings = {
        .ssid = "Bench",
        .password = "test-password",
        .status_url = "http://192.168.1.2:8080/status",
    };
    if (!pl_connection_save(&settings)) return false;
    pl_connection_t restored;
    pl_connection_load(&restored);
    if (memcmp(&settings, &restored, sizeof(settings))) return false;
    strcpy(settings.status_url, "http://user@192.168.1.2/status");
    if (pl_connection_save(&settings)) return false;
    pl_connection_load(&restored);
    return !strcmp(restored.status_url, "http://192.168.1.2:8080/status");
}

static bool check_openapi_discovery(void)
{
    static char document[30000];
    const char *prefix = "{\"info\":{\"description\":\"";
    const char *suffix = "\"},\"paths\":{\"/volume/mute\":{\"put\":{}},"
                         "\"/volume/unmute\":{\"put\":{}},"
                         "\"/pack/stream/stasis\":{\"put\":{}},"
                         "\"/music/loop/one\":{\"put\":{}}}}";
    size_t padding = sizeof(document) - strlen(prefix) - strlen(suffix) - 1;
    strcpy(document, prefix);
    memset(document + strlen(prefix), 'x', padding);
    strcpy(document + strlen(prefix) + padding, suffix);
    const uint32_t flags=pl_options_from_openapi(document);
    if(flags!=((1u<<PL_OPT_MUTE)|(1u<<PL_OPT_STASIS))) return false;
    const char *allowed="{\"streamModes\":[{\"value\":\"stasis\"}]}";
    const char *disabled="{\"streamModes\":[{\"value\":\"proton\"}]}";
    if(pl_options_filter_device(allowed,flags)!=flags) return false;
    if(pl_options_filter_device(disabled,flags)!=(1u<<PL_OPT_MUTE)) return false;
    if(pl_options_filter_device("{}",flags)!=flags) return false;
    return true;
}

static bool check_gpstar_status(void)
{
    protonlink_status_t status;
    if (!protonlink_decode(gpstar_status_fixture, &status) ||
        strcmp(status.theme, "2021") || strcmp(status.stream, "Stasis Stream") ||
        status.master != 65 || !status.stream_change_reported) return false;

    if(!status.battery_voltage_known || status.battery_voltage<5 ||
       !status.pack_temp_c_known || status.pack_temp_c!=31 ||
       !status.pack_temp_f_known || !status.wand_amps_known ||
       !status.stream_change_known || !status.crossed_streams_known ||
       status.crossed_streams || !status.lockout_known || status.lockout)
        return false;
    status.advertised_options = (1u << PL_OPT_STASIS) | (1u << PL_OPT_PROTON) |
                                (1u << PL_OPT_2021) | (1u << PL_OPT_2024);
    if (pl_option_path(PL_OPT_PROTON,&status)) return false; /* Fixture lacks an identified pack generation. */
    status.pack_generation_known=true;
    if (pl_option_path(PL_OPT_STASIS, &status) || !pl_option_path(PL_OPT_PROTON, &status)) return false;
    status.pack_on=false;
    if (strcmp(pl_option_lock_reason(PL_OPT_PROTON,&status),"PACK OFF")) return false;
    status.modern_pack = true;
    status.pack_generation_known = true;
    strcpy(status.wand_power, "Idle");
    if(pl_option_path(PL_OPT_2021,&status) || !pl_option_path(PL_OPT_2024,&status)) return false;
    /* GPStar I has shared era routes; do not mislabel them II-only. */
    status.modern_pack = false;
    if(!pl_option_path(PL_OPT_2024,&status)) return false;
    /* Unknown hardware must fail closed, even if Attenuator API advertises it. */
    status.pack_generation_known = false;
    if(pl_option_path(PL_OPT_2024,&status) ||
       strcmp(pl_option_lock_reason(PL_OPT_2024,&status),"PACK UNKNOWN")) return false;
    status.pack_generation_known = true;
    status.advertised_options &= ~(1u << PL_OPT_2024);
    if(pl_option_path(PL_OPT_2024,&status) ||
       strcmp(pl_option_lock_reason(PL_OPT_2024,&status),"NO API")) return false;
    status.advertised_options |= 1u << PL_OPT_2024;
    status.pack_on = true;
    if(pl_option_path(PL_OPT_2024,&status) ||
       strcmp(pl_option_lock_reason(PL_OPT_2024,&status),"MUST BE IDLE")) return false;
    status.pack_on = false;
    status.advertised_options |= 1u << PL_OPT_SMOKE;
    status.known_options |= 1u << PL_OPT_SMOKE;
    if(!pl_option_path(PL_OPT_SMOKE,&status)) return false;
    status.ramping = true;
    return !pl_option_path(PL_OPT_SMOKE,&status) &&
           !strcmp(pl_option_lock_reason(PL_OPT_SMOKE,&status),"PACK BUSY");
}

static bool check_option_guards(void)
{
    protonlink_status_t s;
    if(!protonlink_snapshot(&s) || !pl_option_path(PL_OPT_REPEAT,&s)) return false;
    s.advertised_options&=~(1u<<PL_OPT_REPEAT);
    if(pl_option_path(PL_OPT_REPEAT,&s)) return false;
    s.known_options&=~(1u<<PL_OPT_SHUFFLE);
    if(pl_option_path(PL_OPT_SHUFFLE,&s) || !pl_option_path(PL_OPT_1989,&s)) return false;
    s.pack_on=true;
    if(pl_option_path(PL_OPT_1989,&s) || !pl_option_path(PL_OPT_STASIS,&s)) return false;
    s.firing=true;
    return !pl_option_path(PL_OPT_STASIS,&s) && !pl_option_path(PL_OPT_SMOKE,&s);
}

static bool check_catalog_ui(void)
{
    if(!press_button("TRACK LIST",100) || !press_button("STAR CURRENT",100) ||
       !press_button("  02    Track 2    501",100) || !press_button("TRACK LIST",100) ||
       !press_button("TRACK TOOLS",100) || !press_button("SYNC DEVICE TITLES",100) || !press_button("BACK",100) ||
       !press_button("SEARCH",100) || !protonlink_ui_paste_text("Firehouse") ||
       !press_button("APPLY",100) ||
       !find_visible_button(lv_screen_active(),"> 02    Firehouse Theme    501") ||
       find_visible_button(lv_screen_active(),"  01    Proton March    500  *")) return false;
    if(!press_button("TRACK TOOLS",100) || !press_button("IMPORT TITLES",100) ||
       !protonlink_ui_paste_text("501,Night Watch") || !press_button("APPLY",100) ||
       !press_button("BACK",100) || !press_button("SEARCH",100)) return false;
    /* Search opens with its previous query. Return through Music to reset it. */
    if(!press_button("BACK",100) || !press_button("RETURN TO MUSIC",100) ||
       !press_button("TRACK LIST",100) ||
       !find_visible_button(lv_screen_active(),"> 02    Night Watch    501")) return false;
    if(!press_button("TRACK TOOLS",100) ||
       !press_button("1   Empty",100) || !protonlink_ui_paste_text("Night Patrol")) return false;
    touch(150,140,true,100); touch(150,140,false,100);
    if(!protonlink_ui_paste_text("501,500") || !press_button("APPLY",100) ||
       !press_button("1   Night Patrol",100) ||
       !find_visible_button(lv_screen_active(),"PLAYLIST")) return false;
    return press_button("RETURN TO MUSIC",100) && press_button("MORE",100) &&
           press_button("SETUP",100) && press_button("DISPLAY SETTINGS",100) &&
           press_button("FACE: Field Lock Artwork",100) &&
           find_visible_button(lv_screen_active(),"FACE: PKE Monitor");
}

static bool render_faces(void)
{
    lv_obj_t *face=pl_face_create(lv_screen_active(),56,386);
    protonlink_status_t s={.online=true,.pack_on=true,.playing=true,.power_level=3,.track=501};
    for(int i=0;i<PL_FACE_COUNT;i++) {
        unsigned before=smoke_flushes;
        pl_face_update(face,i,&s,"12:34","Thu Nov 26",false);
        advance(60);
        if(smoke_flushes==before) {
            lv_obj_delete(face);
            return false;
        }
    }
    lv_obj_delete(face);
    return true;
}

static int run_smoke(void)
{
    lv_init();
    lv_display_t *display = lv_display_create(410, 502);
    if (!display) return 1;
    lv_display_set_buffers(display, smoke_buffer, NULL, sizeof(smoke_buffer), LV_DISPLAY_RENDER_MODE_PARTIAL);
    lv_display_set_flush_cb(display, smoke_flush);
    const struct { const char *name; bool (*run)(void); } checks[]={
        {"track formats",check_track_formats},{"optional telemetry",check_optional_telemetry},
        {"connection settings",check_connection_settings},{"OpenAPI discovery",check_openapi_discovery},
        {"GPStar status",check_gpstar_status},{"option guards",check_option_guards}
    };
    for(size_t i=0;i<sizeof checks/sizeof checks[0];i++) {
        if(!checks[i].run()) {
            fprintf(stderr,"Smoke check failed: %s\n",checks[i].name);
            return 1;
        }
    }
    protonlink_ui_create();
    if(lv_obj_get_child_count(lv_screen_active())!=15) {
        fprintf(stderr,"Expected 15 native root screens plus the connection editor overlay\n"); return 1;
    }
    lv_indev_t *pointer=lv_indev_create();
    lv_indev_set_type(pointer,LV_INDEV_TYPE_POINTER);
    lv_indev_set_read_cb(pointer,smoke_read);
    lv_indev_set_display(pointer,display);
    advance(100);
    if(pl_is_unlocked() || find_visible_button(lv_screen_active(),"CONNECTION")) return 1;
    mock_scenario(0); advance(300);
    if (!press_button("CONNECTION",100) || !find_visible_button(lv_screen_active(),"SAVE & RESTART") ||
        !press_button("BACK",100) || pl_is_unlocked()) {
        fprintf(stderr,"Connection setup did not return to Field Lock\n");
        return 1;
    }
    mock_scenario(1); advance(300);
    if(find_visible_button(lv_screen_active(),"CONNECTION")) return 1;
    if(find_visible_label(lv_screen_active(),"HOLD TO UNLOCK")) {
        fprintf(stderr,"Field Lock artwork has a duplicate unlock prompt\n");
        return 1;
    }
    touch(205,250,true,300); touch(205,250,false,2000);
    if(pl_is_unlocked()) { fprintf(stderr,"Short Field Lock hold unlocked controls\n"); return 1; }
    touch(205,250,true,100); touch(155,250,true,2200); touch(155,250,false,100);
    if(pl_is_unlocked()) { fprintf(stderr,"Movement did not cancel Field Lock hold\n"); return 1; }
    touch(205,250,true,2200);
    if(!pl_is_unlocked()) { fprintf(stderr,"Field Lock hold did not unlock controls\n"); return 1; }
    touch(205,250,false,100);
    /* V2 opens Music by default, then navigate to Pack. */
    if(!find_visible_button(lv_screen_active(),"PLAY / PAUSE") || !press_button("PACK",100)) return 1;
    if(!check_pack_readout("PACK STANDBY\nPOWER LEVEL 3","START ONLY / PACK OFF") ||
       !pl_request_volume(1,60)) return 1;
    advance(300);
    if(!check_pack_readout("PACK STANDBY\nPOWER LEVEL 3","COMMAND IN PROGRESS")) return 1;
    advance(2200);
    const char *names[]={"START","VENT","STOP"};
    protonlink_status_t sample;
    if(!press_button("START",250) || !protonlink_snapshot(&sample) || sample.pack_on) {
        fprintf(stderr,"A short START press changed pack state\n");
        return 1;
    }
    for(int i=0;i<3;i++) {
        if(!press_button(names[i],1200)) return 1;
        if(!protonlink_snapshot(&sample)) return 1;
        if((i==0 && !sample.pack_on) ||
           (i==1 && strcmp(sample.temperature,"Venting")) ||
           (i==2 && sample.pack_on)) {
            fprintf(stderr,"Pack hold command %d failed\n",i); return 1;
        }
        if(i==1) {
            advance(4500);
            if(!protonlink_snapshot(&sample) || strcmp(sample.temperature,"Normal")) {
                fprintf(stderr,"Vent did not recover\n"); return 1;
            }
        }
    }
    puts("Pack START / VENT / STOP pointer regression passed");
    if(!press_button("MORE",100) || !press_button("STREAM",100)) return 1;
    lv_obj_t *stasis=find_visible_button(lv_screen_active(),"Stasis Stream");
    if(!stasis || !lv_obj_has_state(stasis,LV_STATE_DISABLED)) return 1;
    if(!press_button("PACK",100) || !press_button("START",1200) ||
       !press_button("MORE",100) || !press_button("STREAM",100) ||
       !press_button("Stasis Stream",250) || !protonlink_snapshot(&sample) || !strcmp(sample.stream,"Stasis Stream") ||
       !press_button("Stasis Stream",1200) || !protonlink_snapshot(&sample) || strcmp(sample.stream,"Stasis Stream")) {
        fprintf(stderr,"Approved Stream hold or pack-on check failed\n"); return 1;
    }
    if(!press_button("PACK",100) || !press_button("STOP",1200) || !press_button("AUDIO",100)) return 1;
    lv_obj_t *plus=find_visible_button(lv_screen_active(),"+");
    lv_obj_t *minus=find_visible_button(lv_screen_active(),"−");
    if(!plus || !minus || lv_obj_has_state(minus,LV_STATE_DISABLED)) return 1;
    lv_area_t key;
    lv_obj_get_coords(plus,&key);
    const int x=(key.x1+key.x2)/2, y=(key.y1+key.y2)/2;
    touch(x,y,true,100);
    touch(x,y,false,0);
    /* Observe the lock on the first refresh after release, before the mock
     * can complete the adjustment on a subsequent refresh. */
    for(unsigned elapsed=0;elapsed<300 && !lv_obj_has_state(minus,LV_STATE_DISABLED);elapsed+=5)
        advance(5);
    if(!lv_obj_has_state(minus,LV_STATE_DISABLED)) return 1;
    advance(2200);
    if(lv_obj_has_state(minus,LV_STATE_DISABLED)) return 1;
    puts("Approved Stream power/hold checks and shared Audio lock passed");
    if(!check_volume_drag()) { fprintf(stderr,"Drag-to-target volume regression failed\n"); return 1; }
    puts("Drag-to-target volume stepped through telemetry to the selected level");
    if(!check_consolidated_navigation()) { fprintf(stderr,"Consolidated screen regression failed\n"); return 1; }
    if(!check_catalog_ui() || !render_faces()) {
        fprintf(stderr,"Catalog navigation or face rendering regression failed\n");
        return 1;
    }
    puts("Track import, search, sync, capability guards, and face rendering passed");
    mock_scenario(0); advance(300);
    if(pl_is_unlocked()) { fprintf(stderr,"Link loss did not lock controls\n"); return 1; }
    /* The selected PKE Monitor is a locked face, with the shared hold prompt. */
    if(!press_button("LOCK",100) || !find_visible_label(lv_screen_active(),"HOLD TO UNLOCK")) {
        fprintf(stderr,"PKE Monitor did not open as a Field Lock face\n"); return 1;
    }
    touch(205,250,true,2200); touch(205,250,false,100);
    if(pl_is_unlocked() || !find_visible_button(lv_screen_active(),"PLAY / PAUSE") || !press_button("PACK",100)) {
        fprintf(stderr,"Offline navigation or equipment disarm failed\n"); return 1;
    }
    lv_obj_t *offline_start=find_visible_button(lv_screen_active(),"START");
    if(!offline_start || !lv_obj_has_state(offline_start,LV_STATE_DISABLED) ||
       !check_pack_readout("OFFLINE","WAIT FOR LIVE STATUS")) return 1;
    puts("Pack readout fits online, busy, and offline captions");
    if(!press_button("MORE",100) || !press_button("CONNECTION",100) ||
       !find_visible_button(lv_screen_active(),"SAVE & RESTART") || !press_button("BACK",100) ||
       !find_visible_button(lv_screen_active(),"FIELD LOCK")) return 1;
    mock_scenario(2); advance(300);
    if(find_visible_button(lv_screen_active(),"CONNECTION")) return 1;
    if(pl_is_unlocked()) { fprintf(stderr,"Unexpected rearm after reconnect\n"); return 1; }
    mock_scenario(3); advance(300);
    if (!smoke_flushes) {
        fprintf(stderr, "Smoke test did not render any frames\n");
        return 1;
    }
#ifdef PROTONLINK_BOUNDED_MEMORY
    lv_mem_monitor_t mem;
    lv_mem_monitor(&mem);
    printf("LVGL pool: %zu total, %zu free, %zu largest free, %zu peak used bytes\n",
           mem.total_size, mem.free_size, mem.free_biggest_size, mem.max_used);
#endif
    puts("Desktop UI smoke test passed");
    return 0;
}

/* Requires firmware/tests/fixtures/native-button-profile.json exported into generated/.
   This headless test only drives the local simulator, never the live bridge. */
static int run_profile_smoke(void)
{
    lv_init();
    lv_display_t *display=lv_display_create(410,502);
    if(!display) return 1;
    lv_display_set_buffers(display,smoke_buffer,NULL,sizeof(smoke_buffer),LV_DISPLAY_RENDER_MODE_PARTIAL);
    lv_display_set_flush_cb(display,smoke_flush);
    protonlink_ui_create();
    lv_indev_t *pointer=lv_indev_create();
    lv_indev_set_type(pointer,LV_INDEV_TYPE_POINTER);
    lv_indev_set_read_cb(pointer,smoke_read);
    lv_indev_set_display(pointer,display);
    advance(100);
    if(pl_is_unlocked()) return 1;
    touch(205,250,true,2200); touch(205,250,false,100);
    protonlink_status_t s={0};
    if(!pl_is_unlocked() || !press_button("PACK",100)) return 1;
    lv_obj_t *pack_caption=find_visible_label(lv_screen_active(),"TOGGLE MUTE");
    lv_obj_t *pack_button=find_visible_button(lv_screen_active(),"START");
    lv_area_t plate,text;
    if(!pack_caption || !pack_button) return 1;
    lv_obj_get_coords(pack_caption,&text);
    lv_obj_get_coords(pack_button,&plate);
    if(abs((text.y1+text.y2)-(plate.y1+plate.y2))>4 || !press_button("MUSIC",100)) {
        fprintf(stderr,"Native Pack reassignment caption is not centered on stock art\n"); return 1;
    }
    lv_obj_t *sounds=find_visible_label(lv_screen_active(),"1989 SOUNDS");
    lv_obj_t *other_sounds=find_visible_label(lv_screen_active(),"2024 SOUNDS");
    if(!sounds || !other_sounds || !pl_is_unlocked()) return 1;
    lv_area_t sound_key;
    lv_obj_get_coords(lv_obj_get_parent(sounds),&sound_key);
    touch((sound_key.x1+sound_key.x2)/2,(sound_key.y1+sound_key.y2)/2,true,100);
    touch((sound_key.x1+sound_key.x2)/2,(sound_key.y1+sound_key.y2)/2,false,350);
    if(!protonlink_snapshot(&s) || strcmp(s.theme,"1989") || s.playing ||
       !lv_obj_has_state(lv_obj_get_parent(sounds),LV_STATE_DISABLED)) {
        fprintf(stderr,"Reassigned sound era did not change the mock pack or preserve transport\n"); return 1;
    }
    if(!pl_is_unlocked() || !find_visible_label(lv_screen_active(),"START PACK") ||
       !find_visible_label(lv_screen_active(),"NEXT TRACK") ||
       !press_button("STOP",100) || !protonlink_snapshot(&s) || s.track!=501 ||
       !press_button("NEXT",100) || !protonlink_snapshot(&s) || s.pack_on ||
       !press_button("NEXT",1250) || !protonlink_snapshot(&s) || !s.pack_on) {
        fprintf(stderr,"Custom Music slot tap/hold failed\n"); return 1;
    }
    if(!lv_obj_has_state(lv_obj_get_parent(other_sounds),LV_STATE_DISABLED)) {
        fprintf(stderr,"Powered pack did not disable its sound era action\n"); return 1;
    }
    const int music_before=s.music;
    if(!press_button("PREVIOUS",100) || !protonlink_snapshot(&s) || s.music!=music_before-5 || s.track!=501) {
        fprintf(stderr,"Reassigned volume step used the wrong channel or original track action\n"); return 1;
    }
    const int effects_before=s.effects;
    const uint32_t music_options=s.option_values;
    lv_obj_t *effects_label=find_visible_label(lv_screen_active(),"EFFECTS DOWN");
    lv_area_t key_rect;
    if(!effects_label) return 1;
    lv_obj_get_coords(lv_obj_get_parent(effects_label),&key_rect);
    touch((key_rect.x1+key_rect.x2)/2,(key_rect.y1+key_rect.y2)/2,true,100);
    touch((key_rect.x1+key_rect.x2)/2,(key_rect.y1+key_rect.y2)/2,false,350);
    if(!protonlink_snapshot(&s) || s.effects!=effects_before-5 || s.option_values!=music_options) {
        fprintf(stderr,"Reassigned Music option dispatched its original setting or wrong channel\n"); return 1;
    }
    if(!press_button("MORE",100) || !press_button("STREAM",100) ||
       !find_visible_label(lv_screen_active(),"STOP PACK") ||
       !press_button("Slime Tether",100) || !protonlink_snapshot(&s) || !s.pack_on ||
       !press_button("Slime Tether",1250) || !protonlink_snapshot(&s) ||
       s.pack_on || strcmp(s.stream,"Proton Stream")) {
        fprintf(stderr,"Custom Stream slot hold or default-action isolation failed\n"); return 1;
    }
    if(!press_button("AUDIO",100)) return 1;
    lv_obj_t *label=find_visible_label(lv_screen_active(),"NEXT\nTRACK");
    if(!label) return 1;
    lv_obj_t *button=lv_obj_get_parent(label);
    lv_area_t area;
    lv_obj_get_coords(button,&area);
    const int x=(area.x1+area.x2)/2,y=(area.y1+area.y2)/2;
    const int master=s.master;
    touch(x,y,true,100); touch(x,y,false,350);
    if(!protonlink_snapshot(&s) || s.track!=502 || s.master!=master) {
        fprintf(stderr,"Custom Audio slot changed the default volume instead of the track\n"); return 1;
    }
    lv_obj_t *shuffle=find_visible_label(lv_screen_active(),"SHUF");
    if(!shuffle) return 1;
    const uint32_t options=s.option_values;
    lv_obj_get_coords(lv_obj_get_parent(shuffle),&area);
    touch((area.x1+area.x2)/2,(area.y1+area.y2)/2,true,100);
    touch((area.x1+area.x2)/2,(area.y1+area.y2)/2,false,350);
    if(!protonlink_snapshot(&s) || ((s.option_values^options)&(1u<<PL_OPT_SHUFFLE))==0 ||
       s.master!=master) {
        fprintf(stderr,"Audited shuffle toggle failed or changed volume\n"); return 1;
    }
    mock_scenario(0); advance(500);
    if(pl_is_unlocked() || !lv_obj_has_state(button,LV_STATE_DISABLED)) {
        fprintf(stderr,"Custom Audio slot remained armed offline\n"); return 1;
    }
    puts("Native profile pointer smoke passed: Music, Stream, Audio, and offline disarm");
    return 0;
}

static bool running=true;
static SDL_atomic_t paste_requested;
static int watch_events(void *data,SDL_Event *event){
    (void)data;
    if(event->type==SDL_QUIT || (event->type==SDL_WINDOWEVENT && event->window.event==SDL_WINDOWEVENT_CLOSE))running=false;
    if(event->type==SDL_KEYDOWN && !event->key.repeat){
        switch(event->key.keysym.sym){
            case SDLK_0:mock_scenario(0);break;
            case SDLK_1:mock_scenario(1);break;
            case SDLK_2:mock_scenario(2);break;
            case SDLK_3:mock_scenario(3);break;
            case SDLK_ESCAPE:running=false;break;
            case SDLK_v:
                if(event->key.keysym.mod & (KMOD_GUI|KMOD_CTRL)) SDL_AtomicSet(&paste_requested,1);
                break;
        }
    }return 1;
}
int main(int argc,char **argv){
    if (argc > 1 && !strcmp(argv[1], "--smoke")) return run_smoke();
    if (argc > 1 && !strcmp(argv[1], "--smoke-profile")) return run_profile_smoke();
    bool live=false, enable_commands=false;
    int port=8080;
    for(int i=1;i<argc;i++) {
        if(!strcmp(argv[i],"--live")) live=true;
        else if(!strcmp(argv[i],"--live-control")) {live=true;enable_commands=true;}
        else if(!strcmp(argv[i],"--bridge-port") && i+1<argc) {
            char extra;
            if(sscanf(argv[++i],"%d%c",&port,&extra)!=1 || port<1 || port>65535) {
                fprintf(stderr,"Invalid bridge port\\n");return 2;
            }
        } else {
            fprintf(stderr,"Usage: %s [--live | --live-control] [--bridge-port 8080]\\n",argv[0]);
            return 2;
        }
    }
    SDL_SetMainReady();
    if(live && !live_start(port,enable_commands)) {
        fprintf(stderr,"Could not start ProtonLink live transport\\n");return 1;
    }
    lv_init();
    lv_display_t *display=lv_sdl_window_create(410,502);
    if(!display)return 1;
    lv_sdl_window_set_title(display,live ? (enable_commands ? "ProtonLink - LIVE GPSTAR CONTROL" : "ProtonLink - LIVE READ ONLY") : "ProtonLink - SIMULATION ONLY");
    lv_indev_t *mouse=lv_sdl_mouse_create();
    if(!mouse)return 1;
    lv_indev_set_display(mouse,display);
    SDL_AddEventWatch(watch_events,NULL);
    protonlink_ui_create();
    while(running){
        lv_timer_handler();
        if(SDL_AtomicCAS(&paste_requested,1,0)) {
            char *text=SDL_GetClipboardText();
            protonlink_ui_paste_text(text);
            SDL_free(text);
        }
        SDL_Delay(5);
    }
    SDL_DelEventWatch(watch_events,NULL);
    if(live)live_stop();
    return 0;
}
