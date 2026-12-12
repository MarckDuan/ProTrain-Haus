// Test-only shim for the same store routines in the owner's browser.
import {sha256} from '@noble/hashes/sha256';
import {scrypt} from '@noble/hashes/scrypt';
import {bytesToHex,utf8ToBytes} from '@noble/hashes/utils';
export const randomUUID=()=>crypto.randomUUID();
function decorated(a){a.toString=function(format){if(format==='hex')return bytesToHex(a);if(format==='base64url')return btoa(String.fromCharCode(...a)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');throw Error('Unsupported format');};return a;}
export const randomBytes=n=>decorated(crypto.getRandomValues(new Uint8Array(n)));
export function createHash(name){if(name!=='sha256')throw Error('Unsupported hash');const hash=sha256.create();return {update(value){hash.update(typeof value==='string'?utf8ToBytes(value):value);return this;},digest(format){return decorated(hash.digest()).toString(format);}};}
export const scryptSync=(pw,salt,length)=>scrypt(pw,salt,{N:16384,r:8,p:1,dkLen:length});
export function timingSafeEqual(a,b){if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;}
