#pragma once
#include "control.h"

typedef enum {
    PL_BIND_DEFAULT, PL_BIND_START, PL_BIND_STOP, PL_BIND_VENT,
    PL_BIND_PREVIOUS, PL_BIND_NEXT, PL_BIND_PLAY_PAUSE, PL_BIND_MUSIC_STOP,
    PL_BIND_STREAM_PROTON, PL_BIND_STREAM_STASIS, PL_BIND_STREAM_SLIME,
    PL_BIND_STREAM_MESON, PL_BIND_STREAM_SPECTRAL, PL_BIND_STREAM_HALLOWEEN,
    PL_BIND_STREAM_CHRISTMAS, PL_BIND_STREAM_CUSTOM,
    PL_BIND_MUTE_TOGGLE, PL_BIND_REPEAT_TOGGLE, PL_BIND_SHUFFLE_TOGGLE,
    PL_BIND_VOLUME_MASTER_DOWN, PL_BIND_VOLUME_MASTER_UP,
    PL_BIND_VOLUME_EFFECTS_DOWN, PL_BIND_VOLUME_EFFECTS_UP,
    PL_BIND_VOLUME_MUSIC_DOWN, PL_BIND_VOLUME_MUSIC_UP,
    PL_BIND_SOUND_THEME_1984, PL_BIND_SOUND_THEME_1989, PL_BIND_SOUND_THEME_2021, PL_BIND_SOUND_THEME_2024, PL_BIND_COUNT
} pl_pack_binding_t;

enum { PL_PACK_BUTTON_COUNT=3, PL_PACK_COMMAND_HOLD_MS=1000 };
unsigned pl_pack_button_hold(unsigned slot, pl_pack_binding_t binding);
const char *pl_pack_button_caption(pl_pack_binding_t binding);
const char *pl_profile_compact_caption(pl_pack_binding_t binding);
bool pl_pack_button_available(unsigned slot, pl_pack_binding_t binding,
                             const protonlink_status_t *s, bool armed, bool busy);
bool pl_pack_button_dispatch(unsigned slot, pl_pack_binding_t binding,
                            const protonlink_status_t *s, bool armed, bool busy,
                            unsigned elapsed_ms);

typedef enum {
    PL_SLOT_STREAM_PROTON, PL_SLOT_STREAM_STASIS, PL_SLOT_STREAM_SLIME, PL_SLOT_STREAM_MESON,
    PL_SLOT_STREAM_SPECTRAL, PL_SLOT_STREAM_HALLOWEEN, PL_SLOT_STREAM_CHRISTMAS, PL_SLOT_STREAM_CUSTOM,
    PL_SLOT_MUSIC_PREVIOUS, PL_SLOT_MUSIC_PLAY_PAUSE, PL_SLOT_MUSIC_MUSIC_STOP, PL_SLOT_MUSIC_NEXT,
    PL_SLOT_AUDIO_MASTER_DOWN, PL_SLOT_AUDIO_MASTER_UP, PL_SLOT_AUDIO_EFFECTS_DOWN, PL_SLOT_AUDIO_EFFECTS_UP,
    PL_SLOT_AUDIO_MUSIC_DOWN, PL_SLOT_AUDIO_MUSIC_UP,
    PL_SLOT_MUSIC_MUTE, PL_SLOT_MUSIC_REPEAT, PL_SLOT_MUSIC_SHUFFLE, PL_SLOT_OTHER_COUNT
} pl_profile_slot_t;

unsigned pl_profile_action_hold(pl_pack_binding_t binding);
bool pl_profile_action_available(pl_pack_binding_t binding, const protonlink_status_t *s,
                                 bool armed, bool busy);
bool pl_profile_action_dispatch(pl_pack_binding_t binding, const protonlink_status_t *s,
                                bool armed, bool busy, unsigned elapsed_ms);
