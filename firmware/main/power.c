#include "power.h"
#include "bsp/esp-bsp.h"
#include "driver/i2c_master.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "esp_log.h"
#include <stdatomic.h>
static atomic_uint sample;
static i2c_master_dev_handle_t pmic;
static bool read_reg(uint8_t reg,uint8_t *data,size_t n)
{
    return i2c_master_transmit_receive(pmic,&reg,1,data,n,50)==ESP_OK;
}
pl_power_t pl_power_snapshot(void)
{
    unsigned s=atomic_load(&sample);
    return (pl_power_t){.valid=!!(s&256),.present=!!(s&512),.charging=!!(s&1024),.usb=!!(s&2048),.percent=(int)(s&127)};
}
static void power_task(void *arg)
{
    (void)arg;
    for(;;) {
        uint8_t status[2],pct=127;
        unsigned s=0;
        if(read_reg(0,status,2)) {
            bool present=!!(status[0]&8);
            unsigned charge=status[1]&7;
            if(present && (!read_reg(0xa4,&pct,1) || pct>100)) pct=127;
            s=256|(present?512:0)|((present && charge<=3)?1024:0)|((status[0]&32)?2048:0)|pct;
        }
        atomic_store(&sample,s);
        vTaskDelay(pdMS_TO_TICKS(5000));
    }
}
void pl_power_start(void)
{
    i2c_master_bus_handle_t bus=bsp_i2c_get_handle();
    if(!bus) return;
    i2c_device_config_t cfg={.dev_addr_length=I2C_ADDR_BIT_LEN_7,.device_address=0x34,.scl_speed_hz=100000};
    if(i2c_master_bus_add_device(bus,&cfg,&pmic)!=ESP_OK) return;
    uint8_t id=0;
    if(!read_reg(3,&id,1) || (id&0x3f)!=0x27) {
        ESP_LOGW("PLPower","AXP2101 not identified; battery unavailable");
        i2c_master_bus_rm_device(pmic); return;
    }
    if(xTaskCreate(power_task,"pl_power",3072,NULL,2,NULL)!=pdPASS) i2c_master_bus_rm_device(pmic);
}
