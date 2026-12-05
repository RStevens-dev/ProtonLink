export {ESPLoader, Transport} from 'esptool-js';
export {default as JSZip} from 'jszip';
import {md5} from '@noble/hashes/legacy';
import {bytesToHex} from '@noble/hashes/utils';

// MD5 is required only by ESP-IDF's table format and the flasher's device CRC check.
export const md5Bytes = bytes => bytesToHex(md5(bytes));
