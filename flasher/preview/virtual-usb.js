import {JSZip,md5Bytes} from './usb-bundle.js';
export {JSZip,md5Bytes};

// Model writes only to this tab's RAM. There is no physical port or radio.
const bytes=new Uint8Array(16*1024*1024).fill(255);
bytes.fill(0xa5,0x9000,0x49000);
export class Transport {
  constructor(device){this.device=device;}
  async disconnect(){}
}

export class ESPLoader {
  async main(){return 'ESP32-S3 (simulated)';}
  async detectFlashSize(){return '16MB';}
  async after(){}
  async readFlash(start,len,progress){
    if(start<0||len<0||start+len>bytes.length)throw Error('Virtual flash range is invalid');
    progress(new Uint8Array(),len,len);
    return bytes.slice(start,start+len);
  }
  async writeFlash({fileArray,eraseAll,calculateMD5Hash,reportProgress}){
    if(eraseAll)throw Error('Mass erase is not permitted in this preview');
    for(const [i, image] of fileArray.entries()){
      const {address,data}=image;
      if(address<0||address+data.length>bytes.length)throw Error('Virtual flash range is invalid');
      const expected=calculateMD5Hash(data);
      bytes.set(data,address);
      if(calculateMD5Hash(bytes.subarray(address,address+data.length))!==expected)
        throw Error('Virtual flash verification failed');
      reportProgress(i,data.length,data.length);
    }
  }
}
