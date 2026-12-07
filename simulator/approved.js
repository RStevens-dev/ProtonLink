// Presentation only. All equipment actions are dispatched by app.js through its existing guards.
import {escapeHTML as esc} from './library.js';

export const approvedPages=["native-field","native-pack","native-audio","native-music","native-more",
 "native-stream","native-sensors","native-diagnostics","native-power","native-audio-options","library","track-tools","catalog-search","catalog-title","settings","display"];
export const approvedOrder=["native-pack","native-audio","native-music","native-stream","native-more"];
const dockNames=["Pack","Audio","Music","More"], channels=["master","effects","music"];
const streams=["Proton","Stasis","Slime","Meson","Spectral","Halloween","Christmas","Custom"];
const streamColors=["#f18b53","#65cfff","#80dd70","#e9c558","#b49af3","#f8a14a","#ff6256","#ef9bd8"];
const position=([x,y,w,h])=>"left:"+x+"px;top:"+y+"px;width:"+w+"px;height:"+h+"px";
const text=(r,value,cls="",extra="")=>'<div class="approved-text '+cls+'" style="'+position(r)+';'+extra+'">'+esc(String(value??"--"))+'</div>';
const originalButton=(r,label,action,options={})=>{
 const attrs=options.hold?'data-quick="'+esc(action)+'"':'data-act="'+esc(action)+'"';
 const art=options.image?' style="--approved-normal:url('+options.image+');--approved-pressed:url('+options.pressed+');'+position(r)+'"':' style="'+position(r)+'"';
 return '<button type="button" class="approved-hit '+(options.image?'approved-command ':'')+(options.visible?'approved-visible ':'')+(options.lockCaption?'approved-lock-caption ':'')+(options.menu?'approved-menu ':'')+(options.selected?'approved-selected':'')+'" '+attrs+art+' aria-label="'+esc(label)+'"'+(options.disabled?' disabled':'')+'>'+(options.visible?esc(label):'')+(options.hold?'<span class="approved-progress"></span>':'')+'</button>';
};
export function approvedMarkup(assets,page,ctx){
 const {s,can,holdAllowed,trackTitle,link,busy,readOnly,volumeQueue,reduced}=ctx;
 const button=(r,label,action,options={})=>{
  const match=ctx.mappedSlot?.(options.slot);
  if (!match)return originalButton(r,label,action,options);
  const mapped=match.action, hold=mapped?Boolean(mapped.quick):options.hold;
  const disabled=mapped?!match.allowed:options.disabled;
  const binding=mapped?'data-button-slot="'+esc(options.slot)+'"'+(hold?' data-mapped-hold':''):
    (options.hold?'data-quick':'data-act')+'="'+esc(action)+'"';
  const name=mapped?(hold?'Hold to ':'')+mapped.label:label;
  const reason=match.blockedReason?' title="'+esc(match.blockedReason)+'" aria-description="'+esc(match.blockedReason)+'"':'';
  const picture=match.picture?'<img alt="" '+(match.fit==='cover'?'class="approved-profile-cover" ':'')+'draggable="false" src="'+esc(match.picture)+'">':'';
  return '<button type="button" class="approved-hit approved-profile-button'+(options.selected&&!mapped?' approved-selected':'')+'" '+binding+' style="'+position(r)+'" aria-label="'+esc(name)+'"'+
    (disabled?' disabled':'')+reason+'>'+picture+(mapped||!picture?'<span class="approved-profile-caption">'+esc(name)+'</span>':'')+
    (hold?'<span class="approved-progress"></span>':'')+'</button>';
 };
 const g=assets.geometry,p=assets.pack,img=assets.images,online=!!s.online;
 const ready=link&&!s.locked&&!busy&&!readOnly;
 const enabled=(type,value)=>ready&&can(type,value);
 const status=!online?"LINK LOST":s.firing?"FIRING":s.lockout||["Critical","Warning"].includes(s.cyclotron)||s.temperature==="Venting"?"CHECK EQUIPMENT":s.pack?"PACK ACTIVE":"PACK STANDBY";
 const watchStatus=ctx.liveMode?(online?"LIVE LINK":"OFFLINE"):(online?"SIM LINK  |  SIM BAT 78%":"SIM OFF  |  SIM BAT 78%");
 const connection=(r,tile=false)=>button(r,"CONNECTION","connection",{visible:true,image:img[tile?"approved-connection_tile":"approved-connection_compact"],pressed:img[tile?"approved-connection_tile":"approved-connection_compact"],lockCaption:tile});
 const showConnection=!link;
 const nav=(rects,audio=false)=>rects.map((r,i)=>button(r,dockNames[i],"go:"+(audio&&i===1?"native-audio-options":["native-pack","native-audio","native-music","native-more"][i]))).join("");
 let background,content="";
 switch(page){
 case "native-field":
  background="approved-field_lock";content=showConnection?text([126,33,100,24],"OFFLINE","approved-small")+connection([234,21,144,46]):text([126,33,250,24],watchStatus,"approved-small");
  content+='<div id="approvedUnlock" class="approved-unlock" style="'+position(g.field_unlock[0])+'" aria-label="Hold to unlock"'+(ctx.liveMode?'':' role="button" tabindex="0" aria-description="Hold Space or Enter for two seconds"')+'><span id="holdRing"></span></div>';
  break;
 case "native-pack":{
  background="pack-background";
  const [x,y,w,h]=p.bindings.pack_status;
  content=text(p.bindings.watch_status,watchStatus,"approved-small approved-center")+
    text([x+6,y,w-12,h],status+(online&&Number.isInteger(s.level)?"\nPOWER LEVEL "+s.level:""),"approved-crt approved-center")+
    text([x,y+h+2,w,19],!online?"LINK LOST":busy?"SYNCING":ready?"LINKED":"READ ONLY","approved-small approved-center");
  ["start","stop","vent"].forEach((name,i)=>{
   const action=["on","off","vent"][i],ok=holdAllowed(action);
   content+=button(p.controls[name],"Hold to "+name,action,{slot:"pack."+name,hold:true,disabled:!ok,image:img["pl_pack_"+name+"_"+(ok?"normal":"disabled")],pressed:img["pl_pack_"+name+"_pressed"]});
  });
  content+=nav(dockNames.map(n=>p.controls[n]));break;
 }
 case "native-audio":
  background="approved-audio";content=text([126,33,250,24],watchStatus,"approved-small");
  g.audio_sliders.forEach(([x,y,w,h],i)=>{
   const k=channels[i],v=volumeQueue[k]?.target??s[k],known=online&&Number.isFinite(v);
   content+='<div class="approved-channel" data-channel="'+k+'" style="'+position([x,y,w,h])+';--level:'+(known?v:0)+'%">'+
     '<div class="approved-channel-name">'+k.toUpperCase()+'</div><strong>'+(known?v:"--")+'</strong>'+
     '<div class="approved-meter" data-fader="'+k+'" data-horizontal="true" role="slider" tabindex="'+(enabled("vol")&&known?0:-1)+'" aria-label="'+k+' volume" aria-disabled="'+! (enabled("vol")&&known)+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+(known?v:0)+'">'+Array.from({length:10},()=>'<i></i>').join("")+'<span></span></div></div>';
  });
  g.audio_keys.forEach((r,i)=>content+=button(r,(i%2?"Raise ":"Lower ")+channels[Math.floor(i/2)],"vol:"+channels[Math.floor(i/2)]+":"+(i%2?5:-5),{slot:"audio."+channels[Math.floor(i/2)]+"."+(i%2?"up":"down"),disabled:!enabled("vol")}));
  content+='<div class="approved-volume-note" id="volumeStatus" style="'+position([20,399,370,18])+'"></div>'+nav(g.audio_dock,true);break;
 case "native-music":
  background="approved-music";content=text([126,33,250,24],watchStatus,"approved-small")+
   text([58,153,294,32],online?trackTitle:"TRACK UNKNOWN","approved-track")+
   text([58,191,294,22],!online?"LINK LOST":s.paused?"PAUSED":s.playing?"PLAYING":"STOPPED","approved-small")+
   text([58,216,294,20],busy?"SYNCING":"","approved-small");
  ["mute","loop","shuffle"].forEach((type,i)=>{
   const value=s[{mute:"muted",loop:"loop",shuffle:"shuffle"}[type]];
   const action=ctx.liveMode?type+":"+(value?"off":"on"):type;
   content+=button(g.music_toggles[i],["MUTE","REPEAT","SHUFFLE"][i]+(value==null?" --":value?" ON":" OFF"),action,{slot:'music.'+(type==='loop'?'repeat':type),visible:true,disabled:!enabled(type)||value==null});
  });
  ["prev",s.playing?"pause":"play","stop","next"].forEach((type,i)=>content+=button(g.music_transport[i],["PREVIOUS",s.playing?(s.paused?"RESUME":"PAUSE"):"PLAY","STOP","NEXT"][i],type,{slot:"music."+["previous","play_pause","music_stop","next"][i],visible:true,disabled:!enabled(type)||(i===2&&!s.playing)||!s.first}));
  content+=button(g.music_library[0],"Track list","go:library")+nav(g.music_dock);break;
 case "library":{
  const menu=(r,label,act,disabled=false,selected=false)=>button(r,label,act,{visible:true,menu:true,disabled,selected});
  content=text([20,12,370,30],"AUX TRACK DATABASE","approved-center")+
   menu([30,49,350,39],"RETURN TO MUSIC","go:native-music")+
   menu([30,96,170,34],ctx.libraryFilter==="favorites"?"FAVORITES":"ALL TRACKS","libraryfilter:toggle")+
   menu([210,96,170,34],ctx.favorite?"UNSTAR CURRENT":"STAR CURRENT","starcurrent",!ctx.currentTrackValid)+
   menu([30,141,170,34],"SEARCH","catalogsearch")+
   menu([210,138,170,34],"TRACK TOOLS","go:track-tools")+
   text([30,184,350,20],online?trackTitle:"TRACK UNAVAILABLE","approved-small");
  ctx.ids.slice(ctx.libraryOffset,ctx.libraryOffset+7).forEach((id,i)=>{content+=menu([30,205+i*32,350,30],(id===s.track?"> ":"  ")+String(id-s.first+1).padStart(2,"0")+"    "+ctx.titleFor(id)+"    "+id+(ctx.favorites.includes(id)?"  *":""),"track:"+id,!enabled("track"),id===s.track)});
  if(!ctx.ids.length)content+=text([30,246,350,36],"NO MATCHING TRACKS","approved-center");
  content+=menu([45,434,155,48],"PREVIOUS PAGE","librarypage:-1",ctx.libraryOffset===0)+menu([210,434,155,48],"NEXT PAGE","librarypage:1",ctx.libraryOffset+7>=ctx.ids.length);
  break;
 }
 case "track-tools":{
  const menu=(r,label,act,disabled=false)=>button(r,label,act,{visible:true,menu:true,disabled});
  content=text([110,16,190,44],"TRACK TOOLS","approved-center")+
    menu([36,16,72,45],"BACK","catalogback")+menu([302,16,72,45],"LOCK","lock")+
    menu([24,79,362,45],"EDIT CURRENT TRACK TITLE","catalogtitle",!ctx.currentTrackValid||ctx.liveMode)+
    menu([24,130,362,45],"IMPORT TITLES","trackmanager",ctx.liveMode)+
    menu([24,181,362,45],"SYNC DEVICE TITLES","catalogsync",!ready||ctx.syncBusy)+
    text([24,235,362,28],ctx.catalogNotice,"approved-small")+
    text([24,265,362,28],ctx.liveMode?"LIVE / SESSION TITLES":"PROFILE: "+ctx.activePack,"approved-small")+
    menu([24,309,362,45],"PROFILE TOOLS (BROWSER)","fieldsetup",ctx.liveMode)+
    menu([24,393,362,46],"PLAYLIST TOOLS (BROWSER)","fieldsetup",ctx.liveMode);
  break;
 }
 case "catalog-search":
 case "catalog-title":{
  const search=page==="catalog-search",menu=(r,label,act)=>button(r,label,act,{visible:true,menu:true});
  content=text([24,16,362,40],search?"SEARCH TRACKS":"EDIT CURRENT TRACK TITLE","approved-center")+
    '<textarea id="approvedCatalogInput" aria-label="'+(search?"Track search":"Track title")+'" maxlength="'+(search?80:180)+'" class="approved-catalog-input" style="'+position([24,63,362,101])+'">'+esc(ctx.catalogDraft)+'</textarea>'+
    menu([24,186,174,45],"BACK","catalogcancel")+menu([212,186,174,45],"APPLY","catalogapply")+
    text([24,248,362,58],search?"Search by title or track ID. Clear the search to show all tracks.":"Local title override. Blank restores the device title.","approved-small");
  break;
 }
 case "settings":
 case "display":{
  const menu=(r,label,act,selected=false)=>button(r,label,act,{visible:true,menu:true,selected});
  content=text([110,16,190,44],page==="display"?"DISPLAY":"SETUP","approved-center")+
    menu([36,16,72,45],"BACK","go:"+(page==="display"?"settings":"native-more"))+menu([302,16,72,45],"LOCK","lock");
  if(page==="settings"){
    content+=menu([24,78,362,45],"REDUCED MOTION: "+(ctx.reduceMotion?"ON":"OFF"),"motion")+
      menu([24,133,362,45],"DISPLAY SETTINGS","go:display")+text([24,192,362,18],"DEFAULT SCREEN","approved-small");
    approvedOrder.forEach((dest,i)=>content+=menu([24+73*i,211,70,44],["PACK","AUDIO","MUSIC","STREAM","MORE"][i],"sethome:"+dest,dest===ctx.home));
    if(showConnection)content+=connection([24,266,144,46]);
    content+=text([24,342,362,28],"PROTONLINK / WATCH CONTROLLER","approved-small");
  }else{
    content+=button([24,85,362,45],"FACE: NATIVE ONLY","",{visible:true,menu:true,disabled:true})+
      button([24,144,362,45],"DYNAMIC FACES: NATIVE ONLY","",{visible:true,menu:true,disabled:true})+
      button([24,203,362,45],"PKE CONTACT LABELS: NATIVE ONLY","",{visible:true,menu:true,disabled:true})+
      button([24,262,362,45],"MARQUEE COLOR: NATIVE ONLY","",{visible:true,menu:true,disabled:true})+
      menu([24,321,362,45],"SWIPE NAVIGATION: "+(ctx.gestures?"ON":"OFF"),"swipenav");
  }break;
 }
 case "native-more":
  background="approved-more";content=text([126,33,250,24],watchStatus,"approved-small");
  ["native-stream","native-sensors","native-power","settings"].forEach((dest,i)=>content+=button(g.more_keys[i],["Stream","Sensors","Power","Setup"][i],"go:"+dest));
  content+=button(g.more_keys[4],"FIELD LOCK","lock",{visible:true,lockCaption:true})+(showConnection?connection(g.more_keys[5],true):"")+nav(g.more_dock);break;
 case "native-stream":
  background="approved-stream";content=text([126,33,250,24],watchStatus,"approved-small");
  {const [x,y,w,h]=g.stream_header[0];const i=streams.indexOf(s.stream);content+=text([x+4,y+1,w-8,h-6],online?(s.stream||"UNKNOWN").toUpperCase():"LINK LOST","approved-crt", "color:"+(streamColors[i]||"#91a6ac"));}
  streams.forEach((value,i)=>content+=button(g.stream_buttons[i],"Hold to select "+value,"stream:"+value,{slot:"stream."+value.toLowerCase(),hold:true,disabled:!holdAllowed("stream:"+value),selected:online&&s.stream===value}));
  content+=nav(g.stream_dock);break;
 case "native-audio-options":
  background="approved-audio_options";content=text([126,33,250,24],watchStatus,"approved-small");
  [[36,130,166,69],[207,130,166,69],[36,207,166,69],[207,207,166,69]].forEach((r,i)=>content+=button(r,["Convention","Indoor","Parade","Quiet"][i],"audiopreset:"+["Convention","Indoor","Parade","Quiet"][i],{disabled:!ready}));
  content+=button([36,285,337,51],reduced?"RESTORE PREVIOUS AUDIO":"50% AUDIO REDUCTION","reduceaudio",{visible:true,disabled:!ready})+
   button([36,342,337,51],"Back to mixer","go:native-audio")+nav(g.audio_dock);break;
 case "native-sensors":
 case "native-diagnostics":
 case "native-power":{
  const index=["native-sensors","native-diagnostics","native-power"].indexOf(page);
  background=index===2?"approved-power":"approved-sensors";
  content=text([126,33,250,24],watchStatus,"approved-small");
  if(index===0){
   const showPackTemp=ctx.liveMode&&online&&link&&ctx.packGeneration===2;
   const packTemp=Number.isFinite(s.packTempC)?s.packTempC.toFixed(1)+" C":
     Number.isFinite(s.packTempF)?s.packTempF.toFixed(1)+" F":null;
   const values=ctx.liveMode?[s.battVoltage,packTemp,s.wandAmps,s.canChangeStream]:[null,null,null,null];
   g.sensor_fields.forEach(([x,y,w,h],i)=>{
    if(i===1&&!showPackTemp)return;
    const v=values[i];content+='<div class="approved-card" style="'+position([x,y,w,h])+'"><small>'+["PACK BATTERY","PACK TEMP","WAND CURRENT","STREAM WINDOW"][i]+'</small><strong>'+esc(v==null?"--":String(v))+'</strong></div>';
   });
  }else if(index===1){
   const rows=[["PACK",s.pack?"Powered":"Idle"],["WAND",s.wand?"Connected":"Lost"],["RIBBON",s.cable?"Connected":"Lost"],["LID",s.lid?"Fitted":"Removed"],["FIRING",s.firing?"Firing":"Idle"],["CYCLOTRON",s.cyclotron],["VENT STATE",s.temperature],["STREAM",s.stream],["MODE",s.mode]];
   content+='<div class="approved-diagnostics" style="'+position([32,80,347,254])+'"><strong>PACK &amp; WAND DIAGNOSTICS</strong>'+rows.map(([k,v])=>'<div>'+k+'<span>'+esc(online?String(v??"--"):"--")+'</span></div>').join("")+'</div>';
  }else{
   g.power_fields.forEach(([x,y,w,h],i)=>content+=text([x,y,w,h],["WATCH BATTERY","VOLTAGE","USB POWER","CHARGE STATE","PMIC TEMP","SYSTEM TEMP"][i]+"   "+(i===0&&!ctx.liveMode?"78% (SIM)":"--"),"approved-small approved-power"));
  }
  content+=text([164,354,82,22],(index+1)+" / 3","approved-center approved-small");
  g.sensor_keys.forEach((r,i)=>content+=button(r,i?"Next sensor page":"Previous sensor page","go:"+["native-sensors","native-diagnostics","native-power"][Math.max(0,Math.min(2,index+(i?1:-1)))],{disabled:i?index===2:index===0}));
  content+=nav(g.sensor_dock);break;
 }
 default:return null;
 }
 return {background:background?img[background]:null,content};
}
