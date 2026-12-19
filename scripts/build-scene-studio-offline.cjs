'use strict';
/* Create one portable local file; no network/service or account is required. */
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../public');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const fail = message => { throw new Error(message); };
if (process.argv.length !== 3 || !/\.html$/i.test(process.argv[2])) {
 console.error('Usage: node scripts/build-scene-studio-offline.cjs /path/to/Scene-Studio.html');
 process.exit(2);
}
const out = path.resolve(process.argv[2]);
if (out === root || out.startsWith(root + path.sep)) fail('Export outside public/ to keep the kit private.');
const style = read('studio-editor/editor.css').replace(/<\/style/gi,'<\\/style');
const assetKeys = [
 '/universe/studio-front/hero-studio.webp',
 '/universe/studio-front/detail-studio.webp'
];
const assets = Object.fromEntries(assetKeys.map(key=>[key,'data:image/webp;base64,'+fs.readFileSync(path.join(root,key.slice(1))).toString('base64')]));
const js = [
 'window.LityfiedLocalPreviewAssets=Object.freeze('+JSON.stringify(assets)+');',
 read('studio-editor/scene-schema.js'),
 read('studio-editor/SceneStudioEditor.js')
].map(script=>script.replace(/<\/script/gi,'<\\/script'));
const doc = read('studio-editor.html')
 .replace(/<head>/i,()=>`<head>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'; object-src 'none'">`)
 .replace(/<link rel="stylesheet" href="\.\/studio-editor\/editor\.css">/i,() => '<style>\n'+style+'\n</style>')
 .replace(/<script\s+[^>]*src="\.\/studio-editor\/(?:scene-schema|SceneStudioEditor)\.js"[^>]*><\/script>\s*/gi,'')
 .replace(/<\/body>/i,()=>js.map(s=>'<script>\n'+s+'\n</script>').join('\n')+'\n</body>');
if (/src="\.\/studio-editor\//i.test(doc) || !doc.includes('window.LityfiedLocalPreviewAssets')) fail('Could not inline editor assets.');
fs.writeFileSync(out,doc,{encoding:'utf8',flag:'wx'});
console.log(`Wrote ${out} (${Buffer.byteLength(doc)} bytes). Open it in a desktop browser.`);
