#include <stdlib.h>
#include "lvgl.h"
#include "generated/pl_pack_assets.h"
#include "generated/pl_approved_assets.h"
#include "generated/pl_button_profile_assets.h"
#include "fonts/watch_fonts.h"
#include "control.h"
#include "button_profile.h"
#include "connection.h"
#ifdef PROTONLINK_DESKTOP
#include "../desktop/live.h"
#endif
#include "catalog.h"
#include "faces.h"
#include "options.h"
#include <stdio.h>
#ifndef PROTONLINK_DESKTOP
#include "sdkconfig.h"
#include "power.h"
#include "esp_attr.h"
#include "nvs.h"
#define PL_EXTERNAL_BSS EXT_RAM_BSS_ATTR
#else
#define PL_EXTERNAL_BSS
#endif
#include "ui.h"
#include "ui_widgets.h"
#ifdef PL_WORKSHOP_HEADER
#include "workshop_layout.h"
#endif
#include <stdint.h>
#include <string.h>
#include <time.h>
#include <math.h>

static lv_obj_t *lock_label, *field_link_state, *field, *library, *field_face, *display_page;
static pl_face_t selected_face=PL_FACE_PKE;
static bool dynamic_faces, contact_labels=true, horizontal_gestures=true, convention_display;
static int marquee_palette;
static const uint32_t marquee_colors[]={0xefba69,0x8bd89f,0x78cfff,0xe86b57};
static const char *marquee_names[]={"AMBER","GREEN","BLUE","RED"};
static lv_obj_t *field_progress, *library_track, *settings;
static lv_obj_t *library_rows[7], *library_names[7], *library_prev, *library_next;
static lv_obj_t *connection_entries[3];
static lv_obj_t *connection_page, *connection_fields[3], *connection_keyboard, *connection_notice;
static char connection_last_auto_url[256];
static pl_connection_t connection_saved;
static bool connection_password_edited, connection_loading;
static lv_obj_t *connection_editor, *connection_edit_input, *connection_edit_title, *connection_edit_target;
static lv_obj_t *connection_origin, *connection_state, *scan_page, *scan_rows[4], *scan_notice;
static pl_wifi_scan_t scan_view;
static unsigned scan_offset;
static bool discovery_wait;
static void refresh_connection_tools(void);
static void pack_live_text(lv_obj_t *label,const char *value);
static void connection_setup(lv_event_t *event);
static lv_obj_t *diagnostic_values[9], *sensor_values[12];
static lv_obj_t *sensor_screen, *sensor_panes[3], *sensor_count, *sensor_previous, *sensor_next;
static unsigned sensor_page;
static lv_obj_t *preset_buttons[5], *reduction_label;
static lv_obj_t *library_filter, *library_favorite, *library_empty;
static char track_readout[PL_TITLE_SIZE+24];
static lv_obj_t *active_page;
static bool reduced_motion, audio_reduced, favorites_only;
static lv_obj_t *v2_pack, *v2_stop, *v2_status, *v2_pack_buttons[3], *v2_pack_bars[3], *v2_home_buttons[5];
static lv_obj_t *v2_stream_bars[8], *v2_pack_caption;
enum { APPROVED_STREAM, APPROVED_AUDIO, APPROVED_FIELD, APPROVED_MUSIC,
       APPROVED_MORE, APPROVED_SENSORS, APPROVED_AUDIO_OPTIONS, APPROVED_COUNT };
static lv_obj_t *approved_stream_name, *approved_stream_beam, *approved_watch[APPROVED_COUNT], *approved_audio_keys[6];
static lv_obj_t *approved_audio, *audio_options, *approved_music, *approved_more, *approved_sensors, *approved_power;
static lv_obj_t *approved_audio_sliders[3], *approved_audio_values[3], *approved_audio_blocks[3][10], *approved_music_keys[3];
static lv_obj_t *pack_temp_card, *pack_temp_c_caption, *pack_temp_f_caption;
static lv_obj_t *approved_sensor_values[4], *approved_power_values[6], *approved_track, *approved_music_state, *approved_music_notice;
static lv_obj_t *approved_field_art, *approved_audio_status;
static lv_obj_t *pack_watch_status, *pack_command_images[3], *audio_options_status;
static int pack_image_state[3]={-1,-1,-1};
static unsigned v2_home=2;
static int v2_hold=-1;
static uint32_t v2_hold_start;
static lv_point_t v2_origin;
static lv_obj_t *v2_landing(void);
static void v2_refresh(const protonlink_status_t *s,bool armed,bool busy);
static void v2_tick(void);
typedef struct {lv_obj_t *button,*page,*bar,*image;} profile_control_t;
static profile_control_t profile_controls[PL_SLOT_OTHER_COUNT];
static int custom_hold=-1;
static uint32_t custom_hold_start;
static lv_point_t custom_origin;
static bool profile_attach(pl_profile_slot_t slot,lv_obj_t *button,lv_obj_t *page,
                           pl_pack_rect_t rect,lv_obj_t *bar);
static void profile_refresh(const protonlink_status_t *s,bool armed,bool busy);
static void v2_cancel(void);
static lv_obj_t *button_at(lv_obj_t *page,const char *caption,int x,int y,int w,int h,
                          lv_event_cb_t callback,void *data);
static lv_obj_t *pack_hit(lv_obj_t *page, pl_pack_rect_t rect, const char *name);
static lv_obj_t *art_button(lv_obj_t *page,pl_pack_rect_t rect,const char *caption,
                            uint32_t color,lv_event_cb_t callback,void *data);
enum { EDIT_SEARCH, EDIT_TITLE, EDIT_IMPORT, EDIT_PLAYLIST, EDIT_PROFILE };
static lv_obj_t *stream_page, *option_buttons[PL_OPT_COUNT];
static lv_obj_t *catalog_tools, *catalog_editor;
static lv_obj_t *edit_prompt, *edit_value, *edit_ids, *edit_keyboard, *catalog_notice, *profile_label;
static lv_obj_t *playlist_buttons[PL_PLAYLIST_LIMIT];
static int edit_kind, edit_slot, edit_track;
static bool sync_waiting;
static char library_search[PL_TITLE_SIZE];
static int library_playlist=-1;

static void update_song_sync(const protonlink_status_t *s);
static int previous_audio[3];
static int visible_tracks[7], next_track_offset;
static bool library_has_previous, library_dirty;
static void update_subsystems(const protonlink_status_t *s, bool armed, bool busy);
static int library_offset, library_first=-1, library_last=-1, library_current=-1;
static uint32_t volume_due[3];
static int volume_target[3];
static bool volume_pending[3];
static int volume_inflight=-1, volume_inflight_target;
static uint32_t notice_at;
static const char *notice;
static void update_library(void);
static bool field_locked=true, gesture_active;
static uint32_t gesture_start;
static lv_point_t gesture_origin;
static void refresh(lv_timer_t *timer);
static void show_page(lv_obj_t *page);
#ifdef PL_WORKSHOP_HEADER
static void show_page_stock(lv_obj_t *page);
static void select_sensor_page(unsigned index);
static void approved_library(lv_event_t *e);
static void workshop_route(int route);
static bool workshop_locked(void) { return field_locked; }
static void workshop_result(bool queued)
{
    notice=queued?"REQUEST QUEUED":"REQUEST BLOCKED";
    notice_at=lv_tick_get();
}
#endif
static void save_preferences(void);
static bool ui_online;
static bool dragging[3];
static bool volume_locked(void)
{
    return volume_inflight >= 0 || volume_pending[0] || volume_pending[1] || volume_pending[2];
}

static void approved_audio_meter(int channel,int value)
{
    for(int i=0;i<10;i++) {
        lv_obj_set_style_bg_color(approved_audio_blocks[channel][i],lv_color_hex(value>(i*10+4)?0x78ee45:0x142310),0);
    }
}

static void slider_event(lv_event_t *event)
{
    int channel=(int)(intptr_t)lv_event_get_user_data(event);
    lv_event_code_t code=lv_event_get_code(event);
    lv_obj_t *slider=approved_audio_sliders[channel];
    lv_obj_t *value=approved_audio_values[channel];
    if (code==LV_EVENT_PRESSED) {
        dragging[channel]=!volume_locked();
    }
    if (code==LV_EVENT_VALUE_CHANGED && dragging[channel]) {
        int v=((int)lv_slider_get_value(slider)+2)/5*5;
        lv_label_set_text_fmt(value,"%d%%",v);
        approved_audio_meter(channel,v);
    }
    if (code==LV_EVENT_PRESS_LOST) dragging[channel]=false;
    if (code==LV_EVENT_RELEASED && dragging[channel]) {
        dragging[channel]=false;
        int target=((int)lv_slider_get_value(slider)+2)/5*5;
        if (!field_locked && ui_online && pl_is_unlocked() && !volume_locked()) {
            lv_slider_set_value(slider, target, LV_ANIM_OFF);
            volume_target[channel]=target;
            volume_pending[channel]=true;
            volume_due[channel]=lv_tick_get();
        }
    }
}
static void command(lv_event_t *event)
{
    pl_action_t a = (pl_action_t)(intptr_t)lv_event_get_user_data(event);
    notice=pl_request(a)?"REQUEST QUEUED":"REQUEST BLOCKED / BUSY"; notice_at=lv_tick_get();
}
#ifdef PL_WORKSHOP_HEADER
static void show_page(lv_obj_t *page)
{
    if(!field_locked) {
        const char *name=page==approved_audio?"Audio":page==approved_music?"Music":
            page==approved_more?"More":page==stream_page?"Stream":
            page==sensor_screen?(sensor_page==2?"Power":"Sensors"):NULL;
        int replacement=page==v2_pack?pl_workshop_pack_index():pl_workshop_index_named(name);
        if(replacement>=0 && pl_workshop_select((unsigned)replacement)) {
            show_page_stock(pl_workshop_page_obj());
            return;
        }
    }
    show_page_stock(page);
}

static void show_page_stock(lv_obj_t *page)
#else
static void show_page(lv_obj_t *page)
#endif
{
    v2_cancel();
#ifdef PL_WORKSHOP_HEADER
    pl_workshop_set_visible(page==pl_workshop_page_obj());
#endif
    active_page=page;
    lv_obj_t *pages[]={field,v2_pack,approved_audio,approved_music,approved_more,stream_page,
                       sensor_screen,audio_options,library,catalog_tools,catalog_editor,
                       settings,display_page,connection_page,scan_page};
    /* The connection editor is a child overlay of Pack Connection. */
    _Static_assert(sizeof(pages)/sizeof(pages[0])+1==16,"Native screen count");
    for(unsigned i=0;i<sizeof(pages)/sizeof(pages[0]);i++) {
        if(pages[i]==page) {
            lv_obj_remove_flag(pages[i],LV_OBJ_FLAG_HIDDEN);
            lv_obj_scroll_to_y(pages[i],0,LV_ANIM_OFF);
        } else lv_obj_add_flag(pages[i],LV_OBJ_FLAG_HIDDEN);
    }
}
static void refresh_reduction_label(void)
{
    lv_label_set_text(reduction_label,audio_reduced?"RESTORE PREVIOUS AUDIO":"50% AUDIO REDUCTION");
    lv_obj_set_style_opa(reduction_label,audio_reduced?LV_OPA_COVER:LV_OPA_TRANSP,0);
}
static void engage_lock(void)
{
    pl_set_unlocked(false); field_locked=true;
    gesture_active=false;
    audio_reduced=false;
    refresh_reduction_label();
    volume_inflight=-1;
    for(int i=0;i<3;i++) { volume_pending[i]=false; dragging[i]=false; }
    lv_arc_set_value(field_progress,0);
    show_page(field);
}
static void nav_event(lv_event_t *e)
{
    if(field_locked) return;
    lv_obj_t *dest=lv_event_get_user_data(e);
    show_page(dest);
}
static void point_now(lv_point_t *p)
{
    lv_indev_t *in=lv_indev_active();
    if(in) lv_indev_get_point(in,p); else *p=(lv_point_t){0,0};
}
static void gesture_event(lv_event_t *e)
{
    lv_event_code_t code=lv_event_get_code(e);
    lv_point_t point; point_now(&point);
    if(code==LV_EVENT_PRESSED && field_locked) {
        gesture_active=true;
        gesture_start=lv_tick_get();
        gesture_origin=point;
    } else if(gesture_active) {
        int dx=point.x-gesture_origin.x,dy=point.y-gesture_origin.y;
        if(code==LV_EVENT_RELEASED || code==LV_EVENT_PRESS_LOST ||
           (code==LV_EVENT_PRESSING && dx*dx+dy*dy>18*18)) gesture_active=false;
    }
}
static void gesture_tick(lv_timer_t *timer)
{
    (void)timer;
    v2_tick();
    if(!gesture_active) {
        if(active_page==field) lv_arc_set_value(field_progress,0);
        return;
    }
    uint32_t elapsed=lv_tick_elaps(gesture_start);
    if(elapsed<2000) {
        lv_arc_set_value(field_progress,(int)(elapsed/20));
        return;
    }
    gesture_active=false;
    lv_arc_set_value(field_progress,0);
    field_locked=false;
    pl_set_unlocked(ui_online);
#ifdef PL_WORKSHOP_HEADER
    /* A successfully compiled Workshop uses its authored Pack landing.
       A missing or unusable custom page keeps the ordinary stock choice. */
    if(pl_workshop_pack_index()>=0 && pl_workshop_select((unsigned)pl_workshop_pack_index())) {
        show_page_stock(pl_workshop_page_obj());
        return;
    }
#endif
    show_page(v2_landing());
}
static void refresh(lv_timer_t *timer)
{
    (void)timer;
    protonlink_status_t s={0};
    ui_online = protonlink_snapshot(&s);
    if (!ui_online) {
        if(pl_is_unlocked()) pl_set_unlocked(false);
        v2_cancel();
        for(int i=0;i<3;i++) { volume_pending[i]=false; dragging[i]=false; }
        volume_inflight=-1;
        if(audio_reduced) { audio_reduced=false; refresh_reduction_label(); }
    }
#ifndef PROTONLINK_DESKTOP
    /* Only restores permission; the network epoch still rejects old requests. */
    if(pl_should_rearm(field_locked,ui_online,active_page==connection_page || active_page==scan_page,pl_is_unlocked()))
        pl_set_unlocked(true);
#endif
    update_song_sync(&s);
    bool armed = ui_online && pl_is_unlocked();
    bool busy=pl_busy();
    static const char *const result_text[] = {
        [PL_RESULT_BLOCKED] = "REQUEST BLOCKED",
        [PL_RESULT_UNKNOWN] = "OUTCOME UNKNOWN",
        [PL_RESULT_REJECTED] = "REQUEST REJECTED",
        [PL_RESULT_ACKNOWLEDGED] = "ACKNOWLEDGED / CHECK STATE",
        [PL_RESULT_CONFIRMED] = "CHANGE CONFIRMED",
    };
    pl_command_result_t result = pl_take_command_result();
    if (result != PL_RESULT_NONE) {
        notice = result_text[result];
        notice_at = lv_tick_get();
    }
    if(volume_inflight>=0 && !busy) {
        notice=pl_volume_value(&s,volume_inflight)==volume_inflight_target?"VOLUME MATCHED":"VOLUME STOPPED / CHECK LEVEL";
        notice_at=lv_tick_get();
        volume_inflight=-1;
    }
    if(armed && !busy && !dragging[0] && !dragging[1] && !dragging[2]) {
        for(int i=0;i<3;i++) {
            if(!volume_pending[i] || lv_tick_elaps(volume_due[i])<600) continue;
            volume_pending[i]=false;
            if(pl_volume_value(&s,i)==volume_target[i]) notice="VOLUME MATCHED";
            else if(pl_request_volume(i,volume_target[i])) {
                volume_inflight=i;
                volume_inflight_target=volume_target[i];
                busy=pl_busy();
            } else notice="VOLUME REQUEST BLOCKED";
            notice_at=lv_tick_get();
            break;
        }
    }
    if(connection_state && active_page==connection_page) {
#ifdef PROTONLINK_DESKTOP
        pack_live_text(connection_state,ui_online?"SIMULATED STATUS RECEIVED":"OFFLINE SIMULATION");
#else
        const char *state=ui_online?"WI-FI OK / GPSTAR STATUS RECEIVED":pl_wifi_status_text();
        if(strcmp(lv_label_get_text(connection_state),state)) lv_label_set_text(connection_state,state);
#endif
    }
    refresh_connection_tools();
    time_t now=time(NULL); struct tm *local=localtime(&now); char stamp[16]="--:--", date[24]="";
    if(local && local->tm_year>=120) {
        strftime(stamp,sizeof(stamp),"%H:%M",local);
        strftime(date,sizeof(date),"%a %b %d",local);
    }
    if(active_page==field) {
        pl_face_t style=selected_face;
        if(dynamic_faces && ui_online && !convention_display) {
            if(!strcmp(s.cyclotron,"Critical") || !strcmp(s.cyclotron,"Warning")) style=PL_FACE_CONTAINMENT;
            else if(!strcmp(s.temperature,"Venting")) style=PL_FACE_CELL;
            else if(s.firing) style=PL_FACE_CYCLOTRON;
        }
        const bool artwork=style==PL_FACE_PKE;
        if(artwork) {
            lv_obj_add_flag(field_face,LV_OBJ_FLAG_HIDDEN);
            lv_obj_remove_flag(approved_field_art,LV_OBJ_FLAG_HIDDEN);
            lv_obj_remove_flag(approved_watch[APPROVED_FIELD],LV_OBJ_FLAG_HIDDEN);
            lv_obj_add_flag(field_link_state,LV_OBJ_FLAG_HIDDEN);
            lv_obj_add_flag(lock_label,LV_OBJ_FLAG_HIDDEN);
        } else {
            lv_obj_remove_flag(field_face,LV_OBJ_FLAG_HIDDEN);
            lv_obj_add_flag(approved_field_art,LV_OBJ_FLAG_HIDDEN);
            lv_obj_add_flag(approved_watch[APPROVED_FIELD],LV_OBJ_FLAG_HIDDEN);
            lv_obj_remove_flag(field_link_state,LV_OBJ_FLAG_HIDDEN);
            lv_obj_remove_flag(lock_label,LV_OBJ_FLAG_HIDDEN);
            pl_face_update(field_face,style,&s,stamp,date,reduced_motion || convention_display);
        }
    }
    if (ui_online) {
        char fallback[24];
        if(pl_catalog_range(s.track_first,s.track_last) && s.track>=s.track_first && s.track<=s.track_last)
            snprintf(track_readout,sizeof(track_readout),"%d   %s",s.track,pl_catalog_title(s.track,s.track_first,fallback));
        else strcpy(track_readout,"TRACK UNAVAILABLE");
        lv_label_set_text(library_track,track_readout);
        bool library_changed=library_first!=s.track_first || library_last!=s.track_last || library_current!=s.track;
        library_first=s.track_first; library_last=s.track_last; library_current=s.track;
        if(active_page==library) {
            if(library_changed || library_dirty) update_library();
            else for(int i=0;i<7;i++) lv_obj_set_state(library_rows[i],LV_STATE_DISABLED,!armed || busy);
        }
        int reported[] = {s.master,s.effects,s.music};
        for(int i=0;i<3;i++) {
            if(dragging[i] && armed) continue;
            dragging[i]=false;
            int displayed=reported[i];
            if(armed && volume_pending[i]) displayed=volume_target[i];
            else if(armed && volume_inflight==i) displayed=volume_inflight_target;
            lv_slider_set_value(approved_audio_sliders[i],displayed,LV_ANIM_OFF);
            lv_label_set_text_fmt(approved_audio_values[i],"%d%%",displayed);
            approved_audio_meter(i,displayed);
        }
    } else {
        lv_label_set_text(library_track,"TRACK UNAVAILABLE");
        library_first=library_last=library_current=-1; update_library();
        for (int i=0;i<3;i++) {
            dragging[i]=false;
            lv_slider_set_value(approved_audio_sliders[i],0,LV_ANIM_OFF);
            lv_label_set_text(approved_audio_values[i],"--");
            approved_audio_meter(i,0);
        }
    }
    update_subsystems(&s,armed,busy);
    v2_refresh(&s,armed,busy);
#ifdef PL_WORKSHOP_HEADER
    pl_workshop_refresh(&s,ui_online,armed,busy);
#endif
    if(active_page==audio_options) {
        const char *summary=!ui_online?"LINK LOST":volume_locked()?"ADJUSTING VOLUME":
            notice && lv_tick_elaps(notice_at)<2500?notice:"";
        if(strcmp(lv_label_get_text(audio_options_status),summary)) lv_label_set_text(audio_options_status,summary);
    }
    if(active_page==approved_music) {
        char fallback[24];
        lv_label_set_text(approved_track,ui_online && s.music_known?pl_catalog_title(s.track,s.track_first,fallback):"TRACK UNAVAILABLE");
        lv_label_set_text(approved_music_state,!ui_online?"LINK LOST":s.paused?"PAUSED":s.playing?"PLAYING":"STOPPED");
        const char *music_notice=ui_online && notice && lv_tick_elaps(notice_at)<2500?notice:"";
        if(strcmp(lv_label_get_text(approved_music_notice),music_notice))
            lv_label_set_text(approved_music_notice,music_notice);
    }
    lv_obj_set_state(approved_music_keys[0],LV_STATE_DISABLED,!armed || busy || !pl_command_path(PL_PREVIOUS,&s));
    lv_obj_set_state(approved_music_keys[1],LV_STATE_DISABLED,!armed || busy || !pl_command_path(s.playing?PL_PAUSE_RESUME:PL_PLAY_STOP,&s));
    lv_obj_set_state(approved_music_keys[2],LV_STATE_DISABLED,!armed || busy || !pl_command_path(PL_NEXT,&s));
    if(active_page==sensor_screen && sensor_page==0) {
        const bool show_pack_temp=ui_online && pl_show_pack_temperature(&s);
        if(show_pack_temp) lv_obj_remove_flag(pack_temp_card,LV_OBJ_FLAG_HIDDEN);
        else lv_obj_add_flag(pack_temp_card,LV_OBJ_FLAG_HIDDEN);
        char values[3][20]={"--","--","--"};
        if(ui_online && s.battery_voltage_known) snprintf(values[0],sizeof(values[0]),"%.2f V",s.battery_voltage);
        if(show_pack_temp && s.pack_temp_c_known) snprintf(values[1],sizeof(values[1]),"%.1f C",s.pack_temp_c);
        else if(show_pack_temp && s.pack_temp_f_known) snprintf(values[1],sizeof(values[1]),"%.1f F",s.pack_temp_f);
        if(ui_online && s.wand_amps_known) snprintf(values[2],sizeof(values[2]),"%.2f A",s.wand_amps);
        for(int i=0;i<3;i++) lv_label_set_text(approved_sensor_values[i],values[i]);
        lv_label_set_text(approved_sensor_values[3],!ui_online || !s.stream_change_known?"UNKNOWN":s.stream_change_reported?"ALLOWED":"BLOCKED");
    }
    if(active_page==sensor_screen && sensor_page==2) {
#ifndef PROTONLINK_DESKTOP
        pl_power_t power=pl_power_snapshot();
        if(pl_power_has_percent(power)) lv_label_set_text_fmt(approved_power_values[0],pl_power_low(power)?"LOW %d%%":"%d%%",power.percent);
        else lv_label_set_text(approved_power_values[0],power.valid&&!power.present?"NO BATTERY":"UNAVAILABLE");
        lv_obj_set_style_text_color(approved_power_values[0],lv_color_hex(pl_power_low(power)?MENU_AMBER:MENU_ACTIVE),0);
        if(power.voltage_known) lv_label_set_text_fmt(approved_power_values[1],"%d.%02d V",power.battery_mv/1000,(power.battery_mv%1000)/10);
        else lv_label_set_text(approved_power_values[1],power.valid&&!power.present?"NO BATTERY":"UNAVAILABLE");
        lv_label_set_text(approved_power_values[2],!power.valid?"UNAVAILABLE":power.usb?"PRESENT":"NOT PRESENT");
        lv_label_set_text(approved_power_values[3],pl_power_charge_display(power.charge));
        if(power.pmic_temp_known) lv_label_set_text_fmt(approved_power_values[4],"%s%d.%d C",
            power.pmic_temp_tenths<0?"-":"",abs(power.pmic_temp_tenths/10),abs(power.pmic_temp_tenths%10));
        else lv_label_set_text(approved_power_values[4],"UNAVAILABLE");
#else
        static const char *sim_power[]={"78% (SIM)","3.91 V (SIM)","NOT PRESENT","DISCHARGING","UNAVAILABLE"};
        for(int i=0;i<5;i++) lv_label_set_text(approved_power_values[i],sim_power[i]);
#endif
        lv_label_set_text(approved_power_values[5],"NOT MEASURED");
    }
    const bool volume_disabled=!armed || busy || volume_locked();
    if(active_page==approved_audio) {
        const char *status=!ui_online?"LINK LOST":volume_locked()?"ADJUSTING VOLUME":
            notice && lv_tick_elaps(notice_at)<2500?notice:"";
        if(strcmp(lv_label_get_text(approved_audio_status),status)) lv_label_set_text(approved_audio_status,status);
    }
    for(int i=0;i<3;i++) lv_obj_set_state(approved_audio_sliders[i],LV_STATE_DISABLED,volume_disabled);
    for(int i=0;i<6;i++) lv_obj_set_state(approved_audio_keys[i],LV_STATE_DISABLED,volume_disabled);
    profile_refresh(&s,armed,busy);
}
static int track_at(int offset)
{
    return library_playlist<0?library_first+offset:pl_catalog_playlist_track(library_playlist,offset);
}

static bool show_track(int offset)
{
    int id=track_at(offset);
    return id>=library_first && id<=library_last && (!favorites_only || pl_catalog_favorite(id)) &&
           (!library_search[0] || pl_catalog_match(id,library_first,library_search));
}

static void update_library(void)
{
    library_dirty=false;
    bool valid=pl_catalog_range(library_first,library_last);
    int count=library_playlist<0?library_last-library_first+1:PL_PLAYLIST_TRACKS;
    if(!valid || library_offset<0 || library_offset>=count) library_offset=0;
    int at=library_offset;
    library_has_previous=false;
    for(int prev=at-1;valid && prev>=0;prev--) {
        if(show_track(prev)) { library_has_previous=true; break; }
    }
    for(int i=0;i<7;i++) {
        while(valid && at<count && !show_track(at)) at++;
        bool present=valid && at<count;
        int id=track_at(at);
        visible_tracks[i]=present?id:-1;
        if(!present) {
            lv_obj_add_flag(library_rows[i],LV_OBJ_FLAG_HIDDEN);
            continue;
        }
        lv_obj_remove_flag(library_rows[i],LV_OBJ_FLAG_HIDDEN);
        lv_obj_set_state(library_rows[i],LV_STATE_USER_1,id==library_current);
        char fallback[24];
        lv_label_set_text_fmt(library_names[i],"%s %02d    %s    %d%s",id==library_current?">":" ",
                              id-library_first+1,pl_catalog_title(id,library_first,fallback),id,pl_catalog_favorite(id)?"  *":"");
        lv_obj_set_state(library_rows[i],LV_STATE_DISABLED,!pl_is_unlocked() || pl_busy());
        at++;
    }
    while(valid && at<count && !show_track(at)) at++;
    next_track_offset=valid && at<count?at:-1;
    if(valid && visible_tracks[0]<0) lv_obj_remove_flag(library_empty,LV_OBJ_FLAG_HIDDEN);
    else lv_obj_add_flag(library_empty,LV_OBJ_FLAG_HIDDEN);
    lv_obj_set_state(library_prev,LV_STATE_DISABLED,!library_has_previous);
    lv_obj_set_state(library_next,LV_STATE_DISABLED,next_track_offset<0);
    bool current_valid=valid && library_current>=library_first && library_current<=library_last;
    lv_obj_set_state(library_favorite,LV_STATE_DISABLED,!current_valid);
    lv_label_set_text(lv_obj_get_child(library_favorite,0),
                      current_valid && pl_catalog_favorite(library_current)?"UNSTAR CURRENT":"STAR CURRENT");
    lv_label_set_text(lv_obj_get_child(library_filter,0),library_playlist>=0?"PLAYLIST":favorites_only?"FAVORITES":"ALL TRACKS");
}

enum { PREVIOUS_PAGE=-1, NEXT_PAGE=-2, FILTER_TRACKS=-3, STAR_CURRENT=-4, RETURN_FROM_LIBRARY=-5 };
static void library_event(lv_event_t *e)
{
    if(field_locked) return;

    int i=(int)(intptr_t)lv_event_get_user_data(e);
    if(i==RETURN_FROM_LIBRARY) {
        show_page(approved_music);
        return;
    }
    if(i==FILTER_TRACKS) {
        favorites_only=library_playlist<0 && !favorites_only;
        library_playlist=-1;
        library_offset=0;
    } else if(i==STAR_CURRENT) {
        if(library_current<library_first || library_current<500 || library_current>library_last || library_current>4595) return;
        pl_catalog_star(library_current);
        if(favorites_only) library_offset=0;
    } else if(i==PREVIOUS_PAGE) {
        int count=0;
        for(int offset=library_offset-1;offset>=0 && count<7;offset--) {
            if(show_track(offset)) { library_offset=offset; count++; }
        }
    } else if(i==NEXT_PAGE) {
        if(next_track_offset>=0) library_offset=next_track_offset;
    } else if(ui_online && visible_tracks[i]>=500 && pl_request_track(visible_tracks[i])) {
        notice="TRACK REQUEST QUEUED"; notice_at=lv_tick_get(); show_page(approved_music);
    }
    update_library();
}
static lv_obj_t *navigation(lv_obj_t *page, const char *text, int x, int y, int width, lv_obj_t *dest)
{
    lv_obj_t *button=pl_ui_menu_button(page,text,width,45,NULL);
    lv_obj_set_pos(button,x,y);
    lv_obj_add_event_cb(button,nav_event,LV_EVENT_CLICKED,dest);
    return button;
}

static void lock_event(lv_event_t *e)
{
    (void)e;
    engage_lock();
}

static lv_obj_t *subsystem_page(lv_obj_t *root, const char *title, lv_obj_t *back)
{
    lv_obj_t *page=pl_ui_page_new(root,MENU_BG);
    pl_ui_menu_title(page,title,60);
    lv_obj_t *back_button=navigation(page,"BACK",36,16,72,back);
    pl_ui_header_button(back_button);
    lv_obj_t *lock=pl_ui_menu_button(page,"LOCK",72,45,NULL);
    lv_obj_set_pos(lock,302,16);
    pl_ui_header_button(lock);
    lv_obj_add_event_cb(lock,lock_event,LV_EVENT_CLICKED,NULL);
    return page;
}

static void update_subsystems(const protonlink_status_t *s, bool armed, bool busy)
{
    const char *lid=!s->lid_known?"Unknown":s->lid_fitted?"Attached":"Removed";
    const char *pack[]={s->pack_on?"Powered":"Idle",s->theme,s->stream,s->mode};
    const char *diag[]={pack[0],s->wand,s->cable,lid,s->wand_power,s->barrel,
                        s->cyclotron,s->temperature,s->firing?"Firing":"Idle"};
    bool attention[]={false,!strcmp(s->wand,"Not Connected"),!strcmp(s->cable,"Disconnected"),
                      s->lid_known && !s->lid_fitted,false,false,
                      !strcmp(s->cyclotron,"Critical") || !strcmp(s->cyclotron,"Warning"),
                      !strcmp(s->temperature,"Venting"),s->firing};
    for(int i=0;i<9;i++) {
        lv_label_set_text(diagnostic_values[i],ui_online?diag[i]:"—");
        lv_obj_set_style_text_color(diagnostic_values[i],lv_color_hex(!ui_online?MENU_MUTED:
                                    attention[i]?MENU_ALERT:MENU_ACTIVE),0);
    }
    char battery[32],temp_c[32],temp_f[32],amps[32],route_count[24];
    if(s->battery_voltage_known) snprintf(battery,sizeof(battery),"%.2f V",s->battery_voltage);
    else strcpy(battery,"Unknown");
    if(s->pack_temp_c_known) snprintf(temp_c,sizeof(temp_c),"%.1f C",s->pack_temp_c);
    else strcpy(temp_c,"Unknown");
    if(s->pack_temp_f_known) snprintf(temp_f,sizeof(temp_f),"%.1f F",s->pack_temp_f);
    else strcpy(temp_f,"Unknown");
    if(s->wand_amps_known) snprintf(amps,sizeof(amps),"%.2f A",s->wand_amps);
    else strcpy(amps,"Unknown");
    unsigned option_count=0;
    for(int i=0;i<PL_OPT_COUNT;i++) if(s->advertised_options & (1u<<i)) option_count++;
    snprintf(route_count,sizeof(route_count),"%u",option_count);
    const char *sensor_data[]={battery,temp_c,temp_f,amps,
        !s->stream_change_known?"Unknown":s->stream_change_reported?"Allowed":"Blocked",
        !s->crossed_streams_known?"Unknown":s->crossed_streams?"YES":"No",
        !s->lockout_known?"Unknown":s->lockout?"ACTIVE":"Clear",route_count,
        !s->pack_generation_known?"Unknown":s->modern_pack?"GPStar II":"GPStar I",
        !s->pack_generation_known?"Unknown":s->modern_pack?"Available":"LOCK: GPStar II",
        !s->wand_generation_known?"Unknown":s->modern_wand?"GPStar II":"GPStar I",
        !s->wand_generation_known?"Unknown":s->modern_wand?"Available":"LOCK: GPStar II"};
    const bool show_pack_temp=ui_online && pl_show_pack_temperature(s);
    lv_obj_t *temp_fields[]={pack_temp_c_caption,sensor_values[1],pack_temp_f_caption,sensor_values[2]};
    for(unsigned i=0;i<sizeof(temp_fields)/sizeof(*temp_fields);i++) {
        if(show_pack_temp) lv_obj_remove_flag(temp_fields[i],LV_OBJ_FLAG_HIDDEN);
        else lv_obj_add_flag(temp_fields[i],LV_OBJ_FLAG_HIDDEN);
    }
    for(int i=0;i<12;i++) {
        lv_label_set_text(sensor_values[i],ui_online?sensor_data[i]:"—");
        bool warning=(i==5 && s->crossed_streams)||(i==6 && s->lockout);
        lv_obj_set_style_text_color(sensor_values[i],lv_color_hex(!ui_online?MENU_MUTED:warning?MENU_ALERT:MENU_ACTIVE),0);
    }
    for(int i=PL_OPT_MUTE;i<=PL_OPT_SHUFFLE;i++) {
        const char *reason=pl_option_lock_reason(i,s);
        lv_obj_t *button=option_buttons[i];
        lv_obj_set_state(button,LV_STATE_DISABLED,!armed || busy || reason!=NULL);
        lv_obj_t *label=lv_obj_get_child(button,0);
        const char *text=pl_option_label(i,s);
        if(strcmp(lv_label_get_text(label),text)) lv_label_set_text(label,text);
    }
    for(int i=0;i<5;i++) lv_obj_set_state(preset_buttons[i],LV_STATE_DISABLED,!armed || busy || volume_locked());
}

static const int presets[][3]={{75,80,70},{45,50,40},{85,90,75},{20,25,15}};
static void preset_event(lv_event_t *e)
{
    protonlink_status_t s;
    if(field_locked || !pl_is_unlocked() || pl_busy() || !protonlink_snapshot(&s)) return;

    int preset=(int)(intptr_t)lv_event_get_user_data(e);
    for(int i=0;i<3;i++) {
        if(volume_pending[i] || dragging[i]) return;
    }
    for(int i=0;i<3;i++) {
        int current=pl_volume_value(&s,i);
        if(preset<4) volume_target[i]=presets[preset][i];
        else if(audio_reduced) volume_target[i]=previous_audio[i];
        else {
            previous_audio[i]=current;
            volume_target[i]=((current+5)/10)*5;
        }
        volume_pending[i]=current!=volume_target[i];
        volume_due[i]=lv_tick_get();
    }
    audio_reduced=preset==4 && !audio_reduced;
    refresh_reduction_label();
}

static void preference_event(lv_event_t *e)
{
    if(field_locked) return;

    lv_obj_t *label=lv_obj_get_child(lv_event_get_target(e),0);
    reduced_motion=!reduced_motion;
    lv_label_set_text(label,reduced_motion?"REDUCED MOTION: ON":"REDUCED MOTION: OFF");
    save_preferences();
}

static void save_preferences(void)
{
#ifndef PROTONLINK_DESKTOP
    uint32_t flags=(uint32_t)selected_face | ((uint32_t)marquee_palette<<4) | ((uint32_t)dynamic_faces<<6) |
        ((uint32_t)!contact_labels<<7) | ((uint32_t)reduced_motion<<8) |
        ((uint32_t)!horizontal_gestures<<10) | ((uint32_t)convention_display<<11) | (1u<<27) | ((uint32_t)v2_home<<24);
    nvs_handle_t nvs;
    if(nvs_open("pl_display",NVS_READWRITE,&nvs)==ESP_OK) {
        if(nvs_set_u32(nvs,"settings",flags)==ESP_OK) nvs_commit(nvs);
        nvs_close(nvs);
    }
#endif
}

static void load_preferences(void)
{
#ifndef PROTONLINK_DESKTOP
    nvs_handle_t nvs;
    if(nvs_open("pl_display",NVS_READONLY,&nvs)==ESP_OK) {
        uint32_t flags;
        if(nvs_get_u32(nvs,"settings",&flags)==ESP_OK) {
            if((flags&15)<PL_FACE_COUNT) selected_face=flags&15;
            marquee_palette=(flags>>4)&3;
            dynamic_faces=(flags>>6)&1;
            contact_labels=!((flags>>7)&1);
            reduced_motion=(flags>>8)&1;
            horizontal_gestures=!((flags>>10)&1);
            convention_display=(flags>>11)&1;
            if((flags&(1u<<27)) && ((flags>>24)&7)<5) v2_home=(flags>>24)&7;
        }
        nvs_close(nvs);
    }
#endif
    pl_face_options(contact_labels,marquee_colors[marquee_palette]);
}

static void subsystem_swipe(lv_event_t *e)
{
    (void)e;
    if(field_locked || !horizontal_gestures || gesture_active || v2_hold>=0) return;
    lv_obj_t *pages[]={v2_pack,approved_audio,approved_music,stream_page,approved_more};
    lv_indev_t *indev=lv_indev_active();
    if(!indev) return;
    lv_dir_t direction=lv_indev_get_gesture_dir(indev);
    if(direction!=LV_DIR_LEFT && direction!=LV_DIR_RIGHT) return;
    for(int i=0;i<5;i++) {
        if(active_page==pages[i]) {
            lv_indev_wait_release(indev);
            show_page(pages[(i+(direction==LV_DIR_LEFT?1:4))%5]);
            return;
        }
    }
}

static void pick_face(lv_event_t *e)
{
    if(field_locked) return;
    /* Show PKE Monitor next to the artwork without changing saved face IDs. */
    if(selected_face==PL_FACE_PKE) selected_face=PL_FACE_PKE_MONITOR;
    else if(selected_face==PL_FACE_PKE_MONITOR) selected_face=PL_FACE_CYCLOTRON;
    else if(selected_face==PL_FACE_MISSION) selected_face=PL_FACE_PKE;
    else selected_face++;
    save_preferences();
    lv_label_set_text_fmt(lv_obj_get_child(lv_event_get_target(e),0),"FACE: %s",pl_face_name(selected_face));

}

static void display_option(lv_event_t *e)
{
    if(field_locked) return;
    lv_obj_t *label=lv_obj_get_child(lv_event_get_target(e),0);
    switch((intptr_t)lv_event_get_user_data(e)) {
    case 0:
        dynamic_faces=!dynamic_faces;
        lv_label_set_text(label,dynamic_faces?"DYNAMIC FACES: ON":"DYNAMIC FACES: OFF");
        break;
    case 1:
        contact_labels=!contact_labels;
        lv_label_set_text(label,contact_labels?"PKE CONTACT LABELS: ON":"PKE CONTACT LABELS: OFF");
        break;
    case 2:
        marquee_palette=(marquee_palette+1)%4;
        lv_label_set_text_fmt(label,"MARQUEE COLOR: %s",marquee_names[marquee_palette]);
        break;
    case 3:
        horizontal_gestures=!horizontal_gestures;
        lv_label_set_text(label,horizontal_gestures?"SWIPE NAVIGATION: ON":"SWIPE NAVIGATION: OFF");
        break;
    case 4:
        convention_display=!convention_display;
        lv_label_set_text(label,convention_display?"CONVENTION DISPLAY: ON":"CONVENTION DISPLAY: OFF");
        break;
    }
    save_preferences();
    pl_face_options(contact_labels,marquee_colors[marquee_palette]);

}

static void option_event(lv_event_t *e)
{
    if(field_locked) return;

    pl_option_t option=(pl_option_t)(intptr_t)lv_event_get_user_data(e);
    notice=pl_request_option(option)?"REQUEST QUEUED":"REQUEST BLOCKED / BUSY";
    notice_at=lv_tick_get();
}

static void music_option_button(pl_option_t option)
{
    protonlink_status_t empty={0};
    pl_pack_rect_t rect=pl_approved_music_toggles[option-PL_OPT_MUTE];
    lv_obj_t *button=art_button(approved_music,rect,pl_option_label(option,&empty),0xa8edac,NULL,NULL);
    option_buttons[option]=button;
    if(!profile_attach(PL_SLOT_MUSIC_MUTE+(option-PL_OPT_MUTE),button,approved_music,rect,NULL))
        lv_obj_add_event_cb(button,option_event,LV_EVENT_CLICKED,(void *)(intptr_t)option);
}

static void approved_audio_step(lv_event_t *e)
{
    const int key=(int)(intptr_t)lv_event_get_user_data(e), channel=key/2;
    protonlink_status_t status={0};
    if(field_locked || !pl_is_unlocked() || pl_busy() || volume_locked() ||
       !protonlink_snapshot(&status)) return;
    const int current=pl_volume_value(&status,channel);
    if(current<0 || current>100) return;
    const int delta=key%2?5:-5;
    const int target=current+delta<0?0:current+delta>100?100:current+delta;
    if(target==current) return;
    volume_pending[channel]=true;
    volume_target[channel]=target;
    volume_due[channel]=lv_tick_get()-600;

}

static void create_subsystems(lv_obj_t *root)
{
    settings=pl_ui_page_new(root,MENU_BG);
    display_page=subsystem_page(root,"DISPLAY",settings);
    stream_page=pl_ui_page_new(root,0x000000);
    approved_audio=pl_ui_page_new(root,0x000000);
    lv_obj_t *audio_art=lv_image_create(approved_audio);
    lv_image_set_src(audio_art,&pl_approved_audio);
    lv_obj_remove_flag(audio_art,LV_OBJ_FLAG_CLICKABLE);
    approved_watch[APPROVED_AUDIO]=pl_ui_label_at(approved_audio,"",126,33,0x91f59a);
    approved_audio_status=pl_ui_label_at(approved_audio,"",20,401,MENU_AMBER);
    lv_obj_set_width(approved_audio_status,370);
    lv_obj_set_style_text_font(approved_audio_status,&pl_mono_12,0);
    lv_obj_set_style_text_align(approved_audio_status,LV_TEXT_ALIGN_CENTER,0);
    static const char *channels[]={"MASTER","EFFECTS","MUSIC"};
    for(int i=0;i<3;i++) {
        pl_pack_rect_t row=pl_approved_audio_sliders[i];
        lv_obj_t *name=pl_ui_label_at(approved_audio,channels[i],row.x,row.y+2,MENU_ACTIVE);
        lv_obj_set_width(name,row.w);
        lv_obj_set_style_text_align(name,LV_TEXT_ALIGN_CENTER,0);
        approved_audio_values[i]=pl_ui_label_at(approved_audio,"--",row.x+row.w-48,row.y+30,MENU_ACTIVE);
        lv_obj_set_style_text_font(approved_audio_values[i],&pl_mono_24,0);
        for(int block=0;block<10;block++) {
            const int left=(row.w-62)*block/10, right=(row.w-62)*(block+1)/10;
            approved_audio_blocks[i][block]=pl_ui_menu_panel(approved_audio,row.x+5+left,row.y+33,right-left-2,21,0x142310,1,false);
            lv_obj_set_style_border_width(approved_audio_blocks[i][block],1,0);
            lv_obj_set_style_border_color(approved_audio_blocks[i][block],lv_color_hex(0x44962e),0);
        }
        lv_obj_t *slider=approved_audio_sliders[i]=lv_slider_create(approved_audio);
        lv_obj_remove_flag(slider,LV_OBJ_FLAG_GESTURE_BUBBLE);
        lv_obj_set_size(slider,row.w-62,30);
        lv_obj_set_pos(slider,row.x+5,row.y+29);
        lv_slider_set_range(slider,0,100);
        lv_obj_set_style_bg_opa(slider,LV_OPA_TRANSP,LV_PART_MAIN);
        lv_obj_set_style_bg_opa(slider,LV_OPA_TRANSP,LV_PART_INDICATOR);
        lv_obj_set_style_radius(slider,3,LV_PART_KNOB);
        lv_obj_set_style_pad_all(slider,-9,LV_PART_KNOB);
        lv_obj_set_style_bg_color(slider,lv_color_hex(0xdbffb7),LV_PART_KNOB);
        lv_obj_add_event_cb(slider,slider_event,LV_EVENT_ALL,(void *)(intptr_t)i);
        for(int step=0;step<2;step++) {
            int key=i*2+step;
            approved_audio_keys[key]=pack_hit(approved_audio,pl_approved_audio_keys[key],step?"+":"−");
            if(!profile_attach(PL_SLOT_AUDIO_MASTER_DOWN+key,approved_audio_keys[key],approved_audio,
                               pl_approved_audio_keys[key],NULL))
                lv_obj_add_event_cb(approved_audio_keys[key],approved_audio_step,LV_EVENT_CLICKED,(void *)(intptr_t)key);
        }
    }
    char face_title[64], color_title[42];
    snprintf(face_title,sizeof(face_title),"FACE: %s",pl_face_name(selected_face));
    snprintf(color_title,sizeof(color_title),"MARQUEE COLOR: %s",marquee_names[marquee_palette]);
    lv_obj_t *face=pl_ui_menu_button(display_page,face_title,362,45,NULL);
    lv_obj_set_pos(face,24,85);
    lv_obj_add_event_cb(face,pick_face,LV_EVENT_CLICKED,NULL);
    const char *display_options[]={dynamic_faces?"DYNAMIC FACES: ON":"DYNAMIC FACES: OFF",
                                   contact_labels?"PKE CONTACT LABELS: ON":"PKE CONTACT LABELS: OFF",
                                   color_title,horizontal_gestures?"SWIPE NAVIGATION: ON":"SWIPE NAVIGATION: OFF",
                                   convention_display?"CONVENTION DISPLAY: ON":"CONVENTION DISPLAY: OFF"};
    for(int i=0;i<5;i++) {
        lv_obj_t *button=pl_ui_menu_button(display_page,display_options[i],362,45,NULL);
        lv_obj_set_pos(button,24,144+59*i);
        lv_obj_add_event_cb(button,display_option,LV_EVENT_CLICKED,(void *)(intptr_t)i);
    }
}

static void catalog_note(const char *text)
{
    lv_label_set_text(catalog_notice,text);
}

static void refresh_profiles(void)
{
    lv_label_set_text_fmt(profile_label,"LOCAL LIBRARY %d / %d\n%s",pl_catalog_profile()+1,PL_PROFILE_COUNT,pl_catalog_profile_name());
    for(int i=0;i<PL_PLAYLIST_LIMIT;i++) {
        const char *name=pl_catalog_playlist_name(i);
        lv_label_set_text_fmt(lv_obj_get_child(playlist_buttons[i],0),"%d   %s",i+1,*name?name:"Empty");
    }
}

static void update_song_sync(const protonlink_status_t *s)
{
    if(!sync_waiting || protonlink_song_list(NULL,0,NULL,NULL)==PL_SYNC_PENDING) return;
    static PL_EXTERNAL_BSS char list[PL_SONG_LIST_SIZE];
    int first=0,last=0;
    pl_sync_state_t result=protonlink_song_list(list,sizeof(list),&first,&last);
    sync_waiting=false;
    if(result==PL_SYNC_READY && s->online && first==s->track_first && last==s->track_last &&
       pl_catalog_import(list,first,last,true)) {
        library_dirty=true;
        catalog_note(pl_catalog_sync_saved()?"Device track titles synced and saved":"Synced; storage failed. Titles in RAM.");
    }
    else catalog_note("Sync unavailable. Existing titles kept.");
}

static void sync_titles(lv_event_t *e)
{
    (void)e;
    if(field_locked || sync_waiting) return;

    sync_waiting=protonlink_request_song_list();
    catalog_note(sync_waiting?"Reading device track names...":"No track range or equipment link");
}

static void editor_focus(lv_event_t *e)
{
    lv_keyboard_set_textarea(edit_keyboard,lv_event_get_target(e));
}

static void editor_open(int kind, int slot)
{
    show_page(catalog_editor);
    edit_kind=kind;
    edit_slot=slot;
    edit_track=library_current;
    lv_textarea_set_one_line(edit_value,kind!=EDIT_IMPORT);
    lv_obj_set_height(edit_value,kind==EDIT_IMPORT?101:45);
    lv_textarea_set_max_length(edit_value,kind==EDIT_IMPORT?PL_SONG_LIST_SIZE-1:PL_TITLE_SIZE-1);
    if(kind==EDIT_PLAYLIST) lv_obj_remove_flag(edit_ids,LV_OBJ_FLAG_HIDDEN);
    else lv_obj_add_flag(edit_ids,LV_OBJ_FLAG_HIDDEN);
    lv_textarea_set_text(edit_ids,"");
    lv_textarea_set_text(edit_value,"");
    lv_keyboard_set_textarea(edit_keyboard,edit_value);
    switch(kind) {
    case EDIT_SEARCH:
        lv_label_set_text(edit_prompt,"SEARCH BY TITLE OR TRACK ID");
        lv_textarea_set_text(edit_value,library_search);
        break;
    case EDIT_TITLE:
        lv_label_set_text_fmt(edit_prompt,"LOCAL TITLE / TRACK %d",edit_track);
        break;
    case EDIT_IMPORT:
        lv_label_set_text(edit_prompt,"TEXT, CSV, JSON OR M3U TITLES");
        break;
    case EDIT_PLAYLIST: {
        lv_label_set_text(edit_prompt,"NAME AND TRACK IDS IN ORDER");
        lv_textarea_set_text(edit_value,pl_catalog_playlist_name(slot));
        char ids[PL_PLAYLIST_TRACKS*6+1]="";
        size_t used=0;
        for(int i=0;i<PL_PLAYLIST_TRACKS;i++) {
            int id=pl_catalog_playlist_track(slot,i);
            if(!id) break;
            used+=(size_t)snprintf(ids+used,sizeof(ids)-used,"%s%d",i?",":"",id);
        }
        lv_textarea_set_text(edit_ids,ids);
        break;
    }
    case EDIT_PROFILE:
        lv_label_set_text(edit_prompt,"PACK PROFILE NAME");
        lv_textarea_set_text(edit_value,pl_catalog_profile_name());
        break;
    }
}

#ifdef PROTONLINK_DESKTOP
bool protonlink_ui_paste_text(const char *text)
{
    if(field_locked || active_page!=catalog_editor || !text || strlen(text)>=PL_SONG_LIST_SIZE) return false;
    lv_obj_t *target=lv_keyboard_get_textarea(edit_keyboard);
    if(!target) return false;
    lv_textarea_add_text(target,text);

    return true;
}
#endif

static void editor_action(lv_event_t *e)
{
    if(field_locked) return;
    bool save=lv_event_get_user_data(e)!=NULL;
    const char *value=lv_textarea_get_text(edit_value);
    lv_obj_t *destination=catalog_tools;
    bool ok=true;
    switch(edit_kind) {
    case EDIT_SEARCH:
        destination=library;
        if(save) {
            snprintf(library_search,sizeof(library_search),"%s",value);
            library_offset=0;
            update_library();
        }
        break;
    case EDIT_TITLE:
        if(save) ok=edit_track>=library_first && edit_track<=library_last && pl_catalog_edit(edit_track,value);
        break;
    case EDIT_IMPORT:
        if(save) ok=*value && pl_catalog_import(value,library_first,library_last,false);
        break;
    case EDIT_PLAYLIST:
        destination=catalog_tools;
        if(save) {
            ok=pl_catalog_save_playlist(edit_slot,value,lv_textarea_get_text(edit_ids),library_first,library_last);
            if(ok && library_playlist==edit_slot) library_offset=0;
            refresh_profiles();
        }
        break;
    case EDIT_PROFILE:
        destination=catalog_tools;
        if(save) { pl_catalog_name_profile(value); refresh_profiles(); }
        break;
    }
    if(!ok) {
        lv_label_set_text(edit_prompt,"INVALID INPUT OR CATALOG FULL");
        return;
    }
    if(save && edit_kind!=EDIT_SEARCH) catalog_note(pl_catalog_saved()?"Saved":"Storage full. Changes in memory.");
    show_page(destination);
}

static void editor_button(lv_event_t *e)
{
    if(field_locked) return;
    int kind=(int)(intptr_t)lv_event_get_user_data(e);
    if(kind==EDIT_TITLE && (library_current<library_first || library_current>library_last || library_current<PL_TRACK_MIN)) {
        catalog_note("Select a current track first");
        return;
    }
    editor_open(kind,0);
}

static void choose_playlist(lv_event_t *e)
{
    if(field_locked) return;
    int slot=(int)(intptr_t)lv_event_get_user_data(e);
    if(lv_event_get_code(e)==LV_EVENT_LONG_PRESSED || !*pl_catalog_playlist_name(slot)) {
        editor_open(EDIT_PLAYLIST,slot);
        return;
    }
    library_playlist=slot;
    favorites_only=false;
    library_offset=0;
    update_library();
    show_page(library);
}

static void switch_profile(lv_event_t *e)
{
    (void)e;
    if(field_locked || sync_waiting) return;
    pl_catalog_switch_profile();
    library_playlist=-1;
    favorites_only=false;
    library_offset=0;
    library_search[0]=0;
    refresh_profiles();
    catalog_note(pl_catalog_saved() && pl_catalog_sync_saved()?"Library changed; connection unchanged":"Storage full. Current library kept.");

}

static lv_obj_t *catalog_button(lv_obj_t *page, const char *text, int x, int y, int width,
                                lv_event_cb_t action, intptr_t argument)
{
    lv_obj_t *button=pl_ui_menu_button(page,text,width,37,NULL);
    lv_obj_set_pos(button,x,y);
    lv_obj_add_event_cb(button,action,LV_EVENT_CLICKED,(void *)argument);
    return button;
}

static void connection_ssid_changed(lv_event_t *event)
{
    (void)event;
    const char *ssid=lv_textarea_get_text(connection_fields[0]);
    const char *url=lv_textarea_get_text(connection_fields[2]);
    /* Never replace an explicitly entered address. Only track the hostname
       while the URL still matches the previous SSID-derived suggestion. */
    if (strcmp(url, connection_last_auto_url) && url[0]) return;
    size_t length=strlen(ssid);
    if (length<7 || strcmp(ssid+length-6,".local") || length>32) return;
    for(size_t i=0;i<length;i++) {
        char ch=ssid[i];
        if(!((ch>='a'&&ch<='z')||(ch>='A'&&ch<='Z')||
             (ch>='0'&&ch<='9')||ch=='-'||ch=='_'||ch=='.')) return;
    }
    snprintf(connection_last_auto_url,sizeof(connection_last_auto_url),"http://%s/status",ssid);
    lv_textarea_set_text(connection_fields[2],connection_last_auto_url);
}

static void connection_focus(lv_event_t *event)
{
    lv_obj_t *target=lv_event_get_target(event);
    connection_edit_target=target;
    int index=target==connection_fields[0]?0:target==connection_fields[1]?1:2;
    const char *titles[]={"WI-FI NETWORK","NEW PASSWORD","STATUS ADDRESS"};
    const unsigned limits[]={32,63,255};
    lv_label_set_text(connection_edit_title,titles[index]);
    lv_textarea_set_max_length(connection_edit_input,limits[index]);
    lv_textarea_set_password_mode(connection_edit_input,index==1);
    lv_textarea_set_text(connection_edit_input,lv_textarea_get_text(target));
    lv_keyboard_set_mode(connection_keyboard,LV_KEYBOARD_MODE_TEXT_LOWER);
    lv_keyboard_set_textarea(connection_keyboard,connection_edit_input);
    lv_obj_remove_flag(connection_editor,LV_OBJ_FLAG_HIDDEN);
    lv_obj_move_foreground(connection_editor);
    lv_obj_update_layout(connection_editor);
    lv_obj_align(connection_keyboard,LV_ALIGN_TOP_LEFT,26,179);
}

static void connection_password_change(lv_event_t *e)
{
    (void)e; if(!connection_loading) connection_password_edited=true;
}
static void connection_keyboard_done(lv_event_t *e)
{
    bool apply=lv_event_get_user_data(e)!=NULL;
    if(apply && connection_edit_target) {
        if(connection_edit_target==connection_fields[1]) connection_password_edited=true;
        lv_textarea_set_text(connection_edit_target,lv_textarea_get_text(connection_edit_input));
    }
    lv_keyboard_set_textarea(connection_keyboard,NULL);
    lv_textarea_set_text(connection_edit_input,"");
    connection_edit_target=NULL;
    lv_obj_add_flag(connection_editor,LV_OBJ_FLAG_HIDDEN);
}
static void close_connection_setup(void)
{
    lv_keyboard_set_textarea(connection_keyboard,NULL);
    lv_obj_add_flag(connection_editor,LV_OBJ_FLAG_HIDDEN);
    connection_loading=true;
    for(int i=0;i<3;i++) lv_textarea_set_text(connection_fields[i],"");
    connection_loading=false;
    memset(&connection_saved,0,sizeof(connection_saved));
    if(field_locked) engage_lock(); else show_page(connection_origin?connection_origin:settings);
}

static bool connection_entry_available(void)
{
#ifdef PROTONLINK_DESKTOP
    if(live_active()) return false; /* The Mac live bridge manages its endpoint. */
#endif
    return !ui_online;
}

static void connection_setup(lv_event_t *event)
{
    (void)event;
    if(!connection_entry_available()) return;
    pl_connection_t config;
    pl_connection_load(&config);
    connection_origin=active_page;
    pl_set_unlocked(false); v2_cancel();
    for(int i=0;i<3;i++) { volume_pending[i]=false; dragging[i]=false; }
    connection_saved=config; connection_loading=true; connection_password_edited=false;
    lv_textarea_set_text(connection_fields[0], config.ssid);
    lv_textarea_set_text(connection_fields[1], config.password);
    lv_textarea_set_text(connection_fields[2], config.status_url);
    snprintf(connection_last_auto_url,sizeof(connection_last_auto_url),"http://%s/status",config.ssid);
    connection_loading=false;
    lv_textarea_set_placeholder_text(connection_fields[1],"Open network / tap to set password");
    lv_label_set_text(connection_notice,!config.ssid[0]?"Start with Scan Wi-Fi or enter your network.":
        config.password[0]?"Saved password kept for this network.":"Tap a field to edit your connection.");
    lv_keyboard_set_textarea(connection_keyboard,NULL);
    lv_obj_add_flag(connection_editor,LV_OBJ_FLAG_HIDDEN);
    show_page(connection_page);
}

static void connection_action(lv_event_t *event)
{
    if (!lv_event_get_user_data(event)) {
        close_connection_setup();
        return;
    }
    pl_connection_t config = {0};
    const char *ssid = lv_textarea_get_text(connection_fields[0]);
    const char *password = lv_textarea_get_text(connection_fields[1]);
    const char *url = lv_textarea_get_text(connection_fields[2]);
    if (strlen(ssid)>=sizeof(config.ssid) || strlen(password)>=sizeof(config.password) ||
        strlen(url)>=sizeof(config.status_url)) {
        lv_label_set_text(connection_notice, "Connection settings are too long");
        return;
    }
    strcpy(config.ssid,ssid);
    if(!connection_password_edited && !strcmp(ssid,connection_saved.ssid)) strcpy(config.password,connection_saved.password);
    else strcpy(config.password,password);
    if(strcmp(ssid,connection_saved.ssid) && !connection_password_edited && connection_saved.password[0]) {
        lv_label_set_text(connection_notice,"New network: enter password or choose OPEN WI-FI"); return;
    }
    strcpy(config.status_url,url);
    if (!pl_connection_valid(&config)) {
        lv_label_set_text(connection_notice, "Check Wi-Fi details and the http://…/status URL");
        return;
    }
    if (!pl_connection_save(&config)) {
        lv_label_set_text(connection_notice, "Could not save connection settings");
        return;
    }
    close_connection_setup();
    pl_connection_restart();
}

static void connection_open_wifi(lv_event_t *e)
{
    (void)e; connection_password_edited=true;
    lv_textarea_set_text(connection_fields[1],"");
    lv_label_set_text(connection_notice,"Open Wi-Fi selected; save to apply");
}
static void refresh_connection_tools(void)
{
#ifndef PROTONLINK_DESKTOP
    if(discovery_wait && active_page==connection_page) {
        char url[256]; int state=pl_discovery_snapshot(url,sizeof(url));
        if(state==2) { lv_textarea_set_text(connection_fields[2],url); lv_label_set_text(connection_notice,"Equipment found. Save to use endpoint."); discovery_wait=false; }
        else if(state==3) { lv_label_set_text(connection_notice,"No equipment at saved URL or gateway"); discovery_wait=false; }
    }
    if(active_page!=scan_page || !scan_page) return;
    pl_wifi_scan_t result={0};
    if(!pl_wifi_scan_snapshot(&result)) return;
    if(result.running) { lv_label_set_text(scan_notice,"Scanning nearby Wi-Fi..."); return; }
    if(result.generation!=scan_view.generation) scan_offset=0;
    scan_view=result;
    lv_label_set_text_fmt(scan_notice,result.ok?"%u networks found":"Scan unavailable / retry",result.count);
    for(unsigned i=0;i<4;i++) {
        unsigned at=scan_offset+i;
        lv_obj_set_state(scan_rows[i],LV_STATE_DISABLED,at>=result.count);
        if(at<result.count) lv_label_set_text_fmt(lv_obj_get_child(scan_rows[i],0),"%s  %d dBm %s",result.entries[at].ssid,result.entries[at].rssi,result.entries[at].secured?"LOCK":"OPEN");
        else lv_label_set_text(lv_obj_get_child(scan_rows[i],0),"—");
    }
#endif
}
static void connection_scan(lv_event_t *e)
{
    (void)e;
#ifndef PROTONLINK_DESKTOP
    if(!pl_wifi_scan_request()) { lv_label_set_text(connection_notice,"Wi-Fi scan unavailable or busy"); return; }
    scan_offset=0; show_page(scan_page);
    lv_label_set_text(scan_notice,"Scanning nearby Wi-Fi...");
    for(int i=0;i<4;i++) lv_obj_add_state(scan_rows[i],LV_STATE_DISABLED);
#else
    lv_label_set_text(connection_notice,"Scan requires physical watch");
#endif
}
static void scan_select(lv_event_t *e)
{
    unsigned i=scan_offset+(unsigned)(intptr_t)lv_event_get_user_data(e);
    if(i>=scan_view.count) return;
    pl_wifi_entry_t *entry=&scan_view.entries[i];
    bool same=!strcmp(entry->ssid,connection_saved.ssid);
    lv_textarea_set_text(connection_fields[0],entry->ssid);
    if(!same) {
        connection_loading=true; lv_textarea_set_text(connection_fields[1],""); connection_loading=false;
        connection_password_edited=!entry->secured;
        if(!entry->secured) lv_textarea_set_placeholder_text(connection_fields[1],"Open network");
        else lv_textarea_set_placeholder_text(connection_fields[1],"Enter network password");
        /* DHCP gateway is tested after joining; keep manual URL editable. */
        lv_textarea_set_text(connection_fields[2],"http://192.168.1.2/status");
    }
    show_page(connection_page);
    lv_label_set_text(connection_notice,entry->secured?"Enter password if needed; save to join":"Open Wi-Fi selected; save to join");
}
static void scan_back(lv_event_t *e) { (void)e; show_page(connection_page); }
static void scan_next(lv_event_t *e) { (void)e; scan_offset=scan_offset+4<scan_view.count?scan_offset+4:0; refresh_connection_tools(); }
static void connection_discover(lv_event_t *e)
{
    (void)e;
#ifndef PROTONLINK_DESKTOP
    if(pl_discovery_request()) { discovery_wait=true; lv_label_set_text(connection_notice,"Testing saved URL and DHCP gateway..."); }
    else lv_label_set_text(connection_notice,"Join Wi-Fi first; discovery unavailable");
#else
    lv_label_set_text(connection_notice,"Discovery requires physical watch");
#endif
}
static void create_connection_page(lv_obj_t *root)
{
    connection_page = pl_ui_page_new(root, MENU_BG);
    pl_ui_menu_title(connection_page,"PACK CONNECTION",58);
    connection_state=pl_ui_label_at(connection_page,"OFFLINE",0,61,MENU_AMBER);
    lv_obj_set_width(connection_state,410); lv_obj_set_style_text_align(connection_state,LV_TEXT_ALIGN_CENTER,0);
    lv_obj_set_style_text_font(connection_state,&pl_mono_12,0);
    const char *const labels[] = {"Wi-Fi network name", "Password (blank for open Wi-Fi)", "http://192.168.1.2/status"};
    const int limits[] = {32, 63, 255};
    for (int i=0; i<3; ++i) {
        lv_obj_t *input = lv_textarea_create(connection_page);
        connection_fields[i] = input;
        lv_obj_set_pos(input,28,85+i*48);
        lv_obj_set_size(input,354,44);
        pl_ui_menu_surface(input,MENU_CARD,8,true);
        lv_obj_set_style_text_color(input,lv_color_hex(MENU_TEXT),0);
        lv_textarea_set_one_line(input,true);
        lv_textarea_set_max_length(input,limits[i]);
        lv_textarea_set_placeholder_text(input,labels[i]);
        lv_obj_add_event_cb(input,connection_focus,LV_EVENT_CLICKED,NULL);
        if(i==0)lv_obj_add_event_cb(input,connection_ssid_changed,LV_EVENT_VALUE_CHANGED,NULL);
    }
    lv_textarea_set_password_mode(connection_fields[1],true);
    lv_textarea_set_password_show_time(connection_fields[1],0);
    lv_obj_add_event_cb(connection_fields[1],connection_password_change,LV_EVENT_VALUE_CHANGED,NULL);
    catalog_button(connection_page,"BACK",28,236,140,connection_action,0);
    catalog_button(connection_page,"SAVE & RESTART",182,236,200,connection_action,1);
    connection_notice = pl_ui_label_at(connection_page,"",28,290,MENU_AMBER);
    lv_obj_set_width(connection_notice,362);
    lv_obj_set_style_text_font(connection_notice,&pl_mono_12,0);
    catalog_button(connection_page,"OPEN WI-FI / CLEAR PASSWORD",28,320,354,connection_open_wifi,0);
    catalog_button(connection_page,"SCAN WI-FI",28,375,168,connection_scan,0);
    catalog_button(connection_page,"FIND PACK",210,375,172,connection_discover,0);
    lv_obj_t *guide=pl_ui_label_at(connection_page,
        "1. Join the GPStar network.\n2. Enter the device /status address.\n3. Save & Restart; look for PACK LIVE.\n   Field Lock stays on after restart.",28,423,MENU_TEXT);
    lv_obj_set_width(guide,354); lv_obj_set_style_text_font(guide,&pl_mono_12,0);
    connection_editor=pl_ui_page_new(connection_page,MENU_BG);
    lv_obj_add_flag(connection_editor,LV_OBJ_FLAG_CLICKABLE);
    connection_edit_title=pl_ui_label_at(connection_editor,"EDIT",0,26,MENU_TEXT);
    lv_obj_set_width(connection_edit_title,410); lv_obj_set_style_text_align(connection_edit_title,LV_TEXT_ALIGN_CENTER,0);
    connection_edit_input=lv_textarea_create(connection_editor);
    lv_obj_set_pos(connection_edit_input,34,60); lv_obj_set_size(connection_edit_input,342,54);
    pl_ui_menu_surface(connection_edit_input,MENU_CARD,8,true);
    lv_obj_set_style_text_color(connection_edit_input,lv_color_hex(MENU_TEXT),0);
    lv_obj_set_style_text_font(connection_edit_input,&lv_font_montserrat_24,0);
    lv_textarea_set_one_line(connection_edit_input,true); lv_textarea_set_password_show_time(connection_edit_input,0);
    lv_obj_set_height(catalog_button(connection_editor,"CANCEL",44,122,154,connection_keyboard_done,0),48);
    lv_obj_set_height(catalog_button(connection_editor,"DONE",212,122,154,connection_keyboard_done,1),48);
    connection_keyboard=lv_keyboard_create(connection_editor);
    pl_ui_wearable_keyboard(connection_keyboard);
    /* LVGL keyboards default to BOTTOM_MID alignment. Set both alignment
       and offsets explicitly; set_pos alone retains the inherited anchor. */
    lv_obj_set_size(connection_keyboard,358,277);
    lv_obj_align(connection_keyboard,LV_ALIGN_TOP_LEFT,26,179);
    lv_obj_add_event_cb(connection_keyboard,connection_keyboard_done,LV_EVENT_CANCEL,NULL);
    lv_obj_add_event_cb(connection_keyboard,connection_keyboard_done,LV_EVENT_READY,(void *)(intptr_t)1);
    lv_obj_add_flag(connection_editor,LV_OBJ_FLAG_HIDDEN);
    scan_page=pl_ui_page_new(root,MENU_BG); pl_ui_menu_title(scan_page,"WI-FI DISCOVERY",58);
    scan_notice=pl_ui_label_at(scan_page,"",28,75,MENU_AMBER); lv_obj_set_width(scan_notice,354);
    for(int i=0;i<4;i++) { scan_rows[i]=catalog_button(scan_page,"—",28,105+i*67,354,scan_select,i); lv_obj_set_height(scan_rows[i],58); lv_obj_set_style_text_font(scan_rows[i],&pl_mono_12,0); }
    catalog_button(scan_page,"BACK",28,390,110,scan_back,0);
    catalog_button(scan_page,"NEXT",150,390,110,scan_next,0);
    catalog_button(scan_page,"RESCAN",272,390,110,connection_scan,0);
}

static void create_catalog_pages(lv_obj_t *root)
{
    catalog_tools=subsystem_page(root,"TRACK TOOLS",library);
    catalog_editor=pl_ui_page_new(root,MENU_BG);
    pl_ui_menu_panel(catalog_editor,0,0,410,51,MENU_BAR,0,false);
    catalog_button(catalog_tools,"EDIT CURRENT TRACK TITLE",24,79,362,editor_button,EDIT_TITLE);
    catalog_button(catalog_tools,"IMPORT TITLES",24,130,362,editor_button,EDIT_IMPORT);
    catalog_button(catalog_tools,"SYNC DEVICE TITLES",24,181,362,sync_titles,0);
    catalog_notice=pl_ui_label_at(catalog_tools,"",24,235,0xe6b75e);
    lv_obj_set_width(catalog_notice,362);
    profile_label=pl_ui_label_at(catalog_tools,"",24,265,0x8bd89f);
    lv_obj_set_width(profile_label,362);
    catalog_button(catalog_tools,"NEXT PACK PROFILE",24,309,178,switch_profile,0);
    catalog_button(catalog_tools,"RENAME PROFILE",208,309,178,editor_button,EDIT_PROFILE);
    pl_ui_label_at(catalog_tools,"PLAYLISTS / TAP TO OPEN, HOLD TO EDIT",24,366,MENU_MUTED);
    lv_obj_add_flag(catalog_tools,LV_OBJ_FLAG_SCROLLABLE);
    lv_obj_set_scroll_dir(catalog_tools,LV_DIR_VER);
    for(int i=0;i<PL_PLAYLIST_LIMIT;i++) {
        playlist_buttons[i]=catalog_button(catalog_tools,"",24,393+52*i,362,choose_playlist,i);
        lv_obj_set_height(playlist_buttons[i],46);
        lv_obj_remove_event_cb(playlist_buttons[i],choose_playlist);
        lv_obj_add_event_cb(playlist_buttons[i],choose_playlist,LV_EVENT_SHORT_CLICKED,(void *)(intptr_t)i);
        lv_obj_add_event_cb(playlist_buttons[i],choose_playlist,LV_EVENT_LONG_PRESSED,(void *)(intptr_t)i);
    }
    edit_prompt=pl_ui_label_at(catalog_editor,"",24,30,0xd2d6cd);
    edit_value=lv_textarea_create(catalog_editor);
    lv_obj_set_pos(edit_value,24,63);
    lv_obj_set_size(edit_value,362,101);
    pl_ui_menu_surface(edit_value,MENU_CARD,8,true);
    lv_obj_set_style_text_color(edit_value,lv_color_hex(MENU_TEXT),0);
    lv_obj_add_event_cb(edit_value,editor_focus,LV_EVENT_FOCUSED,NULL);
    lv_obj_add_event_cb(edit_value,editor_focus,LV_EVENT_CLICKED,NULL);
    edit_ids=lv_textarea_create(catalog_editor);
    lv_obj_set_pos(edit_ids,24,121);
    lv_obj_set_size(edit_ids,362,43);
    pl_ui_menu_surface(edit_ids,MENU_CARD,8,true);
    lv_obj_set_style_text_color(edit_ids,lv_color_hex(MENU_TEXT),0);
    lv_textarea_set_one_line(edit_ids,true);
    lv_textarea_set_max_length(edit_ids,PL_PLAYLIST_TRACKS*6);
    lv_obj_add_event_cb(edit_ids,editor_focus,LV_EVENT_FOCUSED,NULL);
    lv_obj_add_event_cb(edit_ids,editor_focus,LV_EVENT_CLICKED,NULL);
    catalog_button(catalog_editor,"BACK",24,186,174,editor_action,0);
    catalog_button(catalog_editor,"APPLY",212,186,174,editor_action,1);
    edit_keyboard=lv_keyboard_create(catalog_editor);
    lv_obj_set_size(edit_keyboard,358,243);
    pl_ui_menu_surface(edit_keyboard,MENU_BAR,0,false);
    lv_obj_set_style_bg_color(edit_keyboard,lv_color_hex(MENU_CARD),LV_PART_ITEMS);
    lv_obj_set_style_border_color(edit_keyboard,lv_color_hex(MENU_EDGE),LV_PART_ITEMS);
    lv_obj_set_style_text_color(edit_keyboard,lv_color_hex(MENU_TEXT),LV_PART_ITEMS);
    pl_ui_wearable_keyboard(edit_keyboard);
    lv_obj_align(edit_keyboard,LV_ALIGN_TOP_LEFT,26,221);
    lv_obj_add_event_cb(edit_keyboard,editor_action,LV_EVENT_READY,(void *)(intptr_t)1);
    lv_obj_add_event_cb(edit_keyboard,editor_action,LV_EVENT_CANCEL,NULL);
    catalog_button(library,"SEARCH",30,141,170,editor_button,EDIT_SEARCH);
    navigation(library,"TRACK TOOLS",210,138,170,catalog_tools);
    refresh_profiles();
}

/* V2 uses the same command queue; visual selection follows telemetry only. */
static const char *v2_names[]={"PACK","AUDIO","MUSIC","STREAM","MORE"};
static const char *v2_stream_names[]={"Proton Stream","Stasis Stream","Slime Tether","Meson Collider","Spectral Stream","Halloween","Christmas","Custom Spectral"};
static const uint32_t v2_colors[]={0xf18b53,0x65cfff,0x80dd70,0xe9c558,0xb49af3,0xf8a14a,0xff6256,0xef9bd8};
static lv_obj_t *v2_landing(void)
{
    lv_obj_t *pages[]={v2_pack,approved_audio,approved_music,stream_page,approved_more};
    return pages[v2_home<5?v2_home:2];
}

static void profile_cancel(void)
{
    if(custom_hold>=0) {
        profile_control_t *control=&profile_controls[custom_hold];
        if(control->bar) lv_bar_set_value(control->bar,0,LV_ANIM_OFF);
    }
    custom_hold=-1;
}

static bool profile_snapshot(pl_profile_slot_t slot,protonlink_status_t *s)
{
    return active_page==profile_controls[slot].page && !field_locked && pl_is_unlocked() &&
           !pl_busy() && protonlink_snapshot(s) &&
           pl_profile_action_available(pl_profile_bindings[slot],s,true,false);
}

static void profile_dispatch(pl_profile_slot_t slot,const protonlink_status_t *s,unsigned elapsed)
{
    notice=pl_profile_action_dispatch(pl_profile_bindings[slot],s,true,false,elapsed)
           ?"REQUEST QUEUED":"REQUEST BLOCKED";
    notice_at=lv_tick_get();
}

static void profile_event(lv_event_t *e)
{
    pl_profile_slot_t slot=(pl_profile_slot_t)(uintptr_t)lv_event_get_user_data(e);
    lv_event_code_t code=lv_event_get_code(e);
    unsigned duration=pl_profile_action_hold(pl_profile_bindings[slot]);
    protonlink_status_t s={0};
    if(!duration) {
        if(code==LV_EVENT_CLICKED && profile_snapshot(slot,&s)) profile_dispatch(slot,&s,0);
        return;
    }
    if(code==LV_EVENT_PRESSED && profile_snapshot(slot,&s)) {
        v2_cancel();
        custom_hold=slot;
        custom_hold_start=lv_tick_get();
        point_now(&custom_origin);
    } else if(custom_hold==(int)slot && code==LV_EVENT_PRESSING) {
        lv_point_t p;
        point_now(&p);
        int dx=p.x-custom_origin.x,dy=p.y-custom_origin.y;
        if(dx*dx+dy*dy>18*18) profile_cancel();
    } else if(custom_hold==(int)slot && (code==LV_EVENT_RELEASED || code==LV_EVENT_PRESS_LOST)) {
        profile_cancel();
    }
}

static void profile_tick(void)
{
    if(custom_hold<0) return;
    pl_profile_slot_t slot=(pl_profile_slot_t)custom_hold;
    protonlink_status_t s={0};
    if(!profile_snapshot(slot,&s)) {profile_cancel();return;}
    const unsigned duration=pl_profile_action_hold(pl_profile_bindings[slot]);
    const unsigned elapsed=lv_tick_elaps(custom_hold_start);
    lv_bar_set_value(profile_controls[slot].bar,elapsed>=duration?100:(int)(elapsed*100/duration),LV_ANIM_OFF);
    if(elapsed>=duration) {
        profile_cancel();
        profile_dispatch(slot,&s,elapsed);
    }
}

static bool profile_attach(pl_profile_slot_t slot,lv_obj_t *button,lv_obj_t *page,
                           pl_pack_rect_t rect,lv_obj_t *bar)
{
    const pl_pack_binding_t binding=pl_profile_bindings[slot];
    const lv_image_dsc_t *art=pl_profile_pictures[slot];
    if(binding==PL_BIND_DEFAULT && !art) return false;
    profile_control_t *control=&profile_controls[slot];
    control->button=button;
    control->page=page;
    control->bar=bar;
    lv_obj_set_style_radius(button,8,0);
    lv_obj_set_style_clip_corner(button,true,0);
    lv_obj_set_style_bg_color(button,lv_color_hex(0x080b08),0);
    lv_obj_set_style_bg_opa(button,LV_OPA_COVER,0);
    lv_obj_set_style_bg_opa(button,LV_OPA_90,LV_STATE_PRESSED);
    lv_obj_set_style_bg_opa(button,LV_OPA_COVER,LV_STATE_DISABLED);
    if(art) {
        lv_obj_t *image=control->image=lv_image_create(button);
        lv_image_set_src(image,art);
        lv_obj_set_pos(image,0,0);
        lv_obj_remove_flag(image,LV_OBJ_FLAG_CLICKABLE|LV_OBJ_FLAG_SCROLLABLE);
    }
    lv_obj_set_style_opa(lv_obj_get_child(button,0),LV_OPA_TRANSP,0);
    if(binding!=PL_BIND_DEFAULT) {
        const char *caption=rect.w<60?pl_profile_compact_caption(binding):pl_pack_button_caption(binding);
        lv_obj_t *label=pl_ui_label_at(button,caption,4,0,MENU_TEXT);
        lv_obj_set_width(label,rect.w-8);
        lv_obj_set_style_text_font(label,&pl_mono_12,0);
        lv_obj_set_style_text_align(label,LV_TEXT_ALIGN_CENTER,0);
        lv_obj_set_style_bg_color(label,lv_color_black(),0);
        lv_obj_set_style_bg_opa(label,LV_OPA_80,0);
        lv_obj_remove_flag(label,LV_OBJ_FLAG_CLICKABLE|LV_OBJ_FLAG_SCROLLABLE);
        lv_label_set_long_mode(label,LV_LABEL_LONG_WRAP);
        lv_obj_align(label,art?LV_ALIGN_BOTTOM_MID:LV_ALIGN_CENTER,0,art?-6:0);
        if(pl_profile_action_hold(binding) && !control->bar)
            control->bar=pl_ui_progress_at(button,rect.w-12,-5,0xedc261);
        lv_obj_add_event_cb(button,profile_event,LV_EVENT_ALL,(void *)(uintptr_t)slot);
    }
    if(control->bar) lv_obj_move_foreground(control->bar);
    return binding!=PL_BIND_DEFAULT;
}

static void profile_refresh(const protonlink_status_t *s,bool armed,bool busy)
{
    for(int i=0;i<PL_SLOT_OTHER_COUNT;i++) {
        profile_control_t *control=&profile_controls[i];
        if(!control->button) continue;
        if(pl_profile_bindings[i]!=PL_BIND_DEFAULT)
            lv_obj_set_state(control->button,LV_STATE_DISABLED,
                !pl_profile_action_available(pl_profile_bindings[i],s,armed&&!field_locked,busy));
        bool disabled=lv_obj_has_state(control->button,LV_STATE_DISABLED);
        if(control->image) {
            lv_obj_set_style_image_recolor(control->image,lv_color_black(),0);
            lv_obj_set_style_image_recolor_opa(control->image,disabled?LV_OPA_60:LV_OPA_TRANSP,0);
        }
        if(pl_profile_bindings[i]!=PL_BIND_DEFAULT)
            lv_obj_set_style_bg_opa(control->button,LV_OPA_COVER,0);
    }
}

static void v2_cancel(void)
{
#ifdef PL_WORKSHOP_HEADER
    pl_workshop_cancel();
#endif
    profile_cancel();
    v2_hold=-1;
    for(int i=0;i<8;i++) if(v2_stream_bars[i]) lv_bar_set_value(v2_stream_bars[i],0,LV_ANIM_OFF);
    for(int i=0;i<3;i++) if(v2_pack_bars[i]) lv_bar_set_value(v2_pack_bars[i],0,LV_ANIM_OFF);
}
static lv_obj_t *v2_target(int i)
{
    return i<8?option_buttons[PL_OPT_PROTON+i]:v2_pack_buttons[i-8];
}
static unsigned v2_hold_time(int i)
{
    return i<8 ? PL_PACK_COMMAND_HOLD_MS : pl_pack_button_hold(i-8,pl_pack_bindings[i-8]);
}
static bool v2_pack_dispatch(int i,unsigned elapsed)
{
    protonlink_status_t s={0};
    if(active_page!=v2_pack || field_locked || !pl_is_unlocked() || pl_busy() ||
       !protonlink_snapshot(&s)) return false;
    return pl_pack_button_dispatch(i,pl_pack_bindings[i],&s,true,false,elapsed);
}
static void v2_hold_event(lv_event_t *e)
{
    int i=(int)(intptr_t)lv_event_get_user_data(e);
    lv_event_code_t code=lv_event_get_code(e);
    unsigned duration=v2_hold_time(i);
    if(!duration) {
        if(code==LV_EVENT_CLICKED && i>=8 && !lv_obj_has_state(v2_target(i),LV_STATE_DISABLED)) {
            notice=v2_pack_dispatch(i-8,0)?"REQUEST QUEUED":"REQUEST BLOCKED"; notice_at=lv_tick_get();
        }
        return;
    }
    if(code==LV_EVENT_PRESSED) {
        if(field_locked || !pl_is_unlocked() || pl_busy() || lv_obj_has_state(v2_target(i),LV_STATE_DISABLED)) return;
        v2_hold=i; v2_hold_start=lv_tick_get(); point_now(&v2_origin);
    } else if(v2_hold==i && code==LV_EVENT_PRESSING) {
        lv_point_t p; point_now(&p); int dx=p.x-v2_origin.x,dy=p.y-v2_origin.y;
        if(dx*dx+dy*dy>18*18) v2_cancel();
    } else if(v2_hold==i && (code==LV_EVENT_RELEASED || code==LV_EVENT_PRESS_LOST)) v2_cancel();
}
static void v2_tick(void)
{
#ifdef PL_WORKSHOP_HEADER
    pl_workshop_tick();
#endif
    profile_tick();
    if(v2_hold<0) return;
    int i=v2_hold;
    protonlink_status_t s={0};
    if(field_locked || !pl_is_unlocked() || pl_busy() || !protonlink_snapshot(&s) ||
       lv_obj_has_state(v2_target(i),LV_STATE_DISABLED) ||
       (i<8?active_page!=stream_page:active_page!=v2_pack)) { v2_cancel(); return; }
    unsigned elapsed=lv_tick_elaps(v2_hold_start),duration=v2_hold_time(i);
    lv_bar_set_value(i<8?v2_stream_bars[i]:v2_pack_bars[i-8],
                     !duration||elapsed>=duration?100:(int)(elapsed*100/duration),LV_ANIM_OFF);
    if(elapsed<duration) return;
    v2_cancel();
    bool ok=i<8?(pl_option_path(PL_OPT_PROTON+i,&s) && pl_request_option(PL_OPT_PROTON+i)):
        v2_pack_dispatch(i-8,elapsed);
    notice=ok?"REQUEST QUEUED":"REQUEST BLOCKED"; notice_at=lv_tick_get();
}
static void v2_play_event(lv_event_t *e)
{
    (void)e; protonlink_status_t s={0};
    if(field_locked || !pl_is_unlocked() || pl_busy() || !protonlink_snapshot(&s) || !s.music_known) return;
    pl_action_t action=s.playing?PL_PAUSE_RESUME:PL_PLAY_STOP;
    notice=pl_request(action)?"REQUEST QUEUED":"REQUEST BLOCKED"; notice_at=lv_tick_get();
}
static void v2_stop_event(lv_event_t *e)
{
    (void)e; protonlink_status_t s={0};
    if(field_locked || !pl_is_unlocked() || pl_busy() || !protonlink_snapshot(&s) || !s.music_known || !s.playing) return;
    notice=pl_request(PL_PLAY_STOP)?"REQUEST QUEUED":"REQUEST BLOCKED"; notice_at=lv_tick_get();
}
static void v2_home_event(lv_event_t *e)
{
    if(field_locked) return;
    v2_home=(unsigned)(intptr_t)lv_event_get_user_data(e);
    save_preferences();
}
/* The graphics are exported from the visual editor, not recreated here.
 * LVGL buttons provide independent, authoritative hit testing and safety. */
static void pack_image_state_set(int i,int state)
{
    if(pack_image_state[i]==state) return;
    lv_image_set_src(pack_command_images[i],pl_pack_command_images[i][state]);
    pack_image_state[i]=state;
}
static void pack_visual_event(lv_event_t *e)
{
    int i=(int)(intptr_t)lv_event_get_user_data(e);
    lv_event_code_t code=lv_event_get_code(e);
    if(code!=LV_EVENT_PRESSED && code!=LV_EVENT_RELEASED && code!=LV_EVENT_PRESS_LOST) return;
    pack_image_state_set(i,lv_obj_has_state(v2_pack_buttons[i],LV_STATE_DISABLED)?2:
                           code==LV_EVENT_PRESSED?1:0);
}
static lv_obj_t *pack_hit(lv_obj_t *page,pl_pack_rect_t rect,const char *name)
{
    lv_obj_t *b=lv_button_create(page);
    lv_obj_remove_style_all(b);
    lv_obj_set_pos(b,rect.x,rect.y);
    lv_obj_set_size(b,rect.w,rect.h);
    lv_obj_set_style_pad_all(b,0,0);
    lv_obj_remove_flag(b,LV_OBJ_FLAG_SCROLLABLE|LV_OBJ_FLAG_GESTURE_BUBBLE);
    /* Keep a semantic label for the existing pointer test harness. Artwork
       already contains the visible lettering. */
    lv_obj_t *label=lv_label_create(b);
    lv_label_set_text(label,name);
    lv_obj_set_style_opa(label,LV_OPA_TRANSP,0);
    lv_obj_remove_flag(label,LV_OBJ_FLAG_CLICKABLE);
    lv_obj_center(label);
    return b;
}
static lv_obj_t *art_button(lv_obj_t *page,pl_pack_rect_t rect,const char *caption,
                            uint32_t color,lv_event_cb_t callback,void *data)
{
    lv_obj_t *button=pack_hit(page,rect,caption);
    lv_obj_set_style_radius(button,8,0);
    lv_obj_set_style_bg_color(button,lv_color_black(),0);
    lv_obj_set_style_bg_opa(button,LV_OPA_30,LV_STATE_PRESSED);
    lv_obj_set_style_bg_opa(button,LV_OPA_50,LV_STATE_DISABLED);
    lv_obj_t *label=lv_obj_get_child(button,0);
    lv_obj_set_style_opa(label,LV_OPA_COVER,0);
    lv_obj_set_style_text_font(label,&pl_mono_12,0);
    lv_obj_set_style_text_color(button,lv_color_hex(color),0);
    lv_obj_set_style_text_color(button,lv_color_hex(0x8b9690),LV_STATE_DISABLED);
    if(callback) lv_obj_add_event_cb(button,callback,LV_EVENT_CLICKED,data);
    return button;
}

static lv_obj_t *connection_entry(lv_obj_t *page,pl_pack_rect_t rect,
                                  const lv_image_dsc_t *art,bool tile)
{
    lv_obj_t *button=art_button(page,rect,"CONNECTION",MENU_TEXT,connection_setup,NULL);
    lv_obj_set_style_bg_image_src(button,art,0);
    lv_obj_set_style_bg_image_recolor(button,lv_color_black(),0);
    lv_obj_set_style_bg_image_recolor_opa(button,LV_OPA_30,LV_STATE_PRESSED);
    lv_obj_t *label=lv_obj_get_child(button,0);
    lv_obj_set_style_text_font(label,&pl_mono_16,0);
    if(tile) lv_obj_align(label,LV_ALIGN_CENTER,0,16);
    return button;
}

static void pack_live_text(lv_obj_t *label,const char *value)
{
    if(strcmp(lv_label_get_text(label),value)) lv_label_set_text(label,value);
}
static void watch_header(lv_obj_t *label,const char *text,bool low)
{
    if(!label) return;
    /* Keep the warning readable over the themed artwork without adding
       interactive elements or changing any command targets. */
    if(strcmp(lv_label_get_text(label),text)) lv_label_set_text(label,text);
    const lv_font_t *font=convention_display?&pl_mono_16:&pl_mono_12;
    uint32_t color=low?0xffca6a:convention_display?0xffffff:0x91f59a;
    lv_opa_t opacity=convention_display || low?LV_OPA_COVER:LV_OPA_TRANSP;
    if(lv_obj_get_style_text_font(label,0)!=font) lv_obj_set_style_text_font(label,font,0);
    if(!lv_color_eq(lv_obj_get_style_text_color(label,0),lv_color_hex(color)))
        lv_obj_set_style_text_color(label,lv_color_hex(color),0);
    if(lv_obj_get_style_bg_opa(label,0)!=opacity) {
        lv_obj_set_style_bg_color(label,lv_color_black(),0);
        lv_obj_set_style_bg_opa(label,opacity,0);
    }
}

static void pack_watch_refresh(const char *link)
{
    char wifi[32]="WI-FI --",power[24]="BAT --",line[68];
    bool low=false;
#ifndef PROTONLINK_DESKTOP
    int dbm;
    if(pl_wifi_signal(&dbm)) snprintf(wifi,sizeof(wifi),"%d dBm",dbm);
    pl_power_t p=pl_power_snapshot();
    low=pl_power_low(p);
    if(pl_power_has_percent(p))
        snprintf(power,sizeof(power),"%s %d%%",low?"WATCH LOW":p.charging?"CHG":"BAT",p.percent);
    else if(p.valid && p.usb && !p.present) snprintf(power,sizeof(power),"USB");
#else
    snprintf(wifi,sizeof(wifi),ui_online?"SIM LINK":"SIM OFF");
    snprintf(power,sizeof(power),"SIM BAT 78%%");
#endif
    snprintf(line,sizeof(line),"%s  |  %s",ui_online&&!convention_display&&active_page!=field?wifi:link,power);
    watch_header(pack_watch_status,line,low);
    bool show_connection=connection_entry_available();
    for(int i=0;i<3;i++) {
        if(show_connection) lv_obj_remove_flag(connection_entries[i],LV_OBJ_FLAG_HIDDEN);
        else lv_obj_add_flag(connection_entries[i],LV_OBJ_FLAG_HIDDEN);
    }
    for(int i=0;i<APPROVED_COUNT;i++)
        watch_header(approved_watch[i],i==APPROVED_FIELD && show_connection ? (low?"LOW BAT":link) : line,low);
    watch_header(field_link_state,line,low);
}
enum { PACK_STATUS_GAP=6 };
static int pack_status_top(pl_pack_rect_t status)
{
    /* Both text slots live inside the same artwork window. */
    return status.y+(status.h-2*pl_mono_24.line_height-PACK_STATUS_GAP-pl_mono_12.line_height)/2;
}

static void v2_refresh(const protonlink_status_t *s,bool armed,bool busy)
{
    if(!v2_pack) return;
    bool alarm=ui_online && (s->lockout || !strcmp(s->cyclotron,"Critical") || !strcmp(s->cyclotron,"Warning") || !strcmp(s->temperature,"Venting"));
    char last_seen[16];
    bool seen=false;
    unsigned age=0;
    pl_link_stage_t stage=PL_LINK_UNAVAILABLE;
#ifndef PROTONLINK_DESKTOP
    if(!ui_online) {
        seen=pl_last_status_age(&age);
        stage=pl_link_stage();
    }
#endif
    const char *link=pl_link_caption(stage,ui_online,seen,age,last_seen,sizeof(last_seen));
    const char *blocked=pl_link_controls(ui_online,field_locked,armed,busy);
    const char *details=blocked;
    if(!blocked) {
        if(notice && lv_tick_elaps(notice_at)<2500) details=notice;
        else if(!s->transition_known && !s->legacy_superhero) details="PACK STATE UNSUPPORTED";
        else if(alarm || s->ramping) details="PACK NOT READY";
        else if(s->firing) details="FIRING / CONTROLS WAIT";
        else if(!pl_command_path(s->pack_on?PL_STOP:PL_START,s)) details="PACK NOT READY";
        else if(pl_pack_bindings[0]!=PL_BIND_DEFAULT || pl_pack_bindings[1]!=PL_BIND_DEFAULT ||
                pl_pack_bindings[2]!=PL_BIND_DEFAULT) details="BUTTON PROFILE";
        else details=s->pack_on?"PACK ON / START BLOCKED":"START ONLY / PACK OFF";
    }
    pack_live_text(v2_pack_caption,details);
    lv_obj_set_style_text_color(v2_pack_caption,lv_color_hex(alarm?MENU_ALERT:MENU_MUTED),0);
    if(active_page==v2_pack) {
        const char *status=!ui_online?link:alarm?"CHECK EQUIPMENT":
                          s->firing?"FIRING":s->pack_on?"PACK ACTIVE":"PACK STANDBY";
        char readout[64];
        if(!ui_online && seen) snprintf(readout,sizeof(readout),"STATUS STALE\n%s",link);
        else if(ui_online && s->power_level>=1 && s->power_level<=5)
            snprintf(readout,sizeof(readout),"%s\nPOWER LEVEL %d",status,s->power_level);
        else snprintf(readout,sizeof(readout),"%s",status);
        /* Center single-line messages in the two-line slot above the caption. */
        const int top=pack_status_top(pl_pack_live_rects[1]);
        lv_obj_set_y(v2_status,top+(strchr(readout,'\n')?0:pl_mono_24.line_height/2));
        pack_live_text(v2_status,readout);
        lv_obj_set_style_text_color(v2_status,lv_color_hex(alarm?MENU_ALERT:!ui_online?MENU_AMBER:0x91f59a),0);
    }
    pack_watch_refresh(link);
    for(int i=0;i<3;i++) {
        bool disabled=!pl_pack_button_available(i,pl_pack_bindings[i],s,armed&&!field_locked,busy);
        lv_obj_set_state(v2_pack_buttons[i],LV_STATE_DISABLED,disabled);
        pack_image_state_set(i,disabled?2:lv_obj_has_state(v2_pack_buttons[i],LV_STATE_PRESSED)?1:0);
    }
    lv_obj_set_state(v2_stop,LV_STATE_DISABLED,!armed || busy || !s->playing || !pl_command_path(PL_PLAY_STOP,s));
    static const char *names[]={"PROTON","STASIS","SLIME","MESON","RAINBOW","HALLOWEEN","CHRISTMAS","CUSTOM"};
    int active=-1;
    for(int i=0;i<8;i++) {
        lv_obj_t *b=option_buttons[PL_OPT_PROTON+i];
        bool selected=ui_online && !strcmp(s->stream,v2_stream_names[i]);
        if(selected) active=i;
        lv_obj_set_style_border_color(b,lv_color_hex(v2_colors[i]),0);
        lv_obj_set_style_border_width(b,selected && pl_profile_bindings[PL_SLOT_STREAM_PROTON+i]==PL_BIND_DEFAULT?3:0,0);
        lv_obj_set_style_bg_opa(b,armed && pl_option_path(PL_OPT_PROTON+i,s)?LV_OPA_TRANSP:LV_OPA_20,0);
        lv_obj_set_state(b,LV_STATE_DISABLED,!armed || busy || !pl_option_path(PL_OPT_PROTON+i,s));
    }
    pack_live_text(approved_stream_name,active>=0?names[active]:ui_online?"UNKNOWN":"LINK LOST");
    const uint32_t color=active>=0?v2_colors[active]:MENU_MUTED;
    lv_obj_set_style_text_color(approved_stream_name,lv_color_hex(color),0);
    lv_obj_set_style_bg_color(approved_stream_beam,lv_color_hex(color),0);
    for(int i=0;i<5;i++) lv_obj_set_style_border_color(v2_home_buttons[i],lv_color_hex(v2_home==(unsigned)i?MENU_ACTIVE:MENU_EDGE),0);
}
static lv_obj_t *approved_background(lv_obj_t *page,const lv_image_dsc_t *image,int slot)
{
    lv_obj_t *background=lv_image_create(page);
    lv_image_set_src(background,image);
    lv_obj_remove_flag(background,LV_OBJ_FLAG_CLICKABLE);
    approved_watch[slot]=pl_ui_label_at(page,"",126,33,0x91f59a);
    return page;
}

static void approved_nav(lv_obj_t *page,pl_pack_rect_t rect,const char *name,lv_obj_t *destination)
{
    lv_obj_t *button=pack_hit(page,rect,name);
    lv_obj_add_event_cb(button,nav_event,LV_EVENT_CLICKED,destination);
}

static void approved_library(lv_event_t *e)
{
    (void)e;
    if(field_locked) return;
    library_playlist=-1;
    favorites_only=false;
    library_search[0]=0;
    library_offset=library_current>=library_first?(library_current-library_first)/7*7:0;
    update_library();
    show_page(library);
}

static void select_sensor_page(unsigned index)
{
    sensor_page=index;
    for(unsigned i=0;i<3;i++) {
        if(i==index) lv_obj_remove_flag(sensor_panes[i],LV_OBJ_FLAG_HIDDEN);
        else lv_obj_add_flag(sensor_panes[i],LV_OBJ_FLAG_HIDDEN);
    }
    lv_label_set_text_fmt(sensor_count,"%u / 3",index+1);
    lv_obj_set_state(sensor_previous,LV_STATE_DISABLED,index==0);
    lv_obj_set_state(sensor_next,LV_STATE_DISABLED,index==2);
}

#ifdef PL_WORKSHOP_HEADER
static void workshop_route(int route)
{
    if(field_locked || active_page!=pl_workshop_page_obj()) return;
    if(route>=0) {
        if(pl_workshop_select((unsigned)route)) {
            show_page_stock(pl_workshop_page_obj());
            refresh(NULL);
        } else show_page_stock(approved_more);
        return;
    }
    switch(route) {
    case PL_WORKSHOP_STOCK_PACK: show_page_stock(v2_pack); break;
    case PL_WORKSHOP_AUDIO: show_page_stock(approved_audio); break;
    case PL_WORKSHOP_MUSIC: show_page_stock(approved_music); break;
    case PL_WORKSHOP_MORE: show_page_stock(approved_more); break;
    case PL_WORKSHOP_STREAM: show_page_stock(stream_page); break;
    case PL_WORKSHOP_SENSORS: select_sensor_page(0); show_page_stock(sensor_screen); break;
    case PL_WORKSHOP_POWER: select_sensor_page(2); show_page_stock(sensor_screen); break;
    case PL_WORKSHOP_SETTINGS: show_page_stock(settings); break;
    case PL_WORKSHOP_CONNECTION: connection_setup(NULL); break;
    case PL_WORKSHOP_LOCK: engage_lock(); break;
    case PL_WORKSHOP_LIBRARY: approved_library(NULL); break;
    default: break;
    }
}
#endif

static void open_sensor_page(lv_event_t *event)
{
    if(field_locked) return;
    select_sensor_page((unsigned)(uintptr_t)lv_event_get_user_data(event));
    show_page(sensor_screen);
}

static void turn_sensor_page(lv_event_t *event)
{
    if(field_locked) return;
    int next=(int)sensor_page+(int)(intptr_t)lv_event_get_user_data(event);
    if(next>=0 && next<3) {
        select_sensor_page((unsigned)next);
        refresh(NULL);
    }
}

static void approved_create(lv_obj_t *root)
{
    approved_music=approved_background(pl_ui_page_new(root,0),&pl_approved_music,APPROVED_MUSIC);
    approved_more=approved_background(pl_ui_page_new(root,0),&pl_approved_more,APPROVED_MORE);
    audio_options=approved_background(pl_ui_page_new(root,0),&pl_approved_audio_options,APPROVED_AUDIO_OPTIONS);
    sensor_screen=pl_ui_page_new(root,0);
    approved_sensors=sensor_panes[0]=pl_ui_page_new(sensor_screen,0);
    sensor_panes[1]=pl_ui_page_new(sensor_screen,0);
    approved_power=sensor_panes[2]=pl_ui_page_new(sensor_screen,0);
    for(int i=0;i<3;i++) {
        lv_obj_t *art=lv_image_create(sensor_panes[i]);
        lv_image_set_src(art,i==2?&pl_approved_power:&pl_approved_sensors);
        lv_obj_remove_flag(art,LV_OBJ_FLAG_CLICKABLE);
    }
    approved_watch[APPROVED_SENSORS]=pl_ui_label_at(sensor_screen,"",126,33,0x91f59a);
    approved_track=pl_ui_label_at(approved_music,"",58,153,MENU_ACTIVE);
    lv_obj_set_width(approved_track,294);
    lv_obj_set_style_text_font(approved_track,&pl_mono_16,0);
    lv_label_set_long_mode(approved_track,LV_LABEL_LONG_DOT);
    approved_music_state=pl_ui_label_at(approved_music,"",58,191,MENU_ACTIVE);
    approved_music_notice=pl_ui_label_at(approved_music,"",58,216,MENU_AMBER);
    lv_obj_set_width(approved_music_notice,294);
    lv_obj_set_style_text_font(approved_music_notice,&pl_mono_12,0);
    lv_label_set_long_mode(approved_music_notice,LV_LABEL_LONG_DOT);
    for(int i=PL_OPT_MUTE;i<=PL_OPT_SHUFFLE;i++) music_option_button(i);
    lv_obj_t **targets[]={&approved_music_keys[0],&approved_music_keys[1],&v2_stop,&approved_music_keys[2]};
    const char *captions[]={"PREVIOUS","PLAY / PAUSE","STOP","NEXT"};
    const lv_event_cb_t callbacks[]={command,v2_play_event,v2_stop_event,command};
    const intptr_t arguments[]={PL_PREVIOUS,0,0,PL_NEXT};
    for(int i=0;i<4;i++) {
        pl_pack_rect_t rect=pl_approved_music_transport[i];
        lv_obj_t *button=*targets[i]=art_button(approved_music,rect,captions[i],
                                                i==1?0xa8edac:MENU_TEXT,NULL,NULL);
        if(!profile_attach(PL_SLOT_MUSIC_PREVIOUS+i,button,approved_music,rect,NULL))
            lv_obj_add_event_cb(button,callbacks[i],LV_EVENT_CLICKED,(void *)arguments[i]);
    }
    lv_obj_t *tracks=pack_hit(approved_music,pl_approved_music_library[0],"TRACK LIST");
    lv_obj_add_event_cb(tracks,approved_library,LV_EVENT_CLICKED,NULL);
    approved_nav(approved_more,pl_approved_more_keys[0],"STREAM",stream_page);
    lv_obj_t *sensors=pack_hit(approved_more,pl_approved_more_keys[1],"SENSORS");
    lv_obj_add_event_cb(sensors,open_sensor_page,LV_EVENT_CLICKED,NULL);
    lv_obj_t *power=pack_hit(approved_more,pl_approved_more_keys[2],"POWER");
    lv_obj_add_event_cb(power,open_sensor_page,LV_EVENT_CLICKED,(void *)(uintptr_t)2);
    approved_nav(approved_more,pl_approved_more_keys[3],"SETUP",settings);
    for(int i=0;i<4;i++) {
        pl_pack_rect_t r=pl_approved_sensor_fields[i];
        static const char *names[]={"PACK BATTERY","PACK TEMP","WAND CURRENT","STREAM WINDOW"};
        lv_obj_t *card=pl_ui_menu_panel(approved_sensors,r.x,r.y,r.w,r.h,0x061806,8,true);
        if(i==1) {
            pack_temp_card=card;
            lv_obj_add_flag(card,LV_OBJ_FLAG_HIDDEN);
        }
        pl_ui_label_at(card,names[i],8,7,MENU_ACTIVE);
        approved_sensor_values[i]=pl_ui_label_at(card,"--",8,31,MENU_ACTIVE);
        lv_obj_set_style_text_font(approved_sensor_values[i],&pl_mono_24,0);
    }
    static const char *power_names[]={"WATCH BATTERY","VOLTAGE","USB POWER","CHARGE STATE","PMIC TEMP","SYSTEM TEMP"};
    for(int i=0;i<6;i++) {
        pl_pack_rect_t r=pl_approved_power_fields[i];
        lv_obj_t *row=pl_ui_menu_panel(approved_power,r.x,r.y,r.w,r.h,0x041004,0,false);
        pl_ui_label_at(row,power_names[i],2,2,MENU_ACTIVE);
        approved_power_values[i]=pl_ui_label_at(row,i==5?"NOT MEASURED":"UNAVAILABLE",2,i==0?22:2,MENU_ACTIVE);
        if(i!=0) lv_obj_align(approved_power_values[i],LV_ALIGN_TOP_RIGHT,-2,2);
    }
}

static void v2_create(lv_obj_t *root)
{
    v2_pack=pl_ui_page_new(root,0x000000);
    approved_create(root);
    lv_obj_t *background=lv_image_create(v2_pack);
    lv_image_set_src(background,&pl_pack_background);
    lv_obj_set_pos(background,0,0);
    lv_obj_remove_flag(background,LV_OBJ_FLAG_CLICKABLE|LV_OBJ_FLAG_SCROLLABLE);
    pl_pack_rect_t header=pl_pack_live_rects[0], status=pl_pack_live_rects[1];
    pack_watch_status=pl_ui_label_at(v2_pack,"",header.x,header.y+3,0x91f59a);
    lv_obj_set_width(pack_watch_status,header.w);
    lv_obj_set_style_text_font(pack_watch_status,&pl_mono_12,0);
    lv_obj_set_style_text_align(pack_watch_status,LV_TEXT_ALIGN_CENTER,0);
    v2_status=pl_ui_label_at(v2_pack,"PACK STANDBY",status.x+6,pack_status_top(status)+pl_mono_24.line_height/2,0x91f59a);
    lv_obj_set_width(v2_status,status.w-12);
    lv_obj_set_style_text_font(v2_status,&pl_mono_24,0);
    lv_obj_set_style_text_line_space(v2_status,0,0);
    lv_obj_set_style_text_align(v2_status,LV_TEXT_ALIGN_CENTER,0);
    lv_label_set_long_mode(v2_status,LV_LABEL_LONG_DOT);
    /* Reserve space for two primary lines even when only one is visible. */
    const int caption_y=pack_status_top(status)+2*pl_mono_24.line_height+PACK_STATUS_GAP;
    v2_pack_caption=pl_ui_label_at(v2_pack,"",status.x+6,caption_y,MENU_MUTED);
    lv_obj_set_width(v2_pack_caption,status.w-12);
    lv_obj_set_style_text_font(v2_pack_caption,&pl_mono_12,0);
    lv_obj_set_style_text_align(v2_pack_caption,LV_TEXT_ALIGN_CENTER,0);
    lv_label_set_long_mode(v2_pack_caption,LV_LABEL_LONG_DOT);
    for(int i=0;i<3;i++) {
        pl_pack_rect_t rect=pl_pack_command_rects[i];
        lv_obj_t *b=v2_pack_buttons[i]=pack_hit(v2_pack,rect,(const char *[]){"START","STOP","VENT"}[i]);
        pack_command_images[i]=lv_image_create(b);
        lv_obj_set_pos(pack_command_images[i],0,0);
        lv_obj_remove_flag(pack_command_images[i],LV_OBJ_FLAG_CLICKABLE|LV_OBJ_FLAG_SCROLLABLE);
        lv_obj_add_state(b,LV_STATE_DISABLED);
        pack_image_state_set(i,2);
        v2_pack_bars[i]=pl_ui_progress_at(b,rect.w-20,-6,0xedc261);
        lv_obj_set_height(v2_pack_bars[i],5);
        const char *caption=pl_pack_button_caption(pl_pack_bindings[i]);
        if(caption) {
            lv_obj_t *label=pl_ui_label_at(b,caption,6,0,MENU_TEXT);
            lv_obj_set_width(label,rect.w-12);
            lv_obj_set_style_text_font(label,&pl_mono_12,0);
            lv_obj_set_style_text_align(label,LV_TEXT_ALIGN_CENTER,0);
            lv_obj_set_style_bg_color(label,lv_color_black(),0);
            const bool own_art=pl_pack_picture_custom[i]!=0;
            lv_obj_set_style_bg_opa(label,own_art?LV_OPA_80:LV_OPA_COVER,0);
            if(!own_art) {
                /* Cover the old action’s baked lettering without touching the physical frame or lamp. */
                int plate_height=rect.h*48/100;
                lv_obj_set_height(label,plate_height);
                lv_obj_set_style_pad_top(label,(plate_height-13)/2,0);
            }
            lv_obj_remove_flag(label,LV_OBJ_FLAG_CLICKABLE|LV_OBJ_FLAG_SCROLLABLE);
            lv_label_set_long_mode(label,LV_LABEL_LONG_DOT);
            lv_obj_align(label,own_art?LV_ALIGN_BOTTOM_MID:LV_ALIGN_CENTER,0,own_art?-13:0);
        }
        lv_obj_add_event_cb(b,v2_hold_event,LV_EVENT_ALL,(void *)(intptr_t)(8+i));
        lv_obj_add_event_cb(b,pack_visual_event,LV_EVENT_ALL,(void *)(intptr_t)i);
    }
    lv_obj_t *pack_destinations[]={v2_pack,approved_audio,approved_music,approved_more};
    static const char *pack_nav_names[]={"PACK","AUDIO","MUSIC","MORE"};
    for(int i=0;i<4;i++) {
        lv_obj_t *b=pack_hit(v2_pack,pl_pack_nav_rects[i],pack_nav_names[i]);
        lv_obj_add_event_cb(b,nav_event,LV_EVENT_CLICKED,pack_destinations[i]);
    }
    lv_obj_t *stream_art=lv_image_create(stream_page);
    lv_image_set_src(stream_art,&pl_approved_stream);
    lv_obj_remove_flag(stream_art,LV_OBJ_FLAG_CLICKABLE);
    lv_obj_move_to_index(stream_art,0);
    approved_watch[APPROVED_STREAM]=pl_ui_label_at(stream_page,"",126,33,0x91f59a);
    const pl_pack_rect_t selected=pl_approved_stream_header[0];
    approved_stream_name=pl_ui_label_at(stream_page,"",selected.x+4,selected.y+1,MENU_ACTIVE);
    lv_obj_set_style_text_font(approved_stream_name,&pl_mono_24,0);
    approved_stream_beam=pl_ui_menu_panel(stream_page,selected.x+4,selected.y+selected.h-5,selected.w-22,3,MENU_ACTIVE,1,false);
    for(int i=0;i<8;i++) {
        pl_pack_rect_t rect=pl_approved_stream_buttons[i];
        lv_obj_t *b=option_buttons[PL_OPT_PROTON+i]=pack_hit(stream_page,rect,v2_stream_names[i]);
        lv_obj_set_style_radius(b,10,0);
        v2_stream_bars[i]=pl_ui_progress_at(b,rect.w-12,-5,v2_colors[i]);
        if(!profile_attach(PL_SLOT_STREAM_PROTON+i,b,stream_page,rect,v2_stream_bars[i]))
            lv_obj_add_event_cb(b,v2_hold_event,LV_EVENT_ALL,(void *)(intptr_t)i);
    }
    for(int i=0;i<4;i++) {
        approved_nav(approved_music,pl_approved_music_dock[i],pack_nav_names[i],pack_destinations[i]);
        approved_nav(approved_more,pl_approved_more_dock[i],pack_nav_names[i],pack_destinations[i]);
        pl_pack_rect_t sensor_dock=pl_approved_sensor_dock[i];
        approved_nav(sensor_screen,sensor_dock,pack_nav_names[i],pack_destinations[i]);
        approved_nav(audio_options,pl_approved_audio_dock[i],pack_nav_names[i],pack_destinations[i]);
        lv_obj_t *stream_nav=pack_hit(stream_page,pl_approved_stream_dock[i],pack_nav_names[i]);
        lv_obj_add_event_cb(stream_nav,nav_event,LV_EVENT_CLICKED,pack_destinations[i]);
        lv_obj_t *audio_nav=pack_hit(approved_audio,pl_approved_audio_dock[i],pack_nav_names[i]);
        lv_obj_add_event_cb(audio_nav,nav_event,LV_EVENT_CLICKED,i==1?audio_options:pack_destinations[i]);
    }
}

static lv_obj_t *button_at(lv_obj_t *page,const char *caption,int x,int y,int w,int h,
                          lv_event_cb_t callback,void *data)
{
    lv_obj_t *button=pl_ui_menu_button(page,caption,w,h,NULL);
    lv_obj_set_pos(button,x,y);
    lv_obj_add_event_cb(button,callback,LV_EVENT_CLICKED,data);
    return button;
}

static void create_consolidated_controls(void)
{
    pl_ui_menu_title(settings,"SETUP",60);
    pl_ui_header_button(navigation(settings,"BACK",36,16,72,approved_more));
    pl_ui_header_button(button_at(settings,"LOCK",302,16,72,45,lock_event,NULL));
    button_at(settings,reduced_motion?"REDUCED MOTION: ON":"REDUCED MOTION: OFF",
              24,78,362,45,preference_event,NULL);
    navigation(settings,"DISPLAY SETTINGS",24,133,362,display_page);
    pl_ui_label_at(settings,"DEFAULT SCREEN",24,192,MENU_ACTIVE);
    for(int i=0;i<5;i++) {
        v2_home_buttons[i]=button_at(settings,v2_names[i],24+73*i,211,70,44,
                                     v2_home_event,(void *)(intptr_t)i);
        lv_obj_set_style_text_font(v2_home_buttons[i],&pl_mono_12,0);
    }

    lv_obj_t *lock=art_button(approved_more,pl_approved_more_keys[4],"FIELD LOCK",MENU_TEXT,lock_event,NULL);
    lv_obj_t *lock_caption=lv_obj_get_child(lock,0);
    lv_obj_set_style_text_font(lock_caption,&pl_mono_16,0);
    lv_obj_align(lock_caption,LV_ALIGN_CENTER,0,16);
    connection_entries[0]=connection_entry(field,(pl_pack_rect_t){234,21,144,46},
                                            &pl_approved_connection_compact,false);
    connection_entries[1]=connection_entry(approved_more,pl_approved_more_keys[5],
                                            &pl_approved_connection_tile,true);
    connection_entries[2]=connection_entry(settings,(pl_pack_rect_t){24,266,144,46},
                                            &pl_approved_connection_compact,false);
    pl_ui_label_at(settings,"PROTONLINK / WATCH CONTROLLER",24,342,MENU_MUTED);

    static const char *presets[]={"CONVENTION","INDOOR","PARADE","QUIET","50% AUDIO REDUCTION"};
    static const pl_pack_rect_t preset_rects[]={
        {36,130,166,69},{207,130,166,69},{36,207,166,69},{207,207,166,69},{36,285,337,51}
    };
    for(int i=0;i<5;i++) {
        lv_obj_t *key=preset_buttons[i]=pack_hit(audio_options,preset_rects[i],presets[i]);
        lv_obj_set_style_bg_color(key,lv_color_black(),0);
        lv_obj_set_style_bg_opa(key,LV_OPA_40,LV_STATE_DISABLED);
        lv_obj_set_style_bg_opa(key,LV_OPA_20,LV_STATE_PRESSED);
        lv_obj_add_event_cb(key,preset_event,LV_EVENT_CLICKED,(void *)(intptr_t)i);
    }
    reduction_label=lv_obj_get_child(preset_buttons[4],0);
    lv_obj_set_style_text_font(reduction_label,&pl_mono_16,0);
    lv_obj_set_style_text_color(reduction_label,lv_color_hex(MENU_AMBER),0);
    lv_obj_set_style_bg_color(reduction_label,lv_color_hex(0x221605),0);
    lv_obj_set_style_bg_opa(reduction_label,LV_OPA_COVER,0);
    lv_obj_set_width(reduction_label,306);
    lv_obj_set_style_text_align(reduction_label,LV_TEXT_ALIGN_CENTER,0);
    lv_obj_center(reduction_label);
    approved_nav(audio_options,(pl_pack_rect_t){36,342,337,51},"BACK TO MIXER",approved_audio);
    audio_options_status=pl_ui_label_at(audio_options,"",126,49,MENU_AMBER);
    lv_obj_set_style_text_font(audio_options_status,&pl_mono_12,0);

    lv_obj_t *details=sensor_panes[1];
    pl_ui_menu_panel(details,36,80,338,46,0x030a04,0,false);
    lv_obj_t *title=pl_ui_label_at(details,"PACK & WAND DIAGNOSTICS",82,94,MENU_ACTIVE);
    lv_obj_set_style_text_font(title,&pl_mono_16,0);
    pl_ui_menu_panel(details,32,138,347,196,0x07140b,6,true);
    static const char *diagnostic_names[]={"PACK","WAND","RIBBON","LID","WAND POWER","BARREL","CYCLOTRON","VENT STATE","FIRING"};
    static const char *sensor_names[]={"PACK BATTERY","PACK TEMP C","PACK TEMP F","WAND CURRENT",
        "STREAM","CROSSED","LOCKOUT","API ROUTES","PACK GEN","PACK WIFI","WAND GEN","WAND WIFI"};
    for(int i=0;i<21;i++) {
        int col=i/11, row=i%11, x=41+171*col, y=145+17*row;
        const char *name=i<9?diagnostic_names[i]:sensor_names[i-9];
        lv_obj_t *caption=pl_ui_label_at(details,name,x,y,MENU_MUTED);
        lv_obj_set_style_text_font(caption,&pl_mono_12,0);
        lv_obj_t *value=pl_ui_label_at(details,"--",x+92,y,MENU_ACTIVE);
        lv_obj_set_style_text_font(value,&pl_mono_12,0);
        lv_obj_set_width(value,74);
        lv_label_set_long_mode(value,LV_LABEL_LONG_DOT);
        if(i<9) diagnostic_values[i]=value;
        else sensor_values[i-9]=value;
        if(i==10 || i==11) {
            if(i==10) pack_temp_c_caption=caption;
            else pack_temp_f_caption=caption;
            lv_obj_add_flag(caption,LV_OBJ_FLAG_HIDDEN);
            lv_obj_add_flag(value,LV_OBJ_FLAG_HIDDEN);
        }
    }
    sensor_count=pl_ui_label_at(sensor_screen,"",164,354,MENU_ACTIVE);
    lv_obj_set_width(sensor_count,82);
    lv_obj_set_style_text_font(sensor_count,&pl_mono_16,0);
    lv_obj_set_style_text_align(sensor_count,LV_TEXT_ALIGN_CENTER,0);
    sensor_previous=pack_hit(sensor_screen,pl_approved_sensor_keys[0],"PREVIOUS SENSOR PAGE");
    sensor_next=pack_hit(sensor_screen,pl_approved_sensor_keys[1],"NEXT SENSOR PAGE");
    lv_obj_add_event_cb(sensor_previous,turn_sensor_page,LV_EVENT_CLICKED,(void *)(intptr_t)-1);
    lv_obj_add_event_cb(sensor_next,turn_sensor_page,LV_EVENT_CLICKED,(void *)(intptr_t)1);
    for(int i=0;i<2;i++) {
        lv_obj_t *arrow=i?sensor_next:sensor_previous;
        lv_obj_set_style_bg_color(arrow,lv_color_black(),LV_STATE_DISABLED);
        lv_obj_set_style_bg_opa(arrow,LV_OPA_50,LV_STATE_DISABLED);
    }
    select_sensor_page(0);
}

void protonlink_ui_create(void)
{
    pl_catalog_load();
    load_preferences();
    lv_obj_t *root=lv_screen_active();
    lv_obj_remove_flag(root,LV_OBJ_FLAG_SCROLLABLE);
    pl_ui_widgets_init();
    field=pl_ui_page_new(root,0x020805);
    library=pl_ui_page_new(root,MENU_BG);
    field_face=pl_face_create(field,56,386);
    lv_obj_add_flag(field_face,LV_OBJ_FLAG_HIDDEN);
    approved_field_art=lv_image_create(field);
    lv_image_set_src(approved_field_art,&pl_approved_field_lock);
    lv_obj_remove_flag(approved_field_art,LV_OBJ_FLAG_CLICKABLE);
    approved_watch[APPROVED_FIELD]=pl_ui_label_at(field,"",126,33,0x91f59a);
    field_link_state=pl_ui_label_at(field,"",18,18,MENU_ACTIVE);
    lv_obj_add_flag(field_link_state,LV_OBJ_FLAG_HIDDEN);
    lock_label=pl_ui_label_at(field,"HOLD TO UNLOCK",0,0,MENU_AMBER);
    lv_obj_set_width(lock_label,370);
    lv_obj_set_style_bg_opa(lock_label,LV_OPA_TRANSP,0);
    lv_obj_set_style_text_font(lock_label,&pl_mono_16,0);
    lv_obj_set_style_text_align(lock_label,LV_TEXT_ALIGN_CENTER,0);
    lv_obj_set_style_text_letter_space(lock_label,1,0);
    const pl_pack_rect_t unlock=pl_approved_field_unlock[0];
    lv_obj_align(lock_label,LV_ALIGN_BOTTOM_MID,0,-22);
    lv_obj_add_flag(lock_label,LV_OBJ_FLAG_HIDDEN);
    field_progress=lv_arc_create(field);
    lv_obj_remove_flag(field_progress,LV_OBJ_FLAG_CLICKABLE|LV_OBJ_FLAG_SCROLLABLE);
    lv_obj_remove_style(field_progress,NULL,LV_PART_KNOB);
    lv_obj_set_pos(field_progress,unlock.x+10,unlock.y+10);
    lv_obj_set_size(field_progress,unlock.w-20,unlock.h-20);
    lv_arc_set_rotation(field_progress,270);
    lv_arc_set_bg_angles(field_progress,0,360);
    lv_arc_set_range(field_progress,0,100);
    lv_obj_set_style_arc_opa(field_progress,LV_OPA_TRANSP,LV_PART_MAIN);
    lv_obj_set_style_arc_color(field_progress,lv_color_hex(0xb7ff75),LV_PART_INDICATOR);
    lv_obj_set_style_arc_width(field_progress,7,LV_PART_INDICATOR);
    lv_arc_set_value(field_progress,0);
    lv_obj_add_flag(field,LV_OBJ_FLAG_CLICKABLE);
    lv_obj_add_event_cb(field,gesture_event,LV_EVENT_ALL,NULL);
    create_subsystems(root);
    pl_ui_menu_title(library,"AUX TRACK DATABASE",41);
    lv_obj_t *library_return=pl_ui_menu_button(library,"RETURN TO MUSIC",350,39,NULL);
    lv_obj_set_pos(library_return,30,49);
    lv_obj_add_event_cb(library_return,library_event,LV_EVENT_CLICKED,(void *)(intptr_t)RETURN_FROM_LIBRARY);
    library_track=pl_ui_label_at(library,"TRACK UNAVAILABLE",30,184,0x8bd89f);
    lv_obj_set_style_text_font(library_track,&pl_mono_16,0);
    lv_obj_set_width(library_track,350); lv_label_set_long_mode(library_track,LV_LABEL_LONG_DOT);
    library_filter=pl_ui_menu_button(library,"ALL TRACKS",170,34,NULL);
    lv_obj_set_pos(library_filter,30,96);
    lv_obj_add_event_cb(library_filter,library_event,LV_EVENT_CLICKED,(void *)(intptr_t)FILTER_TRACKS);
    library_favorite=pl_ui_menu_button(library,"STAR CURRENT",170,34,NULL);
    lv_obj_set_pos(library_favorite,210,96);
    lv_obj_add_event_cb(library_favorite,library_event,LV_EVENT_CLICKED,(void *)(intptr_t)STAR_CURRENT);
    for(int i=0;i<7;i++) {
        library_rows[i]=pl_ui_menu_button(library,"",350,30,&library_names[i]); lv_obj_set_pos(library_rows[i],30,205+i*32);
        lv_obj_set_style_bg_color(library_rows[i],lv_color_hex(0x27443c),LV_STATE_USER_1);
        lv_obj_set_style_border_color(library_rows[i],lv_color_hex(0x537c68),LV_STATE_USER_1);
        lv_obj_set_style_text_font(library_names[i],&pl_mono_12,0);
        lv_obj_set_width(library_names[i],318); lv_label_set_long_mode(library_names[i],LV_LABEL_LONG_DOT);
        lv_obj_add_event_cb(library_rows[i],library_event,LV_EVENT_CLICKED,(void *)(intptr_t)i);
    }
    library_empty=pl_ui_label_at(library,"NO MATCHING TRACKS",0,246,MENU_MUTED);
    lv_obj_set_width(library_empty,410);
    lv_obj_set_style_text_align(library_empty,LV_TEXT_ALIGN_CENTER,0);
    library_prev=pl_ui_menu_button(library,"PREVIOUS PAGE",170,34,NULL); lv_obj_set_pos(library_prev,45,434); lv_obj_set_size(library_prev,155,48);
    library_next=pl_ui_menu_button(library,"NEXT PAGE",170,34,NULL); lv_obj_set_pos(library_next,210,434); lv_obj_set_size(library_next,155,48);
    lv_obj_add_event_cb(library_prev,library_event,LV_EVENT_CLICKED,(void *)(intptr_t)PREVIOUS_PAGE);
    lv_obj_add_event_cb(library_next,library_event,LV_EVENT_CLICKED,(void *)(intptr_t)NEXT_PAGE);
    create_catalog_pages(root);
    create_connection_page(root);
    v2_create(root);
    create_consolidated_controls();
#ifdef PL_WORKSHOP_HEADER
    pl_workshop_create(root,workshop_route,workshop_locked,workshop_result);
#endif
    lv_obj_t *swipe_pages[]={v2_pack,approved_audio,approved_music,stream_page,approved_more};
    for(int i=0;i<5;i++) {
        lv_obj_remove_flag(swipe_pages[i],LV_OBJ_FLAG_GESTURE_BUBBLE);
        lv_obj_add_flag(swipe_pages[i],LV_OBJ_FLAG_CLICKABLE);
        lv_obj_add_event_cb(swipe_pages[i],subsystem_swipe,LV_EVENT_GESTURE,NULL);
    }
    engage_lock();
    lv_timer_create(gesture_tick,20,NULL);
    refresh(NULL);
    lv_timer_create(refresh,250,NULL);
}
