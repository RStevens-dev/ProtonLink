#include "button_profile.h"
#include "options.h"
#include <assert.h>
#include <string.h>

static unsigned commands, options;
static pl_action_t action_seen;
static pl_option_t option_seen;
bool pl_request(pl_action_t action) { ++commands; action_seen=action; return true; }
bool pl_request_option(pl_option_t option) { ++options; option_seen=option; return true; }

/* Workshop buttons call the generic dispatcher, not the stock slot wrapper. */
static void check_authored_vent(void)
{
    protonlink_status_t rig={
        .online=true,.pack_on=true,.transition_known=true,
        .temperature="Normal",.cyclotron="Normal"
    };
    unsigned hold=pl_profile_action_hold(PL_BIND_VENT);
    assert(hold==1000);
    for(unsigned generation=0;generation<3;generation++) {
        rig.pack_generation_known=generation!=0;
        rig.modern_pack=generation==2;
        unsigned before=commands;
        assert(!pl_profile_action_dispatch(PL_BIND_VENT,&rig,true,false,hold-1));
        assert(!pl_profile_action_dispatch(PL_BIND_VENT,&rig,false,false,hold));
        assert(!pl_profile_action_dispatch(PL_BIND_VENT,&rig,true,true,hold));
        assert(!pl_profile_action_dispatch(PL_BIND_VENT,NULL,true,false,hold));
        rig.online=false;
        assert(!pl_profile_action_dispatch(PL_BIND_VENT,&rig,true,false,hold));
        rig.online=true;
        rig.pack_on=false;
        assert(!pl_profile_action_dispatch(PL_BIND_VENT,&rig,true,false,hold));
        rig.pack_on=true;
        assert(commands==before && options==0);
        assert(pl_profile_action_dispatch(PL_BIND_VENT,&rig,true,false,hold));
        assert(commands==before+1 && action_seen==PL_VENT && options==0);
    }
}

int main(void)
{
    protonlink_status_t s={
        .online=true,.transition_known=true,.pack_generation_known=true,.vg_mode=true,
        .stream_change_known=true,.stream_change_reported=true,.music_known=true,.track=501,
        .advertised_options=1u<<PL_OPT_SLIME,.temperature="Normal",.cyclotron="Normal",
        .mode="Super Hero",.stream="Proton Stream",.cable="Connected"
    };
    for(unsigned i=0;i<PL_PACK_BUTTON_COUNT;i++) assert(pl_pack_button_hold(i,PL_BIND_DEFAULT)==1000);
    assert(!pl_pack_button_caption(PL_BIND_DEFAULT));
    assert(!strcmp(pl_pack_button_caption(PL_BIND_NEXT),"NEXT TRACK"));
    assert(!pl_profile_compact_caption(PL_BIND_DEFAULT));
    assert(!pl_profile_compact_caption(PL_BIND_COUNT));
    assert(!strcmp(pl_profile_compact_caption(PL_BIND_SHUFFLE_TOGGLE),"SHUF"));
    assert(!strcmp(pl_profile_compact_caption(PL_BIND_START),"PACK\nSTART"));
    for(int i=PL_BIND_DEFAULT+1;i<PL_BIND_COUNT;i++) {
        const char *wide=pl_pack_button_caption(i),*small=pl_profile_compact_caption(i);
        assert(wide && small && *wide && *small);
        size_t first=strcspn(small,"\n");
        assert(first>0 && first<=5);
        if(small[first]=='\n') assert(strlen(small+first+1)>0 && strlen(small+first+1)<=5);
    }
    assert(!pl_pack_button_available(5,PL_BIND_START,&s,true,false));
    assert(!pl_pack_button_available(0,PL_BIND_COUNT,&s,true,false));
    assert(!pl_pack_button_dispatch(0,PL_BIND_DEFAULT,&s,false,false,1000));
    assert(!pl_pack_button_dispatch(0,PL_BIND_DEFAULT,&s,true,true,1000));
    assert(!pl_pack_button_dispatch(0,PL_BIND_DEFAULT,NULL,true,false,1000));
    assert(!pl_pack_button_dispatch(0,PL_BIND_DEFAULT,&s,true,false,999));
    assert(commands==0 && options==0);
    assert(pl_pack_button_dispatch(0,PL_BIND_DEFAULT,&s,true,false,1000));
    assert(commands==1 && action_seen==PL_START);
    assert(pl_pack_button_hold(0,PL_BIND_NEXT)==0);
    assert(pl_pack_button_dispatch(0,PL_BIND_NEXT,&s,true,false,0));
    assert(commands==2 && action_seen==PL_NEXT);
    assert(pl_pack_button_dispatch(1,PL_BIND_PLAY_PAUSE,&s,true,false,0));
    assert(commands==3 && action_seen==PL_MUSIC_START);
    assert(pl_command_path(PL_MUSIC_START,&s) && !pl_command_path(PL_MUSIC_STOP,&s));
    s.playing=true;
    assert(!pl_command_path(PL_MUSIC_START,&s) && pl_command_path(PL_MUSIC_STOP,&s));
    assert(pl_pack_button_dispatch(1,PL_BIND_PLAY_PAUSE,&s,true,false,0));
    assert(commands==4 && action_seen==PL_PAUSE_RESUME);
    assert(pl_pack_button_dispatch(1,PL_BIND_MUSIC_STOP,&s,true,false,0));
    assert(commands==5 && action_seen==PL_MUSIC_STOP);
    s.music_known=false;
    assert(!pl_pack_button_dispatch(1,PL_BIND_MUSIC_STOP,&s,true,false,0));
    s.pack_on=true;
    s.firing=true;
    assert(!pl_pack_button_dispatch(0,PL_BIND_VENT,&s,true,false,1000));
    assert(!pl_pack_button_dispatch(0,PL_BIND_STREAM_SLIME,&s,true,false,1000));
    s.firing=false;
    assert(!pl_pack_button_dispatch(0,PL_BIND_STREAM_MESON,&s,true,false,1000));
    assert(!pl_pack_button_dispatch(0,PL_BIND_STREAM_SLIME,&s,true,false,999));
    assert(options==0 && commands==5);
    assert(pl_pack_button_dispatch(0,PL_BIND_STREAM_SLIME,&s,true,false,1000));
    assert(options==1 && option_seen==PL_OPT_SLIME);
    assert(pl_pack_button_dispatch(2,PL_BIND_DEFAULT,&s,true,false,1000));
    assert(commands==6 && action_seen==PL_VENT);
    assert(!pl_profile_action_available(PL_BIND_MUTE_TOGGLE,&s,true,false));
    s.advertised_options|=1u<<PL_OPT_MUTE;
    assert(!pl_profile_action_available(PL_BIND_MUTE_TOGGLE,&s,true,false));
    s.known_options|=1u<<PL_OPT_MUTE;
    assert(!pl_profile_action_dispatch(PL_BIND_MUTE_TOGGLE,&s,false,false,0));
    assert(pl_profile_action_dispatch(PL_BIND_MUTE_TOGGLE,&s,true,false,0));
    assert(option_seen==PL_OPT_MUTE);
    s.master=100;
    assert(!pl_profile_action_available(PL_BIND_VOLUME_MASTER_UP,&s,true,false));
    s.master=-1;
    assert(!pl_profile_action_available(PL_BIND_VOLUME_MASTER_UP,&s,true,false));
    s.music=0;
    assert(!pl_profile_action_available(PL_BIND_VOLUME_MUSIC_DOWN,&s,true,false));
    s.effects=60;
    assert(pl_profile_action_dispatch(PL_BIND_VOLUME_EFFECTS_DOWN,&s,true,false,0));
    assert(action_seen==PL_EFFECTS_DOWN);
    assert(!pl_profile_action_available(PL_BIND_SHUFFLE_TOGGLE,&s,true,false));
    s.advertised_options|=1u<<PL_OPT_1989;
    assert(!pl_profile_action_dispatch(PL_BIND_SOUND_THEME_1989,&s,true,false,0));
    s.pack_on=false;
    strcpy(s.wand_power,"Powered");
    strcpy(s.theme,"1984");
    assert(!pl_profile_action_dispatch(PL_BIND_SOUND_THEME_1989,&s,true,false,0));
    strcpy(s.wand_power,"Idle");
    assert(!pl_profile_action_dispatch(PL_BIND_SOUND_THEME_2024,&s,true,false,0));
    assert(pl_profile_action_dispatch(PL_BIND_SOUND_THEME_1989,&s,true,false,0));
    assert(option_seen==PL_OPT_1989);
    strcpy(s.theme,"1989");
    assert(!pl_profile_action_dispatch(PL_BIND_SOUND_THEME_1989,&s,true,false,0));
    s.online=false;
    assert(!pl_pack_button_dispatch(2,PL_BIND_NEXT,&s,true,false,5000));
    commands=options=0;
    check_authored_vent();
    return 0;
}
