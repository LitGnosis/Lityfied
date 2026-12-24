/* The public music synthesis feature was intentionally retired. Its prior
 * generation tests remain in Git history. Test the retirement and retained
 * authorized-audio pathway instead of synthesizing any music. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const studio=read('public/ai-studio/studio.js'),audio=read('public/ai-studio/audio.js'),workspace=read('public/creator-lab/index.html'),app=read('public/creator-lab/app.js'),landing=read('public/creator-lab/landing.html');
test('retired music synthesis module is absent from the public file tree',()=>assert.equal(existsSync(new URL('../public/ai-studio/jingle.js',import.meta.url)),false));
test('AI Studio no longer loads or mounts a music composer',()=>assert.doesNotMatch(studio,/initJingle|jingle\.js|local-jingle|composeJingle/i));
test('authorized local audio mixing, trimming and WAV export remain',()=>{assert.match(audio,/Optional background track/);assert.match(audio,/Trim start/);assert.match(audio,/Render WAV/);assert.match(audio,/Audio stays in this browser/);});
test('existing audio and neural-audio panels remain independent',()=>{assert.match(studio,/audio:\['\.\/audio\.js','initAudio'\]/);assert.match(studio,/import\('\.\/neural-audio\.js'\)/);});
test('audio model status explains manual setup and unsupported devices',()=>{const html=read('public/ai-studio/index.html');assert.match(html,/require manual setup/);assert.match(html,/Desktop recommended/);assert.match(html,/do not run on arrival/);});
test('workspace removes all stale public recovery controls and hosted cloud calls',()=>{assert.doesNotMatch(workspace,/id="cloud(?:Bar|Status|Recovery|Restore|Connect)"/);assert.match(workspace,/Local project controls/);assert.doesNotMatch(app,/cloudCall|cloudEndpoint|cloudActive|\/creator-lab\/api/);});
test('workspace still has local project create, backup, import and editor controls',()=>{assert.match(workspace,/id="backupAll"/);assert.match(workspace,/id="importButton"/);assert.match(workspace,/id="topNew"/);assert.match(app,/localStorage\.setItem\(STORAGE/);assert.match(workspace,/href="\/creator-lab\/production\.html"/);});
test('Creator Lab advertises local media editing, not music synthesis or auto-posting',()=>{assert.match(landing,/audio editing/);assert.match(landing,/no automatic social posting/);assert.match(landing,/manual model setup/);assert.match(landing,/href="\/creator-lab\/editor"/);assert.match(landing,/href="\/watch\/studio\/create"/);});
test('social, writing and film planning copy describes actual non-hosted boundaries',()=>{assert.match(read('public/creator-lab/social.html'),/No hosted AI footage, automatic captions or live trend feeds/);assert.match(read('public/creator-lab/writing.html'),/No automatic narration is available here/);assert.match(read('public/creator-lab/screenplay.html'),/Planned mastering resolution \(metadata only\)/);});
