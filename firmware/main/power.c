#include "power_axp2101.h"
#include "bsp/esp-bsp.h"
#include "driver/i2c_master.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "esp_log.h"

static pl_power_t sample;
static portMUX_TYPE sample_lock=portMUX_INITIALIZER_UNLOCKED;
static i2c_master_dev_handle_t pmic;

static bool read_reg(void *ctx,uint8_t reg,uint8_t *data,size_t n)
{
    return i2c_master_transmit_receive(ctx,&reg,1,data,n,50)==ESP_OK;
}

pl_power_t pl_power_snapshot(void)
{
    portENTER_CRITICAL(&sample_lock);
    pl_power_t result=sample;
    portEXIT_CRITICAL(&sample_lock);
    return result;
}

static void power_task(void *arg)
{
    bool missed=false;
    for(;;) {
        pl_power_t next=pl_power_read_axp2101(read_reg,arg);
        if(!next.valid && !missed) ESP_LOGW("PLPower","AXP2101 unavailable; will retry");
        if(next.valid && missed) ESP_LOGI("PLPower","AXP2101 readings restored");
        missed=!next.valid;
        // Publish the complete fresh sample; no I2C work while locked.
        portENTER_CRITICAL(&sample_lock);
        sample=next;
        portEXIT_CRITICAL(&sample_lock);
        vTaskDelay(pdMS_TO_TICKS(5000));
    }
}

void pl_power_start(void)
{
    i2c_master_bus_handle_t bus=bsp_i2c_get_handle();
    if(!bus) return;
    i2c_device_config_t cfg={.dev_addr_length=I2C_ADDR_BIT_LEN_7,.device_address=0x34,.scl_speed_hz=100000};
    if(i2c_master_bus_add_device(bus,&cfg,&pmic)!=ESP_OK) return;
    if(xTaskCreate(power_task,"pl_power",3072,pmic,2,NULL)!=pdPASS) i2c_master_bus_rm_device(pmic);
}
