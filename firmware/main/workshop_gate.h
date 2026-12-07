#pragma once
#include "telemetry.h"

/* Display tags are not capabilities. The caller supplies freshness from the
   existing telemetry snapshot; there is no fallback to a device-name guess. */
static inline bool pl_workshop_field_visible(uint8_t tag,const protonlink_status_t *status,bool fresh)
{
    if(tag==0) return true;
    if((tag!=1 && tag!=2) || !fresh || !status || !status->online ||
       !status->pack_generation_known) return false;
    return tag==(status->modern_pack?2u:1u);
}

// Binding 2 is Pack Temperature in the v1 Workshop format. "All" never
// overrides the sensor capability. Keep native gating even for old layouts.
enum { PL_WORKSHOP_PACK_TEMPERATURE = 2 };
static inline bool pl_workshop_readout_visible(uint8_t binding,uint8_t tag,
                                              const protonlink_status_t *status,bool fresh)
{
    if(binding==PL_WORKSHOP_PACK_TEMPERATURE)
        return (tag==0 || tag==2) && fresh && pl_show_pack_temperature(status);
    return pl_workshop_field_visible(tag,status,fresh);
}
