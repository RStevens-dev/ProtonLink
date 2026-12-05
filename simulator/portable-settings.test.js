import {test} from 'node:test';
import assert from 'node:assert/strict';
import {exportSettings,parseSettings} from './portable-settings.js';

const secret='secret-network.local';
const artwork='original';
const tracks={local:{500:'Custom track'},synced:{501:'Device-only title'}};
const field={favorites:[500],playlists:[{name:'Parade',ids:[500,501]}],activePack:'Loaner',equipment:[{smoke:true}],
 packs:[{name:'Loaner',host:secret,tracks:{local:[{id:501,title:'Old saved title'}],synced:[{id:502,title:'Device track'}]}}]};

test('portable settings serialize only theme and local metadata, with current active profile titles',()=>{
 const obj=exportSettings(artwork,tracks,field);
 assert.doesNotMatch(JSON.stringify(obj),/secret|host|Device|smoke|Old saved/);
 const result=parseSettings(JSON.stringify({...obj,liveMode:true,liveControl:true,packProfiles:[{...obj.packProfiles[0],host:secret}]}),[artwork]);
 assert.deepEqual(result,{artwork,tracks:{500:'Custom track'},favorites:[500],playlists:field.playlists,packProfiles:[{name:'Loaner',tracks:[{id:500,title:'Custom track'}]}]});
});

test('portable settings reject different schemas, unknown artwork and invalid track IDs',()=>{
 const obj=exportSettings(artwork,tracks,field);
 assert.throws(()=>parseSettings(JSON.stringify({...obj,version:2}),[artwork]),/version 1/);
 assert.throws(()=>parseSettings(JSON.stringify({...obj,artwork:'https://example.invalid/foo'}),[artwork]),/missing/);
 assert.throws(()=>parseSettings(JSON.stringify({...obj,favorites:[499]}),[artwork]),/track ID/);
 assert.throws(()=>parseSettings(JSON.stringify({...obj,packProfiles:[...obj.packProfiles,...obj.packProfiles]}),[artwork]),/duplicate/);
});
