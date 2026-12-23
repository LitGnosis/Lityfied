import {mkdtempSync,readFileSync,mkdirSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const temp=mkdtempSync(join(tmpdir(),'lityfied-pose-runtime-'));
const output=join(root,'public/pose-capture/vendor');
const expected='ded88066798a9686274576283b774a96d4d41a7a9e0b0cc2e25574dee634bc2b04f9abde253c84550c991ce95019036c8cafa0447ce47fdab4f02f7d426d8ad1';
try{
 const archive=join(temp,'mediapipe-tasks-vision-0.10.32.tgz');
 execFileSync('npm',['pack','@mediapipe/tasks-vision@0.10.32','--registry=https://registry.npmjs.org','--cache',join(temp,'cache'),'--pack-destination',temp,'--ignore-scripts','--fetch-retries=1'],{stdio:'inherit'});
 if(createHash('sha512').update(readFileSync(archive)).digest('hex')!==expected)throw Error('MediaPipe runtime integrity failed.');
 execFileSync('tar',['-xzf',archive,'-C',temp,'package/vision_bundle.mjs','package/wasm/vision_wasm_internal.js','package/wasm/vision_wasm_internal.wasm']);
 mkdirSync(join(output,'wasm'),{recursive:true});
 for(const file of ['vision_bundle.mjs','wasm/vision_wasm_internal.js','wasm/vision_wasm_internal.wasm'])copyFileSync(join(temp,'package',file),join(output,file));
 console.log('Pinned official MediaPipe runtime installed. Model is not bundled.');
}finally{rmSync(temp,{recursive:true,force:true});}
