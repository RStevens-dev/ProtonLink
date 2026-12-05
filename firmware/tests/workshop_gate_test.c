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
    /* Classifying a display field never grants routes, state or connectivity. */
    assert(!status.advertised_options && !status.known_options && !status.online && !status.pack_on);
    return 0;
}
