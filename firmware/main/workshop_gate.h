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
