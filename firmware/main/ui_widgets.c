#include "ui_widgets.h"
#include "fonts/watch_fonts.h"

static lv_style_t disabled_style;
static lv_color_filter_dsc_t disabled_filter;

static lv_color_t desaturate(const lv_color_filter_dsc_t *filter, lv_color_t color, lv_opa_t strength)
{
    (void)filter;
    uint8_t gray=lv_color_luminance(color);
    return lv_color_mix(lv_color_make(gray,gray,gray),color,strength);
}
static void add_disabled_style(lv_obj_t *obj, lv_part_t part)
{
    lv_obj_add_style(obj,&disabled_style,part | LV_STATE_DISABLED);
}
static lv_obj_t *make_button(lv_obj_t *parent,const char *text,int width,int height,lv_obj_t **label_out)
{
    lv_obj_t *b=lv_button_create(parent);
    lv_obj_remove_flag(b,LV_OBJ_FLAG_GESTURE_BUBBLE);
    lv_obj_set_size(b,width,height);
    lv_obj_set_style_bg_color(b,lv_color_hex(0x202829),0);
    lv_obj_set_style_text_color(b,lv_color_hex(0xd2d6cd),0);
    lv_obj_set_style_border_color(b,lv_color_hex(0x626d6c),0);
    lv_obj_set_style_border_width(b,1,0);
    lv_obj_set_style_radius(b,4,0);
    lv_obj_set_style_shadow_width(b,0,0);
    add_disabled_style(b,LV_PART_MAIN);
    lv_obj_t *label=lv_label_create(b);
    lv_label_set_text(label,text);
    lv_obj_center(label);
    if (label_out) *label_out=label;
    return b;
}
lv_obj_t *pl_ui_page_new(lv_obj_t *root,uint32_t bg)
{
    lv_obj_t *p=lv_obj_create(root); lv_obj_remove_style_all(p);
    lv_obj_set_size(p,410,502); lv_obj_center(p);
    lv_obj_set_style_bg_color(p,lv_color_hex(bg),0); lv_obj_set_style_bg_opa(p,LV_OPA_COVER,0);
    lv_obj_remove_flag(p,LV_OBJ_FLAG_SCROLLABLE); return p;
}
lv_obj_t *pl_ui_label_at(lv_obj_t *parent,const char *str,int x,int y,uint32_t color)
{
    lv_obj_t *l=lv_label_create(parent); lv_label_set_text(l,str);
    lv_obj_set_style_text_color(l,lv_color_hex(color),0); lv_obj_set_pos(l,x,y); return l;
}
lv_obj_t *pl_ui_progress_at(lv_obj_t *parent,int w,int y,uint32_t color)
{
    lv_obj_t *b=lv_bar_create(parent); lv_obj_set_size(b,w,3); lv_obj_align(b,LV_ALIGN_BOTTOM_MID,0,y);
    lv_obj_set_style_bg_color(b,lv_color_hex(0x20312b),0);
    lv_obj_set_style_bg_color(b,lv_color_hex(color),LV_PART_INDICATOR);
    lv_obj_remove_flag(b,LV_OBJ_FLAG_CLICKABLE); return b;
}
void pl_ui_menu_surface(lv_obj_t *obj, uint32_t color, int radius, bool border)
{
    lv_obj_set_style_bg_color(obj,lv_color_hex(color),0);
    lv_obj_set_style_bg_opa(obj,LV_OPA_COVER,0);
    lv_obj_set_style_radius(obj,radius,0);
    lv_obj_set_style_border_width(obj,border?1:0,0);
    lv_obj_set_style_border_color(obj,lv_color_hex(MENU_EDGE),0);
}

lv_obj_t *pl_ui_menu_panel(lv_obj_t *parent,int x,int y,int w,int h,uint32_t color,int radius,bool border)
{
    lv_obj_t *panel=lv_obj_create(parent);
    lv_obj_remove_style_all(panel);
    lv_obj_set_pos(panel,x,y);
    lv_obj_set_size(panel,w,h);
    lv_obj_remove_flag(panel,LV_OBJ_FLAG_CLICKABLE|LV_OBJ_FLAG_SCROLLABLE);
    pl_ui_menu_surface(panel,color,radius,border);
    return panel;
}

lv_obj_t *pl_ui_menu_button(lv_obj_t *parent,const char *text,int width,int height,lv_obj_t **out)
{
    lv_obj_t *button=make_button(parent,text,width,height,out);
    pl_ui_menu_surface(button,0x262c2e,8,true);
    lv_obj_set_style_bg_grad_color(button,lv_color_hex(0x101416),0);
    lv_obj_set_style_bg_grad_dir(button,LV_GRAD_DIR_VER,0);
    lv_obj_set_style_bg_grad_color(button,lv_color_hex(0x17292f),LV_STATE_PRESSED);
    lv_obj_set_style_text_color(button,lv_color_hex(MENU_TEXT),0);
    lv_obj_set_style_text_font(button,&lv_font_montserrat_14,0);
    lv_obj_set_style_bg_color(button,lv_color_hex(0x2a444d),LV_STATE_PRESSED);
    lv_obj_set_style_border_color(button,lv_color_hex(0x73949a),LV_STATE_PRESSED);
    return button;
}

void pl_ui_wearable_keyboard(lv_obj_t *keyboard)
{
    /* Alphabetical, seven-column layout: fewer, wider keys than QWERTY.
       The symbol mode includes every printable ASCII punctuation character. */
    static const char *lower[]={"a","b","c","d","e","f","g","\n","h","i","j","k","l","m","n","\n","o","p","q","r","s","t","u","\n","v","w","x","y","z",".","-","\n","ABC","1#"," ",LV_SYMBOL_BACKSPACE,LV_SYMBOL_OK,""};
    static const char *upper[]={"A","B","C","D","E","F","G","\n","H","I","J","K","L","M","N","\n","O","P","Q","R","S","T","U","\n","V","W","X","Y","Z",".","-","\n","abc","1#"," ",LV_SYMBOL_BACKSPACE,LV_SYMBOL_OK,""};
    static const char *symbols[]={"1","2","3","4","5","6","7","\n","8","9","0","!","@","#","$","\n","%","^","&","*","(",")","_","\n","-","+","=","[","]","{","}","\n",":",";","\"","'","<",">","?","\n","/","\\","|","~","`",",",".","\n","abc","ABC"," ",LV_SYMBOL_BACKSPACE,LV_SYMBOL_OK,""};
    static lv_buttonmatrix_ctrl_t alpha_ctrl[33], symbol_ctrl[47];
    for(int i=0;i<33;i++) alpha_ctrl[i]=1;
    for(int i=0;i<47;i++) symbol_ctrl[i]=1;
    alpha_ctrl[30]=3; symbol_ctrl[44]=3;
    lv_keyboard_set_map(keyboard,LV_KEYBOARD_MODE_TEXT_LOWER,lower,alpha_ctrl);
    lv_keyboard_set_map(keyboard,LV_KEYBOARD_MODE_TEXT_UPPER,upper,alpha_ctrl);
    lv_keyboard_set_map(keyboard,LV_KEYBOARD_MODE_SPECIAL,symbols,symbol_ctrl);
    lv_keyboard_set_mode(keyboard,LV_KEYBOARD_MODE_TEXT_LOWER);
    lv_keyboard_set_popovers(keyboard,false);
    lv_obj_set_style_bg_color(keyboard,lv_color_hex(0x080e12),LV_PART_MAIN);
    lv_obj_set_style_bg_grad_dir(keyboard,LV_GRAD_DIR_NONE,LV_PART_MAIN);
    lv_obj_set_style_bg_opa(keyboard,LV_OPA_COVER,LV_PART_MAIN);
    lv_obj_set_style_pad_all(keyboard,4,LV_PART_MAIN);
    lv_obj_set_style_pad_row(keyboard,5,LV_PART_MAIN);
    lv_obj_set_style_pad_column(keyboard,5,LV_PART_MAIN);
    lv_obj_set_style_bg_color(keyboard,lv_color_hex(0x26363c),LV_PART_ITEMS);
    lv_obj_set_style_bg_grad_dir(keyboard,LV_GRAD_DIR_NONE,LV_PART_ITEMS);
    lv_obj_set_style_bg_opa(keyboard,LV_OPA_COVER,LV_PART_ITEMS);
    lv_obj_set_style_text_color(keyboard,lv_color_hex(0xe9f3ee),LV_PART_ITEMS);
    lv_obj_set_style_text_font(keyboard,&lv_font_montserrat_24,LV_PART_ITEMS);
    lv_obj_set_style_border_width(keyboard,1,LV_PART_ITEMS);
    lv_obj_set_style_border_color(keyboard,lv_color_hex(0x526b70),LV_PART_ITEMS);
    lv_obj_set_style_radius(keyboard,6,LV_PART_ITEMS);
    lv_obj_set_style_bg_color(keyboard,lv_color_hex(0x416c59),LV_PART_ITEMS|LV_STATE_PRESSED);
    lv_obj_set_style_text_color(keyboard,lv_color_hex(0xffffff),LV_PART_ITEMS|LV_STATE_PRESSED);
}

void pl_ui_header_button(lv_obj_t *button)
{
    pl_ui_menu_surface(button,MENU_BAR,6,true);
    lv_obj_set_style_text_color(button,lv_color_hex(MENU_MUTED),0);
    lv_obj_set_style_text_font(button,&pl_mono_12,0);
}

lv_obj_t *pl_ui_menu_value(lv_obj_t *page,const char *name,int x,int y,int w,int h)
{
    lv_obj_t *card=pl_ui_menu_panel(page,x,y,w,h,MENU_CARD,8,true);
    lv_obj_t *key=pl_ui_label_at(card,name,11,7,MENU_MUTED);
    lv_obj_set_style_text_font(key,&pl_mono_12,0);
    lv_obj_t *value=pl_ui_label_at(card,"",11,24,MENU_TEXT);
    lv_obj_set_size(value,w-22,19);
    lv_label_set_long_mode(value,LV_LABEL_LONG_MODE_DOTS);
    return value;
}

void pl_ui_menu_title(lv_obj_t *page,const char *title,int height)
{
    pl_ui_menu_panel(page,0,0,410,height,MENU_BAR,0,false);
    pl_ui_menu_panel(page,0,height-1,410,1,MENU_EDGE,0,false);
    lv_obj_t *heading=pl_ui_label_at(page,title,0,0,MENU_TEXT);
    lv_obj_set_style_text_font(heading,&pl_mono_16,0);
    lv_obj_set_style_text_letter_space(heading,0,0);
    if(height==60) { lv_obj_set_width(heading,184); lv_label_set_long_mode(heading,LV_LABEL_LONG_DOT); lv_obj_set_style_text_align(heading,LV_TEXT_ALIGN_CENTER,0); lv_obj_set_style_text_font(heading,&pl_mono_12,0); }
    lv_obj_align(heading,LV_ALIGN_TOP_MID,0,height==60?14:(height-16)/2);
}


void pl_ui_widgets_init(void)
{
    lv_color_filter_dsc_init(&disabled_filter,desaturate);
    lv_style_init(&disabled_style);
    lv_style_set_color_filter_dsc(&disabled_style,&disabled_filter);
    lv_style_set_color_filter_opa(&disabled_style,LV_OPA_COVER);
    lv_style_set_recolor_opa(&disabled_style,LV_OPA_TRANSP);
}
