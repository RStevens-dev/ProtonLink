#pragma once
#include "telemetry.h"
typedef enum { PL_START, PL_STOP, PL_VENT, PL_MASTER_UP, PL_MASTER_DOWN,
 PL_EFFECTS_UP, PL_EFFECTS_DOWN, PL_MUSIC_UP, PL_MUSIC_DOWN,
 PL_PLAY_STOP, PL_PAUSE_RESUME, PL_PREVIOUS, PL_NEXT, PL_MUSIC_START, PL_MUSIC_STOP } pl_action_t;
const char *pl_command_path(pl_action_t action, const protonlink_status_t *s);
bool pl_request(pl_action_t action);
void pl_set_unlocked(bool unlocked);
bool pl_is_unlocked(void);
/* Reauthorize only with a fresh equipment snapshot, outside connection tools. */
static inline bool pl_should_rearm(bool field_locked, bool online, bool connection_tools, bool armed)
{
    return !field_locked && online && !connection_tools && !armed;
}

// Channel order: master, effects, music.
int pl_volume_value(const protonlink_status_t *s, int channel);
const char *pl_volume_step(const protonlink_status_t *s, int channel, int target);
bool pl_request_volume(int channel, int target);
bool pl_busy(void);
typedef enum {
    PL_RESULT_NONE, PL_RESULT_BLOCKED, PL_RESULT_UNKNOWN, PL_RESULT_REJECTED,
    PL_RESULT_ACKNOWLEDGED, PL_RESULT_CONFIRMED
} pl_command_result_t;
pl_command_result_t pl_take_command_result(void);
bool pl_command_confirmed(pl_action_t action, const protonlink_status_t *before,
                          const protonlink_status_t *after);

bool pl_track_allowed(const protonlink_status_t *s, int track);
bool pl_request_track(int track);
