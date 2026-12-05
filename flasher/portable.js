export const MAX_PORTABLE=45000;
const CHUNK=384;
const encoder=new TextEncoder(), decoder=new TextDecoder('utf-8',{fatal:true});
const shape=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(key=>Object.hasOwn(x,key));
const int=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max;
const id=x=>int(x,500,4595);
const str=(x,max)=>typeof x==='string'&&Array.from(x,c=>c.codePointAt(0)).every(n=>n>=32&&n!==127&&(n<0xd800||n>0xdfff))&&x.length>0&&encoder.encode(x).length<=max;
const arr=(v,max)=>Array.isArray(v)&&v.length<=max;
const unique=v=>new Set(v).size===v.length;

export function parsePortable(text){
 const x=JSON.parse(text);
 const p=x?.activeProfile;
 if(!shape(x,['format','version','watchFace','activeProfile'])||x.format!=='protonlink-watch-settings'||x.version!==1||!int(x.watchFace,0,11)||
    !shape(p,['name','titles','favorites','playlists']))throw Error('Not a compatible ProtonLink watch settings file.');
 if(!str(p.name,32)||!arr(p.titles,96)||!p.titles.every(t=>shape(t,['id','title'])&&id(t.id)&&str(t.title,180))||!unique(p.titles.map(t=>t.id))||
    typeof p.favorites!=='string'||!/^[0-9a-f]{1024}$/.test(p.favorites)||
    !arr(p.playlists,6)||!p.playlists.every(s=>shape(s,['slot','name','ids'])&&int(s.slot,0,5)&&str(s.name,32)&&arr(s.ids,48)&&s.ids.length>0&&s.ids.every(id)&&unique(s.ids))||
    !unique(p.playlists.map(s=>s.slot)))throw Error('The file contains invalid watch profile data.');
 return x;
}
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const requireOK=r=>{
 if(r?.state==='unknown_operation')throw Error('The running watch firmware does not support portable settings.');
 if(r?.state!=='ok')throw Error('Watch settings transfer failed ('+r?.state+').');
 return r;
};
export async function readPortable(request,progress=()=>{}){
 try{
  const {size}=requireOK(await request('portable_read_begin'));
  if(!int(size,1,MAX_PORTABLE))throw Error('Invalid settings file size from watch.');
  const buffer=new Uint8Array(size);
  for(let offset=0;offset<size;offset+=CHUNK){
   const {hex:part}=requireOK(await request('portable_read',{offset}));
   const count=Math.min(CHUNK,size-offset);
   if(typeof part!=='string'||part.length!==count*2||!/^[0-9a-f]+$/.test(part))throw Error('Invalid settings chunk from watch.');
   for(let k=0;k<count;k++)buffer[offset+k]=parseInt(part.slice(k*2,k*2+2),16);
   progress(offset+count,size);
  }
  return parsePortable(decoder.decode(buffer));
 }finally{try{await request('portable_abort')}catch{}}
}
export async function writePortable(request,data,progress=()=>{}){
 const dataString=JSON.stringify(data);
 parsePortable(dataString);
 const bytes=encoder.encode(dataString);
 if(bytes.length>MAX_PORTABLE)throw Error('Settings file too large.');
 let committing=false;
 try{
  requireOK(await request('portable_write_begin',{size:bytes.length}));
  for(let offset=0;offset<bytes.length;offset+=CHUNK){
   const part=bytes.subarray(offset,offset+CHUNK);
   requireOK(await request('portable_write',{offset,hex:hex(part)}));
   progress(offset+part.length,bytes.length);
  }
  committing=true;
  let result;
  try{result=await request('portable_write_commit')}catch{throw Error('Save not confirmed. Reconnect and export again to check what was saved.')}
  if(result?.state==='catalog_saved_face_failed')throw Error('Profile saved, but the watch face could not be saved.');
  if(result?.state==='profile_changed')throw Error('Active watch profile changed during transfer. Nothing was imported.');
  if(result?.state!=='saved_restart_required')throw Error('Settings not saved ('+result?.state+').');
 }finally{if(!committing)try{await request('portable_abort')}catch{}}
}
