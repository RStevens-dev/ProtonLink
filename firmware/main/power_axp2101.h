#pragma once
#include "power.h"
#include <stdint.h>
#include <stddef.h>

/* Waveshare's vendor example uses these AXP2101 register definitions:
 * https://github.com/lewisxhe/XPowersLib/blob/master/src/REG/AXP2101Constants.h
 * The reader selects registers only; it must not write PMIC configuration. */
typedef bool (*pl_power_read_fn)(void *ctx, uint8_t reg, uint8_t *out, size_t size);

static inline pl_power_t pl_power_read_axp2101(pl_power_read_fn read, void *ctx)
{
    pl_power_t p={.percent=-1};
    uint8_t id, status[2];
    if(!read(ctx,0x03,&id,1) || id!=0x4a || !read(ctx,0x00,status,2) ||
       status[0]==0xff || status[1]==0xff) return p;
    p.valid=true;
    p.present=(status[0]&0x08)!=0;
    /* STATUS1 VBUS-good and STATUS2 !VBUS-fault, from vendor isVbusIn(). */
    p.usb=(status[0]&0x20)!=0 && (status[1]&0x08)==0;
    const unsigned direction=status[1]>>5, phase=status[1]&7u;
    if(!p.present) p.charge=PL_CHARGE_NO_BATTERY;
    else {
        if(!p.usb && direction==2) p.charge=PL_CHARGE_DISCHARGING;
        else if(p.usb && phase==4) p.charge=PL_CHARGE_DONE;
        else if(p.usb && direction==1 && phase<=3) {
            p.charging=true;
            p.charge=(pl_charge_t)(PL_CHARGE_TRICKLE+phase);
        } else if(direction==0 && phase<=5) p.charge=PL_CHARGE_IDLE;
        uint8_t gauge;
        if(read(ctx,0xa4,&gauge,1) && gauge<=100) p.percent=gauge;
    }
    /* The board/PMIC may leave these ADCs off. Do not enable them or trust
       reset values. Known-good data is independent of a failed gauge read. */
    uint8_t enabled, adc[2];
    if(!read(ctx,0x30,&enabled,1) || enabled==0xff) return p;
    if(p.present && (enabled&0x01) && read(ctx,0x34,adc,2)) {
        unsigned mv=((unsigned)(adc[0]&0x1f)<<8)|adc[1];
        if(mv>=2000 && mv<=5000) {p.voltage_known=true;p.battery_mv=(int)mv;}
    }
    if((enabled&0x10) && read(ctx,0x3c,adc,2)) {
        int raw=((adc[0]&0x3f)<<8)|adc[1];
        /* Die ADC: Celsius = 22 + (7274 - raw) / 20. */
        int tenths=220+(7274-raw)/2;
        if(raw && tenths>=-400 && tenths<=1250) {
            p.pmic_temp_known=true;p.pmic_temp_tenths=tenths;
        }
    }
    return p;
}
