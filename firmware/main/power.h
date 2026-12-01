#pragma once
#include <stdbool.h>
typedef struct { bool valid,present,charging,usb; int percent; } pl_power_t;
void pl_power_start(void);
pl_power_t pl_power_snapshot(void);
