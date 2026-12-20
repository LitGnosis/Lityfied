import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const core=readFileSync(new URL('./lantern-valley-engine.mjs',import.meta.url),'utf8').replace(/^export /gm,'');
const ui=readFileSync(new URL('./lantern-valley-runtime.js.in',import.meta.url),'utf8');
const content="(()=>{'use strict';\n"+core+'\n'+ui+'\n})();\n';
const path=new URL('../public/family/lantern-valley-racers/',import.meta.url);
if(process.argv.includes('--write'))writeFileSync(new URL('valley.js',path),content);
else if(content!==readFileSync(new URL('valley.js',path),'utf8'))throw Error('Checked-in family script differs from authored script');
console.log('sha256-'+createHash('sha256').update(content).digest('base64'));
