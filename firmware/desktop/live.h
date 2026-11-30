#pragma once
#include <stdbool.h>
#include "control.h"
#include "options.h"

bool live_start(int bridge_port, bool enable_commands);
void live_stop(void);
bool live_active(void);
bool live_snapshot(protonlink_status_t *out);
void live_set_unlocked(bool value);
bool live_is_unlocked(void);
bool live_busy(void);
pl_command_result_t live_take_result(void);
bool live_request_action(pl_action_t action);
bool live_request_track(int track);
bool live_request_option(pl_option_t option);
bool live_request_volume(int channel, int target);
