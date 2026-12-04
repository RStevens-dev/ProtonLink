#pragma once
#include <stdbool.h>
#include <stddef.h>
#include <stdio.h>

typedef enum {
    PL_LINK_UNAVAILABLE, PL_LINK_NOT_CONFIGURED, PL_LINK_SCANNING,
    PL_LINK_JOINING, PL_LINK_WAIT_IP, PL_LINK_READY, PL_LINK_RETRY_WIFI
} pl_link_stage_t;

/* Presentation only. Never infer permission or serve telemetry from this. */
static inline const char *pl_link_caption(pl_link_stage_t stage,bool live,bool seen,
                                           unsigned age,char *buffer,size_t size)
{
    if(live) return "PACK LIVE";
    if(seen) {
        if(age>=3600) return "LAST >1H";
        if(age>=60) snprintf(buffer,size,"LAST %uM",age/60);
        else snprintf(buffer,size,"LAST %uS",age);
        return buffer;
    }
    switch(stage) {
    case PL_LINK_NOT_CONFIGURED: return "SETUP";
    case PL_LINK_SCANNING: return "SCANNING";
    case PL_LINK_JOINING: return "JOINING";
    case PL_LINK_WAIT_IP: return "WAIT FOR IP";
    case PL_LINK_READY: return "CHECK PACK";
    case PL_LINK_RETRY_WIFI: return "WI-FI DOWN";
    default: return "OFFLINE";
    }
}

static inline const char *pl_link_controls(bool live,bool locked,bool armed,bool busy)
{
    if(locked) return "FIELD LOCK ON";
    if(!live) return "WAIT FOR LIVE STATUS";
    if(!armed) return "CONTROLS DISARMED";
    if(busy) return "COMMAND IN PROGRESS";
    return NULL;
}
