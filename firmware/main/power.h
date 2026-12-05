#pragma once
#include <stdbool.h>
typedef struct { bool valid,present,charging,usb; int percent; } pl_power_t;
void pl_power_start(void);
pl_power_t pl_power_snapshot(void);

/* PMIC percent is unknown (127) after a failed state-of-charge read. */
static inline bool pl_power_has_percent(pl_power_t p)
{
    return p.valid && p.present && p.percent>=0 && p.percent<=100;
}

static inline bool pl_power_low(pl_power_t p)
{
    return pl_power_has_percent(p) && !p.usb && !p.charging && p.percent<=15;
}
