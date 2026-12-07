// Shared functionality here consumes only the compiler's bounded, inert JSON.
// The Workshop page never imports a live client, persists input, or resolves URLs.
import {buttonAction} from './button-profile.js';
import {canChangeStream, COMMAND_HOLD_MS, packEraReady, packTransitionReady, initial, dispatch} from './model.js';

const WIDTH=410, HEIGHT=502;
const PNG_PREFIX='data:image/png;base64,';
const MAX_PAGES=8, MAX_LAYERS=96, MAX_IMAGE_CHARS=1_250_000;
export const MAX_LAYOUT_BYTES=11_000_000;
export const STOCK_PAGES=new Map([
  [-2,'Stock Pack'],[-3,'Stock Audio'],[-4,'Stock Music'],[-5,'Stock More'],[-6,'Stock Stream'],
  [-7,'Stock Sensors'],[-8,'Stock Power'],[-9,'Stock Settings'],[-10,'Protected Connection'],
  [-11,'Field Lock'],[-12,'Stock Library'],
]);
const RECOVERY=new Set([-5,-9,-10]);
const RIGS=new Set(['all','gpstar-i','gpstar-ii']);
const BINDINGS=new Set([
  '', 'pack_voltage','pack_temperature','wand_current','pack_status','pack_power_level','pack_hardware',
  'stream_window','lockout','equipment_link','watch_status','watch_battery','watch_charging',
  'usb_power','system_temperature','wifi_signal','uptime',
]);
const COLOR=/^#[0-9a-f]{6}$/i, ID=/^[A-Za-z0-9_-]{1,96}$/, SHA=/^[0-9a-f]{64}$/;
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const text=(s,n)=>typeof s==='string'&&s.length<=n&&!/[\u0000-\u0008\u000b-\u001f\u007f]/.test(s);
const legalId=(id)=>typeof id==='string'&&ID.test(id);
const known=(x,allowed)=>record(x)&&Object.keys(x).every(k=>allowed.includes(k));
const fail=message=>{throw Error(message);};
const validRect=r=>known(r,['x','y','w','h'])&&['x','y','w','h'].every(k=>Number.isInteger(r[k]))&&
  r.x>=0&&r.y>=0&&r.w>0&&r.h>0&&r.x+r.w<=WIDTH&&r.y+r.h<=HEIGHT;
function safeRect(r){
  return validRect(r)&&[[r.x,r.y],[r.x+r.w,r.y],[r.x,r.y+r.h],[r.x+r.w,r.y+r.h]]
    .every(([x,y])=>x>=8&&x<=402&&y>=8&&y<=494&&
      (x-Math.max(62,Math.min(348,x)))**2+(y-Math.max(62,Math.min(440,y)))**2<=54**2);
}
const intersects=(a,b)=>Math.max(a.x,b.x)<Math.min(a.x+a.w,b.x+b.w)&&
  Math.max(a.y,b.y)<Math.min(a.y+a.h,b.y+b.h);
const minHold=action=>action?.quick?COMMAND_HOLD_MS:0;

function validImage(source){
  if(typeof source!=='string'||source.length>MAX_IMAGE_CHARS||!source.startsWith(PNG_PREFIX)||
     !/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(source.slice(PNG_PREFIX.length)))return false;
  try {
    const chunk=atob(source.slice(PNG_PREFIX.length,PNG_PREFIX.length+32));
    const u32=i=>[...chunk.slice(i,i+4)].reduce((n,c)=>n*256+c.charCodeAt(0),0);
    return chunk.slice(12,16)==='IHDR'&&u32(8)===13&&u32(16)===WIDTH&&u32(20)===HEIGHT;
  } catch {return false;}
}

export function readWorkshopPreview(raw){
  if(typeof raw!=='string'||raw.length>MAX_LAYOUT_BYTES||new TextEncoder().encode(raw).length>MAX_LAYOUT_BYTES)
    fail('Preview JSON exceeds the local size limit.');
  const doc=JSON.parse(raw);
  if(!known(doc,['format','version','inputSha256','width','height','encodedArtworkBytes','pages','protectedScreens','entry'])||
      doc.format!=='protonlink-local-layout'||doc.version!==1||doc.width!==WIDTH||doc.height!==HEIGHT||
      typeof doc.inputSha256!=='string'||!SHA.test(doc.inputSha256)||
      !Number.isInteger(doc.encodedArtworkBytes)||doc.encodedArtworkBytes<0||doc.encodedArtworkBytes>1_500_000||
      !Array.isArray(doc.protectedScreens)||doc.protectedScreens.length!==2||
      doc.protectedScreens[0]!=='Field Lock'||doc.protectedScreens[1]!=='Connection'||
      !Array.isArray(doc.pages)||doc.pages.length<1||doc.pages.length>MAX_PAGES||
      !Number.isInteger(doc.entry)||doc.entry<0||doc.entry>=doc.pages.length)
    fail('Unsupported preview. Choose the compiled local layout preview JSON, not the editable Workshop or firmware ZIP.');
  const pageKeys=new Set(),pageNames=new Set();
  for(const page of doc.pages){
    if(!known(page,['name','id','buttons','fields','image'])||!text(page.name,96)||!page.name.trim()||
       doc.protectedScreens.some(name=>name.toLowerCase()===page.name.trim().toLowerCase())||pageNames.has(page.name)||
       (page.id!==null&&(!legalId(page.id)||pageKeys.has(page.id))))
      fail('Invalid or repeated authored page name or ID.');
    pageNames.add(page.name);
    if(page.id!==null)pageKeys.add(page.id);
    if(!validImage(page.image))fail('Invalid local 410 × 502 PNG on '+page.name+'.');
    if(!Array.isArray(page.buttons)||!Array.isArray(page.fields)||page.buttons.length>64||page.fields.length>64||page.buttons.length+page.fields.length>MAX_LAYERS)
      fail('Invalid layer count on '+page.name+'.');
    const layerIds=new Set(),touches=[];
    for(const b of page.buttons){
      if(!known(b,['id','label','touch','art','route','target','action','hold_ms'])||!legalId(b.id)||
        layerIds.has(b.id)||!text(b.label,96)||!b.label.trim()||!safeRect(b.art)||!safeRect(b.touch)||
        b.touch.w<44||b.touch.h<44||!intersects(b.art,b.touch)||touches.some(t=>intersects(t,b.touch))||
        !Number.isInteger(b.route)||!Number.isInteger(b.hold_ms)||b.hold_ms<0||b.hold_ms>10_000)
        fail('Invalid button geometry or hold on '+page.name+'.');
      const command=typeof b.action==='string'?buttonAction(b.action,{}):null;
      if(b.route===-1 ? !command||b.target!==null||b.hold_ms<minHold(command) :
         b.action!==null||!text(b.target,96)||!b.target.trim()||b.hold_ms!==0||
           (b.route>=0 ? b.route>=doc.pages.length : !STOCK_PAGES.has(b.route)))
        fail('Invalid typed command or navigation route on '+page.name+'.');
      touches.push(b.touch);layerIds.add(b.id);
    }
    for(const f of page.fields){
      if(!known(f,['id','rect','binding','rig','fg','bg','font','text','baked'])||!legalId(f.id)||
         layerIds.has(f.id)||!validRect(f.rect)||!BINDINGS.has(f.binding)||!RIGS.has(f.rig)||
         !text(f.text,120)||typeof f.fg!=='string'||!COLOR.test(f.fg)||typeof f.bg!=='string'||!COLOR.test(f.bg)||
         ![12,16,24,48].includes(f.font)||typeof f.baked!=='boolean')
        fail('Invalid read-only display field on '+page.name+'.');
      layerIds.add(f.id);
    }
  }
  const reachable=new Set([doc.entry]);
  for(const i of reachable)for(const b of doc.pages[i].buttons)if(b.route>=0)reachable.add(b.route);
  if(reachable.size!==doc.pages.length)fail('At least one authored page has no route from the entry.');
  const exits=new Set(doc.pages.flatMap((p,i)=>p.buttons.some(b=>RECOVERY.has(b.route))?[i]:[]));
  for(let pass=0;pass<doc.pages.length;pass++)doc.pages.forEach((p,i)=>{
    if(p.buttons.some(b=>exits.has(b.route)))exits.add(i);
  });
  if(exits.size!==doc.pages.length)fail('At least one authored page has no stock recovery route.');
  return doc;
}

export async function decodeWorkshopImages(doc,decoder=blob=>createImageBitmap(blob)){
  for(const page of doc.pages){
    let image;
    try {
      const bytes=Uint8Array.from(atob(page.image.slice(PNG_PREFIX.length)),c=>c.charCodeAt(0));
      image=await decoder(new Blob([bytes],{type:'image/png'}));
      if(image.width!==WIDTH||image.height!==HEIGHT)fail('Invalid raster dimensions.');
    } catch {fail('Unreadable local PNG on '+page.name+'.');}
    finally {image?.close();}
  }
}

export const workshopInitial=()=>({...initial(),online:false,lockout:false,canChangeStream:true});
export function workshopRig(s,sampledRig){
  return s.online&&['gpstar-i','gpstar-ii'].includes(sampledRig)?sampledRig:'unknown';
}
export function showWorkshopField(field,s,rig){
  const current=workshopRig(s,rig);
  if(field.binding==='pack_temperature')return current==='gpstar-ii'&&field.rig!=='gpstar-i';
  return field.rig==='all'||field.rig===current;
}
export function workshopFieldText(field,s,rig){
  if(!field.binding)return field.text;
  if(!s.online&&!['equipment_link','watch_status','uptime'].includes(field.binding))return 'UNAVAILABLE';
  switch(field.binding){
    case 'pack_voltage':return '5.14 V';
    case 'pack_temperature': {
      if(!showWorkshopField(field,s,rig))return 'UNAVAILABLE';
      const {packTempC:c,packTempF:f}=s;
      if(c===undefined&&f===undefined)return '21.3 °C'; // offline rehearsal fixture only
      if(c===0&&f===0)return 'UNAVAILABLE'; // upstream no-sensor placeholder
      if(Number.isFinite(c))return c.toFixed(1)+' °C';
      if(Number.isFinite(f))return f.toFixed(1)+' °F';
      return 'UNAVAILABLE';
    }
    case 'wand_current':return '0.00 A';
    case 'pack_status':return s.pack?'PACK ON':'PACK OFF';
    case 'pack_power_level':return String(s.level);
    case 'pack_hardware':return workshopRig(s,rig)==='gpstar-i'?'GPSTAR GEN I':workshopRig(s,rig)==='gpstar-ii'?'GPSTAR GEN II':'UNKNOWN';
    case 'stream_window':return canChangeStream(s)&&s.canChangeStream?'ALLOWED':'BLOCKED';
    case 'lockout':return s.lockout?'ACTIVE':'CLEAR';
    case 'equipment_link':return s.online?'SIMULATED LINK':'LINK LOST';
    case 'watch_status':return s.online?'SIMULATED LINK':'OFFLINE';
    case 'uptime':return 'SIMULATED';
    default:return 'UNAVAILABLE';
  }
}

export function workshopCommand(button,s,sampledRig,advertised=true){
  const action=buttonAction(button.action,s);
  if(!action)return {reason:'Unknown command'};
  if(s.locked)return {reason:'Field Lock engaged'};
  if(!s.online)return {reason:'No fresh simulated equipment status'};
  if(!advertised)return {reason:'Command not advertised by simulated equipment'};
  let intent;
  if(action.quick){
    const type=action.quick;
    if(type.startsWith('stream:')){
      if(workshopRig(s,sampledRig)==='unknown')return {reason:'Unknown equipment generation'};
      if(!s.canChangeStream||!canChangeStream(s))return {reason:'Stream change unavailable'};
      const value=type.slice(7);
      if(s.stream===value)return {reason:'Stream already selected'};
      intent={type:'stream',value};
    }else{
      if(!packTransitionReady(s))return {reason:'Pack transition or lockout'};
      if(type==='on'&&s.pack)return {reason:'Pack must be off'};
      if(type!=='on'&&!s.pack)return {reason:type==='vent'?'Pack must be on to vent':'Pack must be on'};
      intent=type==='vent'?{type:'vent',confirmed:true}:{type:'power',value:type==='on',confirmed:true};
    }
  }else if(action.volume){
    const {channel,delta}=action.volume, current=s[channel];
    if(!Number.isFinite(current)||current<0||current>100)return {reason:'Volume is unavailable'};
    const value=Math.max(0,Math.min(100,current+delta));
    if(value===current)return {reason:'Volume is already at its limit'};
    intent={type:'volume',channel,value};
  }else{
    intent=action.intent;
    if(action.requiresTrack&&(!Number.isInteger(s.track)||s.track<s.first||s.track>s.last))return {reason:'Music status unavailable'};
    if(action.observedField&&typeof s[action.observedField]!=='boolean')return {reason:'Setting status unavailable'};
    if(intent.type==='stop'&&!s.playing)return {reason:'Music is already stopped'};
    if(intent.type==='theme'){
      if(workshopRig(s,sampledRig)==='unknown')return {reason:'Unknown equipment generation'};
      if(!packEraReady(s))return {reason:'Pack and wand must be off and idle'};
      if(s.theme===intent.value)return {reason:'Era already selected'};
    }
  }
  return {intent,label:action.label,hold:Math.max(button.hold_ms,minHold(action))};
}

export function executeWorkshopCommand(button,s,rig,advertised,heldMs){
  const gate=workshopCommand(button,s,rig,advertised);
  if(gate.reason)return {state:s,reason:gate.reason};
  if(!Number.isFinite(heldMs)||heldMs<gate.hold)return {state:s,reason:'Hold was too short'};
  return {state:dispatch(s,gate.intent),label:gate.label};
}
