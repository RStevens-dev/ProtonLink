#include "catalog.h"
#include <assert.h>
#include <string.h>

static void title_is(int id,const char *expected)
{
    char fallback[24];
    assert(!strcmp(pl_catalog_title(id,500,fallback),expected));
}

int main(void)
{
    pl_catalog_load();
    assert(pl_catalog_profile()==0);
    assert(pl_catalog_import("500 Saving the day\n501 Skeletons\n502 Reaper\n503 GB Theme\n504 Back in Black\n505 7 Nation\n506 Yackety\n507 Bad Guy\n508 Radioactive\n509 Immigrant\n510 NotAfraid\n511 Cleaning\n512 MainTheme\n513 Saving Repeat\n514 thunderstruck",500,514,true));
    assert(pl_catalog_sync_saved());
    assert(pl_catalog_edit(501,"My override"));
    pl_catalog_load();
    title_is(500,"Saving the day");
    title_is(501,"My override");
    title_is(514,"thunderstruck");
    assert(!pl_catalog_import("one\ntwo",500,500,true));
    pl_catalog_load();
    title_is(514,"thunderstruck");
    pl_catalog_switch_profile();
    title_is(500,"Track 1");
    assert(pl_catalog_import("Another pack",500,500,true));
    pl_catalog_load();
    title_is(500,"Another pack");
    for(int i=0;i<3;i++) pl_catalog_switch_profile();
    assert(pl_catalog_profile()==0);
    title_is(500,"Saving the day");
    title_is(501,"My override");
    return 0;
}
