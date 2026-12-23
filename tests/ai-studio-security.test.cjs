const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(p,'utf8');
test('AI studio is additive and linked only from adult experiences',()=>{
 const home=read('public/index.html'),creator=read('public/creator-lab/landing.html'),cfg=read('next.config.ts');
 a.match(home,/href="\/ai-studio" data-home-copy="create"/);a.match(creator,/href="\/ai-studio"/);a.match(cfg,/source: '\/ai-studio', destination: '\/ai-studio\/index.html'/);
 for(const p of fs.readdirSync('public/family',{recursive:true}).filter(p=>typeof p==='string'&&p.endsWith('.html')))a.doesNotMatch(read(path.join('public/family',p)),/\/ai-studio|ai-studio\/studio\.js/i);
});
test('AI workspace CSP is route-scoped and denies camera/microphone/payment, remote scripts and frames',()=>{
 const cfg=read('next.config.ts'),scope=cfg.slice(cfg.indexOf("// Dedicated adult workspace"),cfg.indexOf("// Adult-only, explicit local camera start"));
 a.match(scope,/script-src 'self'/);a.match(scope,/connect-src 'self'/);a.match(scope,/frame-ancestors 'none'/);a.match(scope,/camera=\(\), microphone=\(\), geolocation=\(\), payment=\(\)/);a.doesNotMatch(scope,/'unsafe-eval'|https:\/\//);
 const workers=scope.indexOf("...['/ai-studio/local-ml-worker.js', '/ai-studio/neural-audio-worker.js']");a.ok(workers>0);a.doesNotMatch(scope.slice(0,workers),/wasm-unsafe-eval/);a.match(scope.slice(workers),/script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'/);
});
test('customer entry does not contain a model API, external import, credentials or hosted billing',()=>{
 for(const name of ['writing','audio','image','animation','commercial','lore','studio']){
 const s=read('public/ai-studio/'+name+'.js');
 a.doesNotMatch(s,/https:\/\/api\.|https:\/\/cdn\.jsdelivr|sk_live_|sk_test_|whsec_|\bfetch\s*\(\s*['"]https:/i);
 }
 a.equal(fs.existsSync('public/ai-studio/writing-worker.js'),false);
 a.match(read('staged-ai/local-inference/writing.js'),/writing: false, search: false/);
});

test('adult local pose capture is narrowly scoped and camera stays denied elsewhere',()=>{const cfg=read('next.config.ts');const start=cfg.indexOf("// Adult-only, explicit local camera start");const end=cfg.indexOf("// Public immutable-version runtime");const scope=cfg.slice(start,end);a.match(scope,/source: '\/pose-capture\/index.html'/);a.match(scope,/camera=\(self\), microphone=\(\), geolocation=\(\), payment=\(\)/);a.match(scope,/connect-src 'self'/);a.match(scope,/noindex, nofollow/);a.equal((cfg.match(/camera=\(self\)/g)||[]).length,1);for(const p of fs.readdirSync('public/family',{recursive:true}).filter(p=>typeof p==='string'&&p.endsWith('.html')))a.doesNotMatch(read(path.join('public/family',p)),/pose-capture/i);});
