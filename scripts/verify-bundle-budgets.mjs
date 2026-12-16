import {readFileSync,readdirSync} from 'node:fs';
import {basename,resolve,sep} from 'node:path';
import {gzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';

export const DEFAULT_BUNDLE_BUDGETS=Object.freeze({
 editor:Object.freeze({bytes:800_000,gzipBytes:250_000}),
 viewport:Object.freeze({bytes:1_900_000,gzipBytes:500_000}),
 player:Object.freeze({bytes:3_300_000,gzipBytes:800_000}),
});

function editorEntryPath(root){
 const html=readFileSync(resolve(root,'index.html'),'utf8');
 const scripts=[...html.matchAll(/<script\b([^>]*)\bsrc=["']([^"']+)["'][^>]*>/gi)];
 const moduleScripts=scripts.filter(([,attributes])=>/\btype=["']module["']/i.test(attributes));
 if(moduleScripts.length!==1)throw Error('Expected exactly one editor module entry in index.html');
 const source=moduleScripts[0][2];
 let url;
 try{url=new URL(source,'https://game-studio.invalid');}catch{throw Error('Invalid editor module entry URL');}
 if(url.origin!=='https://game-studio.invalid'||url.search||url.hash||!url.pathname.startsWith('/assets/'))
  throw Error('Editor module entry must be a local asset');
 const base=resolve(root),file=resolve(base,'.'+decodeURIComponent(url.pathname));
 if(!file.startsWith(base+sep))throw Error('Editor module entry escapes the build directory');
 return file;
}

function measure(path){
 const bytes=readFileSync(path);
 return {file:basename(path),bytes:bytes.byteLength,gzipBytes:gzipSync(bytes).byteLength};
}

function assertBudget(name,measurement,budget){
 if(!Number.isInteger(budget?.bytes)||budget.bytes<1||!Number.isInteger(budget?.gzipBytes)||budget.gzipBytes<1)
  throw Error('Invalid '+name+' bundle budget');
 if(measurement.bytes>budget.bytes)
  throw Error(name+' bundle exceeds its uncompressed budget ('+measurement.bytes+' > '+budget.bytes+' bytes)');
 if(measurement.gzipBytes>budget.gzipBytes)
  throw Error(name+' bundle exceeds its gzip budget ('+measurement.gzipBytes+' > '+budget.gzipBytes+' bytes)');
}

export function verifyBundleBudgets(editorRoot,playerPath,budgets=DEFAULT_BUNDLE_BUDGETS){
 const editor=measure(editorEntryPath(editorRoot));
 const assets=resolve(editorRoot,'assets');
 const viewportChunks=readdirSync(assets).filter(file=>/^viewport-[\w-]+\.js$/.test(file));
 if(viewportChunks.length!==1)throw Error('Expected exactly one deferred viewport chunk');
 const html=readFileSync(resolve(editorRoot,'index.html'),'utf8');
 const staticAssetTags=[...html.matchAll(/<(?:script|link)\b[^>]*>/gi)].map(([tag])=>tag);
 if(staticAssetTags.some(tag=>tag.includes(viewportChunks[0])))
  throw Error('Deferred viewport chunk must not be statically referenced by index.html');
 const viewport=measure(resolve(assets,viewportChunks[0]));
 const player=measure(resolve(playerPath));
 assertBudget('Editor',editor,budgets.editor);
 assertBudget('Editor viewport',viewport,budgets.viewport);
 assertBudget('Standalone player',player,budgets.player);
 return {version:1,editor,viewport,player,budgets};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [editorRoot='dist',playerPath='src/generated/player-source.txt']=process.argv.slice(2);
 if(process.argv.length>4)throw Error('Usage: node scripts/verify-bundle-budgets.mjs [editor-build-directory] [standalone-player-file]');
 const result=verifyBundleBudgets(editorRoot,playerPath);
 console.log(JSON.stringify(result,null,2));
}
