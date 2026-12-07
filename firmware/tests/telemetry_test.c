#include <assert.h>
#include <stdio.h>
#include <string.h>
#include "telemetry.h"

static protonlink_status_t sample(const char *fields)
{
    char json[512];
    int n=snprintf(json,sizeof(json),"{\"pack\":\"Idle\",\"firing\":\"Idle\",\"temperature\":\"Venting\","
        "\"volMaster\":30,\"volEffects\":40,\"volMusic\":50%s}",fields);
    assert(n>0 && (size_t)n<sizeof(json));
    protonlink_status_t s;
    assert(protonlink_decode(json,&s));
    assert(strcmp(s.temperature,"Venting")==0);
    return s;
}

int main(void)
{
    protonlink_status_t s=sample(",\"packTempC\":0,\"packTempF\":0,\"esp32Pack\":true");
    assert(!s.pack_temp_c_known && !s.pack_temp_f_known);
    assert(!pl_show_pack_temperature(&s)); // Temperature/identity in /status is not trusted for generation.
    s.pack_generation_known=true;
    assert(!pl_show_pack_temperature(&s)); // Confirmed GPStar I.
    s.modern_pack=true;
    assert(pl_show_pack_temperature(&s)); // GPStar II, but no valid reading.
    s.online=false;
    assert(!pl_show_pack_temperature(&s));

    s=sample(",\"packTempC\":0,\"packTempF\":32");
    assert(s.pack_temp_c_known && s.pack_temp_c==0 && s.pack_temp_f_known && s.pack_temp_f==32);
    s=sample(",\"packTempC\":-0.5");
    assert(s.pack_temp_c_known && s.pack_temp_c==-0.5 && !s.pack_temp_f_known);
    s=sample(",\"packTempF\":0");
    assert(!s.pack_temp_c_known && s.pack_temp_f_known && s.pack_temp_f==0);
    s=sample(",\"packTempC\":\"bad\",\"packTempF\":87.8");
    assert(!s.pack_temp_c_known && s.pack_temp_f_known && s.pack_temp_f==87.8);
    s=sample("");
    assert(!s.pack_temp_c_known && !s.pack_temp_f_known);
    return 0;
}
