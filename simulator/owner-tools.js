import {fresh} from './reliability.js';

export function connectionStatus({live, awaiting, failure, online, gateway, gatewayPower, lastTelemetry}, now=Date.now()){
 const age=lastTelemetry>0?Math.max(0,Math.floor((now-lastTelemetry)/1000)):null;
 let state, next;
 if(awaiting){state='connecting';next='Waiting for current pack status.'}
 else if(!live&&['bridge-unavailable','local-bridge-required'].includes(failure)){state='bridge-error';next=failure==='local-bridge-required'?'Open the simulator from the local bridge to connect to equipment.':'The local bridge did not respond. Check that it is running, then try again.'}
 else if(live&&failure==='pack-disconnected'){state='pack-disconnected';next='GPStar is reachable but not synced to the pack. Check the pack and its connection to the GPStar device.'}
 else if(live&&failure==='version-mismatch'){state='version-mismatch';next='GPStar reports a pack firmware mismatch. Check versions in the GPStar web interface.'}
 else if(!gatewayPower||!gateway||!online){state='offline';next=live?'Check the local bridge and GPStar network, then refresh status.':'Restore the virtual gateway link to continue the exercise.'}
 else if(!fresh(lastTelemetry,now)){state='stale';next='Wait for fresh telemetry before sending a command.'}
 else {state='live';next=live?'Current GPStar telemetry.':'Current simulated telemetry.'}
 return {state,age,next};
}

export function controlStatus({connection,live,control,locked,pending}){
 if(connection!=='live')return 'Controls unavailable until pack status is current.';
 if(live&&!control)return 'Bridge commands are not enabled.';
 if(locked)return 'Field Lock is on. Hold the watch face for two seconds to unlock.';
 if(pending)return 'A command is in progress.';
 return 'Unlocked. A control can still be unavailable if your rig does not advertise it or the current pack state does not allow it.';
}

export function capabilityStatus({live,profile,routes,kind,paths,stateAllowed}){
 if(!live&&profile==='legacy')return 'Not available on the simulated Gen 1 profile.';
 if(live&&!routes)return 'No capability list received from this rig.';
 if(!paths)return 'Your rig does not advertise '+kind+' control.';
 return stateAllowed?'Available for this pack state.':'Advertised by the rig, but unavailable in the current pack state.';
}

const code=(value,accepted)=>accepted.includes(value)?value:null;
export function diagnosticReport({live,deviceBuild,connection,age,locked,commandsEnabled,failure,commandStatus}){
 return {
  schemaVersion:1,
  client:'ProtonLink browser simulator',
  source:live?'local-bridge':'simulation',
  gpstarBuild:live&&typeof deviceBuild==='string'&&/^(?:V\d{1,4}_)?20\d{12}$/.test(deviceBuild)?deviceBuild:null,
  connection:code(connection,['connecting','offline','stale','live','pack-disconnected','version-mismatch','bridge-error']),
  telemetryAgeSeconds:Number.isSafeInteger(age)&&age>=0?age:null,
  fieldLock:locked===true,
  bridgeCommandsEnabled:live&&commandsEnabled===true,
  lastConnectionError:code(failure,['local-bridge-required','bridge-unavailable','telemetry-unavailable','pack-disconnected','version-mismatch','configuration-unavailable']),
  lastCommandStatus:code(commandStatus?.split?.(' · ')[0],['BLOCKED','UNSUPPORTED','CONFIRMED','REJECTED','REJECTED / UNCERTAIN','UNCERTAIN','NO REQUEST','ACKNOWLEDGED / NOT CONFIRMED','ACKNOWLEDGED / UNOBSERVABLE','ACKNOWLEDGED','TELEMETRY RECEIVED','SENT','BUSY'])
 };
}
