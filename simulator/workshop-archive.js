/* The regular, uncompressed ProtonLink review-share ZIP. Never extract file paths. */
(function(global){
  'use strict';
  const entries=[['manifest.json',4096],['workshop.json',16_000_000],['proofs/pack-controls.png',2_000_000]];
  const MAX_ZIP=18_100_000;
  const invalid=()=>new Error('Invalid or unsupported ProtonLink review ZIP.');
  const utf8=()=>new TextDecoder('utf-8',{fatal:true});
  const table=Uint32Array.from({length:256},(_,i)=>{
    for(let b=0;b<8;b++)i=(i>>>1)^((i&1)?0xedb88320:0);
    return i>>>0;
  });
  const crc=values=>{
    let i=0xffffffff;
    for(const value of values)i=(i>>>8)^table[(i^value)&255];
    return (i^0xffffffff)>>>0;
  };
  function unpack(buffer){
    const data=new Uint8Array(buffer), v=new DataView(buffer), end=data.length-22;
    const u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);
    if(data.length>MAX_ZIP||end<0||u32(end)!==0x06054b50||
       u16(end+4)||u16(end+6)||u16(end+8)!==3||u16(end+10)!==3||u16(end+20))
      throw invalid();
    const start=u32(end+16), length=u32(end+12);
    if(start+length!==end)throw invalid();
    let c=start,l=0;
    const opened=[];
    for(const [name,limit] of entries){
      const n=name.length;
      if(c+46+n>end||l+30+n>start||u32(c)!==0x02014b50||u32(l)!==0x04034b50||
         u16(c+6)!==20||u16(l+4)!==20||u16(c+8)||u16(l+6)||u16(c+10)||u16(l+8)||
         u16(c+28)!==n||u16(l+26)!==n||u16(c+30)||u16(c+32)||u16(c+34)||u16(l+28)||
         (u32(c+38)>>>28)===10||u32(c+42)!==l)
        throw invalid();
      const bytes=u32(c+24),sum=u32(c+16),from=l+30+n;
      if(!bytes||bytes>limit||from+bytes>start||bytes!==u32(c+20)||
         bytes!==u32(l+18)||bytes!==u32(l+22)||sum!==u32(l+14)||
         [...name].some((ch,i)=>ch.charCodeAt(0)!==data[c+46+i]||ch.charCodeAt(0)!==data[l+30+i]))
        throw invalid();
      const member=data.subarray(from,from+bytes);
      if(crc(member)!==sum)throw invalid();
      opened.push(member);
      c+=46+n;
      l=from+bytes;
    }
    if(c!==end||l!==start)throw invalid();
    const [meta,workshop,proof]=opened;
    const manifest=JSON.parse(utf8().decode(meta));
    if(!manifest||Object.keys(manifest).sort().join(',')!=='format,proof,proofKind,version,workshop'||
       manifest.format!=='protonlink-review-share'||manifest.version!==1||
       manifest.workshop!==entries[1][0]||manifest.proof!==entries[2][0]||
       manifest.proofKind!=='editor-pack-rehearsal')throw invalid();
    const raw=utf8().decode(workshop), result=JSON.parse(raw);
    if(result?.format!=='protonlink-workshop'||result.version!==1)throw invalid();
    return {raw,proof};
  }
  async function read(file){
    const zip=new Uint8Array(await file.slice(0,4).arrayBuffer());
    if(zip[0]!==80||zip[1]!==75||zip[2]!==3||zip[3]!==4){
      if(file.size>16_000_000)throw Error('Project or workshop exceeds 16 MB.');
      return file.text();
    }
    if(file.size>MAX_ZIP)throw invalid();
    let bitmap;
    try {
      const result=unpack(await file.arrayBuffer());
      const proofView=new DataView(result.proof.buffer,result.proof.byteOffset,result.proof.byteLength);
      if(proofView.byteLength<33||proofView.getUint32(0)!==0x89504e47||proofView.getUint32(4)!==0x0d0a1a0a||
         proofView.getUint32(8)!==13||proofView.getUint32(12)!==0x49484452||
         proofView.getUint32(16)!==665||proofView.getUint32(20)!==610)throw invalid();
      bitmap=await global.createImageBitmap(new Blob([result.proof],{type:'image/png'}));
      if(bitmap.width!==665||bitmap.height!==610)throw invalid();
      return result.raw;
    } catch {
      throw invalid();
    } finally {bitmap?.close();}
  }
  global.ProtonLinkReviewArchive=Object.freeze({read});
})(globalThis);

