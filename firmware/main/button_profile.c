#include "button_profile.h"
#include "options.h"

static pl_pack_binding_t effective(unsigned slot, pl_pack_binding_t binding)
{
    static const pl_pack_binding_t defaults[] = { PL_BIND_START, PL_BIND_STOP, PL_BIND_VENT };
    if (slot >= PL_PACK_BUTTON_COUNT || binding < PL_BIND_DEFAULT || binding >= PL_BIND_COUNT)
        return PL_BIND_COUNT;
    return binding == PL_BIND_DEFAULT ? defaults[slot] : binding;
}

static pl_option_t button_option(pl_pack_binding_t binding)
{
    /* These existing native options flip to the advertised counterpart only
       after the current setting is known. No custom route enters the queue. */
    if(binding==PL_BIND_MUTE_TOGGLE) return PL_OPT_MUTE;
    if(binding==PL_BIND_REPEAT_TOGGLE) return PL_OPT_REPEAT;
    if(binding==PL_BIND_SHUFFLE_TOGGLE) return PL_OPT_SHUFFLE;
    if(binding==PL_BIND_SOUND_THEME_1984) return PL_OPT_1984;
    if(binding==PL_BIND_SOUND_THEME_1989) return PL_OPT_1989;
    if(binding==PL_BIND_SOUND_THEME_2021) return PL_OPT_2021;
    if(binding==PL_BIND_SOUND_THEME_2024) return PL_OPT_2024;
    static const pl_option_t streams[] = {
        PL_OPT_PROTON, PL_OPT_STASIS, PL_OPT_SLIME, PL_OPT_MESON, PL_OPT_SPECTRAL,
        PL_OPT_HALLOWEEN, PL_OPT_CHRISTMAS, PL_OPT_CUSTOM
    };
    return binding >= PL_BIND_STREAM_PROTON && binding <= PL_BIND_STREAM_CUSTOM ?
        streams[binding-PL_BIND_STREAM_PROTON] : PL_OPT_COUNT;
}

static bool command(pl_pack_binding_t binding, const protonlink_status_t *s, pl_action_t *out)
{
    switch (binding) {
    case PL_BIND_START: *out=PL_START; break;
    case PL_BIND_STOP: *out=PL_STOP; break;
    case PL_BIND_VENT: *out=PL_VENT; break;
    case PL_BIND_PREVIOUS: *out=PL_PREVIOUS; break;
    case PL_BIND_NEXT: *out=PL_NEXT; break;
    case PL_BIND_PLAY_PAUSE: *out=s->playing ? PL_PAUSE_RESUME : PL_MUSIC_START; break;
    case PL_BIND_MUSIC_STOP: *out=PL_MUSIC_STOP; break;
    case PL_BIND_VOLUME_MASTER_DOWN: *out=PL_MASTER_DOWN; break;
    case PL_BIND_VOLUME_MASTER_UP: *out=PL_MASTER_UP; break;
    case PL_BIND_VOLUME_EFFECTS_DOWN: *out=PL_EFFECTS_DOWN; break;
    case PL_BIND_VOLUME_EFFECTS_UP: *out=PL_EFFECTS_UP; break;
    case PL_BIND_VOLUME_MUSIC_DOWN: *out=PL_MUSIC_DOWN; break;
    case PL_BIND_VOLUME_MUSIC_UP: *out=PL_MUSIC_UP; break;
    default: return false;
    }
    return true;
}

unsigned pl_profile_action_hold(pl_pack_binding_t binding)
{
    switch (binding) {
    case PL_BIND_PREVIOUS:
    case PL_BIND_NEXT:
    case PL_BIND_PLAY_PAUSE:
    case PL_BIND_MUSIC_STOP:
    case PL_BIND_MUTE_TOGGLE:
    case PL_BIND_REPEAT_TOGGLE:
    case PL_BIND_SHUFFLE_TOGGLE:
    case PL_BIND_SOUND_THEME_1984: case PL_BIND_SOUND_THEME_1989:
    case PL_BIND_SOUND_THEME_2021: case PL_BIND_SOUND_THEME_2024:
    case PL_BIND_VOLUME_MASTER_DOWN: case PL_BIND_VOLUME_MASTER_UP:
    case PL_BIND_VOLUME_EFFECTS_DOWN: case PL_BIND_VOLUME_EFFECTS_UP:
    case PL_BIND_VOLUME_MUSIC_DOWN: case PL_BIND_VOLUME_MUSIC_UP: return 0;
    default: return PL_PACK_COMMAND_HOLD_MS; /* invalid entries never dispatch */
    }
}

const char *pl_pack_button_caption(pl_pack_binding_t binding)
{
    static const char *const captions[PL_BIND_COUNT] = {
        [PL_BIND_START]="START PACK", [PL_BIND_STOP]="STOP PACK", [PL_BIND_VENT]="VENT PACK",
        [PL_BIND_PREVIOUS]="PREVIOUS TRACK", [PL_BIND_NEXT]="NEXT TRACK",
        [PL_BIND_PLAY_PAUSE]="PLAY / PAUSE", [PL_BIND_MUSIC_STOP]="STOP MUSIC",
        [PL_BIND_STREAM_PROTON]="PROTON STREAM", [PL_BIND_STREAM_STASIS]="STASIS STREAM",
        [PL_BIND_STREAM_SLIME]="SLIME STREAM", [PL_BIND_STREAM_MESON]="MESON STREAM",
        [PL_BIND_STREAM_SPECTRAL]="SPECTRAL STREAM", [PL_BIND_STREAM_HALLOWEEN]="HALLOWEEN",
        [PL_BIND_STREAM_CHRISTMAS]="CHRISTMAS", [PL_BIND_STREAM_CUSTOM]="CUSTOM STREAM",
        [PL_BIND_MUTE_TOGGLE]="TOGGLE MUTE", [PL_BIND_REPEAT_TOGGLE]="TOGGLE REPEAT",
        [PL_BIND_SHUFFLE_TOGGLE]="TOGGLE SHUFFLE",
        [PL_BIND_SOUND_THEME_1984]="1984 SOUNDS", [PL_BIND_SOUND_THEME_1989]="1989 SOUNDS",
        [PL_BIND_SOUND_THEME_2021]="2021 SOUNDS", [PL_BIND_SOUND_THEME_2024]="2024 SOUNDS",
        [PL_BIND_VOLUME_MASTER_DOWN]="MASTER DOWN", [PL_BIND_VOLUME_MASTER_UP]="MASTER UP",
        [PL_BIND_VOLUME_EFFECTS_DOWN]="EFFECTS DOWN", [PL_BIND_VOLUME_EFFECTS_UP]="EFFECTS UP",
        [PL_BIND_VOLUME_MUSIC_DOWN]="MUSIC DOWN", [PL_BIND_VOLUME_MUSIC_UP]="MUSIC UP",
    };
    return binding > PL_BIND_DEFAULT && binding < PL_BIND_COUNT ? captions[binding] : NULL;
}

/* Each line fits a 48-pixel Audio key without LVGL breaking a word. */
const char *pl_profile_compact_caption(pl_pack_binding_t binding)
{
    static const char *const captions[PL_BIND_COUNT]={
        [PL_BIND_START]="PACK\nSTART", [PL_BIND_STOP]="PACK\nSTOP", [PL_BIND_VENT]="PACK\nVENT",
        [PL_BIND_PREVIOUS]="PREV\nTRACK", [PL_BIND_NEXT]="NEXT\nTRACK",
        [PL_BIND_PLAY_PAUSE]="PLAY\nPAUSE", [PL_BIND_MUSIC_STOP]="MUSIC\nSTOP",
        [PL_BIND_STREAM_PROTON]="PROTN", [PL_BIND_STREAM_STASIS]="STAS",
        [PL_BIND_STREAM_SLIME]="SLIME", [PL_BIND_STREAM_MESON]="MESON",
        [PL_BIND_STREAM_SPECTRAL]="SPECT", [PL_BIND_STREAM_HALLOWEEN]="HALLO",
        [PL_BIND_STREAM_CHRISTMAS]="XMAS", [PL_BIND_STREAM_CUSTOM]="CUST",
        [PL_BIND_MUTE_TOGGLE]="MUTE", [PL_BIND_REPEAT_TOGGLE]="LOOP",
        [PL_BIND_SHUFFLE_TOGGLE]="SHUF",
        [PL_BIND_SOUND_THEME_1984]="1984\nSOUND", [PL_BIND_SOUND_THEME_1989]="1989\nSOUND",
        [PL_BIND_SOUND_THEME_2021]="2021\nSOUND", [PL_BIND_SOUND_THEME_2024]="2024\nSOUND",
        [PL_BIND_VOLUME_MASTER_DOWN]="MAIN\nDOWN", [PL_BIND_VOLUME_MASTER_UP]="MAIN\nUP",
        [PL_BIND_VOLUME_EFFECTS_DOWN]="FX\nDOWN", [PL_BIND_VOLUME_EFFECTS_UP]="FX\nUP",
        [PL_BIND_VOLUME_MUSIC_DOWN]="MUSIC\nDOWN", [PL_BIND_VOLUME_MUSIC_UP]="MUSIC\nUP",
    };
    return binding>PL_BIND_DEFAULT && binding<PL_BIND_COUNT ? captions[binding] : NULL;
}

bool pl_profile_action_available(pl_pack_binding_t binding, const protonlink_status_t *s,
                                 bool armed, bool busy)
{
    if (!armed || busy || !s || !s->online) return false;
    pl_option_t option=button_option(binding);
    if (option != PL_OPT_COUNT) return pl_option_path(option,s) != NULL;
    pl_action_t action;
    return command(binding,s,&action) && pl_command_path(action,s) != NULL;
}

bool pl_profile_action_dispatch(pl_pack_binding_t binding, const protonlink_status_t *s,
                                bool armed, bool busy, unsigned elapsed_ms)
{
    if (elapsed_ms < pl_profile_action_hold(binding) ||
        !pl_profile_action_available(binding,s,armed,busy)) return false;
    pl_option_t option=button_option(binding);
    if (option != PL_OPT_COUNT) return pl_request_option(option);
    pl_action_t action;
    return command(binding,s,&action) && pl_request(action);
}

unsigned pl_pack_button_hold(unsigned slot, pl_pack_binding_t binding)
{
    return pl_profile_action_hold(effective(slot,binding));
}

bool pl_pack_button_available(unsigned slot, pl_pack_binding_t binding,
                              const protonlink_status_t *s, bool armed, bool busy)
{
    return pl_profile_action_available(effective(slot,binding),s,armed,busy);
}

bool pl_pack_button_dispatch(unsigned slot, pl_pack_binding_t binding,
                             const protonlink_status_t *s, bool armed, bool busy,
                             unsigned elapsed_ms)
{
    return pl_profile_action_dispatch(effective(slot,binding),s,armed,busy,elapsed_ms);
}
