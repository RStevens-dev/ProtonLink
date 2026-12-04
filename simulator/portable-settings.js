import {entriesOf,validateEntries,validRange} from './library.js';

const FORMAT='protonlink-browser-settings';
export const MAX_SETTINGS_SIZE=2_000_000;
const name=value=>typeof value==='string'?value.trim().slice(0,48):'';
const validArtwork=(value,allowed)=>typeof value==='string'&&allowed.includes(value);
const cleanTracks=tracks=>entriesOf(validateEntries(tracks));

export function exportSettings(artwork,trackStore,field){
 return {
  format:FORMAT,version:1,artwork,
  tracks:entriesOf(trackStore.local),
  favorites:[...field.favorites],
  playlists:field.playlists.map(p=>({name:p.name,ids:[...p.ids]})),
  packProfiles:field.packs.map(p=>({name:p.name,tracks:p.name===field.activePack?entriesOf(trackStore.local):p.tracks.local.map(t=>({id:t.id,title:t.title}))}))
 };
}

export function parseSettings(raw,availableArt){
 if(typeof raw!=='string'||raw.length>MAX_SETTINGS_SIZE)throw Error('Settings file is too large.');
 const x=JSON.parse(raw);
 if(!x||x.format!==FORMAT||x.version!==1)throw Error('Choose a ProtonLink browser settings file (version 1).');
 if(!validArtwork(x.artwork,availableArt))throw Error('This copy of ProtonLink is missing the saved artwork.');
 const safeIds=ids=>{
  if(!Array.isArray(ids)||ids.length>4096||ids.some(id=>!validRange(id,id))||new Set(ids).size!==ids.length)throw Error('Invalid or duplicate track ID in favorites or playlists.');
  return [...ids];
 };
 function collection(items,max,label,project){
  if(!Array.isArray(items)||items.length>max)throw Error('Invalid '+label+'.');
  const seen=new Set();
  return items.map(item=>{
   const n=name(item?.name);
   if(!n||seen.has(n))throw Error('Missing or duplicate name in '+label+'.');
   seen.add(n);
   return project(item,n);
  });
 }
 return {
  artwork:x.artwork,
  tracks:validateEntries(x.tracks),
  favorites:safeIds(x.favorites),
  playlists:collection(x.playlists,30,'playlists',(p,n)=>({name:n,ids:safeIds(p.ids)})),
  packProfiles:collection(x.packProfiles,20,'pack profiles',(p,n)=>({name:n,tracks:cleanTracks(p.tracks)}))
 };
}
