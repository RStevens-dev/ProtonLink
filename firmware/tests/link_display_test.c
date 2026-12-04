#include "link_display.h"
#include <assert.h>
#include <string.h>

int main(void)
{
    char text[16];
    assert(!strcmp(pl_link_caption(PL_LINK_READY,true,true,640,text,sizeof(text)),"PACK LIVE"));
    assert(!strcmp(pl_link_caption(PL_LINK_NOT_CONFIGURED,false,false,0,text,sizeof(text)),"SETUP"));
    assert(!strcmp(pl_link_caption(PL_LINK_JOINING,false,false,0,text,sizeof(text)),"JOINING"));
    assert(!strcmp(pl_link_caption(PL_LINK_WAIT_IP,false,false,0,text,sizeof(text)),"WAIT FOR IP"));
    assert(!strcmp(pl_link_caption(PL_LINK_READY,false,false,0,text,sizeof(text)),"CHECK PACK"));
    assert(!strcmp(pl_link_caption(PL_LINK_RETRY_WIFI,false,false,0,text,sizeof(text)),"WI-FI DOWN"));
    assert(!strcmp(pl_link_caption(PL_LINK_READY,false,true,0,text,sizeof(text)),"LAST 0S"));
    assert(!strcmp(pl_link_caption(PL_LINK_READY,false,true,59,text,sizeof(text)),"LAST 59S"));
    assert(!strcmp(pl_link_caption(PL_LINK_READY,false,true,61,text,sizeof(text)),"LAST 1M"));
    assert(!strcmp(pl_link_caption(PL_LINK_READY,false,true,3600,text,sizeof(text)),"LAST >1H"));
    assert(!strcmp(pl_link_controls(true,true,true,false),"FIELD LOCK ON"));
    assert(!strcmp(pl_link_controls(false,false,true,false),"WAIT FOR LIVE STATUS"));
    assert(!strcmp(pl_link_controls(true,false,false,false),"CONTROLS DISARMED"));
    assert(!strcmp(pl_link_controls(true,false,true,true),"COMMAND IN PROGRESS"));
    assert(!pl_link_controls(true,false,true,false));
    return 0;
}
