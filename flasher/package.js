/* Structure checks here mirror scripts/verify_release.py for browser installs. */
export const WATCH_ZIP = "ProtonLink-Watch-ESP32-S3.zip";
export const MAX_ZIP = 16 * 1024 * 1024;
export const SETTINGS_WARNING = "This layout differs from Beta 1. Flashing may overwrite or make saved Wi-Fi and track settings unavailable. Back up the watch before continuing.";
const BOOT = "bootloader/bootloader.bin";
const TABLE = "partition_table/partition-table.bin";
const APP = "protonlink_watch.bin";
const TABLE_AT = 0x8000, SECTOR = 0x1000, LIMIT = 0x1000000, TABLE_BYTES = 0xc00;

function fail(message) { throw new Error(message); }
export const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("");
export async function sha256(bytes) {
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
}

export function releaseHash(manifest, name) {
  if (name !== WATCH_ZIP) fail("Select the original Watch ZIP filename from GitHub Releases.");
  const hashes = manifest.split(/\r?\n/).flatMap(line => {
    const m = /^([\da-f]{64})[ \t]+\*?([^ \t]+)[ \t]*$/i.exec(line);
    return m?.[2] === name ? [m[1].toLowerCase()] : [];
  });
  if (hashes.length !== 1) fail("Expected one Watch ZIP entry in the release checksum file.");
  return hashes[0];
}

export function partitionLayout(bytes, md5) {
  if (bytes.length !== TABLE_BYTES) fail("Unexpected ESP-IDF partition table size.");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const partitions = [];
  let checksum = false;
  for (let i=0;i<bytes.length;i+=32) {
    const magic=view.getUint16(i,true);
    if (magic===0xebeb && bytes.subarray(i+2,i+16).every(n=>n===255)) {
      if (md5(bytes.subarray(0,i)) !== hex(bytes.subarray(i+16,i+32))) fail("Partition table checksum failed.");
      if (!bytes.subarray(i+32).every(n=>n===255)) fail("Unexpected data after partition table checksum.");
      checksum=true;
      break;
    }
    if (magic!==0x50aa) fail("Invalid partition entry or missing partition checksum.");
    const type=bytes[i+2], subtype=bytes[i+3];
    const start=view.getUint32(i+4,true), size=view.getUint32(i+8,true);
    const end=start+size, align=type===0?0x10000:SECTOR;
    if (start<TABLE_AT+SECTOR || start%align || !size || size%SECTOR || end>LIMIT)
      fail("Partition range or alignment is invalid.");
    partitions.push({type,subtype,start,end});
  }
  if (!checksum) fail("Missing partition table checksum.");
  partitions.sort((a,b)=>a.start-b.start);
  if (partitions.some((p,i)=>i>0&&partitions[i-1].end>p.start)) fail("Overlapping partitions.");
  const factories=partitions.filter(p=>p.type===0&&p.subtype===0);
  if (factories.length!==1) fail("Expected exactly one factory application partition.");
  const warning=partitions.some(p=>p.type===1&&p.subtype===2&&p.start===0x9000&&p.end===0x49000)
    ? "" : SETTINGS_WARNING;
  return {factory:factories[0],warning};
}

function flashOffsets(manifest) {
  const map=manifest.flash_files, fs=manifest.flash_settings;
  if (manifest.extra_esptool_args?.chip!=="esp32s3") fail("This installer supports only ESP32-S3 packages.");
  if (!map || typeof map!=="object" || Array.isArray(map)) fail("Missing flash_files in flasher_args.json.");
  const seen=new Map();
  for (const [at,name] of Object.entries(map)) {
    const offset=Number(at);
    if (!/^0x[\da-f]+$/i.test(at)||!Number.isSafeInteger(offset)||offset%SECTOR||
        offset>=LIMIT||![BOOT,TABLE,APP].includes(name)||seen.has(name)||[...seen.values()].includes(offset))
      fail("Unexpected image name or offset in the flash map.");
    seen.set(name,offset);
  }
  if (seen.get(BOOT)!==0 || seen.get(TABLE)!==TABLE_AT || !seen.has(APP))
    fail("Bootloader, partition table or factory image does not match the supported map.");
  if (fs?.flash_size!=="16MB" || !["dio","qio","dout","qout"].includes(fs.flash_mode) ||
      !["20m","26m","40m","80m"].includes(fs.flash_freq))
    fail("Unexpected flash settings for this watch release.");
  return {seen,settings:{flashMode:fs.flash_mode,flashSize:fs.flash_size,flashFreq:fs.flash_freq}};
}

export async function openWatchZip({bytes,name,checksums,JSZip,md5}) {
  if (bytes.byteLength>MAX_ZIP) fail("Watch ZIP is larger than the supported 16 MiB.");
  if (await sha256(bytes)!==releaseHash(checksums,name))
    fail("SHA-256 mismatch. Download the ZIP and checksum file from the same release.");
  const zip=await JSZip.loadAsync(bytes);
  async function member(name,limit,as="uint8array") {
    const item=zip.file(name);
    // JSZip 3.10.1 exposes the central-directory size here. Check it before
    // decompression, and fail closed if the pinned API changes.
    const size=item?._data?.uncompressedSize;
    if (!Number.isSafeInteger(size)||size<1||size>limit||item.unsafeOriginalName!==name)
      fail("Missing, unsafe or oversized archive member: "+name);
    const content=await new Promise((resolve,reject)=>{
      const output=new Uint8Array(size);
      let used=0;
      const stream=item.internalStream("uint8array");
      stream.on("data",chunk=>{
        if (used+chunk.length>output.length) {
          stream.pause();
          reject(new Error("Archive member exceeds declared size: "+name));
          return;
        }
        output.set(chunk,used);
        used+=chunk.length;
      }).on("error",reject).on("end",()=>{
        if(used!==size) reject(new Error("Uncompressed archive size mismatch: "+name));
        else resolve(output);
      });
      stream.resume();
    });
    return as==="string"?new TextDecoder("utf-8",{fatal:true}).decode(content):content;
  }
  const manifest=JSON.parse(await member("flasher_args.json",16*1024,"string"));
  const {seen,settings}=flashOffsets(manifest);
  const table=await member(TABLE,TABLE_BYTES);
  const {factory,warning}=partitionLayout(table,md5);
  if (seen.get(APP)!==factory.start) fail("App offset does not match its factory partition.");
  const boot=await member(BOOT,TABLE_AT);
  const app=await member(APP,factory.end-factory.start);
  if (boot[0]!==0xe9 || app[0]!==0xe9) fail("Missing ESP image header.");
  const images=[[BOOT,boot],[TABLE,table],[APP,app]].map(([path,data])=>({path,data,address:seen.get(path)}));
  return {images,settings,warning};
}
