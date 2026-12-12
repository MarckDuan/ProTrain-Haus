import {build} from 'esbuild';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
const root=resolve(import.meta.dirname),repo=resolve(root,'..'),generated=resolve(root,'dist/brand-assets.mjs');
// Clean root build only; no production source/image modifications. Never configure a live WhatsApp number.
if(existsSync(resolve(repo,'astro.config.mjs'))){
 execFileSync('npm',['run','build'],{cwd:repo,env:{...process.env,PUBLIC_WHATSAPP_NUMBER:''},stdio:'inherit'});
 execFileSync('python',['brand-pack.py',resolve(repo,'dist'),generated],{cwd:root,stdio:'inherit'});
}else if(!existsSync(generated))throw Error('Build from the GitHub development source or use the exact generated delivery artifact');
await build({entryPoints:[resolve(root,'worker.mjs')],bundle:true,platform:'browser',format:'esm',target:'es2022',loader:{'.html':'text','.css':'text','.guidejs':'text'},outfile:resolve(root,'dist/server/index.js')});
const bundle=readFileSync(resolve(root,'dist/server/index.js')),compressed=gzipSync(bundle).length;
console.log('Worker bundle bytes',bundle.length,'gzip',compressed);
if(compressed>2900000)throw Error('Conservative compressed Worker size budget exceeded; do not publish');
