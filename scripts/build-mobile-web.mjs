// Separate native export of the existing adult-only Illumination tools.
import { access, lstat, copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await readFile(join(root, 'capacitor.config.json'), 'utf8'));
if (config.webDir !== 'dist' || config.server?.url) throw new Error('Native packaging requires the bundled dist with no remote server');
const output = join(root, 'dist');
const assets = join(output, 'illumination');
const source = join(root, 'public', 'illumination');
const packageMarker = '.lityfied-mobile-export';
const required = ['app-icon-192.png', 'app-icon-512.png', 'quiz.css', 'quiz.js', 'tracker.css', 'tracker.js'];
const expectedRoot = new Set([packageMarker, 'illumination', 'index.html']);
const expectedAssets = new Set([...required, 'index.html', 'tracker.html', 'quiz-config.js', 'passport-adapter.js', 'privacy.html']);
const directoryEntries = async (path) => {
  try { return await readdir(path, { withFileTypes: true }); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
};
const outputStat = await lstat(output).catch((error) => { if (error.code === 'ENOENT') return null; throw error; });
if (outputStat && !outputStat.isDirectory()) throw new Error('dist must be a real directory, not a symlink');
const existing = await directoryEntries(output);
if (existing.length) {
  const marker = existing.find(({ name }) => name === packageMarker);
  if (!marker?.isFile() || await readFile(join(output, packageMarker), 'utf8') !== 'adult-illumination-native-v1\n') {
    throw new Error('Refusing to overwrite a dist folder that is not owned by this exporter');
  }
  if (existing.some((entry) => !expectedRoot.has(entry.name) || (entry.name === 'illumination' ? !entry.isDirectory() : !entry.isFile()))
    || (await directoryEntries(assets)).some((entry) => !expectedAssets.has(entry.name) || !entry.isFile())) {
    throw new Error('Unexpected content in dist; clear the generated export before packaging');
  }
}
for (const name of [...required, 'index.html', 'tracker.html']) await access(join(source, name));
const base = await readFile(join(source, 'index.html'), 'utf8');
const tracker = await readFile(join(source, 'tracker.html'), 'utf8');
const offline = (markup) => markup
  .replace(/<link\s+rel="manifest"[^>]*>\s*/g, '')
  .replace(/<script\s+(?:defer\s+)?src="\/illumination\/install\.js"(?:\s+defer)?><\/script>\s*/g, '');
const quiz = offline(base)
  .replace('href="/embed/ritual">Daily Ritual', 'href="/illumination/privacy.html">App privacy')
  .replace(/<section id="books"[\s\S]*?<\/section>/, '<section id="books" hidden style="display:none"></section>');
// The stock quiz expects a book-link target only if checkout is configured.
// We never pass hosted checkout, outside signup, or any newsletter API into this native export.
if (!quiz.includes('href="/illumination/privacy.html"') || /buy\.stripe\.com|embed\/ritual|install\.js/.test(quiz) || !quiz.includes('id="books" hidden style="display:none"')) {
  throw new Error('Illumination HTML changed: review native fuse and checkout isolation before packaging');
}
await mkdir(assets, { recursive: true });
await writeFile(join(output, packageMarker), 'adult-illumination-native-v1\n');
for (const file of required) await copyFile(join(source, file), join(assets, file));
await writeFile(join(assets, 'quiz-config.js'), 'export const settings = Object.freeze({emailDelivery: null, hostedSignup: null, bundle: null});\n');
await writeFile(join(assets, 'passport-adapter.js'), "export async function awardForThisSite() { return 'not-applicable'; }\n");
await writeFile(join(output, 'index.html'), quiz);
await writeFile(join(assets, 'index.html'), quiz);
await writeFile(join(assets, 'tracker.html'), offline(tracker));
await writeFile(join(assets, 'privacy.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#f5b041"><title>App privacy · Illumination</title><link rel="stylesheet" href="/illumination/quiz.css"></head><body><main class="layout"><h1>App privacy</h1><p>Quiz answers stay in the current session. Tracker check-ins stay on this device. The packaged tools do not require an account, transmit answers, include analytics, or sync the Passport. Sharing your result or opening an outside site is optional and uses that app or site’s privacy rules.</p><p><a href="/illumination/index.html">Back to Illumination</a></p><p><a href="https://lityfied.com/policies#privacy">Studio privacy policy</a></p></main></body></html>\n`);
console.log('Built the adult-only Illumination native web bundle at dist/');
