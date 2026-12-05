#pragma once
#include "control.h"

typedef enum {
    PL_BIND_DEFAULT, PL_BIND_START, PL_BIND_STOP, PL_BIND_VENT,
    PL_BIND_PREVIOUS, PL_BIND_NEXT, PL_BIND_PLAY_PAUSE, PL_BIND_MUSIC_STOP,
    PL_BIND_STREAM_PROTON, PL_BIND_STREAM_STASIS, PL_BIND_STREAM_SLIME,
    PL_BIND_STREAM_MESON, PL_BIND_STREAM_SPECTRAL, PL_BIND_STREAM_HALLOWEEN,
    PL_BIND_STREAM_CHRISTMAS, PL_BIND_STREAM_CUSTOM, PL_BIND_COUNT
} pl_pack_binding_t;

enum { PL_PACK_BUTTON_COUNT=3, PL_PACK_COMMAND_HOLD_MS=1000 };
unsigned pl_pack_button_hold(unsigned slot, pl_pack_binding_t binding);
const char *pl_pack_button_caption(pl_pack_binding_t binding);
bool pl_pack_button_available(unsigned slot, pl_pack_binding_t binding,
                             const protonlink_status_t *s, bool armed, bool busy);
bool pl_pack_button_dispatch(unsigned slot, pl_pack_binding_t binding,
                            const protonlink_status_t *s, bool armed, bool busy,
                            unsigned elapsed_ms);
