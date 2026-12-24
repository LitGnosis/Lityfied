const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');const games=['fog-drift','tower-of-illusions','boundary-blitz','sovereign-aura'];
test('all new adult games use original local pages and strict explicitly scoped frame exception',()=>{
 const lobby=read('public/universe/arcade.html'),cfg=read('next.config.ts'),share=read('public/universe/games/shared/arcade-share.js');
 for(const slug of games){const base='public/universe/games/'+slug+'/';const html=read(base+'index.html');assert.ok(html.includes('arcade-share.js'));assert.ok(lobby.includes('/universe/games/'+slug+'/index.html'));assert.doesNotMatch(html,/<script[^>]*src=['"]https?:/i);assert.ok(cfg.includes(slug));assert.ok(fs.statSync(path.join(__dirname,'..',base,'game.js')).size<2*1024*1024)}
 assert.match(cfg,/frame-ancestors \*/);assert.match(cfg,/X-Frame-Options.+DENY/);assert.match(share,/sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"/);assert.doesNotMatch(share,/allow-same-origin/);
 assert.ok(lobby.includes('/lityfied-gaming-arcade/boundary-blitz.html'));
 assert.ok(lobby.includes('/arcade/submit'));
});
test('new family Light-Weaver stays isolated and links only from family hub',()=>{
 const prefix='public/family/lantern-valley-light-weaver/';const html=read(prefix+'index.html'),js=read(prefix+'game.js'),cfg=read('next.config.ts');
 assert.doesNotMatch(html,/<a\b|<iframe\b|https?:\/\/|arcade-share|checkout/i);
 assert.doesNotMatch(js,/\b(?:fetch|localStorage|sessionStorage|sendBeacon|XMLHttpRequest|document\.cookie|navigator\.serviceWorker)\b/);
 assert.ok(read('public/universe/glowville-lanterns.html').includes('/family/lantern-valley-light-weaver/index.html'));
 const family=cfg.split("source: '/family/lantern-valley-light-weaver/:path*'")[1].split('] }')[0];
 for(const t of ["connect-src 'none'","worker-src 'none'","frame-ancestors 'none'","payment=()","no-store"])assert.ok(family.includes(t),t);
 assert.ok(!read('public/universe/arcade.html').includes('/family/lantern-valley-light-weaver/index.html'));
});


test('adult recent shortcuts opt-in, non-network, isolated and bounded',()=>{
 const html=read('public/universe/arcade.html'),script=read('public/universe/arcade-lobby.js');
 const family=read('public/family/lantern-valley-light-weaver/index.html')+read('public/family/lantern-valley-light-weaver/game.js');
 assert.match(html,/id="arcade-recent-opt"[^>]+aria-pressed="false"/);
 assert.match(script,/lityfied\.arcade\.recent\.v1/);
 assert.match(script,/limit=8/);
 assert.match(script,/localStorage\.removeItem\(key\)/);
 assert.doesNotMatch(script,/fetch\(|XMLHttpRequest|sendBeacon|document\.cookie|sessionStorage/);
 assert.doesNotMatch(family,/arcade-lobby|arcade-recent|lityfied\.arcade\.recent/);
 for(const slug of ['fog-drift','tower-of-illusions','sovereign-aura']){
   const game=read('public/universe/games/'+slug+'/game.js');
   assert.match(game,/input,textarea,select,\[contenteditable\]/);
 }
});
