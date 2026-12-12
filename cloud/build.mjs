import {build} from 'esbuild';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname);
await build({entryPoints:[resolve(root,'worker.mjs')],bundle:true,platform:'browser',format:'esm',target:'es2022',loader:{'.html':'text'},outfile:resolve(root,'dist/server/index.js')});
