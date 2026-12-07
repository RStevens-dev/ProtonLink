import './workshop-archive.js';
import {buttonAction,decodeProfilePictures,parseButtonProfile} from './button-profile.js';
import {exportSettings,parseSettings,MAX_SETTINGS_SIZE} from './portable-settings.js';
import {connectionStatus,controlStatus,capabilityStatus,diagnosticReport} from './owner-tools.js';

import {subscribeTelemetry} from './telemetry.js';
import {liveStreamAllowed,commandPath,optionRoutes,sendCommand,commandedField,outcome} from './commands.js';
import {lightColor,packGeneration,hardwareProfile,discoveredRing} from './hardware.js';
import {discover,configured,deviceTracks} from './discovery.js';
import {initial,dispatch,streams,themes,canChangeStream} from './model.js';
import {runCases} from './cases.js';
import {decodeStatus,isLocal,capabilitySummary,ReadOnlyTransport} from './live.js';
import {normalizeVisual,equipmentState,illumination,eventChanges,emptyStats,accumulate,duration} from './immersion.js';
import {presets,normalizeField,selectTracks,readiness,volumeSnapshot,reduceAudio,equipmentSnapshot,equipmentPlan} from './field.js';
import {fresh,linked,classify,commandGuard,backup,parseBackup,scenarios,runScenario,quality} from './reliability.js';
import {COMMAND_HOLD_MS,allowed as quickAllowed,intent as quickIntent} from './quick.js';
import {validRange,fromDevice,trackTitle,importTracks,fromFilenames,entriesOf,validateEntries} from './library.js';
import {DEFAULT_FACE,DEFAULT_COLOR,normalizeColor,resolveFace} from './faces.js';
import {status,route,push,sync,connect} from './protocol.js';
import {channels,volumeTarget,nextVolumeIntent,queueVolume,dueVolumes,VOLUME_DEBOUNCE_MS} from './volume.js';
import {profiles,defaults,diff,simulate,readPreview,routes,intentFor} from './lab.js';
import {approvedMarkup,approvedPages,approvedOrder} from './approved.js';
let approvedAssets=null, originalArtwork=null, themeId="original";
let approvedHome='native-music', libraryOffset=0;
try{const home=localStorage.getItem('protonlink.beta.home');if(approvedOrder.includes(home))approvedHome=home}catch{}
let s=initial(),page="native-field",hold=null,start=null;
let cfg=defaults(),cached=initial(),pending=false,epoch=0,session=[],recording=false,recordStart=0,replaying=false,confirmation=null,confirmTimer=null,faceId=DEFAULT_FACE,preferences={dock:"mixer",followEra:false,reduceMotion:false,marqueeColor:{...DEFAULT_COLOR},mainMode:"quick"};
let visualSettings=normalizeVisual(),stats=emptyStats(),lastObserved=null,observedAt=Date.now(),overlayTimer=null,bootTimer=null,booting=false;
try{const v=JSON.parse(localStorage.getItem("protonlink.immersion")||"{}");visualSettings=normalizeVisual(v.visual)}catch{}
let stopTelemetry, preferenceEpoch=0;
let liveControl=false,liveCommanded={},livePrefs={},liveDiscoveryBusy=false,liveMode=false,liveGeneration=0,liveBusy=false,liveConfig=null,liveRaw=null,liveSaved=null,liveTimer=null;const liveTransport=new ReadOnlyTransport();
let fieldSettings=normalizeField(),libraryFilter="all",librarySearch="",catalogDraft="",catalogTrack=null,catalogNotice="",reducedAudio=null;
try{fieldSettings=normalizeField(JSON.parse(localStorage.getItem("protonlink.field")||"{}"))}catch{}
let lastTelemetry=Date.now(),health=[],commandState="No command",wasLinked=true,nativePreview=false;
let quickHold=null;
let volumeQueue={},volumeTimer=null,volumeDrag=null,volumeFlushing=false,volumeGeneration=0,volumeMessage='',volumeError=false;
let trackStore={local:{},synced:{},auto:true},trackDraft=null;
try{const data=JSON.parse(localStorage.getItem("protonlink.trackLibrary")||"null");if(data){trackStore={local:validateEntries(data.local||[]),synced:validateEntries(data.synced||[]),auto:data.auto!==false}}}catch{}
let buttonProfile=null, readingButtonProfile=false;
let ownerConnecting=false, ownerFailure=null, activePractice=null, importingSettings=false;
const $=id=>document.getElementById(id),note=t=>$("note").textContent=t;
function lock(){cancelQuickHold();cancelVolumes('Pending volume adjustments cancelled by Field Lock');cancelConfirmation();if(!s.locked){epoch++;if(!liveMode)pending=false;local("Field Lock engaged · no equipment command")}clearTimeout(hold);hold=null;start=null;s=dispatch(s,{type:"lock"});page="native-field";render()}
let logs=[],traffic=[],trafficPaused=false,sequence=0;
function record(events){for(const e of events){if(linked(s,cfg)&&((e.kind==="WS"&&e.body?.pack!==undefined)||(e.summary==="200 OK · /status"&&e.body?.pack!==undefined)))lastTelemetry=Date.now()}for(const e of events)traffic.push({...e,id:++sequence,time:new Date().toISOString()});if(traffic.length>1000)traffic=traffic.slice(-1000);if(!trafficPaused)showTraffic()}
function local(summary,body=null){record([{kind:"LOCAL",direction:"Watch / bench",summary,body}])}
function showTraffic(){const el=$("traffic"),filter=$("trafficFilter").value;const expanded=new Set([...el.querySelectorAll("details[open]")].map(d=>d.dataset.id));const atBottom=el.scrollHeight-el.scrollTop-el.clientHeight<35;const prev=el.scrollTop;const rows=traffic.filter(e=>filter==="ALL"||e.kind===filter);el.replaceChildren(...rows.map(e=>{const d=document.createElement("details");d.dataset.id=e.id;d.open=expanded.has(String(e.id));const sum=document.createElement("summary");sum.className=e.kind;const stamp=document.createElement("span");stamp.className="stamp";stamp.textContent=e.time.slice(11,23)+"  #"+e.id+"  ";sum.append(stamp,document.createTextNode(e.direction+" · "+e.summary));d.append(sum);if(e.body!==null){const p=document.createElement("pre");p.textContent=JSON.stringify(e.body,null,2);d.append(p)}return d}));el.scrollTop=atBottom?el.scrollHeight:prev;$("trafficCount").textContent=rows.length+" shown / "+traffic.length+" buffered · "+(trafficPaused?"paused":"live")}
function physicalTraffic(before){if(cfg.gateway&&cfg.gatewayPower&&s.online)cached={...s};if(before.online&&!s.online){record([{kind:"FAULT",direction:"Attenuator ↛ Watch",summary:"/ws · simulated connection lost",body:null}]);return}if(!before.online&&s.online&&cfg.gatewayPower){record(connect(s));if(!cfg.gateway)record(sync(s,false));return}if(cfg.gateway&&cfg.gatewayPower&&s.online&&JSON.stringify(status(before))!==JSON.stringify(status(s)))record([push(s)]);else if(!s.online||!cfg.gateway||!cfg.gatewayPower)local("Physical state changed offline · no telemetry delivered")}

function log(source,detail){logs.unshift(new Date().toLocaleTimeString()+' · '+source+' · '+detail);logs=logs.slice(0,50);$("log").replaceChildren(...logs.map(v=>{const el=document.createElement("div");el.textContent=v;return el}))}
function renderPack(){
 const profile=liveMode?hardwareProfile(livePrefs):{};
 const count=liveMode?profile.cell:13,cycle=4/({Normal:1,Active:2,Warning:3,Critical:4,Recovery:1}[s.cyclotron]||1),powered=(!liveMode||s.online)&&(s.pack||s.ramping),outer=powered&&s.lid,red=liveMode?lightColor(livePrefs.pack,"ledCycLid",s.stream,"#fa3936"):"#fa3936";
 const lamps=[45,135,225,315].map((a,i)=>'<g transform="rotate('+a+' 145 246)"><circle cx="145" cy="193" r="17" fill="#171b1e" stroke="#72787a" stroke-width="4"/><circle class="physical-lens '+(outer?"lit":"")+'" style="--cycle:'+cycle+'s;--phase:'+(-i*cycle/4)+'s;animation-direction:'+((s.direction??(liveMode?configured(livePrefs).direction:null))===false?"reverse":"normal")+'" cx="145" cy="193" r="11" fill="'+(outer?red:"#3d2022")+'"/></g>').join("");
 $("packGraphic").innerHTML='<svg class="pack-view" viewBox="0 0 390 330" role="img" aria-label="Illustrative GPStar pack and wand status"><defs><linearGradient id="metal"><stop stop-color="#454c50"/><stop offset=".48" stop-color="#242a2d"/><stop offset="1" stop-color="#121719"/></linearGradient></defs><path d="M35 18H167L204 63L230 150V303L209 317H37Z" fill="#3a4246" stroke="#6b7376" stroke-width="2"/><path d="M46 29H160L190 66L218 151V295L201 305H47Z" fill="url(#metal)" stroke="#515a5e"/><rect x="53" y="35" width="69" height="56" rx="5" fill="#151b1e" stroke="#626b6f"/><path d="M60 44H115M60 54H115M60 64H115M60 74H115" stroke="#545d60" stroke-width="4"/><rect x="59" y="103" width="34" height="123" rx="5" fill="#061016" stroke="#536269" stroke-width="3"/>'+Array.from({length:count},(_,i)=>'<rect class="physical-cell '+(powered?"lit":"")+'" style="--phase:'+(-i*.085)+'s" x="65" y="'+(109+i*111/count)+'" width="22" height="'+(111/count-2)+'" rx="1" fill="'+(powered?(liveMode?lightColor(livePrefs.pack,"ledPowercell",s.stream,"#37baff"):"#37baff"):"#142b38")+'"/>').join("")+'<path d="M105 99H142L152 168H108Z" fill="#3c4446" stroke="#697376"/><path d="M115 102V156M125 102V156M135 102V156" stroke="#7a8386" stroke-width="2"/><rect x="164" y="68" width="18" height="76" rx="5" fill="#858477" stroke="#b6b1a1"/><path d="M173 70V42H145" fill="none" stroke="#b89b48" stroke-width="5"/><circle cx="145" cy="246" r="76" fill="#101618" stroke="#5e686b" stroke-width="6"/><circle cx="145" cy="246" r="65" fill="'+(s.lid?"#262c2f":"#0b1113")+'" stroke="#414c50" stroke-width="4"/>'+(s.lid?lamps:'<text x="145" y="250" fill="#e7b76e" text-anchor="middle" font-size="12">LID REMOVED</text>')+'<path d="M204 133Q235 155 218 211" stroke="'+(s.cable?"#98856b":"#fc6b5b")+'" stroke-width="12" fill="none" stroke-dasharray="'+(s.cable?"0":"8 6")+'"/><path d="M204 133Q235 155 218 211" stroke="#bb6550" stroke-width="7" fill="none" stroke-dasharray="2 4"/><path d="M222 291Q280 322 291 246L303 208" stroke="'+(s.wand?"#657075":"#a44942")+'" stroke-width="12" fill="none" stroke-dasharray="'+(s.wand?"0":"8 6")+'"/><path d="M222 291Q280 322 291 246L303 208" stroke="#242b2e" stroke-width="8" fill="none" stroke-dasharray="2 4"/><g transform="rotate(12 308 133)"><rect x="296" y="101" width="26" height="114" rx="5" fill="#323b3f" stroke="#778287"/><rect x="292" y="104" width="34" height="57" rx="4" fill="#1b2225" stroke="#667277"/><rect x="304" y="'+(s.barrel?46:70)+'" width="10" height="'+(s.barrel?59:35)+'" rx="2" fill="'+(s.firing?"#edaa69":"#6f787d")+'"/><rect x="297" y="113" width="7" height="38" fill="#11191d"/>'+Array.from({length:profile.bargraph||5},(_,i)=>'<rect class="wand-segment" x="298" y="'+(115+i*35/(profile.bargraph||5))+'" width="5" height="'+(35/(profile.bargraph||5)*.75)+'" fill="'+(s.wandPower&&i>=(profile.bargraph||5)*(1-s.level/5)?"#edc376":"#394044")+'"/>').join("")+'<circle cx="316" cy="127" r="3" fill="'+(s.wandPower?"#e54a42":"#3b2525")+'"/></g><g fill="#a2b3ba" font-size="9" font-family="monospace"><text x="14" y="99">CELL</text><text x="231" y="141">RIBBON</text><text x="231" y="153">'+(s.cable?"ATTACHED":"ALARM")+'</text><text x="284" y="25">WAND</text><text x="267" y="314">HOSE / SERIAL</text></g>'+(liveMode?discoveredRing(profile,{...s,pack:powered},livePrefs.pack):"")+'</svg>';
 const data={Pack:s.ramping?"Ramping":s.pack?"Powered":"Idle",Cyclotron:s.cyclotron,"Wand":s.wand?(s.wandPower?"Powered":"Idle"):"Disconnected",Safety:s.barrel?"Extended":"Retracted",Ribbon:s.cable?"Attached":"Alarm",Lid:s.lid?"Attached":"Removed",Music:s.playing?(s.paused?"Paused":"Playing"):"Stopped",Stream:s.stream};if(liveMode)Object.assign(data,{"Mode":s.mode,"Master":s.master+"%","Effects":s.effects+"%","Music volume":s.music+"%","Track ID":s.track,"Track range":s.first+"–"+s.last,"Supply voltage":s.battVoltage==null?"Unknown":s.battVoltage+" V","Mute":s.muted==null?"Unknown":s.muted?"On":"Off","Loop":s.loop==null?"Unknown":s.loop?"On":"Off","Shuffle":s.shuffle==null?"Unknown":s.shuffle?"On":"Off","Smoke":s.smoke==null?"Unknown":s.smoke?"On":"Off","Vibration":s.vibration==null?"Unknown":s.vibration?"On":"Off","Direction":s.direction==null?"Unknown":s.direction?"CW":"CCW","Ramping":s.ramping==null?"Unknown":s.ramping?"Yes":"No"});
 if(liveMode){const c=configured(livePrefs);Object.assign(data,{"Configured smoke":c.smoke==null?"Unknown":c.smoke?"On":"Off","Configured direction":c.direction==null?"Unknown":c.direction?"CW":"CCW","Outer LEDs":livePrefs.pack?.prefsAvailable===true?Number(livePrefs.pack.ledCycLidCount):"Unknown","Inner LEDs":livePrefs.pack?.prefsAvailable===true?Number(livePrefs.pack.ledCycCakeCount):"Unknown"})}if(liveMode)for(const [k,v] of Object.entries(liveCommanded))data["Last command "+k]=v.path+" (ack; not verified)";$("packData").innerHTML=Object.entries(data).map(([k,v])=>'<div><span>'+k+'</span>'+v+'</div>').join("");
 $("level").value=String(s.level);
 for(const el of $("physical").querySelectorAll("button")){const k=el.dataset.physical,on=k==="power"?s.pack:k==="music"?s.playing:k==="mode"?s.mode==="Upgraded":s[k];el.textContent=({power:"PACK",music:"MUSIC",wand:"WAND LINK",cable:"RIBBON",firing:"FIRING",lid:"LID",wandPower:"WAND PWR",barrel:"BARREL",ramping:"RAMP",mode:"MODE",vgMode:"VG"})[k]+" · "+(k==="mode"?s.mode:on?"ON":"OFF");el.className=on?"green":""}
 $("json").textContent=liveMode?JSON.stringify(liveRaw??{error:"No valid live sample"},null,2):JSON.stringify(!s.online||!cfg.gatewayPower?{error:"Simulated HTTP timeout"}:cfg.gateway?status(s):{},null,2);
}
function availableStreams(){
 if(!liveMode)return cfg.profile==="legacy"?[]:profiles[cfg.profile].streams;
 if(!streams.includes(s.stream))return [];
 const configuredModes=liveConfig?.streamModes;
 return streams.filter(value=>{
  const path=route(s,{type:"stream",value});
  const configured=!Array.isArray(configuredModes)||configuredModes.some(mode=>mode?.value===path.slice("/pack/stream/".length));
  return configured&&livePrefs.routes?.[path]?.put&&!missingLiveRoutes.has(path);
 });
}
function supportsControl(type,value){
 if(liveMode&&!liveControl)return false;
 if(type==="theme"){
  if(!liveMode)return cfg.profile!=="legacy";
  if(!themes.includes(s.theme)||livePrefs.pack?.prefsAvailable!==true||typeof livePrefs.pack.esp32Pack!=="boolean")return false;
  const path=route(s,{type,value});
  return value!==s.theme && !s.pack && !s.wandPower && s.ramping===false &&
    Boolean(livePrefs.routes?.[path]?.put)&&!missingLiveRoutes.has(path);
 }
 if(type==="stream")return (!liveMode || (livePrefs.pack?.prefsAvailable===true && typeof livePrefs.pack.esp32Pack==="boolean")) && availableStreams().includes(value) && (!liveMode || (liveStreamAllowed(s) && value!==s.stream));
 if(!liveMode)return !["smoke","vibration","direction"].includes(type)||cfg.profile!=="legacy";
 if(["cable","attenuate","lockout","restart"].includes(type))return false;
 if(["smoke","vibration","direction"].includes(type) &&
   (livePrefs.pack?.prefsAvailable!==true || typeof livePrefs.pack.esp32Pack!=="boolean" ||
    s.ramping!==false || s.firing || s.lockout!==false || s.temperature!=="Normal"))return false;
 const routes=optionRoutes(type);
 return !routes.length || (typeof s[commandedField({type})]==="boolean" &&
   routes.every(path=>livePrefs.routes?.[path]?.put&&!missingLiveRoutes.has(path)));
}
function compactPack(){
 return liveMode?livePrefs.pack?.esp32Pack!==true:cfg.profile==="legacy";
}
function watchRender(){applyVisual();
 const body=$("body");
 $("watch").className="approved-mode";$("watch").style.touchAction="none";
 $("head").replaceChildren();$("foot").replaceChildren();
 body.className="approved-screen";
 if(!approvedAssets){body.dataset.page="artwork-unavailable";body.style.backgroundImage="";body.innerHTML='<p class="approved-unavailable">Approved beta artwork is loading or unavailable. Controls are disabled.</p>';return;}
 if(s.locked)page="native-field";
 if(!approvedPages.includes(page))page=approvedHome;
 const ids=page==="library"?selectTracks(s.first,s.last,id=>trackTitle(trackStore.local,trackStore.synced,id,s.first),librarySearch,libraryFilter==="favorites"?fieldSettings.favorites:null):[];
 if(page==="library")libraryOffset=Math.min(libraryOffset,Math.max(0,Math.floor((ids.length-1)/7)*7));
 const view=approvedMarkup(approvedAssets,page,{s,liveMode,packGeneration:liveMode?packGeneration(livePrefs):null,readOnly:liveMode&&!liveControl,
    link:linked(s,cfg)&&fresh(lastTelemetry),busy:pending||volumeFlushing,
    can:supportsControl,holdAllowed:heldAllowed,mappedSlot,trackTitle:trackTitle(trackStore.local,trackStore.synced,s.track,s.first),
    titleFor:id=>trackTitle(trackStore.local,trackStore.synced,id,s.first),volumeQueue,reduced:!!reducedAudio,
    home:approvedHome,reduceMotion:preferences.reduceMotion,gestures:fieldSettings.gestures,ids,libraryOffset,libraryFilter,
    favorite:fieldSettings.favorites.includes(s.track),favorites:fieldSettings.favorites,currentTrackValid:validRange(s.first,s.last)&&Number.isInteger(s.track)&&s.track>=s.first&&s.track<=s.last,
    catalogDraft,catalogNotice,activePack:fieldSettings.activePack,syncBusy:liveDiscoveryBusy});
 // Telemetry refresh must not replace an open editor or its Apply button during a tap.
 if(body.dataset.page===page&&["catalog-search","catalog-title"].includes(page)&&$("approvedCatalogInput"))return;
 body.dataset.page=page;body.style.backgroundImage=view.background?"url("+view.background+")":"none";
 body.innerHTML=view.content;
}

let simulatedVentTimer=null;
function monitorSimulatedVent(){
 if(liveMode||s.temperature!=="Venting"){
  clearTimeout(simulatedVentTimer);simulatedVentTimer=null;return;
 }
 if(simulatedVentTimer!==null)return;
 simulatedVentTimer=setTimeout(()=>{
  simulatedVentTimer=null;
  if(liveMode||s.temperature!=="Venting")return;
  const before=s;
  s=dispatch(s,{type:"vent-recovered"});
  physicalTraffic(before);
  render();
 },4000);
}
function render(){monitorSimulatedVent();observeField();renderPack();if(liveMode)paintLiveControls();if((quickHold&&!quickHold.done)||(liveMode&&hold)){renderLab();return;}if(volumeDrag){renderLab();return;}const authoritative=s;s={...cached,locked:authoritative.locked,online:authoritative.online&&cfg.gateway&&cfg.gatewayPower};watchRender();s=authoritative;renderLab();paintVolumes()}
$("watch").addEventListener("click",e=>{const button=e.target.closest("button"),slot=button?.dataset.buttonSlot;if(slot){if(!button.disabled)runMapped(slot,false);return;}const a=button?.dataset.act;if(a==="connection"){lock();document.querySelector('[data-mobile="console"]')?.click();document.querySelector('[data-tab="connection"]').click();return}if(liveMode&&!liveControl)return;if(!a||s.locked)return;let [type,v,d]=a.split(":");if(type==="go"){cancelQuickHold();if(!approvedPages.includes(v))return;page=v;if(v==="library"){libraryFilter="all";librarySearch="";libraryOffset=Math.max(0,Math.floor((s.track-s.first)/7)*7)}render();return}if(type==="lock"){lock();return}if(type==="catalogsearch"){catalogDraft=librarySearch;page="catalog-search";render();return}if(type==="catalogtitle"){if(liveMode||!validRange(cached.first,cached.last)||!Number.isInteger(cached.track)||cached.track<cached.first||cached.track>cached.last)return;catalogTrack=cached.track;catalogDraft=trackTitle(trackStore.local,trackStore.synced,catalogTrack,cached.first);page="catalog-title";render();return}if(type==="catalogback"){page="library";render();return}if(type==="catalogcancel"){page=page==="catalog-search"?"library":"track-tools";render();return}if(type==="catalogapply"){const editor=$("approvedCatalogInput");if(editor)catalogDraft=editor.value;if(page==="catalog-search"){librarySearch=catalogDraft.trim().slice(0,80);libraryOffset=0;page="library";render();return}if(page==="catalog-title"&&!liveMode){if(!validRange(cached.first,cached.last)||catalogTrack<cached.first||catalogTrack>cached.last){catalogNotice="Track range changed; title not saved";}else{const title=catalogDraft.trim().slice(0,180);if(title)trackStore.local[catalogTrack]=title;else delete trackStore.local[catalogTrack];catalogNotice=saveTrackStore()?"Local title saved":"Storage unavailable; session only";refreshTrackManager();}page="track-tools";render();return}return}if(type==="catalogsync"){if(page!=="track-tools"||!linked(s,cfg)||!fresh(lastTelemetry)||pending||liveDiscoveryBusy)return;if(liveMode){catalogNotice="Reading device titles";readRealConfig().then(()=>{catalogNotice=$("liveMessage").textContent;render()})}else{syncTrackNames();catalogNotice=$("nameStatus").textContent;}render();return}if(type==="trackmanager"){if(!liveMode)openTrackManager();return}if(type==="fieldsetup"){document.querySelector('[data-mobile="console"]')?.click();document.querySelector('[data-tab="field"]').click();refreshField();return}if(type==="libraryfilter"){libraryFilter=libraryFilter==="all"?"favorites":"all";libraryOffset=0;render();return}if(type==="librarypage"){libraryOffset=Math.max(0,libraryOffset+7*Number(v));render();return}if(type==="starcurrent"){if(s.track>=s.first&&s.track<=s.last&&s.first>=500){fieldSettings.favorites=fieldSettings.favorites.includes(s.track)?fieldSettings.favorites.filter(id=>id!==s.track):[...fieldSettings.favorites,s.track];saveField();refreshField()}render();return}if(type==="sethome"){if(approvedOrder.includes(v)){approvedHome=v;try{localStorage.setItem("protonlink.beta.home",v)}catch{}}render();return}if(type==="swipenav"){fieldSettings.gestures=!fieldSettings.gestures;saveField();refreshField();render();return}if(type==="motion"){preferences.reduceMotion=!preferences.reduceMotion;savePrefs();render();return}if(type==="audiopreset"){applyAudio(presets[v]);return}if(type==="reduceaudio"){if(!linked(s,cfg)||s.locked||pending||volumeFlushing||Object.keys(volumeQueue).length)return;if(reducedAudio){const values=reducedAudio;reducedAudio=null;applyAudio(values)}else{reducedAudio=volumeSnapshot(cached);applyAudio(reduceAudio(reducedAudio))}render();return}let intent={type,value:v};if(type==="track"){intent.value=Number(v);if(page==="library"){const libraryPage=page;if(!s.online||!cfg.gateway||!cfg.gatewayPower||pending)return;sendIntent(intent).then(ok=>{if(ok&&!s.locked&&page===libraryPage){page="native-music";render()}});return}}if(type==="vol"){setVolume(v,(volumeQueue[v]?.target??cached[v])+Number(d));return}if(type==="power"&&!cached.pack&&readiness(cached,linked(s,cfg),fresh(lastTelemetry)).some(x=>!x[1])){note("Equipment not ready");return}if(liveMode&&["mute","loop","shuffle","smoke","vibration","direction","cable"].includes(type)){if(!["on","off"].includes(v)){if(compactPack()&&type==="mute"&&typeof cached.muted==="boolean"){askConfirm({type,value:!cached.muted});return}note("Unsupported equipment action");return}intent.value=v==="on";askConfirm(intent);return}if(["power","smoke","vent"].includes(type)){intent.value=type==="power"?!cached.pack:!cached.smoke;askConfirm(intent);return}sendIntent(intent)});
$("watch").addEventListener("input",e=>{if(e.target.id==="approvedCatalogInput"&&!s.locked&&["catalog-search","catalog-title"].includes(page))catalogDraft=e.target.value;});
function beginFieldHold(){
 note("Keep holding…");const ring=$("holdRing");
 if(ring){ring.style.transition="width 2s linear";ring.getBoundingClientRect();ring.style.width="100%";}
 hold=setTimeout(()=>{
   const target=start?.fieldKey ? start.el : null;
   hold=null;start=null;
   if(!linked(s,cfg)||(target&&(liveMode||!target.isConnected||document.activeElement!==target))){lock();return;}
   s=dispatch(s,{type:"unlock"});cached={...s};page=approvedHome;
   note("Controls unlocked");local("Field Lock released · no equipment command");render();
   if(target){const watch=$("watch");watch.tabIndex=-1;watch.focus({preventScroll:true});}
 },2000);
}
function cancelKeyboardFieldHold(){
 if(!hold||!start?.fieldKey)return;
 clearTimeout(hold);hold=null;start=null;
 const ring=$("holdRing");
 if(ring){ring.style.transition="none";ring.style.width="0%";}
 note("Hold for 2 seconds");
}
$("watch").addEventListener("keydown",e=>{
 const el=e.target.closest("#approvedUnlock");
 if(!el||liveMode)return;
 if(e.key==="Escape"&&start?.fieldKey){e.preventDefault();cancelKeyboardFieldHold();return;}
 if(![" ","Enter"].includes(e.key)||e.altKey||e.ctrlKey||e.metaKey)return;
 e.preventDefault();
 if(e.repeat||!s.locked||!linked(s,cfg)||!approvedAssets||hold)return;
 start={el,fieldKey:e.key};
 beginFieldHold();
});
$("watch").addEventListener("keyup",e=>{
 if(start?.fieldKey===e.key){e.preventDefault();cancelKeyboardFieldHold();}
});
$("watch").addEventListener("focusout",e=>{
 if(start?.fieldKey&&e.target===start.el)cancelKeyboardFieldHold();
});
window.addEventListener("blur",cancelKeyboardFieldHold);
$("watch").addEventListener("pointerdown",e=>{if(e.target.closest('[data-act="connection"],#approvedCatalogInput'))return;if(!s.locked){if(!fieldSettings.gestures||!approvedOrder.includes(page))return;if(!e.target.closest("button,input,select,[data-fader]")&&!confirmation)start={x:e.clientX,y:e.clientY,nav:true};return}if(!e.isPrimary||e.button!==0||hold||!linked(s,cfg))return;if(!approvedAssets)return;start={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);beginFieldHold()});
$("watch").addEventListener("pointermove",e=>{if(e.isPrimary&&hold&&start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>15){clearTimeout(hold);hold=null;note("Hold cancelled");watchRender()}});
$("watch").addEventListener("pointerup",e=>{if(!e.isPrimary)return;if(!s.locked&&start?.nav){const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;if(fieldSettings.gestures&&Math.abs(dx)>45&&Math.abs(dy)<50){const order=approvedOrder;if(!order.includes(page))return;page=order[(Math.max(0,order.indexOf(page))+(dx<0?1:order.length-1))%order.length];render()}return}if(hold){clearTimeout(hold);hold=null;note("Hold for 2 seconds");watchRender()}start=null});
$("watch").addEventListener("pointercancel",e=>{if(e.isPrimary&&s.locked)lock()});
$("scenario").addEventListener("change",e=>{const before=s;capture({type:"scenario",value:e.target.value});s=dispatch(s,{type:"scenario",value:e.target.value});physicalTraffic(before);if(s.locked)lock();else render();note("Simulated "+e.target.value);log("SCENARIO",e.target.value)});
document.addEventListener("visibilitychange",()=>{if(document.hidden)lock()});
$("physical").addEventListener("click",e=>{const k=e.target.closest("button")?.dataset.physical;if(!k)return;const v=!(k==="power"?s.pack:k==="music"?s.playing:k==="mode"?s.mode==="Upgraded":s[k]);const before=s;capture({type:"physical",control:k,value:v});s=dispatch(s,{type:"physical",control:k,value:v});log("PACK",k+" "+(s===before?"rejected":v?"on":"off"));physicalTraffic(before);render()});
$("level").addEventListener("change",e=>{const before=s;capture({type:"physical",control:"level",value:Number(e.target.value)});s=dispatch(s,{type:"physical",control:"level",value:Number(e.target.value)});physicalTraffic(before);log("WAND","level "+s.level);render()});
$("reset").addEventListener("click",()=>{cancelVolumes("Bench reset");epoch++;pending=false;s=initial();cached={...s};logs=[];$("log").replaceChildren();$("scenario").value="standby";lock();startPreferred();render();traffic=[];record(connect(s));log("BENCH","reset")});
$("runTests").addEventListener("click",()=>{const results=runCases();$("testSummary").textContent=results.filter(x=>x.pass).length+" / "+results.length+" passed";$("testResults").replaceChildren(...results.map(x=>{let d=document.createElement("div");d.className="test-result";let label=document.createElement("strong");label.className=x.pass?"pass":"fail";label.textContent=x.pass?"PASS":"FAIL";let t=document.createElement("span");t.textContent=x.name+(x.error?" — "+x.error:"");d.append(label,t);return d}))});
$("poll").addEventListener("click",()=>resync());
$("pauseTraffic").addEventListener("click",()=>{trafficPaused=!trafficPaused;$("pauseTraffic").textContent=trafficPaused?"Resume display":"Pause display";if(!trafficPaused)showTraffic();else $("trafficCount").textContent="Display paused · capture continues"});
$("clearTraffic").addEventListener("click",()=>{traffic=[];showTraffic()});
$("trafficFilter").addEventListener("change",showTraffic);
$("exportTraffic").addEventListener("click",()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(traffic,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download="protonlink-simulated-traffic.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)});
setInterval(()=>{if($("autoPoll").checked)resync()},5000);
const stage=$("watchStage"),frame=$("watchFrame");
function fitWatch(){if(nativePreview){frame.style.setProperty("--watch-scale","1");return}const scale=Math.min(stage.clientWidth/448,stage.clientHeight/540,1);frame.style.setProperty("--watch-scale",String(Math.max(.05,scale)))}
new ResizeObserver(fitWatch).observe(stage);
document.querySelectorAll("[data-tab]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("[data-tab]").forEach(x=>x.setAttribute("aria-selected",String(x===b)));document.querySelectorAll("[data-view]").forEach(v=>v.hidden=v.dataset.view!==b.dataset.tab);if(b.dataset.tab==="live"&&!trafficPaused)showTraffic()}));
$("developerToggle").addEventListener("click",()=>{
 const toggle=$("developerToggle"), expanded=toggle.getAttribute("aria-expanded")!=="true";
 if(!expanded && document.querySelector('[data-developer][aria-selected="true"]')) document.querySelector('[data-tab="overview"]').click();
 document.querySelectorAll("[data-developer]").forEach(b=>b.hidden=!expanded);
 toggle.setAttribute("aria-expanded",String(expanded));
 toggle.textContent=expanded?"Hide developer tools":"Show developer tools";
});
document.querySelectorAll("[data-mobile]").forEach(b=>b.addEventListener("click",()=>{document.querySelectorAll("[data-mobile]").forEach(x=>x.setAttribute("aria-selected",String(x===b)));document.querySelectorAll("[data-panel]").forEach(p=>p.classList.toggle("mobile-active",p.dataset.panel===b.dataset.mobile));if(b.dataset.mobile==="console"&&!trafficPaused)showTraffic();fitWatch()}));

function savePrefs(){try{localStorage.setItem("protonlink.preferences",JSON.stringify({faceId,preferences}))}catch{}}
try{const stored=JSON.parse(localStorage.getItem("protonlink.preferences")||"null");if(stored){faceId=resolveFace(stored.faceId);preferences={...preferences,...stored.preferences};preferences.marqueeColor=normalizeColor(preferences.marqueeColor);if(!["mixer","pack","effects","diagnostics","music"].includes(preferences.dock))preferences.dock="mixer"}}catch{}
function capture(a){if(recording&&!replaying){session.push({at:Date.now()-recordStart,action:a});showSession()}}
function showSession(){$("sessionStatus").textContent=session.length+" recorded actions"+(recording?" · recording":"");$("sessionList").textContent=JSON.stringify(session,null,2)}
function renderLab(){updateHealth();paintStats();if(liveMode){$("gatewayState").textContent=s.online?(liveControl?"LIVE / CONTROL":"LIVE / READ ONLY"):"LIVE / NO DATA";$("gatewayLed").className="led "+(s.online?"":"bad");$("differences").textContent="Live mode: actual telemetry only";return}$("gatewayLed").className="led "+(cfg.gateway&&cfg.gatewayPower?"":"bad");$("gatewayState").textContent=!cfg.gatewayPower?"OFF":cfg.gateway?"SYNCED":"UNSYNCED";const d=diff(status(cached),status(s));$("differences").replaceChildren(...(d.length?d.map(x=>{const e=document.createElement("div");e.className="diffrow";e.textContent=x.field+" | watch "+JSON.stringify(x.watch)+" | pack "+JSON.stringify(x.pack);return e}):[Object.assign(document.createElement("p"),{textContent:"Watch and pack status match."})]));document.documentElement.style.setProperty("--motion",preferences.reduceMotion?"none":"");}
function resync(){if(liveMode){pollReal();return}if(!s.online||!cfg.gatewayPower){record(sync({...s,online:false}));return}if(!cfg.gateway){record(sync(s,false));return}cached={...s};record(sync(s));if(trackStore.auto)syncTrackNames(false);render()}
function cancelConfirmation(){clearTimeout(confirmTimer);confirmTimer=null;confirmation=null;const l=$("confirmLayer");if(l)l.hidden=true}
function askConfirm(a){confirmation=a;const l=$("confirmLayer");l.hidden=false;l.innerHTML='<div class="confirm-card"><div class="hazard"></div><h3>CONFIRM '+a.type.toUpperCase()+'</h3><p>Hold for one second to execute this command.</p><div class="confirm-progress"><i></i></div><button id="holdConfirm" class="accent">HOLD TO CONFIRM</button><button id="cancelConfirm">CANCEL</button></div>';const holdButton=$("holdConfirm");holdButton.addEventListener("pointerdown",e=>{e.stopPropagation();holdButton.setPointerCapture(e.pointerId);const bar=l.querySelector("i");bar.style.transition="width 1s linear";bar.style.width="100%";confirmTimer=setTimeout(()=>{const intent=confirmation;cancelConfirmation();if(intent&&!s.locked)sendIntent({...intent,confirmed:true})},1000)});for(const name of ["pointerup","pointercancel","lostpointercapture"])holdButton.addEventListener(name,()=>{clearTimeout(confirmTimer);confirmTimer=null;const bar=l.querySelector("i");if(bar){bar.style.transition="none";bar.style.width="0"}});$("cancelConfirm").onclick=()=>{cancelConfirmation();local("Confirmation cancelled")}}
const missingLiveRoutes=new Set();
async function sendRealIntent(intent){
 if(!supportsControl(intent.type,intent.value))return false;
 if(!liveControl||pending||s.locked||!s.online||!fresh(lastTelemetry))return false;
 const generation=liveGeneration, lockEpoch=epoch;pending=true;
 try{
  if(liveBusy){commandState="BUSY · retry after telemetry";return false}
  if(!await pollReal()||!liveMode||generation!==liveGeneration||lockEpoch!==epoch||s.locked||!s.online)return false;
  const before={...s};
  let path;
  try {
   const guard=commandGuard(s,cfg,intent,lastTelemetry);
   if(guard)throw Error(guard);
   if(!supportsControl(intent.type,intent.value))return false;
   path=commandPath(s,intent);
   if(missingLiveRoutes.has(path))throw Error("Route unavailable on this Attenuator: "+path);
  } catch(e) {
   commandState="BLOCKED · "+e.message;local(commandState);return false;
  }
  if(!path)return false;
  record([{kind:"HTTP",direction:"Watch → Attenuator",summary:"PUT "+path}]);
  let ack;
  try {ack=await sendCommand(path)} catch(e) {
   if(e.status!==404)throw e;
   if(liveMode&&generation===liveGeneration){missingLiveRoutes.add(path);commandState="UNSUPPORTED · HTTP 404";local(commandState,{path});}
   return false;
  }
  if(!liveMode||generation!==liveGeneration)return false;
  record([{kind:"HTTP",direction:"Attenuator → Watch",summary:"ACK · "+path,body:ack}]);
  const field=commandedField(intent)||intent.type;liveCommanded[field]={path,at:Date.now()};commandState="ACKNOWLEDGED · awaiting telemetry";
  for(const delay of intent.type==="track"?[350,650,1000,1000]:[350]){
   await new Promise(r=>setTimeout(r,delay));
   if(!liveMode||generation!==liveGeneration)return false;
   await pollReal();
   if(!liveMode||generation!==liveGeneration)return false;
   commandState=outcome(before,s,intent);
   if(commandState!=="ACKNOWLEDGED / NOT CONFIRMED"||s.locked)break;
  }
  local(commandState,intent.type==="track"?{path,requested:intent.value,reported:s.online?s.track:null}: {path});return commandState==="CONFIRMED"||commandState==="ACKNOWLEDGED / UNOBSERVABLE";
 }catch(e){if(liveMode&&generation===liveGeneration){commandState="REJECTED / UNCERTAIN · "+e.message;local(commandState);await pollReal()}return false}
 finally{if(generation===liveGeneration){pending=false;render()}}
}
async function sendIntent(intent){if(liveMode)return sendRealIntent(intent);const guard=commandGuard(s,cfg,intent,lastTelemetry);if(guard){commandState="BLOCKED · "+guard;local(commandState);updateHealth();return false}const started=performance.now();if(pending||s.locked){local("Command blocked: "+(pending?"busy":"Field Lock"));return false}capture(intent);const generation=epoch,options={...cfg},before=s;pending=true;commandState="SENT / PROCESSING";updateHealth();const result=simulate({...s,locked:s.locked},intent,options);cfg.fault="none";$("fault").value="none";const tx=result.events.filter(e=>e.direction==="Watch → Attenuator"&&e.summary.startsWith("PUT"));if(options.latency&&tx.length)record(tx.map(e=>({...e,simulatedLatency:options.latency})));if(options.latency)await new Promise(resolve=>setTimeout(resolve,options.latency));if(generation!==epoch)return false;const current=s;let changed={...current};for(const k of Object.keys(result.state))if(result.state[k]!==before[k]&&k!=="locked"&&k!=="online")changed[k]=result.state[k];s=changed;pending=false;commandState=classify(result);addHealth({kind:"command",ms:Math.round(performance.now()-started),result:commandState});record(result.events.filter(e=>!(options.latency&&tx.includes(e))).map(e=>({...e,simulatedLatency:options.latency})));if(result.delivered&&cfg.gateway&&cfg.gatewayPower&&s.online)cached={...s};note(result.delivered?"Command processed · inspect live output":"Delivery uncertain · reconcile state");render();return result.delivered&&!result.events.some(e=>e.kind==="FAULT"||/^4\d\d /.test(e.summary))}
$("focusWatch").onclick=()=>{const on=document.querySelector(".workspace").classList.toggle("focus-watch");$("focusWatch").textContent=on?"Restore bench":"Focus watch";fitWatch()};


const catalog=globalThis.ProtonLinkThemes;
const themePicker=$("watchTheme");
const storedThemeKey="protonlink.watch-artwork";
function themeLabel(id){return catalog?.presets.find(p=>p.id===id)?.label||"Original Beta 1"}
function updateLayoutLabel(){
 $("layoutStatus").textContent=approvedAssets
  ? (themeId==="original"?"BETA 1 · APPROVED ARTWORK":themeLabel(themeId)+" · WATCH ARTWORK")
  : "Approved beta artwork unavailable · controls disabled";
}
const themeBusy=()=>hold||quickHold||pending||volumeDrag||volumeFlushing||confirmation||replaying||start;
async function chooseWatchArtwork(id) {
 if(!originalArtwork||!catalog) return false;
 if(themeBusy()) {
  themePicker.value=themeId;
  $("layoutStatus").textContent="Artwork unchanged · finish the current interaction first";
  return false;
 }
 themePicker.disabled=true;
 try {
  let next=originalArtwork;
  if(id!=="original"){
   $("layoutStatus").textContent="Loading "+themeLabel(id)+"…";
   const {images}=await catalog.load(id);
   const keys=Object.keys(originalArtwork.images);
   if(keys.length!==Object.keys(images).length||!keys.every(k=>Object.hasOwn(images,k))){
    throw Error("Artwork does not match the approved asset names");
   }
   await Promise.all(keys.map(async key=>{
    const im=new Image();im.src=images[key];await im.decode();
   }));
   // Only the image dictionary changes. Never read geometry or bindings from a skin.
   next={...originalArtwork,images};
  }
  if(themeBusy()) throw Error("Finish the current interaction first");
  approvedAssets=next;
  themeId=id;
  try{localStorage.setItem(storedThemeKey,id)}catch{}
  updateLayoutLabel();
  render();
  return true;
 }catch{
  $("layoutStatus").textContent="Artwork unchanged · could not switch themes";
  return false;
 }finally{
  themePicker.value=themeId;
  themePicker.disabled=false;
 }
}

for(const id of ["latency","loss"])$(id).oninput=()=>{cfg[id]=Number($(id).value);$(id+"Value").textContent=cfg[id]+(id==="latency"?" ms":"%")};
$("fault").onchange=()=>cfg.fault=$("fault").value;
$("profile").onchange=()=>{cfg.profile=$("profile").value;render()};
$("gatewayToggle").onclick=()=>{cfg.gateway=!cfg.gateway;if(!cfg.gateway){record([{kind:"FAULT",direction:"Attenuator",summary:"Serial synchronization lost; HTTP remains reachable",body:null}]);lock();if(cfg.gatewayPower&&s.online)record(sync(s,false))}else{record([{kind:"SERIAL",direction:"Attenuator ↔ Pack",summary:"A_SYNC_START / A_SYNC_END · illustrative handshake",body:null}]);resync()}render()};
$("gatewayPower").onclick=()=>{cfg.gatewayPower=!cfg.gatewayPower;if(!cfg.gatewayPower){lock();record([{kind:"FAULT",direction:"Watch ↛ Attenuator",summary:"Gateway powered off · HTTP unavailable",body:null}])}else if(s.online){record(cfg.gateway?connect(s):sync(s,false));resync()}render()};
$("gatewayMusic").onclick=()=>{const before=s;const a={type:"physical",control:"music",value:!s.playing};capture(a);s=dispatch(s,a);physicalTraffic(before);render()};
$("resync").onclick=$("resync2").onclick=()=>resync();
$("apiRoute").replaceChildren(...routes.map(([method,path])=>{const o=document.createElement("option");o.value=method+" "+path;o.textContent=o.value;return o}));
$("apiRun").onclick=()=>{const [method,...parts]=$("apiRoute").value.split(" "),path=parts.join(" ");if(method==="GET"){record([{kind:"HTTP",direction:"Watch → Attenuator",summary:"GET "+path,body:null}]);if(!s.online||!cfg.gateway){$("apiResult").textContent="Simulated timeout";record([{kind:"FAULT",direction:"Transport",summary:"GET timeout",body:null}]);return}const body=readPreview(path,s,cfg);$("apiResult").textContent=JSON.stringify(body??{status:"Not available in profile"},null,2);record([{kind:"HTTP",direction:"Attenuator → Watch",summary:(body?"200 OK":"404 Not Found")+" · "+path,body}]);if(path==="/status"&&cfg.gateway)cached={...s};if(path==="/config/device"&&body&&trackStore.auto)syncTrackNames(false,body);render()}else if(method==="PUT"){const a=intentFor(path,s);if(!a||s.locked){$("apiResult").textContent="Unlock watch first; unsupported commands remain disabled";local("API explorer blocked");return}if(["power","smoke","vent"].includes(a.type)){askConfirm(a);$("apiResult").textContent="Confirm on the watch"}else sendIntent(a)}else $("apiResult").textContent="Configuration writes are reference-only pending hardware verification"};
$("recordSession").onclick=()=>{recording=!recording;if(recording){session=[];recordStart=Date.now()}$("recordSession").textContent=recording?"Stop recording":"Start recording";showSession()};
$("saveSession").onclick=()=>{const u=URL.createObjectURL(new Blob([JSON.stringify(session,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download="protonlink-session.json";a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
$("loadSession").onchange=async e=>{try{const data=JSON.parse(await e.target.files[0].text());if(!Array.isArray(data)||data.length>500||!data.every(x=>Number.isFinite(x.at)&&x.at>=0&&x.action&&typeof x.action.type==="string"))throw Error("Invalid session");session=data;showSession()}catch(err){$("sessionStatus").textContent=err.message}};
$("replaySession").onclick=async()=>{if(liveMode||replaying||!session.length)return;cancelVolumes("Session replay started");replaying=true;recording=false;$("recordSession").textContent="Start recording";epoch++;pending=false;s=initial();cached={...s};let previous=0;for(const x of session){await new Promise(resolve=>setTimeout(resolve,Math.min(2000,Math.max(0,x.at-previous))));previous=x.at;const a=x.action;if(["physical","scenario"].includes(a.type)){const before=s;s=dispatch(s,a);physicalTraffic(before)}else{const before=s;const result=simulate({...s,locked:false},a,defaults());s={...result.state,locked:before.locked};cached={...s};record(result.events)}render()}replaying=false;showSession()};
document.querySelectorAll("[data-resize]").forEach(el=>el.addEventListener("pointerdown",e=>{el.setPointerCapture(e.pointerId);const workspace=document.querySelector(".workspace"),key=el.dataset.resize==="left"?"--left":"--middle",panel=el.previousElementSibling,initial=panel.getBoundingClientRect().width,x=e.clientX;const move=ev=>workspace.style.setProperty(key,Math.max(240,Math.min(650,initial+ev.clientX-x))+"px");el.addEventListener("pointermove",move);el.addEventListener("pointerup",()=>{el.removeEventListener("pointermove",move);try{localStorage.setItem("protonlink."+key,workspace.style.getPropertyValue(key))}catch{}},{once:true})}));
try{for(const key of ["--left","--middle"]){const v=localStorage.getItem("protonlink."+key);if(v)document.querySelector(".workspace").style.setProperty(key,v)}}catch{}


function paintVolumes(){

 for(const el of $("watch").querySelectorAll("[data-channel]")){const k=el.dataset.channel,v=volumeQueue[k]?.target??cached[k];el.style.setProperty("--level",v+"%");el.dataset.queued=String(!!volumeQueue[k]);el.querySelector("strong").textContent=v;el.querySelector("[data-fader]").setAttribute("aria-valuenow",String(v));el.classList.toggle("dragging",volumeDrag?.channel===k)}
 const label=$("volumeStatus");if(label){label.className="volume-status"+(volumeError?" error":Object.keys(volumeQueue).length||volumeFlushing?" pending":"");label.textContent=volumeMessage||(Object.keys(volumeQueue).length?"Pending · waiting for adjustment to settle":"Adjust volume · sends after 0.6s idle")}
}
function cancelVolumes(message){volumeGeneration++;clearTimeout(volumeTimer);volumeTimer=null;volumeQueue={};volumeDrag=null;volumeMessage=message||"";volumeError=false;paintVolumes()}
function setVolume(k,value){if(liveMode&&!liveControl)return;
 if(s.locked||!s.online||!cfg.gateway||!cfg.gatewayPower||replaying)return;
 volumeQueue=queueVolume(volumeQueue,k,value,Date.now());volumeMessage="Target "+volumeQueue[k].target+"% · pending";volumeError=false;paintVolumes();scheduleVolumes()
}
function scheduleVolumes(){
 clearTimeout(volumeTimer);volumeTimer=null;
 if(volumeFlushing||s.locked||!s.online||!cfg.gateway)return;
 const next=channels.filter(k=>volumeQueue[k]&&volumeDrag?.channel!==k).map(k=>volumeQueue[k].due);
 if(next.length)volumeTimer=setTimeout(flushVolumes,Math.max(0,Math.min(...next)-Date.now()))
}
async function flushVolumes(){
 if(volumeFlushing||s.locked||!s.online||!cfg.gateway||!cfg.gatewayPower||replaying)return;
 if(pending){volumeTimer=setTimeout(flushVolumes,100);return}
 volumeFlushing=true;const generation=volumeGeneration;
 try{
  for(const k of dueVolumes(volumeQueue,Date.now(),volumeDrag?[volumeDrag.channel]:[])){
   const job=volumeQueue[k];if(!job)continue;
   // Read current state before planning incremental commands.
   if(liveMode){if(liveBusy){await new Promise(r=>setTimeout(r,100));continue}await pollReal()}else resync();
   // Live steps can be smaller than the modeled 5%. Each observed step must move toward the target.
   const maxSteps=liveMode?100:20;
   for(let count=0;count<maxSteps;count++){
    if(generation!==volumeGeneration||s.locked||!s.online||!cfg.gateway||volumeQueue[k]!==job)break;
    if(volumeDrag?.channel===k)break;
    const current=cached[k];
    const intent=liveMode?
      (current===job.target?null:{type:"volume",channel:k,value:job.target}):
      nextVolumeIntent(k,current,job.target,true);
    if(intent&&k==="master")intent.incremental=true;
    if(!intent){delete volumeQueue[k];volumeMessage=cached[k]===job.target?"Volume synchronized":"Nearest supported volume reached";break}
    intent.target=job.target;
    volumeMessage="Sending "+k+" · "+cached[k]+" → "+intent.value+"%";paintVolumes();
    const old=cached[k],ok=await sendIntent(intent);
    if(generation!==volumeGeneration)return;
    if(!ok||cached[k]===old){if(volumeQueue[k]===job)delete volumeQueue[k];volumeMessage="Volume uncertain · reconcile and adjust again";volumeError=true;local("Volume batch stopped; no automatic retry",{channel:k,target:job.target});break}
    if(volumeQueue[k]!==job)break;
    if(cached[k]===job.target){delete volumeQueue[k];volumeMessage="Volume synchronized";break}
    if(count===maxSteps-1){
     delete volumeQueue[k];volumeMessage="Volume stopped · target not reached";volumeError=true;break;
    }
    // Wait briefly between confirmed incremental steps; never send a blind burst.
    await new Promise(resolve=>setTimeout(resolve,120));
   }
  }
 }finally{volumeFlushing=false;paintVolumes();scheduleVolumes()}
}
function dragValue(e,el){const r=el.getBoundingClientRect();return volumeTarget((el.dataset.horizontal==="true"?(e.clientX-r.left)/r.width:1-(e.clientY-r.top)/r.height)*100)}
$("watch").addEventListener("pointerdown",e=>{const el=e.target.closest("[data-fader]");if(!el||el.getAttribute("aria-disabled")==="true"||s.locked||!s.online||!cfg.gateway||!cfg.gatewayPower||replaying||volumeDrag)return;e.preventDefault();e.stopPropagation();start=null;volumeDrag={channel:el.dataset.fader,pointer:e.pointerId,el};el.setPointerCapture(e.pointerId);setVolume(el.dataset.fader,dragValue(e,el))},true);
$("watch").addEventListener("pointermove",e=>{if(volumeDrag?.pointer!==e.pointerId)return;e.preventDefault();e.stopPropagation();setVolume(volumeDrag.channel,dragValue(e,volumeDrag.el))},true);
function endVolumeDrag(e){if(volumeDrag?.pointer!==e.pointerId)return;e.stopPropagation();const drag=volumeDrag;if(e.type==="pointerup")setVolume(drag.channel,dragValue(e,drag.el));volumeDrag=null;if(volumeQueue[drag.channel])volumeQueue=queueVolume(volumeQueue,drag.channel,volumeQueue[drag.channel].target,Date.now());paintVolumes();scheduleVolumes();render()}
for(const event of ["pointerup","pointercancel","lostpointercapture"])$("watch").addEventListener(event,endVolumeDrag,true);
$("watch").addEventListener("keydown",e=>{const el=e.target.closest("[data-fader]");if(!el)return;const k=el.dataset.fader,v=volumeQueue[k]?.target??cached[k];const values={ArrowUp:v+5,ArrowRight:v+5,ArrowDown:v-5,ArrowLeft:v-5,Home:0,End:100,PageUp:v+10,PageDown:v-10};if(!(e.key in values))return;e.preventDefault();setVolume(k,values[e.key])});


function saveTrackStore(){try{localStorage.setItem("protonlink.trackLibrary",JSON.stringify({local:entriesOf(trackStore.local),synced:entriesOf(trackStore.synced),auto:trackStore.auto}));return true}catch{return false}}
function nameStatus(msg){$("nameStatus").textContent=msg}
function refreshTrackManager(){const first=cached.first,last=cached.last;$("trackRange").textContent=validRange(first,last)?"Track IDs "+first+"–"+last+" · "+(last-first+1)+" tracks":"Track range unavailable";$("autoNames").checked=trackStore.auto;const root=$("effectiveNames");root.replaceChildren();if(!validRange(first,last))return;const frag=document.createDocumentFragment();for(let id=first;id<=last;id++){const row=document.createElement("div");row.className="track-manager-row";const a=document.createElement("span"),b=document.createElement("span"),c=document.createElement("small");a.textContent=id;b.textContent=trackTitle(trackStore.local,trackStore.synced,id,first);c.textContent=trackStore.local[id]?"LOCAL":trackStore.synced[id]?"GPSTAR":"FALLBACK";row.append(a,b,c);frag.append(row)}root.append(frag)}
function syncTrackNames(report=true,config=null){if(liveMode){if(report)readRealConfig();return false}if(!s.online||!cfg.gatewayPower||!cfg.gateway){if(report)nameStatus("No synchronized link; cached names retained.");return false}if(!validRange(cached.first,cached.last)){if(report)nameStatus("No valid track range; cached names retained.");return false}if(!config){record([{kind:"HTTP",direction:"Watch → Attenuator",summary:"GET /config/device",body:null}]);config=readPreview("/config/device",s,cfg);record([{kind:"HTTP",direction:"Attenuator → Watch",summary:"200 OK · /config/device",body:config}])}try{const names=fromDevice(config,cached.first,cached.last);if(!names){if(report)nameStatus("Firmware supplied no names; cached names retained.");return false}trackStore.synced=names;const saved=saveTrackStore();if(report)nameStatus("Synced "+Object.values(names).filter(Boolean).length+" names. "+(saved?"Saved locally.":"Storage unavailable; session only."));refreshTrackManager();return true}catch(e){if(report)nameStatus(e.message+"; cached names retained.");return false}}
function openTrackManager(){const mobile=document.querySelector('[data-mobile="console"]');if(mobile)mobile.click();document.querySelector('[data-tab="library"]').click();refreshTrackManager()}
function previewNames(map){trackDraft=map;const root=$("trackDraft");root.replaceChildren();const heading=document.createElement("p");heading.textContent=Object.keys(map).length+" entries ready. Saving replaces local overrides, not GPStar data.";root.append(heading);for(const {id,title} of entriesOf(map)){const row=document.createElement("div");row.className="track-manager-row";row.textContent=id+" · "+(title||"(unnamed)");root.append(row)}$("applyNames").disabled=false;nameStatus("Review the mapping before saving.")}
function importError(e){trackDraft=null;$("trackDraft").replaceChildren();$("applyNames").disabled=true;nameStatus(e.message)}
$("previewPaste").onclick=()=>{try{previewNames(importTracks($("trackPaste").value,"tracks.txt",cached.first,cached.last))}catch(e){importError(e)}};
$("trackFile").onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>1000000)throw Error("File exceeds 1 MB");previewNames(importTracks(await file.text(),file.name,cached.first,cached.last))}catch(e){importError(e)}finally{e.target.value=""}};
$("audioFiles").onchange=e=>{try{previewNames(fromFilenames(Array.from(e.target.files,f=>f.name),cached.first,cached.last))}catch(e){importError(e)}finally{e.target.value=""}};
$("applyNames").onclick=()=>{if(!trackDraft)return;if(Object.keys(trackDraft).some(id=>+id<cached.first||+id>cached.last)){importError(Error("Track range changed; preview again"));return}trackStore.local=trackDraft;trackDraft=null;$("trackDraft").replaceChildren();$("applyNames").disabled=true;nameStatus(saveTrackStore()?"Local names saved.":"Storage unavailable; names are session only.");refreshTrackManager();render()};
$("clearNames").onclick=()=>{if(!confirm("Clear local overrides? GPStar names are retained."))return;trackStore.local={};saveTrackStore();refreshTrackManager();render();nameStatus("Local overrides cleared.")};
$("exportNames").onclick=()=>{const map={};for(let id=cached.first;id<=cached.last;id++)map[id]=trackTitle(trackStore.local,trackStore.synced,id,cached.first);const url=URL.createObjectURL(new Blob([JSON.stringify(entriesOf(map),null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="protonlink-tracks.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$("autoNames").onchange=()=>{trackStore.auto=$("autoNames").checked;saveTrackStore();if(trackStore.auto)syncTrackNames();render()};
$("syncNames").onclick=()=>{syncTrackNames();render()};
window.addEventListener("storage",e=>{if(e.key==="protonlink.trackLibrary"&&e.newValue){try{const data=JSON.parse(e.newValue);trackStore={local:validateEntries(data.local),synced:validateEntries(data.synced),auto:data.auto!==false};refreshTrackManager();render()}catch{}}});
function addHealth(item){health.push({...item,at:Date.now()});if(health.length>200)health.shift()}
function ownerStatus(){return connectionStatus({live:liveMode,awaiting:ownerConnecting||(liveMode&&!lastTelemetry&&!ownerFailure),failure:ownerFailure,online:s.online,gateway:cfg.gateway,gatewayPower:cfg.gatewayPower,lastTelemetry})}
function paintOwnerStatus(){
 const info=ownerStatus();
 const label={connecting:"Connecting",offline:"Offline",stale:"Stale telemetry",live:liveMode?"Live status":"Simulated status","pack-disconnected":"Pack not synced","version-mismatch":"Firmware mismatch","bridge-error":"Bridge connection failed"}[info.state];
 const target=$("ownerConnection"), text=label+(info.age===null?"":" · last status "+info.age+" s ago")+". "+info.next;
 if(target.textContent!==text)target.textContent=text;
 $("ownerControls").textContent=controlStatus({connection:info.state,live:liveMode,control:liveControl,locked:s.locked,pending});
 const lines=[["Smoke","smoke"],["Vibration","vibration"],["Cyclotron direction","direction"]].map(([name,type])=>{
  const paths=liveMode?optionRoutes(type).every(path=>livePrefs.routes?.[path]?.put&&!missingLiveRoutes.has(path)):cfg.profile!=="legacy";
  const reason=capabilityStatus({live:liveMode,profile:cfg.profile,routes:livePrefs.routes,kind:name.toLowerCase(),paths,stateAllowed:(!liveMode||liveControl)&&supportsControl(type)});
  return name+": "+reason;
 });
 const list=$("ownerCapabilities");
 if(lines.join("|")!==list.dataset.reasons){list.dataset.reasons=lines.join("|");list.replaceChildren(...lines.map(text=>Object.assign(document.createElement("li"),{textContent:text})))}
 $("startPractice").disabled=liveMode||ownerConnecting;
 $("recoverPractice").disabled=liveMode||ownerConnecting;
}
function changeScenario(value){const select=$("scenario");select.value=value;select.dispatchEvent(new Event("change"))}
function setPracticeNotes(steps){
 $("practiceNotes").replaceChildren(Object.assign(document.createElement("ol"),{className:"practice-steps"}));
 $("practiceNotes").firstChild.replaceChildren(...steps.map(text=>Object.assign(document.createElement("li"),{textContent:text})));
}
$("startPractice").onclick=()=>{
 if(liveMode||ownerConnecting||replaying)return;
 activePractice=$("practiceDemo").value;ownerFailure=null;commandState="No command";
 cfg={...defaults()};
 for(const id of ["latency","loss"]) {$(id).value="0";$(id).dispatchEvent(new Event("input"))}
 $("fault").value="none";$("profile").value=cfg.profile;$("reset").click();
 $("recoverPractice").hidden=activePractice!=="weak";
 if(activePractice==="weak"){
  changeScenario("offline");
  setPracticeNotes(["The virtual Wi-Fi link is down; the watch is locked. Check this in Equipment connection.","Choose Restore virtual link. New status should arrive, but Field Lock will stay on.","With fresh status, hold the watch face for two seconds to unlock again."]);
 }else if(activePractice==="unsupported"){
  setPracticeNotes(["This mock GPStar I rig reports basic status but does not advertise smoke and vibration controls.","Open Equipment connection to see why those controls are unavailable.","Hold the watch face for two seconds and try music. Supported controls still work in simulation."]);
 }else{
  setPracticeNotes(["The virtual pack is connected. Find the current simulated status in Equipment connection.","Hold the watch face for two seconds to unlock.","Try music. The watch should reflect the virtual pack’s playback state."]);
 }
};
$("recoverPractice").onclick=()=>{
 if(liveMode||ownerConnecting||replaying||activePractice!=="weak")return;
 changeScenario("standby");$("recoverPractice").hidden=true;
 setPracticeNotes(["The virtual link is restored and has fresh status.","The watch is still in Field Lock. Hold the face for two seconds to unlock.","This exercise never contacts a real pack."]);
};

const profileStatus=text=>{ $("simButtonProfileStatus").textContent=text; };
$("chooseButtonProfile").onclick=()=> $("simButtonProfile").click();
$("simButtonProfile").onchange=async event=>{
 const input=event.target,file=input.files?.[0];
 input.value="";
 if (!file)return;
 if (liveMode||ownerConnecting||readingButtonProfile||themeBusy()||importingSettings) {
  profileStatus("Return to simulation and finish the current interaction first.");return;
 }
 readingButtonProfile=true;
 try {
  const staged=parseButtonProfile(await globalThis.ProtonLinkReviewArchive.read(file));
  await decodeProfilePictures(staged);
  if(liveMode||ownerConnecting||themeBusy())throw Error("Finish the current interaction and try again.");
  buttonProfile=staged;
  $("clearButtonProfile").hidden=false;
  profileStatus("Button profile loaded for this simulation session. Equipment was not contacted.");
  lock();
 } catch(error) { profileStatus("Profile not imported: "+error.message); }
 finally { readingButtonProfile=false; }
};
$("clearButtonProfile").onclick=()=>{
 if (themeBusy()||readingButtonProfile)return;
 buttonProfile=null;
 $("clearButtonProfile").hidden=true;
 profileStatus("Original buttons restored.");
 lock();
};

function portableMessage(text){$("portableStatus").textContent=text}
$("exportPortable").onclick=()=>{
 if(liveMode||ownerConnecting||importingSettings){portableMessage("Return to simulation first.");return}
 const data=exportSettings(themeId,trackStore,fieldSettings);
 if(new Blob([JSON.stringify(data,null,2)]).size>MAX_SETTINGS_SIZE){portableMessage("Settings exceed the 2 MB file limit.");return}
 downloadBackup(data,"protonlink-browser-settings.json");
 portableMessage("Settings exported. Review your custom names and titles before sharing.");
};
$("importPortable").onchange=async e=>{
 const input=e.target,file=input.files?.[0];
 input.value="";
 if(!file)return;
 if(liveMode||ownerConnecting||importingSettings||themeBusy()||themePicker.disabled){portableMessage("Return to simulation and finish the current interaction first.");return}
 importingSettings=true;
 input.disabled=true;
 try{
  if(file.size>MAX_SETTINGS_SIZE)throw Error("Settings file is too large.");
  const data=parseSettings(await file.text(),catalog?.presets.map(p=>p.id)||[]);
  if(!confirm("Replace your local theme, titles, favorites, playlists, and simulated pack profiles? Export first if you want a copy of the current settings.")){
   portableMessage("Import cancelled. Your settings were not changed.");return;
  }
  if(!await chooseWatchArtwork(data.artwork))throw Error("Could not load the saved artwork. No settings were imported.");
  const previous=fieldSettings.packs;
  // Existing host labels are local-only. Never accept a host supplied by the file.
  fieldSettings=normalizeField({...fieldSettings,activePack:"Default",favorites:data.favorites,playlists:data.playlists,
   packs:data.packProfiles.map(p=>({name:p.name,host:previous.find(old=>old.name===p.name)?.host||"",tracks:{local:p.tracks}}))});
  trackStore={...trackStore,local:data.tracks};
  saveField();const stored=saveTrackStore();refreshTrackManager();refreshField();render();
  portableMessage(stored?"Imported local settings. No equipment connection or commands changed.":"Imported in this session, but browser storage is unavailable.");
 }catch(error){portableMessage(error.message)}
 finally{importingSettings=false;input.disabled=false}
};
$("saveDiagnostics").onclick=()=>{
 const info=ownerStatus();
 downloadBackup(diagnosticReport({live:liveMode,deviceBuild:liveConfig?.buildDate,connection:info.state,age:info.age,locked:s.locked,commandsEnabled:liveControl,failure:ownerFailure,commandStatus:commandState}),"protonlink-diagnostics.json");
};
function updateHealth(){paintOwnerStatus();const ok=linked(s,cfg);if(ok!==wasLinked){addHealth({kind:ok?"reconnect":"disconnect"});wasLinked=ok}const live=ok&&fresh(lastTelemetry);$("freshness").textContent=ok?(live?"LIVE":"STALE")+" · "+Math.max(0,Math.round((Date.now()-lastTelemetry)/1000))+"s since telemetry":"OFFLINE · cached values";$("lastCommand").textContent=commandState;$("qualityHistory").textContent=JSON.stringify(quality(health),null,2);$("watch").dataset.fresh=live?"live":ok?"stale":"offline"}
function downloadBackup(data,name){const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
$("backupAll").onclick=()=>downloadBackup({...backup(faceId,preferences,trackStore),field:fieldSettings,visual:visualSettings},"protonlink-backup.json");
$("restoreAll").onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>1000000)throw Error("Backup too large");const raw=await f.text(),x=parseBackup(raw);const restoredField=normalizeField(JSON.parse(raw).field),restoredVisual=normalizeVisual(JSON.parse(raw).visual);faceId=resolveFace(x.faceId);preferences={...preferences,...x.preferences};preferences.marqueeColor=normalizeColor(preferences.marqueeColor);trackStore=x.trackStore;fieldSettings=restoredField;saveField();visualSettings=restoredVisual;saveVisual();refreshVisual();savePrefs();saveTrackStore();refreshTrackManager();render();$("backupStatus").textContent="Restored local configuration; no equipment commands sent"}catch(err){$("backupStatus").textContent=err.message}finally{e.target.value=""}};
$("recoverNow").onclick=()=>resync();
$("runScenarios").onclick=()=>{$("scenarioResults").textContent=scenarios.map(x=>{const r=runScenario(x);return (r.pass?"PASS ":"FAIL ")+r.name+(r.error?" · "+r.error:"")}).join("\n")};
$("nativePreview").onclick=()=>{nativePreview=!nativePreview;stage.style.overflow=nativePreview?"auto":"";fitWatch()};
$("inspectLayout").onclick=()=>{const el=$("body"),w=$("watch");const ratio=w.getBoundingClientRect().width/410;const tiny=[...w.querySelectorAll("button:not([disabled])")].filter(b=>b.getBoundingClientRect().height/ratio<24).length;$("layoutResults").textContent="Logical display: "+w.offsetWidth+" × "+w.offsetHeight+"\nContent overflow: "+Math.max(0,el.scrollHeight-el.clientHeight)+" px\nButtons under 24px: "+tiny+"\nScrollable lists intentionally overflow."};
setInterval(()=>{updateHealth();if(linked(s,cfg)&&!pending&&!quickHold&&!volumeDrag&&!replaying&&Date.now()-lastTelemetry>4000)resync()},2000);
function saveField(){try{localStorage.setItem("protonlink.field",JSON.stringify(fieldSettings))}catch{}}
function fieldMessage(msg){$("fieldStatus").textContent=msg}
function applyAudio(values){if(!values||s.locked||!linked(s,cfg)||!fresh(lastTelemetry)){fieldMessage("Unlock and reconcile equipment first");return false}channels.forEach((k,i)=>setVolume(k,values[i]));fieldMessage("Audio targets queued through existing guarded volume controls");return true}
function listButtons(root,items,make){root.replaceChildren();items.forEach((item,i)=>{const row=document.createElement("div");row.className="field-setting";make(row,item,i);root.append(row)})}
function fieldButton(row,label,fn){const b=document.createElement("button");b.textContent=label;b.onclick=fn;row.append(b)}
function refreshField(){ $("gesturePick").checked=fieldSettings.gestures;listButtons($("moduleOrder"),fieldSettings.order,(row,k,i)=>{const l=document.createElement("label"),box=document.createElement("input");box.type="checkbox";box.checked=!fieldSettings.hidden.includes(k);box.onchange=()=>{fieldSettings.hidden=fieldSettings.hidden.filter(x=>x!==k);if(!box.checked)fieldSettings.hidden.push(k);saveField();render()};l.append(box,document.createTextNode(k.toUpperCase()));row.append(l);fieldButton(row,"↑",()=>{if(i>0){[fieldSettings.order[i-1],fieldSettings.order[i]]=[k,fieldSettings.order[i-1]];saveField();refreshField();render()}});fieldButton(row,"↓",()=>{if(i<fieldSettings.order.length-1){[fieldSettings.order[i+1],fieldSettings.order[i]]=[k,fieldSettings.order[i+1]];saveField();refreshField();render()}})});
 const ids=selectTracks(cached.first,cached.last,id=>trackTitle(trackStore.local,trackStore.synced,id,cached.first),$("fieldSearch").value);listButtons($("fieldTracks"),ids,(row,id)=>{const text=document.createElement("span");text.textContent=id+" · "+trackTitle(trackStore.local,trackStore.synced,id,cached.first);row.append(text);fieldButton(row,fieldSettings.favorites.includes(id)?"★":"☆",()=>{fieldSettings.favorites=fieldSettings.favorites.includes(id)?fieldSettings.favorites.filter(x=>x!==id):[...fieldSettings.favorites,id];saveField();refreshField();render()})});
 listButtons($("playlistList"),fieldSettings.playlists,(row,p,i)=>{row.append(document.createTextNode(p.name+" · "+p.ids.join(", ")));fieldButton(row,"Delete",()=>{fieldSettings.playlists.splice(i,1);saveField();refreshField();render()})});
 listButtons($("equipmentList"),fieldSettings.equipment,(row,p,i)=>{row.append(document.createTextNode(p.name));fieldButton(row,"Apply",async()=>{if(!linked(s,cfg)||s.locked||pending||volumeFlushing||Object.keys(volumeQueue).length){fieldMessage("Unlock, reconcile and finish pending commands first");return}if(!confirm("Apply supported equipment preferences?"))return;for(const a of equipmentPlan(cached,p,canChangeStream(cached)).filter(a=>supportsControl(a.type,a.value))){if(s.locked||!linked(s,cfg)||!await sendIntent(a)){fieldMessage("Profile stopped; reconcile state");return}}applyAudio(p.volumes);fieldMessage("Supported preferences applied or queued; unavailable settings skipped")});fieldButton(row,"Delete",()=>{fieldSettings.equipment.splice(i,1);saveField();refreshField()})});
 listButtons($("packList"),fieldSettings.packs,(row,p,i)=>{row.append(document.createTextNode(p.name+" · "+p.host+(p.name===fieldSettings.activePack?" · ACTIVE":"")));fieldButton(row,"Select",()=>{if(pending||volumeFlushing||Object.keys(volumeQueue).length){fieldMessage("Finish pending commands first");return}const old=fieldSettings.packs.find(x=>x.name===fieldSettings.activePack);if(old)old.tracks={local:entriesOf(trackStore.local),synced:entriesOf(trackStore.synced),auto:trackStore.auto};fieldSettings.activePack=p.name;trackStore={local:validateEntries(p.tracks.local),synced:validateEntries(p.tracks.synced),auto:p.tracks.auto};saveField();saveTrackStore();refreshTrackManager();refreshField();render();fieldMessage("Local profile selected; no network connection changed")});fieldButton(row,"Delete",()=>{if(p.name===fieldSettings.activePack){fieldMessage("Select a different profile first");return}fieldSettings.packs.splice(i,1);saveField();refreshField()})});
}
$("gesturePick").onchange=()=>{fieldSettings.gestures=$("gesturePick").checked;saveField()};
$("fieldSearch").oninput=()=>refreshField();
$("savePlaylist").onclick=()=>{const name=$("playlistName").value.trim().slice(0,48),ids=$("playlistIds").value.split(",").map(v=>Number(v.trim()));if(!name||!ids.length||ids.some(id=>!Number.isInteger(id)||id<cached.first||id>cached.last)){fieldMessage("Enter a name and valid track IDs");return}fieldSettings.playlists=fieldSettings.playlists.filter(p=>p.name!==name);fieldSettings.playlists.push({name,ids:[...new Set(ids)]});fieldSettings=normalizeField(fieldSettings);saveField();refreshField();render()};
$("saveEquipment").onclick=()=>{const name=$("equipmentName").value.trim().slice(0,48);if(!name||!linked(s,cfg)||!fresh(lastTelemetry)){fieldMessage("Name and live telemetry required");return}fieldSettings.equipment=fieldSettings.equipment.filter(p=>p.name!==name);fieldSettings.equipment.push(equipmentSnapshot(name,cached));fieldSettings=normalizeField(fieldSettings);saveField();refreshField()};
$("savePack").onclick=()=>{const name=$("packName").value.trim().slice(0,48),host=$("packHost").value.trim().slice(0,128);if(!name){fieldMessage("Enter pack name");return}fieldSettings.packs=fieldSettings.packs.filter(p=>p.name!==name);fieldSettings.packs.push({name,host,tracks:{local:entriesOf(trackStore.local),synced:entriesOf(trackStore.synced),auto:trackStore.auto}});fieldSettings=normalizeField(fieldSettings);saveField();refreshField()};
document.querySelector('[data-tab="field"]').addEventListener("click",refreshField);
function saveVisual(){try{localStorage.setItem("protonlink.immersion",JSON.stringify({visual:visualSettings}))}catch{}}
function applyVisual(){const el=$("watch");el.dataset.finish=visualSettings.finish;el.dataset.equipment=equipmentState(s);el.style.setProperty("--adaptive",visualSettings.adaptive?illumination(s):"#9baeb5");el.style.setProperty("--display-dim",String(1-visualSettings.brightness/100));el.dataset.adaptive=String(visualSettings.adaptive);el.dataset.quietMotion=String(visualSettings.intensity===0)}
function observedState(){return {...cached,online:linked(s,cfg)&&fresh(lastTelemetry)}}
function observeField(){const now=Date.now(),next=observedState();if(lastObserved){stats=accumulate(stats,lastObserved,next,now-observedAt);const events=eventChanges(lastObserved,next);if(events.length&&visualSettings.overlays&&!booting){const el=$("equipmentEvent");el.textContent=events[events.length-1];el.hidden=false;clearTimeout(overlayTimer);overlayTimer=setTimeout(()=>{el.hidden=true},2200)}}lastObserved=next;observedAt=now}
function paintStats(){$("fieldStats").textContent=["Observed pack on: "+duration(stats.packMs),"Observed firing: "+duration(stats.firingMs),"Vent cycles: "+stats.vents,"Observed link time: "+duration(stats.observedMs),"Unknown / offline: "+duration(stats.unknownMs),...stats.levels.map((v,i)=>"Level "+(i+1)+": "+duration(v))].join("\n")}
function refreshVisual(){for(const [id,key] of [["finishPick","finish"],["intensityPick","intensity"],["brightnessPick","brightness"]])$(id).value=visualSettings[key];for(const [id,key] of [["adaptivePick","adaptive"],["bootPick","boot"],["overlayPick","overlays"]])$(id).checked=visualSettings[key];paintStats()}
for(const [id,key] of [["finishPick","finish"],["intensityPick","intensity"],["brightnessPick","brightness"],["adaptivePick","adaptive"],["bootPick","boot"],["overlayPick","overlays"]])$(id).onchange=()=>{const el=$(id);visualSettings=normalizeVisual({...visualSettings,[key]:el.type==="checkbox"?el.checked:el.type==="range"?Number(el.value):el.value});saveVisual();render()};
document.querySelector('[data-tab="immersion"]').addEventListener("click",refreshVisual);
$("resetStats").onclick=()=>{stats=emptyStats();lastObserved=observedState();observedAt=Date.now();paintStats()};
$("exportStats").onclick=()=>downloadBackup({version:1,simulated:true,...stats},"protonlink-session.json");
function finishBoot(){clearTimeout(bootTimer);booting=false;$("bootLayer").hidden=true}
function showBoot(){finishBoot();if(preferences.reduceMotion||matchMedia("(prefers-reduced-motion: reduce)").matches)return;booting=true;const el=$("bootLayer");el.innerHTML='<div class="boot-brand">PROTON<em>LINK</em></div><div class="boot-hazard"></div><div class="boot-readout">PL–01 / LOCAL INITIALIZATION<br>DISPLAY CORE · READY<br>CONTROL GUARDS · READY<br>ATTENUATOR · '+(linked(s,cfg)?"SYNCED":"NO LINK")+'</div><div class="boot-progress"><i></i></div><button id="skipBoot">SKIP</button>';el.hidden=false;$("skipBoot").onclick=finishBoot;bootTimer=setTimeout(finishBoot,1300)}
$("replayBoot").onclick=showBoot;
setInterval(()=>{observeField();paintStats()},1000);
function paintLiveControls(){for(const el of document.querySelectorAll("#physical button,#level,#scenario,#reset,#gatewayPower,#gatewayToggle,#gatewayMusic,#profile,#fault,#latency,#loss,#runScenarios,#replayBoot"))el.disabled=true;$("connectionMode").textContent=liveControl?"LIVE · CONTROL":"LIVE · READ ONLY";$("benchMode").textContent=$("connectionMode").textContent;$("trafficLegend").textContent="REAL HTTP POLLING · actual equipment traffic";$("watch").dataset.live="true";$("watch").dataset.readonly=String(!liveControl)}
function setLiveButtons(active){$("connectReal").disabled=active;$("disconnectReal").disabled=!active;$("liveReadNow").disabled=!active;$("liveReadConfig").disabled=!active}
function realMessage(message){$("liveMessage").textContent=message}
function applySample(raw, source) {
 const next=decodeStatus(raw), recovered=!s.online;
 ownerFailure=null;liveRaw=raw; $("liveRaw").textContent=JSON.stringify(raw,null,2);
 next.locked=!liveControl || s.locked || recovered;
 s=next; cached={...next}; lastTelemetry=Date.now();
 record([{kind:source,direction:"Attenuator → Watch",summary:source==="WS"?"/ws · status":"200 OK · /status",body:raw}]);
 realMessage("Valid live sample · "+source);
 render();
 if(recovered) void readRealConfig();
 return true;
}
async function describeUnsyncedPack(generation) {
 try {
  const config=await liveTransport.get("config/device");
  if(!liveMode||generation!==liveGeneration||s.online)return;
  if(config.packConn==="Disconnected"){ownerFailure="pack-disconnected";realMessage("Attenuator online · pack disconnected");paintOwnerStatus()}
  if(config.packConn==="Version Mismatch"){ownerFailure="version-mismatch";realMessage("Attenuator online · pack firmware version mismatch");paintOwnerStatus()}
 } catch { /* Preserve the telemetry error when the device is unreachable. */ }
}
async function pollReal(){if(!liveMode||liveBusy)return false;const generation=liveGeneration;liveBusy=true;record([{kind:"HTTP",direction:"Bridge → Attenuator",summary:"GET /status",body:null}]);try{const raw=await liveTransport.get("status");if(!liveMode||generation!==liveGeneration)return;return applySample(raw,"HTTP")}catch(e){if(liveMode&&generation===liveGeneration){if(s.online){preferenceEpoch++;liveDiscoveryBusy=false;livePrefs={};cancelConfirmation()}s={...s,online:false,locked:true};liveCommanded={};cancelVolumes("Link lost");cached={...cached,online:false};record([{kind:"FAULT",direction:"Bridge",summary:"Live status unavailable",body:{error:e.message}}]);ownerFailure="telemetry-unavailable";realMessage("No valid live telemetry: "+e.message);render();await describeUnsyncedPack(generation)}}finally{if(generation===liveGeneration)liveBusy=false}}
async function readRealConfig(){if(!liveMode||!s.online||liveDiscoveryBusy)return;liveDiscoveryBusy=true;const generation=liveGeneration, revision=preferenceEpoch;try{const config=await liveTransport.get("config/device");if(!liveMode||(generation!==liveGeneration||revision!==preferenceEpoch))return;liveConfig=config;record([{kind:"HTTP",direction:"Attenuator → Bridge",summary:"200 OK · /config/device",body:config}]);if(validRange(cached.first,cached.last)){const {names,warnings}=deviceTracks(config,cached.first,cached.last);trackStore.synced=names;refreshTrackManager();liveConfig.trackWarnings=warnings}let api=null;try{api=await liveTransport.get("openapi.json")}catch{}if(!liveMode||(generation!==liveGeneration||revision!==preferenceEpoch))return;const prefs=await discover(liveTransport,()=>liveMode&&(generation===liveGeneration&&revision===preferenceEpoch));if(!liveMode||(generation!==liveGeneration||revision!==preferenceEpoch))return;livePrefs={...prefs,routes:api?.paths};$("liveCapabilities").textContent=JSON.stringify({...capabilitySummary(config,api),trackWarnings:config.trackWarnings,preferences:prefs,configured:configured(prefs)},null,2);realMessage("Discovery complete; unavailable preferences remain unknown");render()}catch(e){if(liveMode&&(generation===liveGeneration&&revision===preferenceEpoch)){ownerFailure="configuration-unavailable";realMessage("Configuration unavailable: "+e.message);paintOwnerStatus()}}finally{if((generation===liveGeneration&&revision===preferenceEpoch))liveDiscoveryBusy=false}}
$("connectReal").onclick=async()=>{if(buttonProfile||readingButtonProfile){realMessage("Clear the offline button profile before connecting to equipment.");return;}let socketUrl;if(liveMode||ownerConnecting||importingSettings||replaying)return;if(!isLocal(location.hostname)){ownerFailure="local-bridge-required";realMessage("Use the locally hosted bridge, not GitHub Pages");paintOwnerStatus();return}ownerConnecting=true;ownerFailure=null;$("connectReal").disabled=true;paintOwnerStatus();try{const response=await fetch("/bridge/info",{cache:"no-store",signal:AbortSignal.timeout(3000)});const info=await response.json();if(!response.ok||!["read-only","control"].includes(info.mode))throw Error("Bridge not found");socketUrl=info.websocket;
 liveControl=info.mode==="control"}catch(e){ownerFailure="bridge-unavailable";$("connectReal").disabled=false;realMessage("Start the local bridge first: "+e.message);return}finally{ownerConnecting=false;paintOwnerStatus()}if(liveMode)return;epoch++;pending=false;cancelVolumes("Live mode");cancelConfirmation();cancelQuickHold();liveSaved={s:{...s},cached:{...cached},cfg:{...cfg},tracks:{...trackStore,synced:{...trackStore.synced}}};missingLiveRoutes.clear();commandState="No command";liveMode=true;liveGeneration++;liveBusy=false;cfg={...defaults(),gateway:true,gatewayPower:true};s={...initial(),online:false,locked:true};cached={...s};trackStore={local:{},synced:{},auto:false};lastTelemetry=0;lastObserved=null;stats=emptyStats();traffic=[];page="native-field";setLiveButtons(true);lock();const generation=liveGeneration;
 if(socketUrl) stopTelemetry=subscribeTelemetry(socketUrl,raw=>liveMode&&generation===liveGeneration&&!liveBusy&&!pending&&applySample(raw,"WS"));
 liveTimer=setInterval(()=>{if(!pending)void pollReal()},2000);
 await pollReal();
};
$("disconnectReal").onclick=()=>{if(!liveMode)return;clearInterval(liveTimer);stopTelemetry?.();stopTelemetry=null;liveGeneration++;liveMode=false;liveControl=false;ownerFailure=null;commandState="No command";liveCommanded={};pending=false;cancelVolumes("Disconnected");livePrefs={};liveDiscoveryBusy=false;liveBusy=false;liveRaw=null;liveConfig=null;s=liveSaved.s;cached=liveSaved.cached;cfg=liveSaved.cfg;trackStore=liveSaved.tracks;liveSaved=null;lastTelemetry=Date.now();lastObserved=null;stats=emptyStats();traffic=[];for(const el of document.querySelectorAll("#physical button,#level,#scenario,#reset,#gatewayPower,#gatewayToggle,#gatewayMusic,#profile,#fault,#latency,#loss,#runScenarios,#replayBoot"))el.disabled=false;$("watch").dataset.live="false";delete $("watch").dataset.readonly;$("connectionMode").textContent="SIMULATION";$("benchMode").textContent="OFFLINE SIMULATION";$("trafficLegend").textContent="SIMULATED WIRE TRAFFIC";$("liveRaw").textContent="";$("liveCapabilities").textContent="";setLiveButtons(false);realMessage("Returned to simulation; equipment untouched");lock();refreshTrackManager();render()};
$("liveReadNow").onclick=pollReal;$("liveReadConfig").onclick=readRealConfig;
// Capture all watch input and simulated equipment controls during this read-only phase.
for(const event of ["click","pointerdown","pointerup","pointermove","keydown","change","input"])document.addEventListener(event,e=>{if(!liveMode)return;if((!liveControl&&e.target.closest("#watch")&&!e.target.closest('[data-act="connection"]'))||e.target.closest("#physical,#level,#scenario,#reset,#gatewayPower,#gatewayToggle,#gatewayMusic,[data-view=api],[data-view=field],[data-view=library]")){e.preventDefault();e.stopImmediatePropagation()}},true);
function startPreferred(){s=dispatch(s,{type:"lock"});cached={...s};page="native-field"}
function cancelQuickHold(){if(quickHold){clearTimeout(quickHold.timer);quickHold.el.classList.remove("holding");quickHold=null}}

function mappedBlockReason(action) {
 if (!action||liveMode)return 'Unavailable in live mode';
 if (s.locked)return 'Field Lock is on';
 if (pending)return 'A command is pending';
 if (!quickLink()||!fresh(lastTelemetry))return 'No fresh equipment status';
 if (action.quick)return heldAllowed(action.quick)?'':'Unavailable in the current pack or stream state';
 if (action.volume){
   const {channel,delta}=action.volume;
   const value=volumeQueue[channel]?.target??cached[channel];
   return Number.isFinite(value)&&value>=0&&value<=100&&(delta>0?value<100:value>0)&&supportsControl('vol')
     ?'':'Volume unavailable or already at its limit';
 }
 const {type,value}=action.intent;
 if (!supportsControl(type,value))return 'Unsupported by this equipment profile';
 if (type==='theme'){
   try {return commandPath(cached,action.intent)?'':'That pack era is already selected';}
   catch(error){return error.message;}
 }
 if (action.requiresTrack&&!validRange(s.first,s.last))return 'No equipment track range';
 if (action.observedField&&typeof s[action.observedField]!=='boolean')return 'No current value from equipment';
 if (type==='stop'&&!s.playing)return 'Music is already stopped';
 return '';
}
const mappedAllowed=action=>!mappedBlockReason(action);
function mappedSlot(slot) {
 if (!slot||liveMode)return null;
 const data=buttonProfile?.get(slot);
 if (!data)return null;
 const action=buttonAction(data.action,s);
 const blockedReason=action?mappedBlockReason(action):'';
 return {...data,action,blockedReason,allowed:!blockedReason};
}
function runMapped(slot,requireHold) {
 const action=mappedSlot(slot)?.action;
 if (!action||Boolean(action.quick)!==requireHold||!mappedAllowed(action))return;
 if (action.quick) return sendIntent(heldIntent(action.quick));
 if (action.volume){
   const {channel,delta}=action.volume;
   return setVolume(channel,(volumeQueue[channel]?.target??cached[channel])+delta);
 }
 return sendIntent(action.intent);
}

function heldAllowed(a){if(a.startsWith("stream:")){const value=a.slice(7);return quickLink()&&!pending&&!liveBusy&&fresh(lastTelemetry)&&supportsControl("stream",value)&&value!==cached.stream&&(liveMode?liveStreamAllowed(cached):canChangeStream(cached));}return quickCommandAllowed(a)}
function heldIntent(a){return a.startsWith("stream:")?{type:"stream",value:a.slice(7),confirmed:true}:quickIntent(a)}
function quickLink(){return (!liveMode||liveControl)&&!s.locked&&s.online&&cfg.gateway&&cfg.gatewayPower&&!replaying}
function quickCommandAllowed(a){return quickLink()&&!pending&&fresh(lastTelemetry)&&(a!=="on"||!liveMode||readiness(cached,linked(s,cfg),fresh(lastTelemetry)).every(x=>x[1]))&&quickAllowed({...cached,online:true,locked:false},a)&&quickAllowed(s,a)}
// Keyboard holds are only available for remapped offline simulation controls.
$("watch").addEventListener("keydown",e=>{
 const el=e.target.closest('button[data-button-slot][data-mapped-hold]');
 if(!el||liveMode||!approvedAssets)return;
 if(e.key==='Escape'&&quickHold?.key){e.preventDefault();cancelQuickHold();return;}
 if(![' ','Enter'].includes(e.key)||e.altKey||e.ctrlKey||e.metaKey)return;
 e.preventDefault();
 if(e.repeat||quickHold||el.disabled||confirmation||volumeDrag)return;
 const slot=el.dataset.buttonSlot, action=mappedSlot(slot)?.action;
 if(!action?.quick||!mappedAllowed(action))return;
 const q={el,key:e.key,done:false};
 quickHold=q;
 el.classList.add("holding");
 q.timer=setTimeout(()=>{
   if(quickHold!==q)return;
   if(liveMode||!el.isConnected||document.activeElement!==el){cancelQuickHold();return;}
   q.done=true;
   runMapped(slot,true);
   if(quickHold===q)cancelQuickHold();
 },COMMAND_HOLD_MS);
},true);
$("watch").addEventListener("keyup",e=>{
 const el=e.target.closest('button[data-button-slot][data-mapped-hold]');
 if(!el||liveMode||![' ','Enter'].includes(e.key))return;
 e.preventDefault();
 if(quickHold?.key===e.key)cancelQuickHold();
},true);
$("watch").addEventListener("focusout",e=>{
 if(quickHold?.key&&quickHold.el===e.target)cancelQuickHold();
});
window.addEventListener("blur",()=>{if(quickHold?.key)cancelQuickHold();});
$("watch").addEventListener("pointerdown",e=>{const el=e.target.closest("[data-quick],[data-button-slot][data-mapped-hold]");if(!el||s.locked||!approvedAssets||el.disabled||confirmation||volumeDrag||quickHold||!e.isPrimary||e.button!==0)return;const slot=el.dataset.buttonSlot;const action=slot?mappedSlot(slot)?.action?.quick:el.dataset.quick;if(!action||(!slot&&!["native-pack","native-stream"].includes(page))||!heldAllowed(action))return;e.preventDefault();e.stopImmediatePropagation();start=null;const q={a:action,el,pointer:e.pointerId,x:e.clientX,y:e.clientY,done:false};quickHold=q;el.setPointerCapture(e.pointerId);el.classList.add("holding");q.timer=setTimeout(()=>{if(quickHold!==q)return;q.done=true;if(slot)runMapped(slot,true);else if(heldAllowed(action))sendIntent(heldIntent(action))},COMMAND_HOLD_MS)},true);
$("watch").addEventListener("pointermove",e=>{const q=quickHold;if(!q||q.pointer!==e.pointerId)return;e.stopImmediatePropagation();if(Math.hypot(e.clientX-q.x,e.clientY-q.y)>18){cancelQuickHold();render()}},true);
$("watch").addEventListener("pointerup",e=>{const q=quickHold;if(!q||q.pointer!==e.pointerId)return;e.preventDefault();e.stopImmediatePropagation();cancelQuickHold();render()},true);
for(const name of ["pointercancel","lostpointercapture"])$("watch").addEventListener(name,e=>{if(quickHold?.pointer===e.pointerId){cancelQuickHold();render()}},true);

startPreferred();render();fitWatch();record(connect(s));if(trackStore.auto)syncTrackNames();refreshTrackManager();render();log("BENCH","initialized");refreshVisual();if(visualSettings.boot)showBoot();$("runTests").click();setInterval(()=>{if((s.locked&&!hold)&&!quickHold&&!volumeDrag)render()},30000);

updateLayoutLabel();
import('./approved-assets.js').then(({approvedAssets:bundle})=>{
 if(bundle?.version!==1||bundle.width!==410||bundle.height!==502)throw Error("Invalid artwork bundle");
 originalArtwork=approvedAssets=bundle;lock();updateLayoutLabel();render();
 if(catalog){
  themePicker.replaceChildren(...catalog.presets.map(({id,label})=>new Option(label,id)));
  themePicker.disabled=false;
  themePicker.addEventListener("change",()=>void chooseWatchArtwork(themePicker.value));
  let saved;try{saved=localStorage.getItem(storedThemeKey)}catch{}
  if(saved&&saved!=="original"&&catalog.presets.some(p=>p.id===saved)){
   themePicker.value=saved;
   void chooseWatchArtwork(saved);
  }
 }
}).catch(()=>{approvedAssets=null;updateLayoutLabel();render()});
