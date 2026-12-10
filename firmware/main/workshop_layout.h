#pragma once
#include "lvgl.h"
#include "button_profile.h"

typedef struct {
    int16_t x,y,w,h,route;
    uint16_t hold_ms;
    pl_pack_binding_t action;
    const char *label;
    int16_t art_x,art_y,art_w,art_h;
} pl_workshop_button_t;

typedef struct {
    int16_t x,y,w,h;
    uint32_t fg,bg;
    uint8_t font,rig,binding;
    const char *text;
} pl_workshop_field_t;

typedef struct {
    const char *name;
    const uint16_t *palette;
    const uint8_t *rle;
    size_t rle_size;
    const pl_workshop_button_t *buttons;
    uint16_t button_count;
    const pl_workshop_field_t *fields;
    uint16_t field_count;
} pl_workshop_page_t;

enum {
    PL_WORKSHOP_ACTION=-1, PL_WORKSHOP_STOCK_PACK=-2, PL_WORKSHOP_AUDIO=-3,
    PL_WORKSHOP_MUSIC=-4, PL_WORKSHOP_MORE=-5, PL_WORKSHOP_STREAM=-6,
    PL_WORKSHOP_SENSORS=-7, PL_WORKSHOP_POWER=-8, PL_WORKSHOP_SETTINGS=-9,
    PL_WORKSHOP_CONNECTION=-10, PL_WORKSHOP_LOCK=-11, PL_WORKSHOP_LIBRARY=-12
};

typedef void (*pl_workshop_route_fn)(int route);
typedef bool (*pl_workshop_locked_fn)(void);
typedef void (*pl_workshop_result_fn)(bool queued);

void pl_workshop_create(lv_obj_t *parent, pl_workshop_route_fn route,
                        pl_workshop_locked_fn locked, pl_workshop_result_fn result);
lv_obj_t *pl_workshop_page_obj(void);
int pl_workshop_pack_index(void);
int pl_workshop_index_named(const char *name);
bool pl_workshop_select(unsigned page);
void pl_workshop_set_visible(bool visible);
void pl_workshop_cancel(void);
void pl_workshop_tick(void);
void pl_workshop_refresh(const protonlink_status_t *s, bool fresh, bool armed, bool busy);
