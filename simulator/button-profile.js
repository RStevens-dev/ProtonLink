import {streams,themes} from './model.js';

export const BUTTON_PROFILE_MAX_BYTES = 8_000_000;
export const WORKSHOP_MAX_BYTES = 16_000_000;
const slots = new Set([
  'pack.start','pack.stop','pack.vent',
  'music.previous','music.play_pause','music.music_stop','music.next','music.mute','music.repeat','music.shuffle',
  ...streams.map(name=>'stream.'+name.toLowerCase()),
  ...['master','effects','music'].flatMap(channel=>['down','up'].map(dir=>'audio.'+channel+'.'+dir)),
]);
const toggles=Object.freeze({
  mute_toggle:{label:'Toggle mute',type:'mute',field:'muted'},
  repeat_toggle:{label:'Toggle repeat',type:'loop',field:'loop'},
  shuffle_toggle:{label:'Toggle shuffle',type:'shuffle',field:'shuffle'},
});
const music = Object.freeze({
  previous:'Previous track', next:'Next track', play_pause:'Play / pause', music_stop:'Stop music'
});
const normalPicture = /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const validPng = value => {
  if (typeof value!=='string'||value.length>1_500_000||!normalPicture.test(value)) return false;
  try {
    const h=atob(value.slice(value.indexOf(',')+1,value.indexOf(',')+33));
    const uint=i=>[...h.slice(i,i+4)].reduce((n,c)=>n*256+c.charCodeAt(0),0);
    return h.slice(12,16)==='IHDR'&&uint(8)===13&&uint(16)>0&&uint(16)<=410&&uint(20)>0&&uint(20)<=502;
  } catch {return false;}
};
const validKeys = (object,allowed) => Object.keys(object).every(key=>allowed.includes(key));

export function buttonAction(id,s) {
  if (id==='start'||id==='stop'||id==='vent') {
    const quick=id==='start'?'on':id==='stop'?'off':'vent';
    return {label:id==='start'?'Start pack':id==='stop'?'Stop pack':'Vent pack',quick};
  }
  if (typeof id==='string'&&id.startsWith('stream_')) {
    const name=streams.find(value=>value.toLowerCase()===id.slice(7));
    return name?{label:'Select '+name+' stream',quick:'stream:'+name}:null;
  }
  const volume=typeof id==='string'&&/^volume_(master|effects|music)_(down|up)$/.exec(id);
  if(volume){
    const [,channel,step]=volume;
    return {label:(step==='up'?'Raise ':'Lower ')+channel+' volume',
            volume:{channel,delta:step==='up'?5:-5}};
  }
  if(typeof id==='string'&&id.startsWith('sound_theme_')){
    const year=id.slice('sound_theme_'.length);
    return themes.includes(year)?{label:'Select '+year+' pack sounds',intent:{type:'theme',value:year}}:null;
  }
  if(Object.hasOwn(toggles,id)){
    const {label,type,field}=toggles[id];
    return {label,intent:{type},observedField:field};
  }
  if (!Object.hasOwn(music,id)) return null;
  const type=id==='previous'?'prev':id==='music_stop'?'stop':id==='play_pause'?(s.playing?'pause':'play'):'next';
  return {label:music[id],intent:{type},requiresTrack:true};
}

export async function decodeProfilePictures(profile,decode=blob=>globalThis.createImageBitmap(blob)) {
  const checked=new Set();
  for(const [slot,entry] of profile){
    const value=entry.picture;
    if(!value||checked.has(value))continue;
    let image;
    try {
      const bytes=Uint8Array.from(atob(value.slice(value.indexOf(',')+1)),c=>c.charCodeAt(0));
      image=await decode(new Blob([bytes],{type:'image/png'}));
      if(!image.width||!image.height||image.width>410||image.height>502)throw Error('Invalid dimensions');
      checked.add(value);
    } catch {
      throw Error('Button PNG could not be decoded at '+slot+'.');
    } finally {image?.close();}
  }
}

export function parseButtonProfile(raw) {
  const encoder=new TextEncoder();
  if (typeof raw!=='string'||encoder.encode(raw).length>WORKSHOP_MAX_BYTES) throw Error('Button profile or workshop bundle is too large.');
  const doc=JSON.parse(raw);
  let profile=doc;
  if (doc?.format==='protonlink-workshop') {
    if (doc.version!==1||!validKeys(doc,['format','version','project','buttonProfile'])||
        !record(doc.project)||doc.project.version!==1||doc.project.width!==410||doc.project.height!==502||
        !Array.isArray(doc.project.screens)||!record(doc.buttonProfile))
      throw Error('Unsupported workshop bundle.');
    profile=doc.buttonProfile;
  }
  if(encoder.encode(profile===doc?raw:JSON.stringify(profile)).length>BUTTON_PROFILE_MAX_BYTES)throw Error('Button profile is too large.');
  if (!record(profile)||!validKeys(profile,['format','version','buttons'])||
      profile.format!=='protonlink-button-profile'||profile.version!==1||!Array.isArray(profile.buttons)||
      !profile.buttons.length||profile.buttons.length>slots.size) throw Error('Unsupported or empty button profile.');
  const buttons=new Map();
  for (const entry of profile.buttons) {
    if (!record(entry)||!validKeys(entry,['slot','action','picture','fit'])||!slots.has(entry.slot)||buttons.has(entry.slot))
      throw Error('Unknown or repeated button slot.');
    if (entry.action!==undefined&&!buttonAction(entry.action,{})) throw Error('Unsupported GPStar action.');
    if (entry.picture!==undefined&&!validPng(entry.picture))
      throw Error('Invalid button picture.');
    if (entry.fit!==undefined&&(entry.picture===undefined||!['contain','cover'].includes(entry.fit))) throw Error('Invalid button picture fit.');
    if (entry.action===undefined&&entry.picture===undefined) throw Error('Button has no custom action or picture.');
    buttons.set(entry.slot,{action:entry.action,picture:entry.picture,...(entry.fit?{fit:entry.fit}:{})});
  }
  return buttons;
}
