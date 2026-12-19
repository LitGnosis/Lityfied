import {createHash} from 'node:crypto';
import {lstat, mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const publicRoot = await realpath(path.join(root, 'public'));
const buildParent = await realpath(path.join(root, 'ops/media-pages'));
if (buildParent !== path.join(root, 'ops/media-pages')) throw new Error('Unsafe output parent');
const output = path.join(buildParent, 'out');
const files = {
 'universe/the-borrowed-door.mp4': 'ec3356238def6b439c0eb6af3cdcbd8f9814f948a2f98c1353a0db57b5d0a235',
 'universe/the-borrowed-door-en.vtt': 'e560e4fb8d7d2c3a38cfab29e2bde256025bb2c800654ee55f1693967f4fb147',
 'universe/lityfied-studio-ident.mp4': '6185aca74c0c2ce6f9bb6e17ad0818ad3e4b203584f51255d3565862bba53fdc',
 'universe/lityfied-studio-ident-en.vtt': '0e726ed4b869eeabf21d9c5b74c4c7fcd4d7c011ff3778ea3628c48e4d3d10df',
 'universe/friday-lore/vespera-and-the-seventh-window/short.mp4': '555fcb206e1926aa59e50e3b87a856485004cdaf92a1cf31a9617cdd738dc44e',
 'universe/friday-lore/vespera-and-the-seventh-window/en.vtt': 'd01fca91427145c6f1dc98d3adbf3ab2f765509481d388c7a04b2934824a44f3',
};
try { await lstat(output); throw new Error('Output already exists; remove only the previous generated output to rebuild.'); }
catch (e) { if (e.code !== 'ENOENT') throw e; }
const stage = await mkdtemp(path.join(buildParent, '.build-'));
try {
 for (const [name, expected] of Object.entries(files)) {
  const src = path.join(publicRoot, name);
  const st = await lstat(src);
  if (await realpath(src) !== src || !st.isFile() || !st.size || st.size > 25*1024*1024) throw new Error('Invalid or oversized asset: ' + name);
  const bytes = await readFile(src);
  if (createHash('sha256').update(bytes).digest('hex') !== expected) throw new Error('Asset changed; re-review required: ' + name);
  const dest = path.join(stage, name);
  await mkdir(path.dirname(dest), {recursive: true});
  await writeFile(dest, bytes, {flag:'wx'});
 }
 // No index, API, SPA fallback, worker, or website mirror.
 await writeFile(path.join(stage, '404.html'), '<!doctype html><title>Not found</title><h1>Media asset not found</h1>\n');
 await writeFile(path.join(stage, '_headers'), '/*\n  X-Content-Type-Options: nosniff\n  X-Robots-Tag: noindex, nofollow\n');
 await rename(stage, output);
 console.log('Packaged 6 reviewed public media assets and 2 static controls.');
} finally { await rm(stage, {recursive:true,force:true}); }
