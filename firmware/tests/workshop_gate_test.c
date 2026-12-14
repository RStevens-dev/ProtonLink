#include "workshop_gate.h"
#include <assert.h>

static void expect_visibility(const protonlink_status_t *status,bool fresh,bool gen1,bool gen2)
{
    assert(pl_workshop_field_visible(0,status,fresh));
    assert(pl_workshop_field_visible(1,status,fresh)==gen1);
    assert(pl_workshop_field_visible(2,status,fresh)==gen2);
    assert(!pl_workshop_field_visible(3,status,fresh));
    assert(!pl_workshop_field_visible(255,status,fresh));
}

int main(void)
{
    protonlink_status_t status={.online=true};
    expect_visibility(NULL,false,false,false);
    expect_visibility(NULL,true,false,false);
    expect_visibility(&status,true,false,false);
    status.modern_pack=true; /* A value without a supported generation read is unknown. */
    expect_visibility(&status,true,false,false);
    status.pack_generation_known=true;
    expect_visibility(&status,true,false,true);
    expect_visibility(&status,false,false,false);
    status.modern_pack=false;
    expect_visibility(&status,true,true,false);
    expect_visibility(&status,false,false,false);
    status.online=false;
    expect_visibility(&status,true,false,false);
    const uint8_t temp=PL_WORKSHOP_PACK_TEMPERATURE;
    status.online=true;
    assert(!pl_workshop_readout_visible(temp,0,&status,true)); // Gen I, All tag
    status.pack_generation_known=false;
    status.modern_pack=true;
    assert(!pl_workshop_readout_visible(temp,0,&status,true)); // unidentified
    status.pack_generation_known=true;
    assert(!pl_workshop_readout_visible(temp,0,&status,false)); // stale Gen II
    assert(!pl_workshop_readout_visible(temp,1,&status,true)); // conflicting tag
    assert(pl_workshop_readout_visible(temp,0,&status,true)); // old All tag
    assert(pl_workshop_readout_visible(temp,2,&status,true)); // explicit Gen II
    assert(pl_workshop_readout_visible(1,0,&status,true)); // generic field unaffected
    status.online=false;
    assert(!pl_workshop_readout_visible(temp,0,&status,true));
    status.online=true;
    /* During reconnect a cached Gen II classification must not reveal the field. */
    assert(!pl_workshop_readout_visible(temp,2,&status,false));
    status.modern_pack=false;
    assert(!pl_workshop_readout_visible(temp,0,&status,true)); // reconnected to Gen I
    status.modern_pack=true;
    assert(pl_workshop_readout_visible(temp,2,&status,true)); // fresh Gen II again
    status.online=false;
    /* Classifying a display field never grants routes, state or connectivity. */
    assert(!status.advertised_options && !status.known_options && !status.online && !status.pack_on);
    return 0;
}
