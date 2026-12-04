import {test} from 'node:test';
import assert from 'node:assert/strict';
import {connectionStatus,controlStatus,capabilityStatus,diagnosticReport} from './owner-tools.js';

test('owner labels distinguish connection attempt, lost link, stale data and recovery',()=>{
 const rig={live:true,online:true,gateway:true,gatewayPower:true,lastTelemetry:10000};
 assert.equal(connectionStatus({...rig,awaiting:true},20000).state,'connecting');
 assert.equal(connectionStatus({...rig,online:false},20000).state,'offline');
 assert.deepEqual(connectionStatus(rig,20000),{state:'stale',age:10,next:'Wait for fresh telemetry before sending a command.'});
 assert.equal(connectionStatus(rig,11000).state,'live');
 assert.equal(connectionStatus({...rig,online:false,failure:'pack-disconnected'},20000).state,'pack-disconnected');
 assert.equal(connectionStatus({...rig,live:false,failure:'bridge-unavailable'},20000).state,'bridge-error');
});

test('capability hints distinguish field lock, bridge policy and absent routes',()=>{
 assert.match(controlStatus({connection:'stale',locked:true}),/current/);
 assert.match(controlStatus({connection:'live',live:true,control:true,locked:true}),/Field Lock/);
 assert.match(controlStatus({connection:'live',live:true,control:false,locked:true}),/Bridge/);
 assert.match(capabilityStatus({live:true,routes:{},kind:'vibration',paths:false}),/does not advertise/);
 assert.match(capabilityStatus({live:true,routes:{},kind:'vibration',paths:true}),/current pack state/);
});

test('diagnostics only serialize allowlisted fields and safe classified values',()=>{
 const secret='sensitive-device.local';
 const live={live:true,deviceBuild:'V6_20260714071426',connection:'offline',age:6,locked:true,commandsEnabled:true,commandStatus:'BLOCKED · '+secret,failure:'telemetry-unavailable',network:secret,raw:{ssid:secret}};
 const report=diagnosticReport(live);
 assert.equal(report.gpstarBuild,live.deviceBuild);
 assert.equal(report.lastConnectionError,'telemetry-unavailable');
 assert.equal(report.lastCommandStatus,'BLOCKED');
 assert.equal(report.fieldLock,true);
 assert.equal(report.telemetryAgeSeconds,6);
 assert.ok(!JSON.stringify(report).includes(secret));
 const hostile=diagnosticReport({...live,deviceBuild:secret,failure:secret,commandStatus:secret,connection:secret});
 assert.deepEqual([hostile.gpstarBuild,hostile.lastConnectionError,hostile.lastCommandStatus,hostile.connection],[null,null,null,null]);
});
