#pragma once
#include "lvgl.h"

/* Shared native UI palette and layout primitives. */
enum {
    MENU_BG=0x030607, MENU_BAR=0x0d161a, MENU_CARD=0x0e171a, MENU_EDGE=0x334348,
    MENU_TEXT=0xe0ecec, MENU_MUTED=0x91a6ac, MENU_ACTIVE=0x9fe2b4, MENU_AMBER=0xf5c06a,
    MENU_CYAN=0x82c8db, MENU_ALERT=0xff877b
};

void pl_ui_widgets_init(void);
lv_obj_t *pl_ui_page_new(lv_obj_t *root,uint32_t bg);
lv_obj_t *pl_ui_label_at(lv_obj_t *parent,const char *str,int x,int y,uint32_t color);
lv_obj_t *pl_ui_progress_at(lv_obj_t *parent,int w,int y,uint32_t color);
void pl_ui_menu_surface(lv_obj_t *obj, uint32_t color, int radius, bool border);
lv_obj_t *pl_ui_menu_panel(lv_obj_t *parent,int x,int y,int w,int h,uint32_t color,int radius,bool border);
lv_obj_t *pl_ui_menu_button(lv_obj_t *parent,const char *text,int width,int height,lv_obj_t **out);
void pl_ui_wearable_keyboard(lv_obj_t *keyboard);
void pl_ui_header_button(lv_obj_t *button);
lv_obj_t *pl_ui_menu_value(lv_obj_t *page,const char *name,int x,int y,int w,int h);
void pl_ui_menu_title(lv_obj_t *page,const char *title,int height);
