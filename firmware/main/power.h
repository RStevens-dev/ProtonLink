#pragma once
#include <stdbool.h>

typedef enum {
    PL_CHARGE_UNKNOWN, PL_CHARGE_NO_BATTERY, PL_CHARGE_IDLE, PL_CHARGE_DISCHARGING,
    PL_CHARGE_TRICKLE, PL_CHARGE_PRE, PL_CHARGE_CC, PL_CHARGE_CV, PL_CHARGE_DONE
} pl_charge_t;

typedef struct {
    bool valid, present, charging, usb, voltage_known, pmic_temp_known;
    int percent, battery_mv, pmic_temp_tenths;
    pl_charge_t charge;
} pl_power_t;

void pl_power_start(void);
pl_power_t pl_power_snapshot(void);

static inline bool pl_power_has_percent(pl_power_t p)
{
    return p.valid && p.present && p.percent>=0 && p.percent<=100;
}

static inline bool pl_power_low(pl_power_t p)
{
    return pl_power_has_percent(p) && !p.usb && !p.charging && p.percent<=15;
}

static inline const char *pl_power_charge_display(pl_charge_t charge)
{
    switch(charge) {
    case PL_CHARGE_NO_BATTERY: return "NO BATTERY";
    case PL_CHARGE_IDLE: return "IDLE";
    case PL_CHARGE_DISCHARGING: return "DISCHARGING";
    case PL_CHARGE_TRICKLE: return "TRICKLE CHG";
    case PL_CHARGE_PRE: return "PRECHARGE";
    case PL_CHARGE_CC: return "CHARGING (CC)";
    case PL_CHARGE_CV: return "CHARGING (CV)";
    case PL_CHARGE_DONE: return "CHARGE DONE";
    default: return "UNAVAILABLE";
    }
}
