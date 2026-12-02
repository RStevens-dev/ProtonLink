
import {subscribeTelemetry} from './telemetry.js';
import {liveStreamAllowed,commandPath,optionRoutes,sendCommand,commandedField,outcome} from './commands.js';
import {lightColor,hardwareProfile,discoveredRing} from './hardware.js';
import {discover,configured,deviceTracks} from './discovery.js';
import {initial,dispatch,streams,themes,canChangeStream} from './model.js';
import {runCases} from './cases.js';
import {decodeStatus,isLocal,capabilitySummary,ReadOnlyTransport,unreportedFields} from './live.js';
import {finishes,normalizeVisual,equipmentState,illumination,activeFace,eventChanges,emptyStats,accumulate,duration,hardwareDefaults,normalizeHardware,hardwareMarkup} from './immersion.js';
import {modules,presets,normalizeField,gesturePage,selectTracks,readiness,volumeSnapshot,reduceAudio,equipmentSnapshot,equipmentPlan} from './field.js';
import {fresh,linked,classify,commandGuard,backup,parseBackup,scenarios,runScenario,quality} from './reliability.js';
import {QUICK_HOLD_MS,COMMAND_HOLD_MS,isQuick,toggleQuick,unlockPage,idlePage,allowed as quickAllowed,intent as quickIntent,quickHeader,quickBody} from './quick.js';
import {validRange,fromDevice,trackTitle,escapeHTML,importTracks,fromFilenames,entriesOf,validateEntries} from './library.js';
import {faces,DEFAULT_FACE,DEFAULT_COLOR,normalizeColor,hsv,resolveFace,drawFace,drawWheel,wheelPick} from './faces.js';
import {status,route,exchange,push,sync,connect} from './protocol.js';
import {channels,volumeTarget,nextVolumeIntent,queueVolume,dueVolumes,VOLUME_DEBOUNCE_MS} from './volume.js';
import {profiles,defaults,diff,simulate,configPreview,readPreview,routes,intentFor} from './lab.js';
import {approvedMarkup,approvedPages,approvedOrder} from './approved.js';
let approvedAssets=null, approvedMode=new URLSearchParams(location.search).get('layout')!=='legacy';
let s=initial(),page="field",hold=null,idle=null,start=null;
let ledProfile="stock";let cfg=defaults(),cached=initial(),pending=false,epoch=0,session=[],recording=false,recordStart=0,replaying=false,confirmation=null,confirmTimer=null,faceId=DEFAULT_FACE,ambient=false,preferences={dock:"mixer",followEra:false,reduceMotion:false,marqueeColor:{...DEFAULT_COLOR},mainMode:"quick"},lighting=configPreview();
let visualSettings=normalizeVisual(),hardwareSettings=hardwareDefaults(),stats=emptyStats(),lastObserved=null,observedAt=Date.now(),overlayTimer=null,bootTimer=null,booting=false,lastInput=Date.now();
try{const v=JSON.parse(localStorage.getItem("protonlink.immersion")||"{}");visualSettings=normalizeVisual(v.visual);hardwareSettings=normalizeHardware(v.hardware);ledProfile=hardwareSettings.profile}catch{}
let packSettingsUrl=null;
let stopTelemetry, preferenceEpoch=0;
let liveControl=false,liveCommanded={},livePrefs={},liveDiscoveryBusy=false,liveMode=false,liveGeneration=0,liveBusy=false,liveConfig=null,liveRaw=null,liveSaved=null,liveTimer=null;const liveTransport=new ReadOnlyTransport();
let fieldSettings=normalizeField(),libraryFilter="all",librarySearch="",reducedAudio=null,gestureStart=null;
try{fieldSettings=normalizeField(JSON.parse(localStorage.getItem("protonlink.field")||"{}"))}catch{}
let lastTelemetry=Date.now(),health=[],commandState="No command",wasLinked=true,nativePreview=false;
let quickHold=null;
let volumeQueue={},volumeTimer=null,volumeDrag=null,volumeFlushing=false,volumeGeneration=0,volumeMessage='',volumeError=false;
let trackStore={local:{},synced:{},auto:true},trackDraft=null;
try{const data=JSON.parse(localStorage.getItem("protonlink.trackLibrary")||"null");if(data){trackStore={local:validateEntries(data.local||[]),synced:validateEntries(data.synced||[]),auto:data.auto!==false}}}catch{}
const $=id=>document.getElementById(id),b=(label,act,cls="")=>'<button class="'+cls+'" data-act="'+act+'">'+label+'</button>',go=(label,p)=>b(label,"go:"+p),row=(...items)=>'<div class="row">'+items.join("")+'</div>',title=t=>'<div class="amber">'+t+'</div>',note=t=>$("note").textContent=t;
function lock(){cancelQuickHold();cancelVolumes('Pending volume adjustments cancelled by Field Lock');cancelConfirmation();if(!s.locked){epoch++;if(!liveMode)pending=false;local("Field Lock engaged · no equipment command")}clearTimeout(hold);clearTimeout(idle);hold=null;start=null;s=dispatch(s,{type:"lock"});page="field";render()}
function activity(){lastInput=Date.now();clearTimeout(idle);if(approvedMode&&approvedAssets)return;if(!s.locked){const dest=idlePage(preferences.mainMode,page);if(dest)idle=setTimeout(()=>{if(dest==="field")lock();else{cancelConfirmation();page="quick";render()}},30000)}}
let logs=[],traffic=[],trafficPaused=false,sequence=0;
function record(events){for(const e of events){if(linked(s,cfg)&&((e.kind==="WS"&&e.body?.pack!==undefined)||(e.summary==="200 OK · /status"&&e.body?.pack!==undefined)))lastTelemetry=Date.now()}for(const e of events)traffic.push({...e,id:++sequence,time:new Date().toISOString()});if(traffic.length>1000)traffic=traffic.slice(-1000);if(!trafficPaused)showTraffic()}
function local(summary,body=null){record([{kind:"LOCAL",direction:"Watch / bench",summary,body}])}
function showTraffic(){const el=$("traffic"),filter=$("trafficFilter").value;const expanded=new Set([...el.querySelectorAll("details[open]")].map(d=>d.dataset.id));const atBottom=el.scrollHeight-el.scrollTop-el.clientHeight<35;const prev=el.scrollTop;const rows=traffic.filter(e=>filter==="ALL"||e.kind===filter);el.replaceChildren(...rows.map(e=>{const d=document.createElement("details");d.dataset.id=e.id;d.open=expanded.has(String(e.id));const sum=document.createElement("summary");sum.className=e.kind;const stamp=document.createElement("span");stamp.className="stamp";stamp.textContent=e.time.slice(11,23)+"  #"+e.id+"  ";sum.append(stamp,document.createTextNode(e.direction+" · "+e.summary));d.append(sum);if(e.body!==null){const p=document.createElement("pre");p.textContent=JSON.stringify(e.body,null,2);d.append(p)}return d}));el.scrollTop=atBottom?el.scrollHeight:prev;$("trafficCount").textContent=rows.length+" shown / "+traffic.length+" buffered · "+(trafficPaused?"paused":"live")}
function physicalTraffic(before){if(cfg.gateway&&cfg.gatewayPower&&s.online)cached={...s};if(before.online&&!s.online){record([{kind:"FAULT",direction:"Attenuator ↛ Watch",summary:"/ws · simulated connection lost",body:null}]);return}if(!before.online&&s.online&&cfg.gatewayPower){record(connect(s));if(!cfg.gateway)record(sync(s,false));return}if(cfg.gateway&&cfg.gatewayPower&&s.online&&JSON.stringify(status(before))!==JSON.stringify(status(s)))record([push(s)]);else if(!s.online||!cfg.gateway||!cfg.gatewayPower)local("Physical state changed offline · no telemetry delivered")}

function log(source,detail){logs.unshift(new Date().toLocaleTimeString()+' · '+source+' · '+detail);logs=logs.slice(0,50);$("log").replaceChildren(...logs.map(v=>{const el=document.createElement("div");el.textContent=v;return el}))}
function renderPack(){
 const profile=liveMode?hardwareProfile(livePrefs):{};
 const count=liveMode?profile.cell:ledProfile==="stock"?13:15,cycle=4/({Normal:1,Active:2,Warning:3,Critical:4,Recovery:1}[s.cyclotron]||1),powered=(!liveMode||s.online)&&(s.pack||s.ramping),outer=powered&&s.lid,red=liveMode?lightColor(livePrefs.pack,"ledCycLid",s.stream,"#fa3936"):ledProfile==="stock"?"#fa3936":"hsl("+lighting.ledCycLidHue/254*360+",90%, "+lighting.ledCycLidLum/2+"%)";
 const lamps=[45,135,225,315].map((a,i)=>'<g transform="rotate('+a+' 145 246)"><circle cx="145" cy="193" r="17" fill="#171b1e" stroke="#72787a" stroke-width="4"/><circle class="physical-lens '+(outer?"lit":"")+'" style="--cycle:'+cycle+'s;--phase:'+(-i*cycle/4)+'s;animation-direction:'+((s.direction??(liveMode?configured(livePrefs).direction:null))===false?"reverse":"normal")+'" cx="145" cy="193" r="11" fill="'+(outer?red:"#3d2022")+'"/></g>').join("");
 $("packGraphic").innerHTML='<svg class="pack-view" viewBox="0 0 390 330" role="img" aria-label="Gen 1 pack, separate ribbon cable, lid and wand hose"><defs><linearGradient id="metal"><stop stop-color="#454c50"/><stop offset=".48" stop-color="#242a2d"/><stop offset="1" stop-color="#121719"/></linearGradient></defs><path d="M35 18H167L204 63L230 150V303L209 317H37Z" fill="#3a4246" stroke="#6b7376" stroke-width="2"/><path d="M46 29H160L190 66L218 151V295L201 305H47Z" fill="url(#metal)" stroke="#515a5e"/><rect x="53" y="35" width="69" height="56" rx="5" fill="#151b1e" stroke="#626b6f"/><path d="M60 44H115M60 54H115M60 64H115M60 74H115" stroke="#545d60" stroke-width="4"/><rect x="59" y="103" width="34" height="123" rx="5" fill="#061016" stroke="#536269" stroke-width="3"/>'+Array.from({length:count},(_,i)=>'<rect class="physical-cell '+(powered?"lit":"")+'" style="--phase:'+(-i*.085)+'s" x="65" y="'+(109+i*111/count)+'" width="22" height="'+(111/count-2)+'" rx="1" fill="'+(powered?(liveMode?lightColor(livePrefs.pack,"ledPowercell",s.stream,"#37baff"):"#37baff"):"#142b38")+'"/>').join("")+'<path d="M105 99H142L152 168H108Z" fill="#3c4446" stroke="#697376"/><path d="M115 102V156M125 102V156M135 102V156" stroke="#7a8386" stroke-width="2"/><rect x="164" y="68" width="18" height="76" rx="5" fill="#858477" stroke="#b6b1a1"/><path d="M173 70V42H145" fill="none" stroke="#b89b48" stroke-width="5"/><circle cx="145" cy="246" r="76" fill="#101618" stroke="#5e686b" stroke-width="6"/><circle cx="145" cy="246" r="65" fill="'+(s.lid?"#262c2f":"#0b1113")+'" stroke="#414c50" stroke-width="4"/>'+(s.lid?lamps:'<text x="145" y="250" fill="#e7b76e" text-anchor="middle" font-size="12">LID REMOVED</text>')+'<path d="M204 133Q235 155 218 211" stroke="'+(s.cable?"#98856b":"#fc6b5b")+'" stroke-width="12" fill="none" stroke-dasharray="'+(s.cable?"0":"8 6")+'"/><path d="M204 133Q235 155 218 211" stroke="#bb6550" stroke-width="7" fill="none" stroke-dasharray="2 4"/><path d="M222 291Q280 322 291 246L303 208" stroke="'+(s.wand?"#657075":"#a44942")+'" stroke-width="12" fill="none" stroke-dasharray="'+(s.wand?"0":"8 6")+'"/><path d="M222 291Q280 322 291 246L303 208" stroke="#242b2e" stroke-width="8" fill="none" stroke-dasharray="2 4"/><g transform="rotate(12 308 133)"><rect x="296" y="101" width="26" height="114" rx="5" fill="#323b3f" stroke="#778287"/><rect x="292" y="104" width="34" height="57" rx="4" fill="#1b2225" stroke="#667277"/><rect x="304" y="'+(s.barrel?46:70)+'" width="10" height="'+(s.barrel?59:35)+'" rx="2" fill="'+(s.firing?"#edaa69":"#6f787d")+'"/><rect x="297" y="113" width="7" height="38" fill="#11191d"/>'+Array.from({length:profile.bargraph||5},(_,i)=>'<rect class="wand-segment" x="298" y="'+(115+i*35/(profile.bargraph||5))+'" width="5" height="'+(35/(profile.bargraph||5)*.75)+'" fill="'+(s.wandPower&&i>=(profile.bargraph||5)*(1-s.level/5)?"#edc376":"#394044")+'"/>').join("")+'<circle cx="316" cy="127" r="3" fill="'+(s.wandPower?"#e54a42":"#3b2525")+'"/></g><g fill="#a2b3ba" font-size="9" font-family="monospace"><text x="14" y="99">CELL</text><text x="231" y="141">RIBBON</text><text x="231" y="153">'+(s.cable?"ATTACHED":"ALARM")+'</text><text x="284" y="25">WAND</text><text x="267" y="314">HOSE / SERIAL</text></g>'+(liveMode?discoveredRing(profile,{...s,pack:powered},livePrefs.pack):hardwareMarkup(s,hardwareSettings))+'</svg>';
 const data={Pack:s.ramping?"Ramping":s.pack?"Powered":"Idle",Cyclotron:s.cyclotron,"Wand":s.wand?(s.wandPower?"Powered":"Idle"):"Disconnected",Safety:s.barrel?"Extended":"Retracted",Ribbon:s.cable?"Attached":"Alarm",Lid:s.lid?"Attached":"Removed",Music:s.playing?(s.paused?"Paused":"Playing"):"Stopped",Stream:s.stream};if(liveMode)Object.assign(data,{"Mode":s.mode,"Master":s.master+"%","Effects":s.effects+"%","Music volume":s.music+"%","Track ID":s.track,"Track range":s.first+"–"+s.last,"Supply voltage":s.battVoltage==null?"Unknown":s.battVoltage+" V","Mute":s.muted==null?"Unknown":s.muted?"On":"Off","Loop":s.loop==null?"Unknown":s.loop?"On":"Off","Shuffle":s.shuffle==null?"Unknown":s.shuffle?"On":"Off","Smoke":s.smoke==null?"Unknown":s.smoke?"On":"Off","Vibration":s.vibration==null?"Unknown":s.vibration?"On":"Off","Direction":s.direction==null?"Unknown":s.direction?"CW":"CCW","Ramping":s.ramping==null?"Unknown":s.ramping?"Yes":"No"});
 if(liveMode){const c=configured(livePrefs);Object.assign(data,{"Configured smoke":c.smoke==null?"Unknown":c.smoke?"On":"Off","Configured direction":c.direction==null?"Unknown":c.direction?"CW":"CCW","Outer LEDs":livePrefs.pack?.prefsAvailable===true?Number(livePrefs.pack.ledCycLidCount):"Unknown","Inner LEDs":livePrefs.pack?.prefsAvailable===true?Number(livePrefs.pack.ledCycCakeCount):"Unknown"})}if(liveMode)for(const [k,v] of Object.entries(liveCommanded))data["Last command "+k]=v.path+" (ack; not verified)";$("packData").innerHTML=Object.entries(data).map(([k,v])=>'<div><span>'+k+'</span>'+v+'</div>').join("");
 $("level").value=String(s.level);
 for(const el of $("physical").querySelectorAll("button")){const k=el.dataset.physical,on=k==="power"?s.pack:k==="music"?s.playing:k==="mode"?s.mode==="Upgraded":s[k];el.textContent=({power:"PACK",music:"MUSIC",wand:"WAND LINK",cable:"RIBBON",firing:"FIRING",lid:"LID",wandPower:"WAND PWR",barrel:"BARREL",ramping:"RAMP",mode:"MODE",vgMode:"VG"})[k]+" · "+(k==="mode"?s.mode:on?"ON":"OFF");el.className=on?"green":""}
 $("json").textContent=liveMode?JSON.stringify(liveRaw??{error:"No valid live sample"},null,2):JSON.stringify(!s.online||!cfg.gatewayPower?{error:"Simulated HTTP timeout"}:cfg.gateway?status(s):{},null,2);
}
const paths={home:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',power:'<path d="M12 2v10M7 5a9 9 0 1 0 10 0"/>',music:'<path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="18" cy="16" rx="3" ry="2"/>',mixer:'<path d="M5 3v18M12 3v18M19 3v18"/><rect x="2" y="7" width="6" height="4" rx="1" fill="currentColor"/><rect x="9" y="14" width="6" height="4" rx="1" fill="currentColor"/><rect x="16" y="5" width="6" height="4" rx="1" fill="currentColor"/>',effects:'<path d="m13 2-9 12h7l-1 8 10-13h-8z"/>',diag:'<path d="M2 12h5l3-8 4 16 3-8h5"/>',settings:'<circle cx="12" cy="12" r="4"/><path d="m9 3 1-2h4l1 2 3 2 3 1 1 4-2 2 1 3-2 4-3 0-2 3h-4l-1-3-3-1-3-2 1-4-2-3 2-4 3 0z"/>',lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3"/>',play:'<path d="m7 3 15 9L7 21z" fill="currentColor" stroke="none"/>',stop:'<rect x="5" y="5" width="14" height="14" rx="1" fill="currentColor" stroke="none"/>',pause:'<path d="M8 4v16M16 4v16" stroke-width="4"/>',prev:'<path d="M5 4v16m14-16L7 12l12 8z" fill="currentColor"/>',next:'<path d="M19 4v16M5 4l12 8-12 8z" fill="currentColor"/>',repeat:'<path d="M4 11V7h14l-3-3m3 3-3 3M20 13v4H6l3-3m-3 3 3 3"/>',shuffle:'<path d="M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c5 0 7-12 12-12h3m-3-3 3 3-3 3"/>',list:'<path d="M4 5h16M4 12h16M4 19h16"/>',check:'<path d="m5 12 4 4L19 6"/>',warning:'<path d="M12 3 2 21h20zM12 9v5m0 3v1"/>',arrow:'<path d="m14 5-7 7 7 7m-7-7h15"/>',wind:'<path d="M2 8h14a3 3 0 1 0-3-3M2 12h18a3 3 0 1 1-3 3M2 16h8a3 3 0 1 1-3 3"/>',rotate:'<path d="M20 10a8 8 0 1 0-2 8M20 3v7h-7"/>',volume:'<path d="M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8M19 5a10 10 0 0 1 0 14"/>'};
const ico=(name,cls="ico")=>'<svg class="'+cls+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(paths[name]||paths.effects)+'</svg>';
const tile=(label,sub,icon,act,cls="")=>b(ico(icon)+'<span>'+label+'</span><small>'+sub+'</small>',act,'tile '+cls);
const pill=(label,cls="")=>'<div class="pill '+cls+'"><i class="dot"></i>'+label+'</div>';
const meter=(v,n=20)=>'<div class="meter">'+Array.from({length:n},(_,i)=>'<i class="'+(i<v/100*n?'lit':'')+'"></i>').join("")+'</div>';
const streamColor={Proton:"#f28b57",Stasis:"#64bcff",Slime:"#65d78d",Meson:"#f2d46c",Spectral:"#b58af5",Halloween:"#e9a24b",Christmas:"#76cc9a",Custom:"#c49ae7"};
const nav=(label,icon,dest)=>b(ico(icon,"navico")+label,"go:"+dest,page===dest?"selected":"");

const sceneTime=()=>new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",hour12:false});
const period=()=>4/({Normal:1,Active:2,Warning:3,Critical:4,Recovery:1}[s.cyclotron]||1);
const ringTicks=(cx,cy,r,n,lit,color)=>Array.from({length:n},(_,i)=>'<path d="M'+cx+' '+(cy-r)+'v'+(i%5===0?11:6)+'" transform="rotate('+(i*360/n)+' '+cx+' '+cy+')" stroke="'+(i<lit?color:"#293a40")+'" stroke-width="'+(i%5===0?2.8:1.7)+'"/>').join("");
function packArt(){
 const color=s.cyclotron==="Critical"?"#ff473f":s.cyclotron==="Warning"?"#ffac46":s.temperature==="Venting"?"#67caff":"#ff574b";
 return '<svg class="power-visual" viewBox="0 0 370 181" role="img" aria-label="Animated equipment state"><defs><radialGradient id="rxcore"><stop stop-color="'+color+'" stop-opacity=".3"/><stop offset="1" stop-color="#0b151a" stop-opacity="0"/></radialGradient></defs><rect x="12" y="16" width="44" height="148" rx="6" fill="#071117" stroke="#38535e"/>'+Array.from({length:15},(_,i)=>'<rect class="physical-cell '+(s.pack?"lit":"")+'" style="--phase:'+(-i*.085)+'s" x="20" y="'+(24+i*9)+'" width="28" height="6" rx="1" fill="'+(s.pack?"#56ceff":"#18303a")+'"/>').join("")+'<circle cx="185" cy="90" r="79" fill="#071014" stroke="#3d5159" stroke-width="2"/>'+ringTicks(185,90,73,40,s.pack?s.level*8:0,"#67bddd")+'<circle cx="185" cy="90" r="58" fill="url(#rxcore)" stroke="#344950"/>'+(s.pack?'<g class="reactor-sweep '+(!s.direction?"reverse":"")+'" style="--spin:'+period()+'s"><path d="M185 90L185 14A76 76 0 0 1 239 36Z" fill="'+color+'" opacity=".16"/><path d="M185 90V14" stroke="'+color+'" stroke-width="2" opacity=".85"/></g>':"")+[[185,48],[227,90],[185,132],[143,90]].map(([x,y],i)=>'<circle class="reactor-lamp '+(s.pack?"on":"")+'" style="--spin:'+period()+'s;--delay:'+(-i*period()/4)+'s" cx="'+x+'" cy="'+y+'" r="10" fill="'+(s.pack&&s.lid?"#ff5448":"#392022")+'"/>').join("")+'<circle cx="185" cy="90" r="26" fill="#10191d" stroke="#455960"/><text x="185" y="102" font-size="34" font-family="monospace" fill="#f2c16e" text-anchor="middle">'+(s.pack?s.level:"0")+'</text><rect x="302" y="27" width="48" height="126" rx="7" fill="#0a151a" stroke="#39525b"/><text x="326" y="19" font-size="10" fill="#a0b6be" text-anchor="middle">WAND</text>'+Array.from({length:5},(_,i)=>'<rect x="311" y="'+(37+i*22)+'" width="30" height="15" rx="2" fill="'+(s.wandPower&&s.wand&&i>=5-s.level?"#eec16f":"#26343a")+'"/>').join("")+'</svg>';
}
function energyArt(k){const c=streamColor[k]||"#a6c8df",i=streams.indexOf(k);return '<svg viewBox="0 0 90 42" aria-hidden="true"><path d="M2 21H88" stroke="#283d44" stroke-width="1"/><path class="energy-path" d="'+["M2 21L12 8 23 32 34 12 45 30 56 8 67 31 78 12 88 21","M2 21Q12 0 22 21T42 21T62 21T82 21","M2 21Q20 35 37 15T70 22L88 21","M2 21L12 21 17 6 23 36 29 21 42 21 47 6 53 36 59 21 88 21"][i%4]+'" stroke="'+c+'" stroke-width="3" fill="none" stroke-linecap="round"/></svg>'}
function animatedField(id=faceId){
 const alarm=!s.online?"LINK LOST":!s.cable?"RIBBON ALARM":!s.lid?"LID REMOVED":s.temperature==="Venting"?"VENTING":["Warning","Critical","Recovery"].includes(s.cyclotron)?s.cyclotron.toUpperCase():"";
 if(alarm&&id!=="pke"){const c=alarm==="VENTING"||alarm==="RECOVERY"?"#73ceff":"#ff8b7e";return '<div class="alarmface" style="color:'+c+';border-color:'+c+'"><div class="clocksmall">'+sceneTime()+'</div><div class="alarm-bars"></div>'+ico("warning")+'<strong>'+alarm+'</strong><div class="kicker">FIELD LOCK / '+(s.online?"EQUIPMENT ALERT":"TELEMETRY UNAVAILABLE")+'</div><div class="alarm-bars"></div></div>'}
 return '<div class="face-canvas-wrap"><canvas id="fieldCanvas" width="370" height="386" aria-label="'+faces.find(x=>x[0]===id)[1]+'"></canvas>'+(alarm?'<div class="face-alert">'+alarm+'</div>':'')+'</div>';
}
let faceFrame=0,faceState=null;
function refreshFace(){faceState={...s};const c=$("fieldCanvas");if(c)drawFace(c,activeFace(page==="monitor"?"pke":faceId,faceState,visualSettings),faceState,{...preferences,...visualSettings},0)}
function animateFaces(ms){const c=$("fieldCanvas");if(c&&faceState&&!document.hidden){const reduced=preferences.reduceMotion||matchMedia("(prefers-reduced-motion: reduce)").matches;if(ms-faceFrame>(reduced?1000:32)){drawFace(c,activeFace(page==="monitor"?"pke":faceId,faceState,visualSettings),faceState,{...preferences,...visualSettings},reduced?0:ms/1000);faceFrame=ms}}requestAnimationFrame(animateFaces)}
function colorSettings(){const c=normalizeColor(preferences.marqueeColor);return '<div class="marquee-picker"><div class="kicker">MARQUEE COLOR / LOCAL DISPLAY</div><canvas id="colorWheel" width="180" height="180" aria-label="Hue and saturation color wheel"></canvas><label class="settingrow">Hue<input id="colorHue" type="range" min="0" max="359" value="'+c.h+'"></label><label class="settingrow">Saturation<input id="colorSat" type="range" min="0" max="100" value="'+c.s+'"></label><label class="settingrow">Brightness<input id="colorVal" type="range" min="10" max="100" value="'+c.v+'"></label><div id="colorPreview" style="color:'+hsv(c)+'">● LEVEL 3 / '+hsv(c).toUpperCase()+'</div>'+b("Factory amber","colorreset","mini-button")+'</div>'}
function paintColor(){const c=normalizeColor(preferences.marqueeColor),w=$("colorWheel");if(w){drawWheel(w,c);$("colorHue").value=c.h;$("colorSat").value=c.s;$("colorVal").value=c.v;const p=$("colorPreview");p.style.color=hsv(c);p.textContent="● LEVEL 3 / "+hsv(c).toUpperCase()}}
function displayTrack(id,first){return escapeHTML(trackTitle(trackStore.local,trackStore.synced,id,first))}
function musicDeck(){const play=s.playing&&!s.paused;return '<div class="instrument play-deck"><div><div class="kicker">'+(play?"NOW PLAYING":s.paused?"PAUSED":"TRANSPORT IDLE")+'</div><div class="hero-number">'+String(s.track-s.first+1).padStart(2,"0")+'</div><div class="micro">RAW ID '+s.track+'</div><div class="track-title">'+displayTrack(s.track,s.first)+'</div><div class="visualizer '+(play?"playing":"")+'">'+Array.from({length:23},(_,i)=>'<i style="--peak:'+(12+((i*17)%29))+'px;--beat:'+(0.3+(i%5)*.14)+'s;--delay:'+(-i*.09)+'s"></i>').join("")+'</div></div><svg class="reel '+(play?"playing":"")+'" viewBox="0 0 108 108" aria-hidden="true"><circle cx="54" cy="54" r="51" fill="#0a1014" stroke="#62747b" stroke-width="2"/><circle cx="54" cy="54" r="42" fill="none" stroke="#36464d" stroke-width="5"/><circle cx="54" cy="54" r="31" fill="#202e35" stroke="#6e858c"/>'+[0,120,240].map(a=>'<rect x="49" y="22" width="10" height="22" rx="3" transform="rotate('+a+' 54 54)" fill="#05090c"/>').join("")+'<circle cx="54" cy="54" r="13" fill="#121d22" stroke="#a38c60"/><circle cx="54" cy="54" r="5" fill="#e9b86a"/></svg></div><div class="static-motif">ANIMATED PLAYBACK INDICATOR · NOT AUDIO LEVEL</div>'}
function fieldArt(){return ambientEffective()?ambientArt():animatedField(activeFace(faceId,s,visualSettings))}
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
function capabilityLock(type,value){
 if(supportsControl(type,value))return "";
 if(liveMode&&!liveControl)return "READ ONLY";
 if(!liveMode)return "UNSUPPORTED";
 if(livePrefs.pack?.prefsAvailable!==true || typeof livePrefs.pack.esp32Pack!=="boolean")return "PACK UNKNOWN";
 if(type==="stream"){
  if(!availableStreams().includes(value))return "NO API / WAND";
  return value===s.stream?"ALREADY SET":"STREAM LOCK";
 }
 if(type==="theme"){
  if(!themes.includes(s.theme))return "NO THEME";
  if(!livePrefs.routes?.[route(s,{type,value})]?.put)return "NO API";
  return value===s.theme?"ALREADY SET":"MUST BE IDLE";
 }
 return "NO API / STATUS";
}
function lockedButton(html,reason){
 return reason?html.replace("<button ","<button disabled title=\""+escapeHTML(reason)+"\" "):html;
}
function compactPack(){
 return liveMode?livePrefs.pack?.esp32Pack!==true:cfg.profile==="legacy";
}
function watchRender(){applyVisual();
 if(approvedMode&&approvedAssets){
  if(s.locked)page="native-field";
  if(approvedPages.includes(page)){
   const view=approvedMarkup(approvedAssets,page,{s,liveMode,readOnly:liveMode&&!liveControl,
    link:linked(s,cfg)&&fresh(lastTelemetry),busy:pending||liveBusy||volumeFlushing,
    can:supportsControl,holdAllowed:heldAllowed,trackTitle:trackTitle(trackStore.local,trackStore.synced,s.track,s.first),
    volumeQueue,reduced:!!reducedAudio});
   $("watch").className="approved-mode";$("watch").style.touchAction="none";
   $("head").replaceChildren();$("foot").replaceChildren();
   $("body").className="approved-screen";$("body").dataset.page=page;
   $("body").style.backgroundImage="url("+view.background+")";
   $("body").innerHTML=view.content;return;
  }
  // Utility pages still use the existing, clearly labelled browser layouts.
 }
 $("body").style.backgroundImage="";
 const compact=compactPack();

 const modes=availableStreams();
 const editableEra=themes.some(year=>year!==s.theme&&supportsControl("theme",year));
 /* Keep unsupported pages visible so their control locks can be explained. */
 const f=s.locked;if(f)page="field";const q=!f&&isQuick(page);$("watch").className=(q?"quick-mode ":"")+(ambient?"ambient ":"")+(preferences.followEra?"era"+s.theme:"")+(preferences.reduceMotion?" reduce-motion":"");
 $("head").innerHTML=q?quickHeader(s,sceneTime(),period()):f?'<span class="pill '+(!s.online?"off":"")+'"><i class="dot"></i>'+(s.online?"LINK":"OFFLINE")+'</span><span class="watch-title" style="font-style:italic">PL–01</span><span class="dim">'+(liveMode?(liveControl?"LIVE / CTL":"LIVE / RO"):"SIM ▰")+'</span>':b(ico("home"),"go:home")+'<span class="watch-title">'+({home:"COMMAND",pack:compact?"PACK INFO":"PACK CONTROL",music:"MUSIC",mixer:"AUDIO MIXER",effects:"EFFECTS",diagnostics:"DIAGNOSTICS",settings:"SETTINGS",themes:"MOVIE ERA",streams:"STREAM MODE",library:"TRACK LIBRARY",quicklibrary:"AUX TRACK DATABASE",fieldaudio:"AUDIO PRESETS",readiness:"STARTUP CHECK",workshop:"LIGHTING LAB"})[page]+'</span>'+b(ico("lock"),"lock");
 $("body").className=q?(page==="monitor"?"face quick-monitor":"quick-body"):f?"face":["library","quicklibrary","streams","themes","settings","workshop","diagnostics","fieldaudio","readiness"].includes(page)?"listpage":"";
 $("watch").style.touchAction=f?"none":"auto";
 let h="";
 switch(page){
 case "field":h=fieldArt();break;
 case "quick":h=quickBody(s,channels,volumeQueue,pending,trackTitle(trackStore.local,trackStore.synced,s.track,s.first),fieldSettings);break;
 case "monitor":h=ambientEffective()?ambientArt():animatedField(activeFace("pke",s,visualSettings));break;
 case "fieldaudio":h='<div class="screen-tag"><span>AUDIO CONFIGURATION</span><strong>LOCAL PRESETS</strong></div>'+Object.entries(presets).map(([name,v])=>b(name+' · '+v.join(" / "),"audiopreset:"+name,"mini-button")).join("")+b(reducedAudio?"RESTORE PREVIOUS AUDIO":"TEMPORARY 50% AUDIO REDUCTION","reduceaudio","mini-button")+b("Equipment and playlist setup","fieldsetup","mini-button");break;
 case "readiness":h='<div class="screen-tag"><span>STARTUP CHECK</span><strong>OBSERVED STATE</strong></div>'+readiness(s,s.online,fresh(lastTelemetry)).map(([n,ok])=>'<div class="statusrow"><span>'+n+'</span><strong>'+ (ok?"READY":"CHECK")+'</strong></div>').join("")+b("RETURN TO PACK INFO","go:pack","mini-button");break;

 case "home":h='<div class="instrument command-hero"><div><div class="kicker">FIELD SYSTEM / READY</div><strong>'+ (s.pack?"PACK ONLINE":"PACK STANDBY")+'</strong><div class="micro">'+s.theme+' · '+s.stream+'</div></div>'+ico("power")+'</div><div class="launch-grid">'+[["Pack",s.pack?"ACTIVE":"IDLE","power","pack"],["Music",s.playing?"PLAYING":"STOPPED","music","music"],["Mixer","3 CHANNELS","mixer","mixer"],["Effects","PROP SYSTEMS","effects","effects"],["Status","DIAGNOSTICS","diag","diagnostics"],["Setup","PREFERENCES","settings","settings"]].map(([n,t,i,p])=>b(ico(i)+'<span>'+n+'</span><small>'+t+'</small>',"go:"+p)).join("")+'</div><div class="screen-tag"><span>'+(liveMode?(livePrefs.pack?.prefsAvailable===true?(livePrefs.pack.esp32Pack===true?"GPSTAR II PACK":livePrefs.pack.esp32Pack===false?"GPSTAR I PACK":"PACK UNKNOWN"):"PACK UNKNOWN"):"SIMULATED EQUIPMENT")+'</span><strong>● LINKED</strong></div>';break;
 case "pack":
 h=[["Pack",s.pack?"Powered":"Idle"],["Movie Era",s.theme],["Stream",s.stream],["System mode",s.mode]]
   .map(([label,value])=>'<div class="statusrow">'+label+'<strong>'+escapeHTML(value||"Unknown")+'</strong></div>').join("")+
 '<button class="effect-switch pack-vent accent" data-quick="vent" aria-label="Hold to manually vent" '+(!quickCommandAllowed("vent")?"disabled":"")+'>MANUAL VENT<span class="quick-progress"></span></button>'+
 b("STARTUP CHECK","go:readiness","mini-button")+b("DIAGNOSTICS","go:diagnostics","mini-button")+b("SETTINGS","go:settings","mini-button");break;
 case "music":h=musicDeck()+'<div class="row transport">'+b(ico("prev"),"prev")+
 b(ico(s.playing?"stop":"play")+(s.playing?"STOP":"START"),s.playing?"stop":"play",s.playing?"red":"primary-play")+
 b(ico(s.paused?"play":"pause")+(s.paused?"RESUME":"PAUSE"),"pause")+b(ico("next"),"next")+'</div><div class="mode-row">'+b(ico("repeat")+(s.loop==null?"UNKNOWN":s.loop?"ONE":"ALL"),"loop",s.loop?"accent":"")+b(ico("shuffle")+(s.shuffle==null?"UNKNOWN":s.shuffle?"ON":"OFF"),"shuffle",s.shuffle?"accent":"")+b(ico("list")+"LIBRARY","go:library")+'</div>';break;
 case "mixer":h='<div class="screen-tag"><span>PACK AUDIO / OUTPUT</span><strong>'+ (s.muted?"MUTED":"LIVE")+'</strong></div><div class="fader-bank">'+channels.map((k,i)=>{const v=volumeQueue[k]?.target??s[k];return '<div class="fader" data-channel="'+k+'" data-queued="'+Boolean(volumeQueue[k])+'" style="--channel:'+["#f0bc6b","#62caff","#8de4ab"][i]+';--level:'+v+'%"><span class="kicker" style="font-size:11px">'+k.toUpperCase()+'</span><strong>'+v+'</strong><div class="slider-art" data-fader="'+k+'" role="slider" tabindex="0" aria-label="'+k+' volume" aria-orientation="vertical" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+v+'"><div class="fader-scale"></div><div class="rail"></div><div class="fill"></div><div class="knob"></div></div>'+row(b("−","vol:"+k+":-5"),b("+","vol:"+k+":5"))+'</div>'}).join("")+'</div><div id="volumeStatus" class="volume-status">Adjust volume · sends after 0.6s idle</div>'+b(ico("volume")+(s.muted==null?"MUTE OPTIONS":s.muted?"UNMUTE":"MUTE OUTPUT"),"mute","mini-button "+(s.muted?"red":""))+b("AUDIO PRESETS","go:fieldaudio","mini-button");break;
 case "effects":h='<div class="screen-tag"><span>AUXILIARY SYSTEMS</span><strong>CONTROL</strong></div>'+[["Smoke",s.smoke,"wind","smoke"],["Vibration",s.vibration,"effects","vibration"]].map(([n,on,i,a])=>lockedButton(b(ico(i)+'<span class="effect-name">'+n+'<small>'+(capabilityLock(a)?"LOCK: "+capabilityLock(a):on==null?"UNKNOWN":on?"ENABLED":"DISABLED")+'</small></span><i class="switch '+(on?"on":"")+'"></i>',a,"effect-switch"),capabilityLock(a))).join("")+lockedButton(b(ico("rotate")+'<span class="effect-name">Cyclotron<small>'+(capabilityLock("direction")?"LOCK: "+capabilityLock("direction"):s.direction==null?"UNKNOWN":s.direction?"CLOCKWISE":"COUNTERCLOCKWISE")+'</small></span>',"direction","effect-switch"),capabilityLock("direction"))+b(ico("wind")+'<span class="effect-name">Manual vent<small>HOLD CONFIRMATION REQUIRED</small></span>',"vent","effect-switch accent")+row(b("STREAMS","go:streams","mini-button"),b("MOVIE ERA","go:themes","mini-button"));break;
 case "quicklibrary":
 case "library":h='<div class="screen-tag"><span>TRACK DATABASE</span><strong>'+ (s.last-s.first+1)+' TRACKS</strong></div>'+(page==="quicklibrary"?b("RETURN TO FIELD CONTROL","go:quick","mini-button"):"")+b("Manage names on phone / computer","trackmanager","mini-button")+'<div class="library-filters">'+b("ALL","libraryfilter:all")+b("★ FAVORITES","libraryfilter:favorites")+'</div>'+fieldSettings.playlists.map((p,i)=>b(escapeHTML(p.name),"libraryfilter:"+i,"mini-button")).join("")+selectTracks(s.first,s.last,id=>trackTitle(trackStore.local,trackStore.synced,id,s.first),"",libraryFilter==="favorites"?fieldSettings.favorites:libraryFilter==="all"?null:fieldSettings.playlists[Number(libraryFilter)]?.ids||[]).map(id=>b('<small>'+String(id-s.first+1).padStart(2,"0")+'</small><span>'+displayTrack(id,s.first)+'</span><small>'+id+'</small>'+(s.track===id?ico("check"):""),"track:"+id,"listrow "+(s.track===id?"accent":""))).join("");break;
 case "streams":h='<div class="screen-tag"><span>EMISSION MODE</span><strong>'+(s.stream||"Unknown").toUpperCase()+'</strong></div>'+streams.map(k=>lockedButton(b(energyArt(k)+'<span>'+k+'<small>'+(capabilityLock("stream",k)?"LOCK: "+capabilityLock("stream",k):k===s.stream?"SELECTED":(liveMode?liveStreamAllowed(s):canChangeStream(s))?"AVAILABLE":"PACK / MODE GUARD")+'</small></span>'+(s.stream===k?ico("check"):""),"stream:"+k,"streamcard "+(s.stream===k?"accent":"")),capabilityLock("stream",k))).join("");break;
 case "themes":h='<div class="screen-tag"><span>ERA PROFILE</span><strong>'+s.theme+'</strong></div>'+themes.map((k,i)=>lockedButton(b('<strong style="--era:'+["#efb76a","#e4c89a","#88cbbd","#91cbff"][i]+'">'+k+'</strong><span>'+["Original","Ghostbusters II","Afterlife","Frozen Empire"][i]+'<small>'+(capabilityLock("theme",k)?"LOCK: "+capabilityLock("theme",k):k===s.theme?"ACTIVE PROFILE":"SELECT ERA")+'</small></span>'+(s.theme===k?ico("check"):""),"theme:"+k,"era-card "+(s.theme===k?"accent":"")),capabilityLock("theme",k))).join("");break;
 case "diagnostics":h='<div class="screen-tag"><span>SYSTEM DIAGNOSTICS</span><strong>'+ (["Critical","Warning"].includes(s.cyclotron)?"ATTENTION":"LIVE")+'</strong></div><div class="instrument"><svg class="diag-graphic" viewBox="0 0 370 135"><path d="M116 11H247L265 37V117H105V35Z" fill="#101e23" stroke="#5a8490" stroke-width="2"/><rect x="119" y="23" width="23" height="76" rx="3" fill="'+(s.pack?"#23789b":"#26383e")+'" stroke="#5c8c9b"/><circle cx="203" cy="80" r="39" fill="#0a1418" stroke="#64808b" stroke-width="2"/>'+[[203,55],[228,80],[203,105],[178,80]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="6" fill="'+(s.pack?"#ef5a50":"#422a2d")+'"/>').join("")+'<rect x="286" y="28" width="16" height="80" rx="4" fill="'+(s.wand?"#7caa8c":"#713c37")+'"/><path d="M263 110Q290 130 294 108" stroke="'+(s.cable?"#80bf9b":"#ff6b59")+'" stroke-width="3" fill="none"/><path d="M143 48H60L36 25M203 41L224 16H320M105 103H49" stroke="#65939e" fill="none"/><path class="scanline" d="M107 20H262" stroke="#73d8ee"/><text x="7" y="22" font-size="10" fill="#a9d3df">CELL</text><text x="320" y="13" font-size="10" fill="#a9d3df">CYC</text><text x="8" y="108" font-size="10" fill="#a9d3df">PACK</text></svg></div><div class="diag-grid">'+[["PACK",s.pack?"Powered":"Idle",false],["WAND",s.wand?"Connected":"Lost",!s.wand],["RIBBON",s.cable?"Connected":"Disconnected",!s.cable],["LID",s.lid?"Attached":"Removed",!s.lid],["WAND POWER",s.wandPower?"Powered":"Idle",false],["BARREL",s.barrel?"Extended":"Retracted",false],["CYCLOTRON",s.cyclotron,["Critical","Warning"].includes(s.cyclotron)],["VENT STATE",s.temperature,s.temperature!=="Normal"],["FIRING",s.firing?"Firing":"Idle",s.firing]].map(([k,v,bad])=>'<div class="statusbox"><small>'+k+'</small><strong class="'+(bad?"bad":"")+'">'+v+'</strong></div>').join("")+'</div>';break;
 case "workshop":h='<div class="label">LOCAL PREVIEW · NO CONFIG WRITE</div><div class="workpreview"><div class="colorwheel"></div><svg viewBox="0 0 140 100" width="140"><circle cx="70" cy="50" r="40" fill="#11191a" stroke="#485154"/>'+[[70,25],[95,50],[70,75],[45,50]].map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="10" fill="hsl('+lighting.ledCycLidHue/254*360+',90%,'+lighting.ledCycLidLum/2+'%)"/>').join("")+'</svg></div>'+[["Cyclotron hue","ledCycLidHue",254],["Cyclotron brightness","ledCycLidLum",100],["Power cell hue","ledPowercellHue",254],["Power cell brightness","ledPowercellLum",100]].map(([n,k,max])=>'<label class="label">'+n+'<input data-light="'+k+'" type="range" min="0" max="'+max+'" value="'+lighting[k]+'"></label>').join("")+b("Reset preview","lightreset","mini-button");break;
 case "settings":h=(liveMode?'<div class="settingrow">System mode · '+s.mode+'</div>'+(packSettingsUrl?'<a target="_blank" rel="noopener noreferrer" href="'+packSettingsUrl+'">Choose system mode in pack settings ↗</a>':''):'')+b("Field layout / pack profiles","fieldsetup","mini-button")+b("Audio presets","go:fieldaudio","mini-button")+'<div class="settingrow"><span>Main screen</span><select id="mainModePick"><option value="field" '+(preferences.mainMode!=="quick"?"selected":"")+'>Field Lock</option><option value="quick" '+(preferences.mainMode==="quick"?"selected":"")+'>Industrial Quick Control</option></select></div>'+b("Open Industrial Control","go:quick","mini-button")+'<div class="settingrow"><span>Field face</span><select id="facePick">'+faces.map(([id,n])=>'<option value="'+id+'" '+(id===faceId?"selected":"")+'>'+n+'</option>').join("")+'</select></div><div class="settingrow"><span>Favorite dock</span><select id="dockPick">'+["mixer","pack","effects","diagnostics","music"].map(n=>'<option '+(n===preferences.dock?"selected":"")+'>'+n+'</option>').join("")+'</select></div><label class="settingrow">Follow movie era<input id="eraPick" type="checkbox" '+(preferences.followEra?"checked":"")+'></label><label class="settingrow">Reduced motion<input id="motionPick" type="checkbox" '+(preferences.reduceMotion?"checked":"")+'></label>'+colorSettings()+b("Lighting workshop","go:workshop","mini-button")+b(ico("lock")+"Lock now","lock","mini-button");break;
 case "unusedsettings":h='<div class="label">PROTONLINK / LOCAL SIMULATOR</div>'+[["Connection","Attenuator / Gen 1"],["Field Lock","2s hold"],["Auto-lock","30 seconds"],["Watch face","Instrument 01"],["Workshop","Planned"],["Voice","Planned"]].map(([k,v])=>'<div class="statusrow"><span>'+k+'</span><strong>'+v+'</strong></div>').join("")+b(ico("lock")+"Lock now","lock","mini-button");break;
 }
 if(page==="effects"){
  if(availableStreams().length) h+=b("STREAM MODE","go:streams","mini-button");
  if(editableEra) h+=b("MOVIE ERA","go:themes","mini-button");
  h+=b("PACK INFO","go:pack","mini-button");
 }
 const previousPage=$("body").dataset.page,scroll=$("body").scrollTop;if(liveMode&&liveControl&&page==="effects")h+=["smoke","vibration","direction","mute","loop","shuffle"].filter(k=>supportsControl(k)).map(k=>row(b(k+(k==="direction"?" CW":k==="loop"?" ONE":" ON"),k+":on"),b(k+(k==="direction"?" CCW":k==="loop"?" ALL":" OFF"),k+":off"))).join("");$("body").innerHTML=h;
 if(!q&&!f){
  for(const button of $("body").querySelectorAll("button[data-act]")){
   const action=button.dataset.act;
   if(action.startsWith("go:")||action==="lock")continue;
   const [type,value]=action.split(":");
   if(!["mute","loop","shuffle","smoke","vibration","direction","stream","theme","power","vent","play","stop","pause","prev","next","track","vol"].includes(type))continue;
   button.disabled=pending||!linked(s,cfg)||(liveMode&&!liveControl)||!supportsControl(type,value)||
     (type==="stream"&&!(liveMode?liveStreamAllowed(s):canChangeStream(s)))||
     (type==="theme"&&(s.pack||s.wandPower||s.ramping!==false))||(type==="pause"&&!s.playing);
  }
 }
 $("body").dataset.page=page;if(page==="field"||page==="monitor")refreshFace();if(page==="settings")paintColor();if(previousPage!==page){$("body").classList.remove("screen-enter");void $("body").offsetWidth;$("body").classList.add("screen-enter")}else if($("body").classList.contains("listpage"))$("body").scrollTop=scroll;$("foot").innerHTML=q?'<div class="quick-footer">'+(page==="monitor"?"PKE MONITOR · TAP LIGHTS TO RETURN":"FIELD CONTROL · HOLD LIGHTS TO LOCK")+'</div>':f?'<div class="field-foot">'+ico("lock")+'HOLD TO UNLOCK<div class="unlock-meter"><i id="holdRing"></i></div></div>':page==="home"?nav("PKE MONITOR","diag","monitor")+nav("CONTROL","home","quick"):compact?nav("CONTROL","home","quick")+nav("AUDIO","mixer","mixer")+nav("PACK INFO","diag","pack"):nav("HOME","home","home")+nav("MUSIC","music","music")+(preferences.mainMode==="quick"?nav("FIELD","home","quick"):nav(preferences.dock.toUpperCase(),preferences.dock==="mixer"?"mixer":preferences.dock==="pack"?"power":"effects",preferences.dock));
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
$("watch").addEventListener("click",e=>{if(liveMode&&!liveControl)return;const a=e.target.closest("button")?.dataset.act;if(!a||s.locked)return;activity();let [type,v,d]=a.split(":");if(type==="go"){cancelQuickHold();page=approvedMode&&approvedAssets?({home:"native-more",pack:"native-pack",mixer:"native-audio",music:"native-music",streams:"native-stream",quick:"native-music",effects:"native-more",diagnostics:"native-diagnostics"}[v]||v):v;if(v==="quick"&&preferences.mainMode!=="quick"){preferences.mainMode="quick";savePrefs()}activity();render();return}if(type==="lock"){lock();return}if(type==="trackmanager"){openTrackManager();return}if(type==="fieldsetup"){document.querySelector('[data-mobile="console"]')?.click();document.querySelector('[data-tab="field"]').click();refreshField();return}if(type==="libraryfilter"){libraryFilter=v;render();return}if(type==="audiopreset"){applyAudio(presets[v]);return}if(type==="reduceaudio"){if(!linked(s,cfg)||s.locked||pending||volumeFlushing||Object.keys(volumeQueue).length)return;if(reducedAudio){const values=reducedAudio;reducedAudio=null;applyAudio(values)}else{reducedAudio=volumeSnapshot(cached);applyAudio(reduceAudio(reducedAudio))}render();return}if(type==="colorreset"){preferences.marqueeColor={...DEFAULT_COLOR};savePrefs();paintColor();return}if(type==="lightreset"){lighting=configPreview();render();return}let intent={type,value:v};if(type==="track"){intent.value=Number(v);if(page==="quicklibrary"||(page==="library"&&(approvedMode&&approvedAssets||compactPack()))){const libraryPage=page;if(!s.online||!cfg.gateway||!cfg.gatewayPower||pending)return;sendIntent(intent).then(ok=>{if(ok&&!s.locked&&page===libraryPage){page=approvedMode&&approvedAssets?"native-music":libraryPage==="quicklibrary"?"quick":"home";activity();render()}});return}}if(type==="vol"){setVolume(v,(volumeQueue[v]?.target??cached[v])+Number(d));return}if(type==="power"&&!cached.pack&&readiness(cached,linked(s,cfg),fresh(lastTelemetry)).some(x=>!x[1])){page="readiness";render();return}if(liveMode&&["mute","loop","shuffle","smoke","vibration","direction","cable"].includes(type)){if(!["on","off"].includes(v)){if(compactPack()&&type==="mute"&&typeof cached.muted==="boolean"){askConfirm({type,value:!cached.muted});return}page="effects";render();return}intent.value=v==="on";askConfirm(intent);return}if(["power","smoke","vent"].includes(type)){intent.value=type==="power"?!cached.pack:!cached.smoke;askConfirm(intent);return}sendIntent(intent)});
$("watch").addEventListener("pointerdown",e=>{if(!s.locked){if(isQuick(page))return;if(!e.target.closest("button,input,select,[data-fader],#colorWheel")&&!confirmation)start={x:e.clientX,y:e.clientY,nav:true};return}if(!e.isPrimary||e.button!==0||hold||!linked(s,cfg))return;if(approvedMode&&approvedAssets&&!e.target.closest("#approvedUnlock"))return;start={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);note("Keep holding…");const ring=$("holdRing");if(ring){ring.style.transition="width 2s linear";ring.getBoundingClientRect();ring.style.width="100%"}hold=setTimeout(()=>{hold=null;start=null;if(!linked(s,cfg)){lock();return}s=dispatch(s,{type:"unlock"});cached={...s};page=approvedMode&&approvedAssets?"native-music":unlockPage(preferences.mainMode);activity();note("Controls unlocked");local("Field Lock released · no equipment command");render()},2000)});
$("watch").addEventListener("pointermove",e=>{if(e.isPrimary&&hold&&start&&Math.hypot(e.clientX-start.x,e.clientY-start.y)>15){clearTimeout(hold);hold=null;note("Hold cancelled");watchRender()}});
$("watch").addEventListener("pointerup",e=>{if(!e.isPrimary)return;if(!s.locked&&start?.nav){const dx=e.clientX-start.x,dy=e.clientY-start.y;start=null;if(Math.abs(dx)>45&&Math.abs(dy)<50){const order=approvedMode&&approvedAssets?approvedOrder:compactPack()?["home","mixer","pack"]:["pack","music","mixer","effects","diagnostics"];page=order[(Math.max(0,order.indexOf(page))+(dx<0?1:order.length-1))%order.length];activity();render()}return}if(hold){clearTimeout(hold);hold=null;note("Hold for 2 seconds");watchRender()}start=null});
$("watch").addEventListener("pointercancel",e=>{if(e.isPrimary&&s.locked)lock()});
$("scenario").addEventListener("change",e=>{const before=s;capture({type:"scenario",value:e.target.value});s=dispatch(s,{type:"scenario",value:e.target.value});physicalTraffic(before);if(s.locked)lock();else render();note("Simulated "+e.target.value);log("SCENARIO",e.target.value)});
document.addEventListener("visibilitychange",()=>{if(document.hidden)lock()});
$("physical").addEventListener("click",e=>{const k=e.target.closest("button")?.dataset.physical;if(!k)return;const v=!(k==="power"?s.pack:k==="music"?s.playing:k==="mode"?s.mode==="Upgraded":s[k]);const before=s;capture({type:"physical",control:k,value:v});s=dispatch(s,{type:"physical",control:k,value:v});log("PACK",k+" "+(s===before?"rejected":v?"on":"off"));physicalTraffic(before);render()});
$("level").addEventListener("change",e=>{const before=s;capture({type:"physical",control:"level",value:Number(e.target.value)});s=dispatch(s,{type:"physical",control:"level",value:Number(e.target.value)});physicalTraffic(before);log("WAND","level "+s.level);render()});
$("reset").addEventListener("click",()=>{cancelVolumes("Bench reset");epoch++;pending=false;s=initial();cached={...s};logs=[];$("log").replaceChildren();$("scenario").value="standby";lock();startPreferred();render();activity();traffic=[];record(connect(s));log("BENCH","reset")});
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
 const generation=liveGeneration, lockEpoch=epoch;pending=true;activity();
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
async function sendIntent(intent){if(liveMode)return sendRealIntent(intent);const guard=commandGuard(s,cfg,intent,lastTelemetry);if(guard){commandState="BLOCKED · "+guard;local(commandState);updateHealth();return false}const started=performance.now();if(pending||s.locked){local("Command blocked: "+(pending?"busy":"Field Lock"));return false}activity();capture(intent);const generation=epoch,options={...cfg},before=s;pending=true;commandState="SENT / PROCESSING";updateHealth();const result=simulate({...s,locked:s.locked},intent,options);cfg.fault="none";$("fault").value="none";const tx=result.events.filter(e=>e.direction==="Watch → Attenuator"&&e.summary.startsWith("PUT"));if(options.latency&&tx.length)record(tx.map(e=>({...e,simulatedLatency:options.latency})));if(options.latency)await new Promise(resolve=>setTimeout(resolve,options.latency));if(generation!==epoch)return false;const current=s;let changed={...current};for(const k of Object.keys(result.state))if(result.state[k]!==before[k]&&k!=="locked"&&k!=="online")changed[k]=result.state[k];s=changed;pending=false;commandState=classify(result);addHealth({kind:"command",ms:Math.round(performance.now()-started),result:commandState});record(result.events.filter(e=>!(options.latency&&tx.includes(e))).map(e=>({...e,simulatedLatency:options.latency})));if(result.delivered&&cfg.gateway&&cfg.gatewayPower&&s.online)cached={...s};note(result.delivered?"Command processed · inspect live output":"Delivery uncertain · reconcile state");render();return result.delivered&&!result.events.some(e=>e.kind==="FAULT"||/^4\d\d /.test(e.summary))}
$("watch").addEventListener("change",e=>{const el=e.target;if(el.id==="mainModePick")preferences.mainMode=el.value==="quick"?"quick":"field";else if(el.id==="facePick")faceId=resolveFace(el.value);else if(["colorHue","colorSat","colorVal"].includes(el.id)){savePrefs();activity();return}else if(el.id==="dockPick")preferences.dock=el.value;else if(el.id==="eraPick")preferences.followEra=el.checked;else if(el.id==="motionPick")preferences.reduceMotion=el.checked;else if(el.dataset.light)lighting[el.dataset.light]=Number(el.value);savePrefs();activity();render()});
$("watch").addEventListener("input",e=>{if(e.target.dataset.light)lighting[e.target.dataset.light]=Number(e.target.value)});
$("focusWatch").onclick=()=>{const on=document.querySelector(".workspace").classList.toggle("focus-watch");$("focusWatch").textContent=on?"Restore bench":"Focus watch";fitWatch()};
$("ambient").onclick=()=>{ambient=!ambient;render()};
$("layoutToggle").onclick=()=>{if(!approvedAssets)return;lock();approvedMode=!approvedMode;updateLayoutLabel();render()};
function updateLayoutLabel(){$("layoutToggle").textContent=approvedMode?"Legacy bench":"Approved UI";$("layoutToggle").disabled=!approvedAssets;$("layoutStatus").textContent=approvedAssets?(approvedMode?"APPROVED ARTWORK · browser simulation":"LEGACY BENCH · protocol testing"):"Approved artwork not built · legacy bench"}
$("nextFace").onclick=()=>{faceId=faces[(faces.findIndex(x=>x[0]===faceId)+1)%faces.length][0];savePrefs();render()};
for(const id of ["latency","loss"])$(id).oninput=()=>{cfg[id]=Number($(id).value);$(id+"Value").textContent=cfg[id]+(id==="latency"?" ms":"%")};
$("fault").onchange=()=>cfg.fault=$("fault").value;
$("profile").onchange=()=>{cfg.profile=$("profile").value;render()};
$("gatewayToggle").onclick=()=>{cfg.gateway=!cfg.gateway;if(!cfg.gateway){record([{kind:"FAULT",direction:"Attenuator",summary:"Serial synchronization lost; HTTP remains reachable",body:null}]);lock();if(cfg.gatewayPower&&s.online)record(sync(s,false))}else{record([{kind:"SERIAL",direction:"Attenuator ↔ Pack",summary:"A_SYNC_START / A_SYNC_END · illustrative handshake",body:null}]);resync()}render()};
$("gatewayPower").onclick=()=>{cfg.gatewayPower=!cfg.gatewayPower;if(!cfg.gatewayPower){lock();record([{kind:"FAULT",direction:"Watch ↛ Attenuator",summary:"Gateway powered off · HTTP unavailable",body:null}])}else if(s.online){record(cfg.gateway?connect(s):sync(s,false));resync()}render()};
$("lightingProfile").onchange=()=>{ledProfile=$("lightingProfile").value;saveVisual();render()};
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
 activity();volumeQueue=queueVolume(volumeQueue,k,value,Date.now());volumeMessage="Target "+volumeQueue[k].target+"% · pending";volumeError=false;paintVolumes();scheduleVolumes()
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

$("watch").addEventListener("input",e=>{const k={colorHue:"h",colorSat:"s",colorVal:"v"}[e.target.id];if(k){preferences.marqueeColor=normalizeColor({...preferences.marqueeColor,[k]:Number(e.target.value)});paintColor();savePrefs();activity()}});
function pickWheel(e){const w=$("colorWheel");if(!w)return;const r=w.getBoundingClientRect();preferences.marqueeColor=normalizeColor({...preferences.marqueeColor,...wheelPick((e.clientX-r.left)/r.width*w.width,(e.clientY-r.top)/r.height*w.height,w.width)});paintColor();savePrefs();activity()}
$("watch").addEventListener("pointerdown",e=>{if(e.target.id==="colorWheel"&&!s.locked){e.preventDefault();e.stopPropagation();start=null;e.target.setPointerCapture(e.pointerId);pickWheel(e)}},true);
$("watch").addEventListener("pointermove",e=>{if(e.target.id==="colorWheel"&&e.target.hasPointerCapture(e.pointerId)){e.preventDefault();e.stopPropagation();pickWheel(e)}},true);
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
function updateHealth(){const ok=linked(s,cfg);if(ok!==wasLinked){addHealth({kind:ok?"reconnect":"disconnect"});wasLinked=ok}const live=ok&&fresh(lastTelemetry);$("freshness").textContent=ok?(live?"LIVE":"STALE")+" · "+Math.max(0,Math.round((Date.now()-lastTelemetry)/1000))+"s since telemetry":"OFFLINE · cached values";$("lastCommand").textContent=commandState;$("qualityHistory").textContent=JSON.stringify(quality(health),null,2);$("watch").dataset.fresh=live?"live":ok?"stale":"offline"}
function downloadBackup(data,name){const u=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
$("backupAll").onclick=()=>downloadBackup({...backup(faceId,preferences,trackStore,lighting),field:fieldSettings,visual:visualSettings,hardware:hardwareSettings},"protonlink-backup.json");
$("restoreAll").onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>1000000)throw Error("Backup too large");const raw=await f.text(),x=parseBackup(raw);const restoredField=normalizeField(JSON.parse(raw).field),restoredVisual=normalizeVisual(JSON.parse(raw).visual),restoredHardware=normalizeHardware(JSON.parse(raw).hardware);faceId=resolveFace(x.faceId);preferences={...preferences,...x.preferences};preferences.marqueeColor=normalizeColor(preferences.marqueeColor);trackStore=x.trackStore;fieldSettings=restoredField;saveField();visualSettings=restoredVisual;hardwareSettings=restoredHardware;ledProfile=hardwareSettings.profile;saveVisual();refreshVisual();lighting={...configPreview(),...x.lighting};savePrefs();saveTrackStore();refreshTrackManager();render();$("backupStatus").textContent="Restored local configuration; no equipment commands sent"}catch(err){$("backupStatus").textContent=err.message}finally{e.target.value=""}};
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
$("watch").addEventListener("pointerdown",e=>{if(!s.locked&&fieldSettings.gestures&&["quick","monitor","music","diagnostics"].includes(page)&&!e.target.closest("button,input,select,[data-fader],#colorWheel")&&!confirmation&&!quickHold&&!volumeDrag)gestureStart={x:e.clientX,y:e.clientY,page,id:e.pointerId}},true);
$("watch").addEventListener("pointerup",e=>{const g=gestureStart;gestureStart=null;if(!g||g.id!==e.pointerId||s.locked||g.page!==page)return;const dest=gesturePage(page,e.clientX-g.x,e.clientY-g.y);if(dest!==page){e.stopImmediatePropagation();start=null;page=dest;activity();render()}},true);
$("watch").addEventListener("pointercancel",()=>{gestureStart=null},true);
function saveVisual(){hardwareSettings.profile=ledProfile;try{localStorage.setItem("protonlink.immersion",JSON.stringify({visual:visualSettings,hardware:hardwareSettings}))}catch{}}
function ambientEffective(){return (ambient||visualSettings.ambient&&s.locked&&Date.now()-lastInput>=30000)&&equipmentState(s)==="idle"}
function ambientArt(){return '<div class="ambient-display"><strong>'+sceneTime()+'</strong><span>● STANDBY / FIELD LOCK</span></div>'}
function applyVisual(){const el=$("watch");el.dataset.finish=visualSettings.finish;el.dataset.equipment=equipmentState(s);el.style.setProperty("--adaptive",visualSettings.adaptive?illumination(s):"#9baeb5");el.style.setProperty("--display-dim",String(1-visualSettings.brightness/100));el.dataset.adaptive=String(visualSettings.adaptive);el.dataset.quietMotion=String(visualSettings.intensity===0)}
function observedState(){return {...cached,online:linked(s,cfg)&&fresh(lastTelemetry)}}
function observeField(){const now=Date.now(),next=observedState();if(lastObserved){stats=accumulate(stats,lastObserved,next,now-observedAt);const events=eventChanges(lastObserved,next);if(events.length&&visualSettings.overlays&&!booting){const el=$("equipmentEvent");el.textContent=events[events.length-1];el.hidden=false;clearTimeout(overlayTimer);overlayTimer=setTimeout(()=>{el.hidden=true},2200)}}lastObserved=next;observedAt=now}
function paintStats(){$("fieldStats").textContent=["Observed pack on: "+duration(stats.packMs),"Observed firing: "+duration(stats.firingMs),"Vent cycles: "+stats.vents,"Observed link time: "+duration(stats.observedMs),"Unknown / offline: "+duration(stats.unknownMs),...stats.levels.map((v,i)=>"Level "+(i+1)+": "+duration(v))].join("\n")}
function refreshVisual(){for(const [id,key] of [["finishPick","finish"],["firingFacePick","firingFace"],["ventFacePick","ventFace"],["alarmFacePick","alarmFace"],["intensityPick","intensity"],["brightnessPick","brightness"]])$(id).value=visualSettings[key];for(const [id,key] of [["adaptivePick","adaptive"],["bootPick","boot"],["dynamicPick","dynamic"],["ambientPick","ambient"],["overlayPick","overlays"],["detailPick","details"]])$(id).checked=visualSettings[key];for(const [id,key] of [["innerPick","inner"],["filterPick","filter"],["cavityPick","cavity"],["fanPick","fan"]])$(id).checked=hardwareSettings[key];$("lightingProfile").value=ledProfile;paintStats()}
for(const id of ["firingFacePick","ventFacePick","alarmFacePick"])$(id).replaceChildren(...faces.map(([key,label])=>Object.assign(document.createElement("option"),{value:key,textContent:label})));
for(const [id,key] of [["finishPick","finish"],["firingFacePick","firingFace"],["ventFacePick","ventFace"],["alarmFacePick","alarmFace"],["intensityPick","intensity"],["brightnessPick","brightness"],["adaptivePick","adaptive"],["bootPick","boot"],["dynamicPick","dynamic"],["ambientPick","ambient"],["overlayPick","overlays"],["detailPick","details"]])$(id).onchange=()=>{const el=$(id);visualSettings=normalizeVisual({...visualSettings,[key]:el.type==="checkbox"?el.checked:el.type==="range"?Number(el.value):el.value});saveVisual();render()};
for(const [id,key] of [["innerPick","inner"],["filterPick","filter"],["cavityPick","cavity"],["fanPick","fan"]])$(id).onchange=()=>{hardwareSettings[key]=$(id).checked;saveVisual();render()};
document.querySelector('[data-tab="immersion"]').addEventListener("click",refreshVisual);
$("resetStats").onclick=()=>{stats=emptyStats();lastObserved=observedState();observedAt=Date.now();paintStats()};
$("exportStats").onclick=()=>downloadBackup({version:1,simulated:true,...stats},"protonlink-session.json");
function finishBoot(){clearTimeout(bootTimer);booting=false;$("bootLayer").hidden=true}
function showBoot(){finishBoot();if(preferences.reduceMotion||matchMedia("(prefers-reduced-motion: reduce)").matches)return;booting=true;const el=$("bootLayer");el.innerHTML='<div class="boot-brand">PROTON<em>LINK</em></div><div class="boot-hazard"></div><div class="boot-readout">PL–01 / LOCAL INITIALIZATION<br>DISPLAY CORE · READY<br>CONTROL GUARDS · READY<br>ATTENUATOR · '+(linked(s,cfg)?"SYNCED":"NO LINK")+'</div><div class="boot-progress"><i></i></div><button id="skipBoot">SKIP</button>';el.hidden=false;$("skipBoot").onclick=finishBoot;bootTimer=setTimeout(finishBoot,1300)}
$("replayBoot").onclick=showBoot;
$("watch").addEventListener("pointerdown",()=>{lastInput=Date.now();if(ambientEffective())render()},true);
setInterval(()=>{observeField();paintStats();if(s.locked&&!hold&&!quickHold&&!volumeDrag){const current=!!$("watch").querySelector(".ambient-display");if(current!==ambientEffective())render()}},1000);
function paintLiveControls(){for(const el of document.querySelectorAll("#physical button,#level,#scenario,#reset,#gatewayPower,#gatewayToggle,#gatewayMusic,#profile,#fault,#latency,#loss,#runScenarios,#replayBoot,#mainModePick"))el.disabled=true;$("connectionMode").textContent=liveControl?"LIVE · CONTROL":"LIVE · READ ONLY";$("benchMode").textContent=$("connectionMode").textContent;$("trafficLegend").textContent="REAL HTTP POLLING · actual equipment traffic";$("watch").dataset.live="true";$("watch").dataset.readonly=String(!liveControl)}
function setLiveButtons(active){$("connectReal").disabled=active;$("disconnectReal").disabled=!active;$("liveReadNow").disabled=!active;$("liveReadConfig").disabled=!active}
function realMessage(message){$("liveMessage").textContent=message}
function applySample(raw, source) {
 liveRaw=raw; $("liveRaw").textContent=JSON.stringify(raw,null,2);
 const next=decodeStatus(raw), recovered=!s.online;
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
  if(config.packConn==="Disconnected")realMessage("Attenuator online · pack disconnected");
  if(config.packConn==="Version Mismatch")realMessage("Attenuator online · pack firmware version mismatch");
 } catch { /* Preserve the telemetry error when the device is unreachable. */ }
}
async function pollReal(){if(!liveMode||liveBusy)return false;const generation=liveGeneration;liveBusy=true;record([{kind:"HTTP",direction:"Bridge → Attenuator",summary:"GET /status",body:null}]);try{const raw=await liveTransport.get("status");if(!liveMode||generation!==liveGeneration)return;return applySample(raw,"HTTP")}catch(e){if(liveMode&&generation===liveGeneration){if(s.online){preferenceEpoch++;liveDiscoveryBusy=false;livePrefs={};cancelConfirmation()}s={...s,online:false,locked:true};liveCommanded={};cancelVolumes("Link lost");cached={...cached,online:false};record([{kind:"FAULT",direction:"Bridge",summary:"Live status unavailable",body:{error:e.message}}]);realMessage("No valid live telemetry: "+e.message);render();await describeUnsyncedPack(generation)}}finally{if(generation===liveGeneration)liveBusy=false}}
async function readRealConfig(){if(!liveMode||!s.online||liveDiscoveryBusy)return;liveDiscoveryBusy=true;const generation=liveGeneration, revision=preferenceEpoch;try{const config=await liveTransport.get("config/device");if(!liveMode||(generation!==liveGeneration||revision!==preferenceEpoch))return;liveConfig=config;record([{kind:"HTTP",direction:"Attenuator → Bridge",summary:"200 OK · /config/device",body:config}]);if(validRange(cached.first,cached.last)){const {names,warnings}=deviceTracks(config,cached.first,cached.last);trackStore.synced=names;refreshTrackManager();liveConfig.trackWarnings=warnings}let api=null;try{api=await liveTransport.get("openapi.json")}catch{}if(!liveMode||(generation!==liveGeneration||revision!==preferenceEpoch))return;const prefs=await discover(liveTransport,()=>liveMode&&(generation===liveGeneration&&revision===preferenceEpoch));if(!liveMode||(generation!==liveGeneration||revision!==preferenceEpoch))return;livePrefs={...prefs,routes:api?.paths};$("liveCapabilities").textContent=JSON.stringify({...capabilitySummary(config,api),trackWarnings:config.trackWarnings,preferences:prefs,configured:configured(prefs)},null,2);realMessage("Discovery complete; unavailable preferences remain unknown");render()}catch(e){if(liveMode&&(generation===liveGeneration&&revision===preferenceEpoch))realMessage("Configuration unavailable: "+e.message)}finally{if((generation===liveGeneration&&revision===preferenceEpoch))liveDiscoveryBusy=false}}
$("connectReal").onclick=async()=>{let socketUrl;if(liveMode||replaying)return;if(!isLocal(location.hostname)){realMessage("Use the locally hosted bridge, not GitHub Pages");return}try{const response=await fetch("/bridge/info",{cache:"no-store",signal:AbortSignal.timeout(3000)});const info=await response.json();if(!response.ok||!["read-only","control"].includes(info.mode))throw Error("Bridge not found");socketUrl=info.websocket;packSettingsUrl=null;
 if(socketUrl){const ws=new URL(socketUrl);if(ws.protocol==="ws:"&&/^\d+\.\d+\.\d+\.\d+$/.test(ws.hostname))packSettingsUrl="http://"+ws.host+"/settings/pack";}liveControl=info.mode==="control"}catch(e){realMessage("Start the local bridge first: "+e.message);return}if(liveMode)return;epoch++;pending=false;cancelVolumes("Live mode");cancelConfirmation();cancelQuickHold();liveSaved={s:{...s},cached:{...cached},cfg:{...cfg},tracks:{...trackStore,synced:{...trackStore.synced}}};missingLiveRoutes.clear();liveMode=true;liveGeneration++;liveBusy=false;cfg={...defaults(),gateway:true,gatewayPower:true};s={...initial(),online:false,locked:true};cached={...s};trackStore={local:{},synced:{},auto:false};lastTelemetry=0;lastObserved=null;stats=emptyStats();traffic=[];page="field";setLiveButtons(true);lock();const generation=liveGeneration;
 if(socketUrl) stopTelemetry=subscribeTelemetry(socketUrl,raw=>liveMode&&generation===liveGeneration&&!liveBusy&&!pending&&applySample(raw,"WS"));
 liveTimer=setInterval(()=>{if(!pending)void pollReal()},2000);
 await pollReal();
};
$("disconnectReal").onclick=()=>{if(!liveMode)return;clearInterval(liveTimer);stopTelemetry?.();stopTelemetry=null;liveGeneration++;liveMode=false;liveControl=false;liveCommanded={};pending=false;cancelVolumes("Disconnected");livePrefs={};liveDiscoveryBusy=false;liveBusy=false;liveRaw=null;liveConfig=null;s=liveSaved.s;cached=liveSaved.cached;cfg=liveSaved.cfg;trackStore=liveSaved.tracks;liveSaved=null;lastTelemetry=Date.now();lastObserved=null;stats=emptyStats();traffic=[];for(const el of document.querySelectorAll("#physical button,#level,#scenario,#reset,#gatewayPower,#gatewayToggle,#gatewayMusic,#profile,#fault,#latency,#loss,#runScenarios,#replayBoot,#mainModePick"))el.disabled=false;$("watch").dataset.live="false";delete $("watch").dataset.readonly;$("connectionMode").textContent="SIMULATION";$("benchMode").textContent="OFFLINE SIMULATION";$("trafficLegend").textContent="SIMULATED WIRE TRAFFIC";$("liveRaw").textContent="";$("liveCapabilities").textContent="";setLiveButtons(false);realMessage("Returned to simulation; equipment untouched");lock();refreshTrackManager();render()};
$("liveReadNow").onclick=pollReal;$("liveReadConfig").onclick=readRealConfig;
// Capture all watch input and simulated equipment controls during this read-only phase.
for(const event of ["click","pointerdown","pointerup","pointermove","keydown","change","input"])document.addEventListener(event,e=>{if(!liveMode)return;if((!liveControl&&e.target.closest("#watch"))||e.target.closest("#physical,#level,#scenario,#reset,#gatewayPower,#gatewayToggle,#gatewayMusic,[data-view=api],[data-view=field],[data-view=library]")){e.preventDefault();e.stopImmediatePropagation()}},true);
function startPreferred(){s=dispatch(s,{type:"lock"});cached={...s};page="field"}
function cancelQuickHold(){if(quickHold){clearTimeout(quickHold.timer);quickHold.el.classList.remove("holding");quickHold=null}}
function heldAllowed(a){if(a.startsWith("stream:")){const value=a.slice(7);return quickLink()&&!pending&&!liveBusy&&fresh(lastTelemetry)&&supportsControl("stream",value)&&value!==cached.stream&&(liveMode?liveStreamAllowed(cached):canChangeStream(cached));}return quickCommandAllowed(a)}
function heldIntent(a){return a.startsWith("stream:")?{type:"stream",value:a.slice(7),confirmed:true}:quickIntent(a)}
function quickLink(){return (!liveMode||liveControl)&&!s.locked&&s.online&&cfg.gateway&&cfg.gatewayPower&&!replaying}
function quickCommandAllowed(a){return quickLink()&&!pending&&fresh(lastTelemetry)&&(a!=="on"||!liveMode||readiness(cached,linked(s,cfg),fresh(lastTelemetry)).every(x=>x[1]))&&quickAllowed({...cached,online:true,locked:false},a)&&quickAllowed(s,a)}
$("watch").addEventListener("pointerdown",e=>{const el=e.target.closest("#quickDots,[data-quick]");if(!el||s.locked||(!isQuick(page)&&!(page==="pack"&&el.classList.contains("pack-vent"))&&!(approvedMode&&approvedAssets&&["native-pack","native-stream"].includes(page)))||el.disabled||confirmation||volumeDrag||quickHold)return;e.preventDefault();e.stopImmediatePropagation();start=null;const a=el.id==="quickDots"?"dots":el.dataset.quick;if(a!=="dots"&&!heldAllowed(a))return;const q={a,el,pointer:e.pointerId,x:e.clientX,y:e.clientY,done:false};quickHold=q;el.setPointerCapture(e.pointerId);el.classList.add("holding");q.timer=setTimeout(()=>{if(quickHold!==q)return;q.done=true;if(a==="dots"){lock();return}if(heldAllowed(a))sendIntent(heldIntent(a))},a==="dots"?QUICK_HOLD_MS:COMMAND_HOLD_MS)},true);
$("watch").addEventListener("pointermove",e=>{const q=quickHold;if(!q||q.pointer!==e.pointerId)return;e.stopImmediatePropagation();if(Math.hypot(e.clientX-q.x,e.clientY-q.y)>18){cancelQuickHold();render()}},true);
$("watch").addEventListener("pointerup",e=>{const q=quickHold;if(!q||q.pointer!==e.pointerId)return;e.preventDefault();e.stopImmediatePropagation();const tap=q.a==="dots"&&!q.done;cancelQuickHold();if(tap&&!s.locked){page=toggleQuick(page);activity()}render()},true);
for(const name of ["pointercancel","lostpointercapture"])$("watch").addEventListener(name,e=>{if(quickHold?.pointer===e.pointerId){cancelQuickHold();render()}},true);
$("watch").addEventListener("keydown",e=>{if(e.target.id==="quickDots"&&!s.locked&&(e.key==="Enter"||e.key===" ")){e.preventDefault();page=toggleQuick(page);activity();render()}},true);
startPreferred();render();activity();fitWatch();record(connect(s));if(trackStore.auto)syncTrackNames();refreshTrackManager();render();requestAnimationFrame(animateFaces);log("BENCH","initialized");refreshVisual();if(visualSettings.boot)showBoot();$("runTests").click();setInterval(()=>{if((s.locked&&!hold||isQuick(page))&&!quickHold&&!volumeDrag)render()},30000);

updateLayoutLabel();
import('./approved-assets.js').then(({approvedAssets:bundle})=>{
 if(bundle?.version!==1||bundle.width!==410||bundle.height!==502)throw Error("Invalid artwork bundle");
 approvedAssets=bundle;if(approvedMode)lock();updateLayoutLabel();render();
}).catch(()=>{approvedAssets=null;updateLayoutLabel()});
