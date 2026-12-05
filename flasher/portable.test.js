import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parsePortable,readPortable,writePortable} from './portable.js';

const sample={format:'protonlink-watch-settings',version:1,watchFace:5,activeProfile:{
 name:'Practice ⚡',titles:[{id:500,title:'Save the Day 🎶'}],favorites:'00'.repeat(512),playlists:[{slot:4,name:'Parade',ids:[500]}]
}};

test('parses portable watch settings only; rejects connection state, duplicate titles and oversized UTF-8',()=>{
 assert.deepEqual(parsePortable(JSON.stringify(sample)),sample);
 assert.throws(()=>parsePortable(JSON.stringify({...sample,wifi:'private.local'})),/compatible/);
 assert.throws(()=>parsePortable(JSON.stringify({...sample,activeProfile:{...sample.activeProfile,unlocked:true}})),/compatible/);
 assert.throws(()=>parsePortable(JSON.stringify({...sample,activeProfile:{...sample.activeProfile,titles:[{id:500,title:'A'},{id:500,title:'B'}]}})),/invalid/);
 assert.throws(()=>parsePortable(JSON.stringify({...sample,activeProfile:{...sample.activeProfile,name:'🎶'.repeat(9)}})),/invalid/);
});

test('reads and writes bounded USB chunks with UTF-8 round trip',async()=>{
 let store=Buffer.from(JSON.stringify(sample));
 const events=[];
 const request=async (op,fields={})=>{
  events.push(op);
  if(op==='portable_read_begin')return {state:'ok',size:store.length};
  if(op==='portable_read')return {state:'ok',hex:store.subarray(fields.offset,fields.offset+384).toString('hex')};
  if(op==='portable_write_begin'){store=Buffer.alloc(fields.size);return {state:'ok'}}
  if(op==='portable_write'){
   assert.ok(fields.hex.length<=768);
   Buffer.from(fields.hex,'hex').copy(store,fields.offset);
   return {state:'ok'};
  }
  if(op==='portable_write_commit')return {state:'saved_restart_required'};
  return {state:'ok'};
 };
 assert.deepEqual(await readPortable(request),sample);
 await writePortable(request,sample);
 assert.deepEqual(JSON.parse(store),sample);
 assert.equal(events.filter(x=>x==='portable_write_commit').length,1);
});

test('no commit on interrupted upload or invalid file; no retry after uncertain commit',async()=>{
 const events=[];
 const request=async op=>{events.push(op);return {state:op==='portable_write'?'invalid':'ok'}};
 await assert.rejects(writePortable(request,{...sample,watchFace:99}),/compatible/);
 assert.deepEqual(events,[]);
 await assert.rejects(writePortable(request,sample),/transfer failed/);
 assert.deepEqual(events,['portable_write_begin','portable_write','portable_abort']);
 await assert.rejects(writePortable(async op=>{
  if(op==='portable_write_commit')throw Error('USB closed');
  return {state:'ok'};
 },sample),/not confirmed/);
});
