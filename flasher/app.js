import {MAX_PORTABLE,parsePortable,readPortable,writePortable} from './portable.js';
import {ESPLoader,Transport,JSZip,md5Bytes} from './vendor/usb.js';
import {MAX_ZIP,openWatchZip,sha256} from './package.js';
const $=id=>document.getElementById(id);
let loader,transport,capacity=0,busy=false,backupOK=false,images=[],settings={},valid=false,layoutWarning="";
const serialAvailable=()=>globalThis.isSecureContext&&!!navigator.serial;
const approvedInstall=()=>((backupOK&&$('saved').checked)||$('skipBackup').checked)&&valid&&
 $('replace').checked&&(!layoutWarning||$('layoutConfirm').checked)&&
 images.every(x=>x.address+x.data.length<=capacity);
const digestValid=value=>/^[a-f0-9]{64}$/i.test(value.trim());
let cfgPort=null,cfgReader=null,cfgWriter=null,cfgBusy=false,cfgPending=null,cfgReadLoop=null;
let started=0,phaseStarted=0,lastActivity=0,transferStarted=0,received=0,total=0,active=false,transferLabel='',finishedElapsed=0;
const clock=()=>performance.now();
const stamp=()=>new Date().toLocaleTimeString();
const duration=s=>{s=Math.max(0,Math.floor(s));return [Math.floor(s/60),s%60].map(v=>String(v).padStart(2,'0')).join(':')};
const fmt=n=>n>=1048576?(n/1048576).toFixed(2)+' MiB':n>=1024?(n/1024).toFixed(1)+' KiB':Math.round(n)+' B';
const log=s=>{lastActivity=clock();$('log').textContent+='['+stamp()+'] '+String(s)+'\n';$('log').scrollTop=$('log').scrollHeight;};
function status(s,detail=''){ $('state').textContent=s;$('phase').textContent=s;$('detail').textContent=detail;phaseStarted=clock();lastActivity=phaseStarted;const li=document.createElement('li');li.textContent=stamp()+' — '+s;$('timeline').append(li);log(s+(detail?' / '+detail:''));}
function progress(v){if(!Number.isFinite(v)){ $('progress').removeAttribute('value');$('percent').textContent='…';return;}v=Math.min(100,Math.max(0,v));$('progress').value=v;$('percent').textContent=v.toFixed(1)+'%';}
function transfer(label,done,size){if(!Number.isFinite(done)||!Number.isFinite(size)||size<=0)return; if(label!==transferLabel||!transferStarted){transferStarted=clock();transferLabel=label;}received=Math.max(0,Math.min(done,size));total=size;lastActivity=clock();$('detail').textContent=label;progress(100*received/total);metrics();}
function metrics(){const now=clock(),seconds=active?(now-started)/1000:finishedElapsed;$('elapsed').textContent=duration(seconds);$('bytes').textContent=total?fmt(received)+' / '+fmt(total):'—';const dt=(now-transferStarted)/1000;const rate=total&&dt>0&&received>0?received/dt:0;$('rate').textContent=rate?fmt(rate)+'/s':'—';$('eta').textContent=active&&rate&&received<total?'~'+duration((total-received)/rate):'—';$('heartbeat').textContent=active?'Working · '+duration((now-phaseStarted)/1000)+' in this phase · last activity '+Math.floor((now-lastActivity)/1000)+'s ago'+(now-lastActivity>15000?' · no new data yet; do not unplug':''):'Idle / '+$('phase').textContent;}
setInterval(metrics,500);
$('saveLog').onclick=()=>{const u=URL.createObjectURL(new Blob([$('log').textContent],{type:'text/plain'}));const a=document.createElement('a');a.href=u;a.download='protonlink-flasher-log.txt';a.click();setTimeout(()=>URL.revokeObjectURL(u),60000);};
function refresh(){const ready=!!loader&&capacity>0&&!busy;
 $('connect').disabled=busy||!!cfgPort||cfgBusy||!!transport||!$('board').checked||!serialAvailable();
 $('disconnect').disabled=busy||!transport;
 $('backup').disabled=!ready;
 $('saved').disabled=!backupOK||busy;
 $('skipBackup').disabled=!ready;
 $('install').disabled=!(ready&&approvedInstall());
 $('restore').disabled=!(ready&&$('restoreConfirm').checked&&digestValid($('restoreDigest').value)&&$('restoreFile').files[0]?.size===capacity);
 $('reset').disabled=!ready;
 $('cfgConnect').disabled=busy||cfgBusy||!!transport||!!cfgPort||!$('board').checked||!serialAvailable();
 $('cfgClose').disabled=cfgBusy||!cfgPort;
 $('cfgFields').disabled=cfgBusy||!cfgPort;
 $('portableImport').disabled=cfgBusy||!cfgPort||!$('portableConfirm').checked||!$('portableFile').files[0];
 for(const id of ['zip','sums','restoreFile','restoreDigest','board','replace','restoreConfirm','layoutConfirm']) $(id).disabled=busy||(id==='board'&&!!transport);
}
async function operation(fn){if(busy)return;busy=true;active=true;started=phaseStarted=lastActivity=clock();transferStarted=0;received=total=0;transferLabel='';progress(NaN);$('timeline').replaceChildren();metrics();refresh();try{await fn()}catch(e){log('ERROR: '+e.message);status('ERROR — inspect log',e.message);progress(NaN);}finally{finishedElapsed=(clock()-started)/1000;active=false;busy=false;metrics();refresh()}}
async function close(){const t=transport;loader=null;transport=null;capacity=0;backupOK=false;$('saved').checked=false;$('skipBackup').checked=false;$('backupInfo').textContent='';$('device').textContent='';if(t)await t.disconnect();}
$('connect').onclick=()=>operation(async()=>{try{
 status('SELECT USB DEVICE','Choose the watch in the browser USB serial dialog.');const port=await navigator.serial.requestPort();status('OPENING SERIAL PORT','Connecting to bootloader at 115200 baud.');transport=new Transport(port,false);
 const terminal={clean(){},writeLine:log,write:s=>{lastActivity=clock();$('log').textContent+=s;$('log').scrollTop=$('log').scrollHeight;}};
 const candidate=new ESPLoader({transport,baudrate:115200,terminal});
 status('SYNC / DETECT CHIP','Synchronizing with ROM bootloader and uploading flash stub.');const chip=await candidate.main();
 if(!/ESP32-S3/i.test(chip))throw Error('Wrong chip: '+chip);
 status('DETECT FLASH CAPACITY','Reading flash identification.');const size=await candidate.detectFlashSize();const match=/^(\d+)MB$/i.exec(size||'');
 if(!match||![16,32].includes(Number(match[1])))throw Error('Unexpected flash capacity: '+size);
 capacity=Number(match[1])*1024*1024;loader=candidate;backupOK=false;$('saved').checked=false;$('skipBackup').checked=false;
 $('device').textContent=chip+' / '+size;status('CONNECTED / BOOTLOADER');log('Detected '+chip+' '+size);
 }catch(e){try{await close()}catch{}throw e}});
$('disconnect').onclick=()=>operation(async()=>{await close();status('DISCONNECTED')});
$('backup').onclick=()=>operation(async()=>{backupOK=false;$('saved').checked=false;status('READING FULL FLASH','Reading '+fmt(capacity)+' from address 0x0; keep USB connected.');progress(0);
 const data=await loader.readFlash(0,capacity,(packet,received,total)=>transfer('Reading original flash',received,total));
 if(data.length!==capacity)throw Error('Backup size mismatch');
 status('CHECKSUM BACKUP','Calculating SHA-256 locally.');progress(NaN);const hash=await sha256(data);
 status('SAVING BACKUP','Preparing browser download.');const url=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}));const a=document.createElement('a');a.href=url;a.download='waveshare-original-'+new Date().toISOString().replace(/[:.]/g,'-')+'.bin';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
 $('backupInfo').textContent='Backup download started: '+data.length.toLocaleString()+' bytes. SHA-256: '+hash;backupOK=true;progress(100);status('BACKUP READ / VERIFY DOWNLOAD','Confirm the saved file size before enabling installation.');log('Backup SHA-256 '+hash);
});
const validateSelection=()=>operation(async()=>{
 valid=false;images=[];layoutWarning="";$('replace').checked=false;$('manifest').textContent="";
 $('layoutWarning').hidden=true;$('layoutWarning').textContent="";
 $('layoutConfirmRow').hidden=true;$('layoutConfirm').checked=false;
 const file=$('zip').files[0], sums=$('sums').files[0];
 if(!file||!sums){status('SELECT BOTH RELEASE FILES','Choose the watch ZIP and SHA256SUMS.txt from the same release.');return;}
 if(file.size>MAX_ZIP||sums.size>16384)throw Error('The selected ZIP or checksum file is too large.');
 status('VERIFYING WATCH PACKAGE','Checking SHA-256 and the packaged ESP32-S3 flash layout.');
 const result=await openWatchZip({name:file.name,bytes:await file.arrayBuffer(),checksums:await sums.text(),JSZip,md5:md5Bytes});
 ({images,settings,warning:layoutWarning}=result);
 if(layoutWarning){$('layoutWarning').textContent=layoutWarning;$('layoutWarning').hidden=false;$('layoutConfirmRow').hidden=false;}
 const table=document.createElement('table');
 for(const row of [['Address','Image','Bytes'],...images.map(x=>['0x'+x.address.toString(16),x.path,x.data.length.toLocaleString()])]){
  const tr=table.insertRow();row.forEach(v=>tr.insertCell().textContent=v);
 }
 $('manifest').append(table);valid=true;progress(100);
 status('FIRMWARE VALIDATED','SHA-256 and flash layout verified; the watch has not been changed.');
});
$('zip').onchange=$('sums').onchange=validateSelection;
async function write(fileArray,opts){status('PREPARING FLASH WRITE','Compressing images and preparing flash sectors. Do not unplug.');progress(NaN);let current=-1;let completed=0;const size=fileArray.reduce((sum,f)=>sum+f.data.length,0);backupOK=false;$('saved').checked=false;await loader.writeFlash({fileArray,...opts,eraseAll:false,compress:true,calculateMD5Hash:md5Bytes,reportProgress:(i,w,t)=>{if(i<0||i>=fileArray.length||!Number.isFinite(w)||!Number.isFinite(t)||t<=0)return;if(i!==current){current=i;completed=fileArray.slice(0,i).reduce((sum,f)=>sum+f.data.length,0);status('WRITING IMAGE '+(i+1)+' / '+fileArray.length,'Address 0x'+fileArray[i].address.toString(16)+' · '+fmt(fileArray[i].data.length));}const fraction=Math.min(1,Math.max(0,w/t));transfer('Overall logical image progress (estimated)',completed+fraction*fileArray[i].data.length,size);if(fraction===1){$('detail').textContent='Image '+(i+1)+' transfer reported complete; awaiting library completion / verification';progress(NaN);}}});progress(100);status('WRITE COMPLETE / REBOOT REQUIRED','Library returned successfully. Reboot and verify device behavior.');log('Library write completed. Reboot and verify device behavior.');}
$('install').onclick=()=>operation(async()=>{if(!loader||!approvedInstall())throw Error('Install prerequisites not met');if(settings.flashSize!=='keep'&&parseInt(settings.flashSize)*1048576>capacity)throw Error('Image flash size exceeds physical capacity');if(!(backupOK&&$('saved').checked)){if(!confirm('Install without a verified backup? Existing factory firmware and settings may be lost.'))return;log('WARNING: User explicitly skipped backup for this installation.');}$('skipBackup').checked=false;await write(images.map(({address,data})=>({address,data})),settings)});
$('restore').onclick=()=>operation(async()=>{status('LOADING RECOVERY IMAGE','Reading local full-flash backup.');const file=$('restoreFile').files[0];if(!loader||!$('restoreConfirm').checked||!digestValid($('restoreDigest').value)||file?.size!==capacity)throw Error('Full-size backup and its checksum are required');const image=new Uint8Array(await file.arrayBuffer());if(await sha256(image)!==$('restoreDigest').value.trim().toLowerCase())throw Error('Backup checksum mismatch; no flash was written');await write([{address:0,data:image}],{flashMode:'keep',flashFreq:'keep',flashSize:'keep'});$('restoreConfirm').checked=false});
$('reset').onclick=()=>operation(async()=>{status('REBOOTING WATCH','Requesting hardware reset and closing serial port.');await loader.after('hard_reset');await close();status('REBOOT REQUESTED / DISCONNECTED')});
for(const id of ['board','saved','skipBackup','replace','restoreFile','restoreConfirm','layoutConfirm'])$(id).addEventListener('change',refresh);

$('restoreDigest').addEventListener('input',refresh);

const cfgStatus=s=>$('cfgStatus').textContent=s;
async function cfgReadLines(){
 const decoder=new TextDecoder();let pending='';
 try{while(cfgReader){const {value,done}=await cfgReader.read();if(done)break;pending+=decoder.decode(value,{stream:true});let pos;while((pos=pending.indexOf('\n'))>=0){const line=pending.slice(0,pos).trim();pending=pending.slice(pos+1);if(!line.startsWith('PLCFG '))continue;try{const result=JSON.parse(line.slice(6));if(cfgPending&&result.id===cfgPending.id){const job=cfgPending;cfgPending=null;clearTimeout(job.timer);job.resolve(result)}}catch{}}if(pending.length>8192)pending='';}}
 catch{}finally{if(cfgPending){clearTimeout(cfgPending.timer);cfgPending.reject(Error('USB connection closed'));cfgPending=null;}cfgStatus('USB reader stopped; close and reconnect.');}
}
async function cfgRequest(op,fields={}){
 if(!cfgWriter||cfgPending)throw Error('USB configuration not ready');
 const id=crypto.randomUUID();const frame=new TextEncoder().encode('PLCFG '+JSON.stringify({id,op,...fields})+'\n');
 if(frame.length>1024)throw Error('Configuration exceeds device frame limit');
 const response=new Promise((resolve,reject)=>{const timer=setTimeout(()=>{cfgPending=null;reject(Error('No response. Verify compatible firmware is running, not in bootloader mode.'));},5000);cfgPending={id,resolve,reject,timer};});
 try{await cfgWriter.write(frame);}catch(e){if(cfgPending){clearTimeout(cfgPending.timer);cfgPending.reject(e);cfgPending=null;}}
 return response;
}
async function cfgRun(fn){if(cfgBusy||busy)return;cfgBusy=true;refresh();try{await fn()}catch(e){cfgStatus('Error: '+e.message)}finally{cfgBusy=false;refresh()}}
async function cfgGet(){cfgStatus('Reading saved settings...');const r=await cfgRequest('get');if(r.state!=='ok')throw Error(r.state);$('cfgSsid').value=r.ssid;$('cfgUrl').value=r.url;$('cfgMode').value='keep';$('cfgPassword').value='';$('cfgPasswordRow').hidden=true;cfgStatus(r.password_saved?'Settings loaded · password saved on device':'Settings loaded · no saved password');}
async function cfgDisconnect(){const port=cfgPort;const reader=cfgReader;const writer=cfgWriter;cfgReader=null;cfgWriter=null;try{if(reader){await reader.cancel();await cfgReadLoop;reader.releaseLock();}}finally{try{if(writer)writer.releaseLock();}finally{if(port)await port.close();cfgPort=null;cfgReadLoop=null;}}$('cfgPassword').value='';cfgStatus('Disconnected');}
$('cfgConnect').onclick=()=>cfgRun(async()=>{if(transport)throw Error('Disconnect flasher first');try{cfgPort=await navigator.serial.requestPort();await cfgPort.open({baudRate:115200});cfgReader=cfgPort.readable.getReader();cfgWriter=cfgPort.writable.getWriter();cfgReadLoop=cfgReadLines();await cfgGet();}catch(e){try{await cfgDisconnect()}catch{}throw e}});
for(const id of ['portableFile','portableConfirm'])$(id).addEventListener('change',refresh);
const portableProgress=(done,size)=>cfgStatus('Transferring watch settings · '+done+' / '+size+' bytes');
$('portableExport').onclick=()=>cfgRun(async()=>{
 cfgStatus('Preparing portable watch settings…');
 const data=await readPortable(cfgRequest,portableProgress);
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json'}));
 const link=document.createElement('a');link.href=url;link.download='protonlink-watch-settings.json';link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
 cfgStatus('Settings exported. This file includes custom titles and names, but no Wi-Fi settings.');
});
$('portableImport').onclick=()=>cfgRun(async()=>{
 const file=$('portableFile').files[0];
 if(!file||!$('portableConfirm').checked)return;
 if(file.size>MAX_PORTABLE)throw Error('Settings file is too large.');
 const data=parsePortable(await file.text());
 $('portableConfirm').checked=false;
 cfgStatus('Validating portable watch settings…');
 await writePortable(cfgRequest,data,portableProgress);
 $('portableFile').value='';
 cfgStatus('Profile settings saved. Restart the watch to apply the saved watch face.');
});
$('cfgClose').onclick=()=>cfgRun(cfgDisconnect);
$('cfgRead').onclick=()=>cfgRun(cfgGet);
$('cfgMode').onchange=()=>{$('cfgPasswordRow').hidden=$('cfgMode').value!=='replace';if($('cfgMode').value!=='replace')$('cfgPassword').value='';};
$('cfgSave').onclick=()=>cfgRun(async()=>{const mode=$('cfgMode').value,ssid=$('cfgSsid').value,url=$('cfgUrl').value,password=$('cfgPassword').value;
const length=v=>new TextEncoder().encode(v).length;
const validURL=/^http:\/\/[A-Za-z0-9.:[\]\-]+\/status$/.test(url)&&length(url)<=255;
if(!ssid||length(ssid)>32||!validURL||mode==='replace'&&(length(password)<8||length(password)>63)){
 $('cfgPassword').value='';throw Error('Check the Wi-Fi name, password, and http://host/status address.');
}cfgStatus('Saving settings to watch...');try{const r=await cfgRequest('set',{ssid,url,password_mode:mode,...(mode==='replace'?{password}:{})});if(r.state!=='saved_restart_required')throw Error(r.state);cfgStatus('Saved. Restart watch to apply the connection.');}finally{$('cfgPassword').value='';}});
$('cfgRestart').onclick=()=>cfgRun(async()=>{const r=await cfgRequest('restart');if(r.state!=='restarting')throw Error(r.state);try{await cfgDisconnect()}catch{}cfgStatus('Restart requested. Reconnect after the watch boots.');});

if(serialAvailable()) navigator.serial.addEventListener('disconnect',event=>{
 const device=event.port||event.target;
 if(device===transport?.device||device===cfgPort){
  backupOK=false;$('saved').checked=false;$('skipBackup').checked=false;
  $('cfgPassword').value='';
  if(device===transport?.device){loader=null;capacity=0;status('USB DISCONNECTED','Reconnect before continuing. If a write was in progress, use the documented recovery path.');}
  else cfgStatus('USB disconnected; close this session and reconnect.');
  refresh();
 }
});
if(!serialAvailable()){status('WEB SERIAL UNAVAILABLE');log('Open this page in desktop Chrome or Edge in a secure top-level context.');}
refresh();
