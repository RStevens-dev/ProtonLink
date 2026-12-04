#include "power.h"
#include <assert.h>

int main(void)
{
    pl_power_t p = { .valid=true, .present=true, .percent=16 };
    assert(pl_power_has_percent(p) && !pl_power_low(p));
    p.percent=15;
    assert(pl_power_low(p));
    p.percent=0;
    assert(pl_power_low(p));
    p.charging=true;
    assert(!pl_power_low(p));
    p.charging=false;
    p.usb=true;
    assert(!pl_power_low(p));
    p.usb=false;
    p.present=false;
    assert(!pl_power_has_percent(p) && !pl_power_low(p));
    p.present=true;
    p.valid=false;
    assert(!pl_power_has_percent(p) && !pl_power_low(p));
    p.valid=true;
    p.percent=127;
    assert(!pl_power_has_percent(p) && !pl_power_low(p));
    p.percent=-1;
    assert(!pl_power_has_percent(p) && !pl_power_low(p));
    return 0;
}
