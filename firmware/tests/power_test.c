#include "power_axp2101.h"
#include <assert.h>
#include <string.h>

typedef struct {uint8_t bytes[256]; int fail; unsigned reads[256];} mock_t;
static bool mock_read(void *c,uint8_t reg,uint8_t *out,size_t n)
{
    mock_t *mock=c;
    mock->reads[reg]++;
    if(reg==mock->fail) return false;
    memcpy(out,mock->bytes+reg,n);
    return true;
}

int main(void)
{
    mock_t m={.fail=-1};
    uint8_t *r=m.bytes;
    r[3]=0x4a;
    r[0]=0x28; r[1]=0x20|2;
    r[0xa4]=72;
    r[0x30]=0x11; r[0x34]=0x0f; r[0x35]=0x46; // 3910 mV
    r[0x3c]=0x1c; r[0x3d]=0x6a; // raw 7274, 22.0 C
    pl_power_t p=pl_power_read_axp2101(mock_read,&m);
    assert(p.valid && p.present && p.usb && p.charging && p.charge==PL_CHARGE_CC);
    assert(pl_power_has_percent(p) && p.percent==72);
    assert(p.voltage_known && p.battery_mv==3910);
    assert(p.pmic_temp_known && p.pmic_temp_tenths==220);

    for(int phase=0;phase<4;phase++){
        r[1]=0x20|phase; p=pl_power_read_axp2101(mock_read,&m);
        assert(p.charging && p.charge==(pl_charge_t)(PL_CHARGE_TRICKLE+phase));
    }
    r[1]=4; p=pl_power_read_axp2101(mock_read,&m);
    assert(!p.charging && p.charge==PL_CHARGE_DONE && p.percent==72);
    r[1]=5; p=pl_power_read_axp2101(mock_read,&m);
    assert(!p.charging && p.charge==PL_CHARGE_IDLE);
    r[1]=6; p=pl_power_read_axp2101(mock_read,&m);
    assert(!p.charging && p.charge==PL_CHARGE_UNKNOWN);

    r[1]=0x40|0x08|2; r[0xa4]=15;
    p=pl_power_read_axp2101(mock_read,&m);
    assert(!p.usb && !p.charging && p.charge==PL_CHARGE_DISCHARGING && pl_power_low(p));
    r[0xa4]=0;
    assert(pl_power_low(pl_power_read_axp2101(mock_read,&m)));
    r[0xa4]=16;
    assert(!pl_power_low(pl_power_read_axp2101(mock_read,&m)));
    for(unsigned gauge=101;gauge<=255;gauge++){
        r[0xa4]=gauge;
        assert(!pl_power_has_percent(pl_power_read_axp2101(mock_read,&m)));
    }
    m.fail=0xa4;
    p=pl_power_read_axp2101(mock_read,&m);
    assert(p.valid && p.voltage_known && !pl_power_has_percent(p));
    m.fail=0x34;
    p=pl_power_read_axp2101(mock_read,&m);
    assert(p.valid && !p.voltage_known && p.pmic_temp_known);

    m.fail=-1; r[0x30]=0;
    unsigned adc=m.reads[0x34], temp=m.reads[0x3c];
    p=pl_power_read_axp2101(mock_read,&m);
    assert(!p.voltage_known && !p.pmic_temp_known && m.reads[0x34]==adc && m.reads[0x3c]==temp);
    r[0x30]=0x11; r[0x34]=r[0x35]=r[0x3c]=r[0x3d]=0xff;
    p=pl_power_read_axp2101(mock_read,&m);
    assert(!p.voltage_known && !p.pmic_temp_known);
    r[0]=0x20; r[1]=0x20|2; unsigned gauge=m.reads[0xa4];
    p=pl_power_read_axp2101(mock_read,&m);
    assert(p.valid && p.usb && !p.present && !p.charging && p.charge==PL_CHARGE_NO_BATTERY);
    assert(!pl_power_has_percent(p) && !p.voltage_known && m.reads[0xa4]==gauge);
    m.fail=0;
    p=pl_power_read_axp2101(mock_read,&m);
    assert(!p.valid && !p.voltage_known && p.charge==PL_CHARGE_UNKNOWN);
    m.fail=-1; r[3]=0x27;
    assert(!pl_power_read_axp2101(mock_read,&m).valid);
    r[3]=0x4a; r[0]=0xff;
    assert(!pl_power_read_axp2101(mock_read,&m).valid);
    return 0;
}
