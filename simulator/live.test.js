import {status as protocolStatus, serialCommand} from "./protocol.js";
import test from 'node:test';
import assert from 'node:assert/strict';
import {discover,configured,deviceTracks} from './discovery.js';
import {commandPath,outcome,sendCommand} from './commands.js';
import {hardwareProfile,packGeneration} from './hardware.js';
test('legacy discovery requests preferences before reading',async()=>{const calls=[];const p=await discover({get:async k=>{calls.push(k);return {prefsAvailable:true,smokeEnabled:true,cyclotronDirection:1}}},()=>true,async()=>{});assert.deepEqual(calls,['settings/pack','config/pack','settings/wand','config/wand','settings/smoke','config/smoke']);assert.equal(configured(p).smoke,true);assert.equal(configured({smoke:{prefsAvailable:false,smokeEnabled:false}}).smoke,null)});
test('duplicate prefix retains positional track with warning',()=>{const x=deviceTracks({songList:'513 Saving Repeat\n513 thunderstruck'},513,514);assert.equal(x.names[514],'thunderstruck');assert.equal(x.warnings.length,1)});
test('explicit command and outcome are independent',async()=>{assert.equal(commandPath({...initial(),smoke:true}, {type:'smoke',value:false}),'/pack/smoke/off');assert.throws(()=>commandPath({}, {type:'smoke'}));assert.equal(outcome({}, {online:true,smoke:null},{type:'smoke',value:false}),'ACKNOWLEDGED / UNOBSERVABLE');assert.equal(outcome({}, {online:true,pack:true},{type:'power',value:true}),'CONFIRMED');await sendCommand('/pack/on',async(path,opts)=>{assert.equal(path,'/bridge/pack/on');assert.equal(opts.method,'PUT');return {ok:true,json:async()=>({status:'success'})}})});
test('hardware counts only from synchronized preferences',()=>{assert.deepEqual(hardwareProfile({pack:{prefsAvailable:true,ledCycLidCount:20,ledCycCakeCount:35,ledPowercellCount:15,ledCycCavCount:0},wand:{prefsAvailable:true,numBargraphSegments:28}}),{outer:20,inner:35,cell:15,bargraph:28,cavity:0});assert.equal(hardwareProfile({pack:{prefsAvailable:false,ledCycLidCount:20}}).outer,null)});

test('legacy pack preferences can arrive on the final poll while the pack is off', async () => {
  let elapsed = 0;
  const transport = {
    async get(path) {
      if (path.startsWith('settings/')) return {requested: true};
      if (path === 'config/pack' && elapsed >= 3000) {
        return {
          prefsAvailable: true,
          packPowered: false,
          wandPowered: false,
          packVibration: 4,
          ledCycLidCount: 20,
        };
      }
      return {prefsAvailable: false};
    },
  };
  const preferences = await discover(transport, () => true, async ms => { elapsed += ms; });
  assert.equal(hardwareProfile(preferences).outer, 20);
  assert.equal(configured(preferences).packVibration, 4);
  assert.equal(hardwareProfile(preferences).bargraph, null);
  assert.equal(configured(preferences).smoke, null);
});

import {subscribeTelemetry} from './telemetry.js';
import {lightColor} from './hardware.js';
import {initial} from './model.js';

test('socket retries, ignores retired frames, and cancels on disconnect', () => {
  const sockets = [], timers = new Map(), samples = [];
  const stop = subscribeTelemetry('ws://equipment/ws', sample => {samples.push(sample); return true}, {
    open: () => {const socket = {close() {this.onclose()}}; sockets.push(socket); return socket},
    later: (fn, ms) => {timers.set(fn, ms); return fn},
    cancel: fn => timers.delete(fn),
  });
  const first = sockets[0];
  first.onopen();
  first.onmessage({data:'bad'});
  first.close();
  const [[retry, delay]] = timers;
  assert.equal(delay, 500);
  timers.delete(retry);
  retry();
  first.onmessage({data:'{"old":true}'});
  sockets[1].onopen();
  sockets[1].onmessage({data:'{"new":true}'});
  stop();
  assert.deepEqual(samples, [{new:true}]);
  assert.equal(timers.size, 0);
});

test('live custom lighting validates hue, saturation and brightness', () => {
  const pack = {prefsAvailable:true,ledCycLidHue:127,ledCycLidSat:254,ledCycLidLum:40};
  assert.equal(lightColor(pack,'ledCycLid','Custom','red'),'color-mix(in srgb, hsl(180 100% 50%) 40%, black)');
  assert.equal(lightColor({...pack,prefsAvailable:false},'ledCycLid','Custom','red'),'red');
  assert.equal(lightColor(pack,'ledCycLid','Proton','red'),'color-mix(in srgb, red 40%, black)');
});

test('live command validation uses fresh state, confirmations and bounded inputs', () => {
  const state = initial();
  for(const intent of [{type:'power',value:true},{type:'vent',confirmed:true},{type:'track',value:499},
    {type:'volume',channel:'music',value:101},{type:'theme',value:'unknown'},{type:'smoke',value:true}]) {
    assert.throws(()=>commandPath(state,intent));
  }
  assert.throws(()=>commandPath({...state,ramping:null},{type:'power',value:true,confirmed:true}));
  assert.equal(commandPath(state,{type:'power',value:true,confirmed:true}),'/pack/on');
});

test('legacy Super Hero power uses explicit on/off routes and preserves transition guards', () => {
  const state = {...initial(), mode:'Super Hero', ramping:null};
  const power = {type:'power',value:true,confirmed:true};
  assert.equal(commandPath(state,power),'/pack/on');
  assert.equal(commandPath({...state,pack:true},{...power,value:false}),'/pack/off');
  assert.equal(commandPath({...state,pack:true},power),null);
  for (const change of [{ramping:true},{firing:true},{temperature:'Venting'},{cyclotron:'Critical'}]) {
    assert.throws(()=>commandPath({...state,...change},power));
  }
  assert.throws(()=>commandPath(state,{...power,confirmed:false}));
});

test('master steps and stream eligibility require observed state', () => {
  const s={...initial(),pack:true,mode:'Super Hero',ramping:false,vgMode:true,canChangeStream:true,master:40};
  assert.equal(commandPath(s,{type:'volume',channel:'master',value:45,incremental:true}),'/volume/master/up');
  assert.equal(commandPath(s,{type:'volume',channel:'master',value:35,incremental:true}),'/volume/master/down');
  assert.equal(commandPath(s,{type:'stream',value:'Stasis'}),'/pack/stream/stasis');
  for(const change of [{ramping:true},{ramping:null},{vgMode:false},{vgMode:null},{canChangeStream:null},{canChangeStream:false},{lockout:true},{firing:true},{pack:false}]) {
    assert.throws(()=>commandPath({...s,...change},{type:'stream',value:'Stasis'}));
  }
});

import {nextVolumeIntent} from './volume.js';
test('live master slider replans each step from the reported value', () => {
  for (const [current,target,expected] of [[30,45,35],[35,45,40],[40,45,45],[50,45,45]]) {
    assert.equal(nextVolumeIntent('master',current,target,true).value,expected);
  }
  assert.equal(nextVolumeIntent('master',45,45,true),null);
});

test('year changes require positively reported idle equipment',()=>{
 const idle={...initial(),mode:'Super Hero',ramping:false,pack:false,wandPower:false};
 const year={type:'theme',value:'1989'};
 assert.equal(commandPath(idle,year),'/pack/theme/1989');
 for(const change of [{pack:true},{wandPower:true},{ramping:true},{ramping:null},{lockout:true},{firing:true}])assert.throws(()=>commandPath({...idle,...change},year));
});

test('optional routes require a reported setting and suppress no-op writes',()=>{
 const s={...initial(),muted:false};
 assert.equal(commandPath(s,{type:'mute',value:true}),'/volume/mute');
 assert.equal(commandPath(s,{type:'mute',value:false}),null);
 assert.throws(()=>commandPath({...s,muted:null},{type:'mute',value:true}));
 assert.throws(()=>commandPath({...s,pack:true,ramping:true},{type:'vent',confirmed:true}));
});

import {decodeStatus,capabilitySummary} from './live.js';
import {readFileSync} from 'node:fs';
test('legacy and extended status preserve unknown and authoritative fields',()=>{
 const fixture=JSON.parse(readFileSync(new URL('../tests/fixtures/legacy-gen1-status.json',import.meta.url),'utf8'));
 const legacy=decodeStatus(fixture);
 assert.equal(legacy.crossedStreams,null);
 assert.equal(legacy.canChangeStream,null);
 const extended=decodeStatus({...fixture,crossedStreams:true,lockout:true,canChangeStream:false,packTempC:32,packTempF:89.6,temperature:'Future state'});
 assert.equal(extended.crossedStreams,true);
 assert.equal(extended.lockout,true);
 assert.equal(extended.packTempC,32);
 assert.equal(extended.packTempF,89.6);
 assert.equal(extended.temperature,'Unknown');
 assert.throws(()=>commandPath(extended,{type:'vent',confirmed:true}));
 assert.throws(()=>commandPath({...legacy,canChangeStream:false},{type:'stream',value:'Stasis'}));
 assert.throws(()=>commandPath({...legacy,canChangeStream:true},{type:'stream',value:'Stasis'}));
 assert.equal(commandPath({...legacy,canChangeStream:true,vgMode:true,ramping:false},{type:'stream',value:'Stasis'}),'/pack/stream/stasis');
 assert.equal(capabilitySummary({audioCorrupt:true,audioOutdated:false},null).audioCorrupt,true);
});

test('volume confirmation keeps stepping on observed progress toward the drag target',()=>{
 const before={master:30}, drag={type:'volume',channel:'master',value:35,target:45};
 for(const master of [32,35,40,45]) assert.equal(outcome(before,{online:true,master},drag),'CONFIRMED');
 for(const master of [25,30,50]) assert.equal(outcome(before,{online:true,master},drag),'ACKNOWLEDGED / NOT CONFIRMED');
 const lower={type:'volume',channel:'master',value:25,target:15};
 assert.equal(outcome(before,{online:true,master:22},lower),'CONFIRMED');
 assert.equal(outcome(before,{online:true,master:10},lower),'ACKNOWLEDGED / NOT CONFIRMED');
});

test('GPStar v6.2.2 telemetry preserves controls and normalizes era and stream names', () => {
 const raw = JSON.parse(readFileSync(new URL('../tests/fixtures/gpstar-v6.2.2-status.json', import.meta.url)));
 const status = decodeStatus(raw);
 assert.equal(status.theme, '2021');
 assert.equal(status.stream, 'Stasis');
 assert.equal(commandPath(status, {type:'stream',value:'Stasis'}), null);
 assert.equal(commandPath({...status,pack:false,wandPower:false}, {type:'theme',value:'2021'}), null);
 for (const [wandMode, stream] of [['Plasm System','Slime'],['Particle System','Meson'],['Custom Stream','Custom']]) {
  assert.equal(decodeStatus({...raw,wandMode}).stream, stream);
 }
 const unfamiliar = decodeStatus({...raw,theme:'Future era',wandMode:'Future stream',safety:'Unknown'});
 assert.equal(unfamiliar.theme, 'Unknown');
 assert.equal(unfamiliar.stream, 'Unknown');
 assert.equal(unfamiliar.barrel, null);
 assert.equal(unfamiliar.master, 65);
 assert.throws(() => commandPath(unfamiliar, {type:'stream',value:'Proton'}));
 assert.equal(decodeStatus({...raw,theme:'Frozen Empire'}).theme, '2024');
});

test('protocol trace matches current symbolic commands and round-trips status', () => {
 const s = {...initial(),theme:'2024',stream:'Custom',lockout:true,packTempC:31};
 const raw = protocolStatus(s);
 assert.equal(raw.theme, 'Frozen Empire');
 assert.equal(raw.themeID, 5);
 assert.equal(raw.wandMode, 'Custom Stream');
 assert.equal(raw.lockout, true);
 assert.equal(decodeStatus(raw).packTempC, 31);
 assert.equal(decodeStatus(raw).theme, s.theme);
 assert.deepEqual(serialCommand(s, {type:'volume',channel:'master',value:80,incremental:true}), {name:'A_VOLUME_INCREASE'});
 assert.deepEqual(serialCommand(s, {type:'stream',value:'Custom'}), {name:'A_SET_STREAM_MODE',data:7});
 assert.deepEqual(serialCommand(s, {type:'vibration'}), {name:'A_TOGGLE_VIBRATION',data:1});
});

test('all channels clamp at volume limits and stop before an unreachable target', () => {
 for (const channel of ['master','effects','music']) {
  assert.equal(nextVolumeIntent(channel, 0, 0, true), null);
  assert.equal(nextVolumeIntent(channel, 100, 100, true), null);
  assert.equal(nextVolumeIntent(channel, 98, 100, true).value, 100);
  assert.equal(nextVolumeIntent(channel, 2, 0, true).value, 0);
  assert.equal(nextVolumeIntent(channel, 53, 55, true), null);
 }
});

test('numeric pack temperature never establishes generation and zero-pair is not a reading',async()=>{
 const {readFile}=await import('node:fs/promises');
 const fixture=JSON.parse(await readFile(new URL('../tests/fixtures/gpstar-v6.2.2-status.json',import.meta.url)));
 const sample=(packTempC,packTempF)=>decodeStatus({...fixture,packTempC,packTempF,temperature:'Venting'});
 assert.equal(sample(0,0).packTempC,null);
 assert.equal(sample(0,0).packTempF,null);
 assert.equal(sample(0,0).temperature,'Venting');
 assert.equal(sample(0,32).packTempC,0);
 assert.equal(sample(0,32).packTempF,32);
 assert.equal(sample(-0.5,null).packTempC,-0.5);
 assert.equal(sample(null,0).packTempF,0);
 assert.equal(packGeneration({pack:sample(27,80.6)}),null);
 assert.equal(packGeneration({pack:{prefsAvailable:false,esp32Pack:true}}),null);
 assert.equal(packGeneration({pack:{prefsAvailable:true,esp32Pack:'true'}}),null);
 assert.equal(packGeneration({pack:{prefsAvailable:true,esp32Pack:false}}),1);
 assert.equal(packGeneration({pack:{prefsAvailable:true,esp32Pack:true}}),2);
});
