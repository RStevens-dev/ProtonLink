import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {JSZip,md5Bytes} from './vendor/usb.js';
import {openWatchZip,partitionLayout,releaseHash,WATCH_ZIP} from './package.js';

const TABLE="partition_table/partition-table.bin", BOOT="bootloader/bootloader.bin", APP="protonlink_watch.bin";
const sums=bytes=>createHash('sha256').update(bytes).digest('hex')+'  '+WATCH_ZIP+'\n';

function binaryTable({factory=0x50000,nvs=0x40000,app=0x400000}={}){
  const table=Buffer.alloc(0xc00,255);
  const entries=[[1,2,0x9000,nvs],[1,1,0x49000,0x1000],[0,0,factory,app]];
  entries.forEach(([type,subtype,offset,size],i)=>{
    const a=i*32;table.writeUInt16LE(0x50aa,a);table[a+2]=type;table[a+3]=subtype;
    table.writeUInt32LE(offset,a+4);table.writeUInt32LE(size,a+8);
  });
  table.writeUInt16LE(0xebeb,96);
  createHash('md5').update(table.subarray(0,96)).digest().copy(table,112);
  return table;
}

async function makeZip({table=binaryTable(),map={"0x0":BOOT,"0x8000":TABLE,"0x50000":APP},
                        chip="esp32s3",app=Uint8Array.of(0xe9)}={}){
  const zip=new JSZip();
  zip.file(BOOT,Uint8Array.of(0xe9));zip.file(TABLE,table);zip.file(APP,app);
  zip.file("flasher_args.json",JSON.stringify({flash_files:map,extra_esptool_args:{chip},
    flash_settings:{flash_mode:"dio",flash_freq:"80m",flash_size:"16MB"}}));
  return zip.generateAsync({type:'uint8array',compression:'DEFLATE'});
}
const read=(bytes,overrides={})=>openWatchZip({bytes,name:WATCH_ZIP,checksums:sums(bytes),JSZip,md5:md5Bytes,...overrides});

test('published-style zip must match the digest and clean supported flash map',async()=>{
  const bytes=await makeZip();
  const plan=await read(bytes);
  assert.deepEqual(plan.images.map(x=>x.address),[0,0x8000,0x50000]);
  assert.equal(plan.warning,'');
  await assert.rejects(read(bytes,{checksums:'0'.repeat(64)+'  '+WATCH_ZIP}),/SHA-256 mismatch/);
  await assert.rejects(read(bytes,{name:'Other.zip'}),/original Watch ZIP filename/);
  assert.throws(()=>releaseHash(sums(bytes)+sums(bytes),WATCH_ZIP),/Expected one/);
});

test('stale and arbitrary offsets, wrong chip, and oversized app images are blocked',async()=>{
  await assert.rejects(read(await makeZip({map:{"0x0":BOOT,"0x8000":TABLE,"0x10000":APP}})),/factory partition/);
  await assert.rejects(read(await makeZip({map:{"0x0":BOOT,"0x8000":TABLE,"0x50000":"../"+APP}})),/Unexpected image/);
  await assert.rejects(read(await makeZip({chip:"esp32c3"})),/ESP32-S3 packages/);
  await assert.rejects(read(await makeZip({table:binaryTable({app:0x1000}),app:new Uint8Array(0x1001)})),/oversized/);
});

test('invalid partition checksum and overlap fail; valid settings migration is advisory',async()=>{
  const bad=binaryTable();bad[20]^=1;
  assert.throws(()=>partitionLayout(bad,md5Bytes),/checksum failed/);
  assert.throws(()=>partitionLayout(binaryTable({factory:0x10000}),md5Bytes),/Overlapping/);
  const changed=await read(await makeZip({table:binaryTable({nvs:0x10000,factory:0x20000,app:0x10000}),
                                         map:{"0x0":BOOT,"0x8000":TABLE,"0x20000":APP}}));
  assert.match(changed.warning,/Back up the watch/);
  assert.equal(changed.images[2].address,0x20000);
});
