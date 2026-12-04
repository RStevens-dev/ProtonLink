import {readFileSync,writeFileSync} from 'node:fs';
const path=new URL('./vendor/usb.js.LEGAL.txt',import.meta.url);
writeFileSync(path,readFileSync(path,'utf8').replace(/[ \t]+$/gm,''));
