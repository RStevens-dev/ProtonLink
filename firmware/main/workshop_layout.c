#include "workshop_layout.h"
#include "workshop_gate.h"
#include "connection.h"
#include "esp_heap_caps.h"
#include "esp_log.h"
#include "fonts/watch_fonts.h"
#include "power.h"
#include "ui_widgets.h"
#include "src/misc/cache/instance/lv_image_cache.h"
#include <stdio.h>
#include <string.h>

#include PL_WORKSHOP_HEADER

enum { WATCH_W=410, WATCH_H=502, PIXELS=WATCH_W*WATCH_H, MAX_CONTROLS=64, MAX_FIELDS=64 };
_Static_assert(PL_WORKSHOP_PAGE_COUNT>0 && PL_WORKSHOP_PAGE_COUNT<=16,"Workshop page count");
_Static_assert(PL_WORKSHOP_PAGE_COUNT==sizeof(pl_workshop_pages)/sizeof(*pl_workshop_pages),"Workshop descriptors");
_Static_assert(PL_WORKSHOP_PACK_PAGE>=-1 && PL_WORKSHOP_PACK_PAGE<PL_WORKSHOP_PAGE_COUNT,"Workshop landing alias");

static lv_obj_t *page_obj, *newest_control[MAX_CONTROLS], *field_label[MAX_FIELDS];
static lv_obj_t *hold_bar[MAX_CONTROLS], *control_art[MAX_CONTROLS];
static uint16_t *pixels;
static lv_image_dsc_t frame;
static const pl_workshop_page_t *page_data;
static pl_workshop_route_fn route_cb;
static pl_workshop_locked_fn locked_cb;
static pl_workshop_result_fn result_cb;
static bool shown;
static int holding=-1;
static uint32_t started;
static lv_point_t origin;

static unsigned duration(const pl_workshop_button_t *button)
{
    unsigned minimum=button->route==PL_WORKSHOP_ACTION?pl_profile_action_hold(button->action):0;
    return button->hold_ms > minimum?button->hold_ms:minimum;
}

static bool in_bounds(int x,int y,int w,int h)
{
    return x>=0 && y>=0 && w>0 && h>0 && x+w<=WATCH_W && y+h<=WATCH_H;
}

static bool valid_page(const pl_workshop_page_t *page)
{
    if(!page->palette || !page->rle || !page->rle_size || page->rle_size%2 ||
       page->button_count>MAX_CONTROLS || page->field_count>MAX_FIELDS ||
       (page->button_count && !page->buttons) || (page->field_count && !page->fields))
        return false;
    size_t total=0;
    for(size_t i=0;i<page->rle_size;i+=2) {
        size_t span=page->rle[i];
        if(!span || span>PIXELS-total) return false;
        total+=span;
    }
    if(total!=PIXELS) return false;
    for(unsigned i=0;i<page->button_count;i++) {
        const pl_workshop_button_t *b=&page->buttons[i];
        if(!in_bounds(b->x,b->y,b->w,b->h) || b->w<44 || b->h<44 ||
           !in_bounds(b->art_x,b->art_y,b->art_w,b->art_h) ||
           b->art_x>=b->x+b->w || b->x>=b->art_x+b->art_w ||
           b->art_y>=b->y+b->h || b->y>=b->art_y+b->art_h ||
           b->route<PL_WORKSHOP_LIBRARY || b->route>=PL_WORKSHOP_PAGE_COUNT ||
           b->hold_ms>10000 ||
           (b->route==PL_WORKSHOP_ACTION
              ? (b->action<=PL_BIND_DEFAULT || b->action>=PL_BIND_COUNT)
              : b->action!=PL_BIND_DEFAULT))
            return false;
        for(unsigned j=0;j<i;j++) {
            const pl_workshop_button_t *a=&page->buttons[j];
            if(a->x<b->x+b->w && b->x<a->x+a->w &&
               a->y<b->y+b->h && b->y<a->y+a->h) return false;
        }
    }
    for(unsigned i=0;i<page->field_count;i++) {
        const pl_workshop_field_t *f=&page->fields[i];
        if(!f->text || !in_bounds(f->x,f->y,f->w,f->h) || f->rig>2 || f->binding>18)
            return false;
    }
    return true;
}

static bool ready(const pl_workshop_button_t *b,protonlink_status_t *s)
{
    if(!shown || !locked_cb || locked_cb()) return false;
    if(b->route!=PL_WORKSHOP_ACTION) return true;
    return pl_is_unlocked() && !pl_busy() && protonlink_snapshot(s) &&
        pl_profile_action_available(b->action,s,true,false);
}

void pl_workshop_cancel(void)
{
    if(holding>=0 && hold_bar[holding])
        lv_bar_set_value(hold_bar[holding],0,LV_ANIM_OFF);
    holding=-1;
}

static void activate(const pl_workshop_button_t *b,unsigned elapsed)
{
    protonlink_status_t s={0};
    if(elapsed<duration(b) || !ready(b,&s)) return;
    if(b->route==PL_WORKSHOP_ACTION) {
        bool queued=pl_profile_action_dispatch(b->action,&s,true,false,elapsed);
        if(result_cb) result_cb(queued);
    } else if(route_cb) route_cb(b->route);
}

static void button_event(lv_event_t *event)
{
    if(!shown || !page_data) return;
    const unsigned i=(unsigned)(uintptr_t)lv_event_get_user_data(event);
    if(i>=page_data->button_count) return;
    const pl_workshop_button_t *b=&page_data->buttons[i];
    const lv_event_code_t code=lv_event_get_code(event);
    if(!duration(b)) {
        if(code==LV_EVENT_CLICKED) activate(b,0);
        return;
    }
    if(code==LV_EVENT_PRESSED) {
        protonlink_status_t s={0};
        lv_indev_t *input=lv_indev_active();
        if(!input || !ready(b,&s)) return;
        pl_workshop_cancel();
        holding=(int)i;
        started=lv_tick_get();
        lv_indev_get_point(input,&origin);
    } else if(holding==(int)i) {
        if(code==LV_EVENT_PRESSING) {
            lv_indev_t *input=lv_indev_active();
            if(!input) { pl_workshop_cancel(); return; }
            lv_point_t now;
            lv_indev_get_point(input,&now);
            int dx=now.x-origin.x, dy=now.y-origin.y;
            if(dx*dx+dy*dy>18*18 || now.x<b->x || now.y<b->y ||
               now.x>=b->x+b->w || now.y>=b->y+b->h)
                pl_workshop_cancel();
        } else if(code==LV_EVENT_PRESS_LOST || code==LV_EVENT_RELEASED)
            pl_workshop_cancel();
    }
}

void pl_workshop_tick(void)
{
    if(holding<0 || !page_data) return;
    unsigned i=(unsigned)holding;
    const pl_workshop_button_t *b=&page_data->buttons[i];
    protonlink_status_t s={0};
    if(!ready(b,&s)) { pl_workshop_cancel(); return; }
    const unsigned elapsed=lv_tick_elaps(started), required=duration(b);
    if(elapsed>=required) {
        pl_workshop_cancel();
        activate(b,elapsed);
    } else if(hold_bar[i])
        lv_bar_set_value(hold_bar[i],(int)(elapsed*100/required),LV_ANIM_OFF);
}

static const lv_font_t *workshop_font(unsigned size)
{
    if(size<=14) return &pl_mono_12;
    if(size<=20) return &pl_mono_16;
    if(size<=34) return &pl_mono_24;
    return &pl_mono_48;
}

void pl_workshop_create(lv_obj_t *parent, pl_workshop_route_fn route,
                        pl_workshop_locked_fn locked, pl_workshop_result_fn result)
{
    route_cb=route; locked_cb=locked; result_cb=result;
    page_obj=pl_ui_page_new(parent,0);
    lv_obj_add_flag(page_obj,LV_OBJ_FLAG_HIDDEN);
    lv_obj_remove_flag(page_obj,LV_OBJ_FLAG_GESTURE_BUBBLE);
}
lv_obj_t *pl_workshop_page_obj(void) { return page_obj; }
int pl_workshop_pack_index(void) { return PL_WORKSHOP_PACK_PAGE; }
int pl_workshop_index_named(const char *name)
{
    if(!name) return -1;
    for(int i=0;i<PL_WORKSHOP_PAGE_COUNT;i++)
        if(pl_workshop_pages[i].name && !strcmp(pl_workshop_pages[i].name,name)) return i;
    return -1;
}

bool pl_workshop_select(unsigned index)
{
    if(index>=PL_WORKSHOP_PAGE_COUNT || !page_obj || !locked_cb || locked_cb()) return false;
    const pl_workshop_page_t *selected=&pl_workshop_pages[index];
    if(page_data==selected) return true;
    if(!valid_page(selected)) {
        ESP_LOGW("PLWorkshop","Invalid generated layout; falling back to stock");
        return false;
    }
    if(!pixels) pixels=heap_caps_malloc(PIXELS*sizeof(*pixels),MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
    if(!pixels) {
        ESP_LOGW("PLWorkshop","No artwork memory; falling back to stock");
        return false;
    }
    pl_workshop_cancel();
    lv_obj_clean(page_obj);
    if(page_data) lv_image_cache_drop(&frame);
    size_t written=0;
    for(size_t i=0;i<selected->rle_size;i+=2) {
        const uint16_t color=selected->palette[selected->rle[i+1]];
        for(unsigned n=0;n<selected->rle[i];n++) pixels[written++]=color;
    }
    frame=(lv_image_dsc_t){
        .header={.magic=LV_IMAGE_HEADER_MAGIC,.cf=LV_COLOR_FORMAT_RGB565,
                 .w=WATCH_W,.h=WATCH_H,.stride=WATCH_W*2},
        .data_size=PIXELS*sizeof(*pixels),.data=(const uint8_t *)pixels
    };
    lv_obj_t *art=lv_image_create(page_obj);
    lv_image_set_src(art,&frame);
    lv_obj_set_pos(art,0,0);
    lv_obj_remove_flag(art,LV_OBJ_FLAG_CLICKABLE|LV_OBJ_FLAG_SCROLLABLE);

    memset(newest_control,0,sizeof(newest_control));
    memset(hold_bar,0,sizeof(hold_bar));
    memset(control_art,0,sizeof(control_art));
    memset(field_label,0,sizeof(field_label));
    for(unsigned i=0;i<selected->field_count;i++) {
        const pl_workshop_field_t *f=&selected->fields[i];
        lv_obj_t *label=field_label[i]=pl_ui_label_at(page_obj,"",f->x,f->y,f->fg);
        lv_obj_set_size(label,f->w,f->h);
        lv_obj_set_style_bg_color(label,lv_color_hex(f->bg),0);
        lv_obj_set_style_bg_opa(label,LV_OPA_COVER,0);
        lv_obj_set_style_text_font(label,workshop_font(f->font),0);
        lv_obj_set_style_text_align(label,LV_TEXT_ALIGN_CENTER,0);
        lv_label_set_long_mode(label,LV_LABEL_LONG_DOT);
        lv_obj_remove_flag(label,LV_OBJ_FLAG_CLICKABLE|LV_OBJ_FLAG_SCROLLABLE);
        lv_obj_add_flag(label,LV_OBJ_FLAG_HIDDEN);
    }
    for(unsigned i=0;i<selected->button_count;i++) {
        const pl_workshop_button_t *d=&selected->buttons[i];
        if(d->route==PL_WORKSHOP_ACTION) {
            lv_obj_t *shade=control_art[i]=lv_obj_create(page_obj);
            lv_obj_remove_style_all(shade);
            lv_obj_set_pos(shade,d->art_x,d->art_y);
            lv_obj_set_size(shade,d->art_w,d->art_h);
            lv_obj_set_style_bg_color(shade,lv_color_black(),0);
            lv_obj_set_style_bg_opa(shade,LV_OPA_40,0);
            lv_obj_remove_flag(shade,LV_OBJ_FLAG_CLICKABLE|LV_OBJ_FLAG_SCROLLABLE);
            if(duration(d) && d->art_w>12)
                hold_bar[i]=pl_ui_progress_at(shade,d->art_w-10,-4,0xedc261);
        }
        lv_obj_t *b=newest_control[i]=lv_button_create(page_obj);
        lv_obj_remove_style_all(b);
        lv_obj_set_pos(b,d->x,d->y);
        lv_obj_set_size(b,d->w,d->h);
        lv_obj_remove_flag(b,LV_OBJ_FLAG_SCROLLABLE|LV_OBJ_FLAG_GESTURE_BUBBLE);
        /* Authored art supplies visible text. The label records the button's
           function without painting over independent art/touch bounds. */
        if(d->label) {
            lv_obj_t *label=lv_label_create(b);
            lv_label_set_text(label,d->label);
            lv_obj_add_flag(label,LV_OBJ_FLAG_HIDDEN);
            lv_obj_remove_flag(label,LV_OBJ_FLAG_CLICKABLE);
        }
        lv_obj_add_event_cb(b,button_event,LV_EVENT_ALL,(void *)(uintptr_t)i);
        if(d->route==PL_WORKSHOP_ACTION) lv_obj_add_state(b,LV_STATE_DISABLED);
    }
    page_data=selected;
    lv_obj_invalidate(page_obj);
    return true;
}

void pl_workshop_set_visible(bool visible)
{
    shown=visible && page_obj && page_data;
    if(!shown) pl_workshop_cancel();
    if(page_obj) {
        if(shown) lv_obj_remove_flag(page_obj,LV_OBJ_FLAG_HIDDEN);
        else lv_obj_add_flag(page_obj,LV_OBJ_FLAG_HIDDEN);
    }
}

static const char *field_text(const pl_workshop_field_t *f,const protonlink_status_t *s,
                              bool fresh,char *out,size_t size)
{
    if(f->binding==0) return f->text;
    switch(f->binding) {
    case 9: return fresh?"ONLINE":"LINK LOST";
    case 10: {
        int dbm;
        if(pl_wifi_signal(&dbm)) {
            snprintf(out,size,"%d dBm | %s",dbm,fresh?"GPSTAR":"LINK LOST");
            return out;
        }
        return fresh?"GPSTAR ONLINE":"LINK LOST";
    }
    case 11: {
        const pl_power_t p=pl_power_snapshot();
        if(pl_power_has_percent(p)) {
            snprintf(out,size,"%d%%",p.percent);
            return out;
        }
        return p.valid&&!p.present?"NO BATTERY":"UNAVAILABLE";
    }
    case 13: {
        const pl_power_t p=pl_power_snapshot();
        return !p.valid?"UNAVAILABLE":!p.present?"NO BATTERY":p.charging?"CHARGING":"NOT CHARGING";
    }
    case 14: {
        const pl_power_t p=pl_power_snapshot();
        return !p.valid?"UNAVAILABLE":p.usb?"PRESENT":"NOT PRESENT";
    }
    case 16: return "NOT MEASURED";
    case 17: {
        int dbm;
        if(!pl_wifi_signal(&dbm)) return "UNAVAILABLE";
        snprintf(out,size,"%d dBm",dbm);
        return out;
    }
    case 18: {
        const uint32_t seconds=lv_tick_get()/1000;
        snprintf(out,size,"%lu:%02lu",(unsigned long)(seconds/60),(unsigned long)(seconds%60));
        return out;
    }
    default: break;
    }
    if(!fresh || !s) return "UNAVAILABLE";
    switch(f->binding) {
    case 1: if(s->battery_voltage_known) { snprintf(out,size,"%.2f V",s->battery_voltage); return out; } break;
    case PL_WORKSHOP_PACK_TEMPERATURE:
        if(s->pack_temp_c_known) { snprintf(out,size,"%.1f C",s->pack_temp_c); return out; }
        if(s->pack_temp_f_known) { snprintf(out,size,"%.1f F",s->pack_temp_f); return out; }
        break;
    case 3: if(s->wand_amps_known) { snprintf(out,size,"%.2f A",s->wand_amps); return out; } break;
    case 4: return s->pack_on?"PACK POWERED":"PACK IDLE";
    case 5: if(s->power_level>=1 && s->power_level<=5) { snprintf(out,size,"%d",s->power_level); return out; } break;
    case 6: return s->pack_generation_known?(s->modern_pack?"GPSTAR II":"GPSTAR I"):"UNKNOWN RIG";
    case 7: return !s->stream_change_known?"UNAVAILABLE":s->stream_change_reported?"ALLOWED":"BLOCKED";
    case 8: return !s->lockout_known?"UNAVAILABLE":s->lockout?"LOCKOUT":"CLEAR";
    default: break;
    }
    return "UNAVAILABLE";
}

void pl_workshop_refresh(const protonlink_status_t *s,bool fresh,bool armed,bool busy)
{
    if(!shown || !page_data) return;
    const bool locked=!locked_cb || locked_cb();
    for(unsigned i=0;i<page_data->field_count;i++) {
        const pl_workshop_field_t *f=&page_data->fields[i];
        lv_obj_t *label=field_label[i];
        if(!pl_workshop_readout_visible(f->binding,f->rig,s,fresh)) { lv_obj_add_flag(label,LV_OBJ_FLAG_HIDDEN); continue; }
        char value[64];
        const char *content=field_text(f,s,fresh,value,sizeof(value));
        if(strcmp(lv_label_get_text(label),content)) lv_label_set_text(label,content);
        lv_obj_remove_flag(label,LV_OBJ_FLAG_HIDDEN);
    }
    for(unsigned i=0;i<page_data->button_count;i++) {
        const pl_workshop_button_t *b=&page_data->buttons[i];
        bool enabled=!locked;
        if(b->route==PL_WORKSHOP_ACTION)
            enabled=enabled && fresh && pl_profile_action_available(b->action,s,armed,busy);
        else if(b->route==PL_WORKSHOP_CONNECTION)
            enabled=enabled && !fresh; /* The existing setup callback owns the final check. */
        lv_obj_set_state(newest_control[i],LV_STATE_DISABLED,!enabled);
        if(control_art[i])
            lv_obj_set_style_bg_opa(control_art[i],!enabled?LV_OPA_40:LV_OPA_TRANSP,0);
    }
}
