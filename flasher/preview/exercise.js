import {JSZip,md5Bytes} from './vendor/usb.js';
import {sha256,WATCH_ZIP} from './package.js';

const $=id=>document.getElementById(id);
function useFile(id,name,type,data){
  const transfer=new DataTransfer();
  transfer.items.add(new File([data],name,{type}));
  $(id).files=transfer.files;
  return $(id).onchange();
}
async function demoZip(moved=false){
  const table=new Uint8Array(0xc00).fill(255), view=new DataView(table.buffer);
  const factory=moved?0x20000:0x50000;
  const rows=[[1,2,0x9000,moved?0x10000:0x40000],[1,1,moved?0x19000:0x49000,0x1000],[0,0,factory,0x400000]];
  rows.forEach(([type,subtype,start,size],i)=>{
    const p=i*32;view.setUint16(p,0x50aa,true);table[p+2]=type;table[p+3]=subtype;
    view.setUint32(p+4,start,true);view.setUint32(p+8,size,true);
  });
  view.setUint16(96,0xebeb,true);
  const digest=md5Bytes(table.subarray(0,96));
  for(let i=0;i<16;i++)table[112+i]=parseInt(digest.slice(i*2,i*2+2),16);
  const boot='bootloader/bootloader.bin', part='partition_table/partition-table.bin', app='protonlink_watch.bin';
  const zip=new JSZip();
  // Recognizable flash-image byte for format validation, but deliberately non-bootable.
  zip.file(boot,Uint8Array.of(0xe9));zip.file(part,table);zip.file(app,Uint8Array.of(0xe9));
  zip.file('flasher_args.json', JSON.stringify({flash_files:{'0x0':boot,'0x8000':part,['0x'+factory.toString(16)]:app},
    extra_esptool_args:{chip:'esp32s3'},flash_settings:{flash_mode:'dio',flash_freq:'80m',flash_size:'16MB'}}));
  return zip.generateAsync({type:'uint8array'});
}

for(const [id,moved] of [['demoNormal',false],['demoMoved',true]]){
  $(id).onclick=async()=>{
    if($('zip').disabled||$('demoNormal').disabled)return;
    $('demoNormal').disabled=$('demoMoved').disabled=true;
    try{
      const data=await demoZip(moved);
      await useFile('zip',WATCH_ZIP,'application/zip',data);
      await useFile('sums','SHA256SUMS.txt','text/plain',(await sha256(data))+'  '+WATCH_ZIP+'\n');
      $('demoResult').textContent=moved?'Alternate-layout exercise loaded. Review the settings advisory.':'Standard-layout exercise loaded.';
    }catch{$('demoResult').textContent='Could not load the exercise. Reload to retry.';}
    finally{$('demoNormal').disabled=$('demoMoved').disabled=false;}
  };
}
