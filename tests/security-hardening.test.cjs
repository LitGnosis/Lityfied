'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const config=fs.readFileSync('next.config.ts','utf8');
const read=p=>fs.readFileSync(p,'utf8');
test('family landing and direct HTML use matching strict policy; original links preserved',()=>{
 const family=read('public/universe/lil-lit.html');
 const style=family.match(/<style>([\s\S]*?)<\/style>/)[1];
 const hash=crypto.createHash('sha256').update(style).digest('base64');
 assert.ok(config.includes("...['/lil-lit', '/universe/lil-lit.html']"));assert.ok(config.includes('sha256-'+hash));
 assert.ok(family.includes('https://litgnosis.com/lil-lit-classroom.html'));
 assert.ok(family.includes('/universe/glowville-lanterns.html'));
 assert.doesNotMatch(family,/<(?:form|script|iframe)\b/i);
 for(const token of ["connect-src 'none'","worker-src 'none'","payment=()","frame-ancestors 'none'"])assert.ok(config.includes(token));
 assert.ok(config.includes("source: '/universe/glowville-lanterns.html'"));
 const game=read('public/universe/glowville-game.html');
 for(const tag of ['style','script']){
  const content=game.match(new RegExp('<'+tag+'>([\\s\\S]*?)</'+tag+'>'))[1];
  assert.ok(config.includes('sha256-'+crypto.createHash('sha256').update(content).digest('base64')));
 }
 assert.ok(config.includes("source: '/universe/glowville-game.html'"));
 assert.ok(config.includes("source: '/glowville-game.html', destination: 'https://litgnosis.com/glowville-game.html'"));
 const story=read('public/universe/glowville-lanterns/story.js');assert.doesNotMatch(story,/\b(?:fetch|localStorage|sessionStorage|sendBeacon|XMLHttpRequest|navigator\.serviceWorker)\b/);
});
test('commercial CSP is route-scoped, media and trusted local scripts are allowed',()=>{
 const section=config.slice(config.indexOf("source: '/commercial-studio.html'"),config.indexOf("source: '/.well-known/security.txt'"));
 for(const token of ["script-src 'self'","media-src 'self' blob:","connect-src 'self'","frame-ancestors 'none'","payment=()"])assert.ok(section.includes(token));
 assert.doesNotMatch(section,/script-src[^;]*unsafe-inline/);
 const html=read('public/commercial-studio.html');
 assert.doesNotMatch(html,/<script[^>]*src=["']https?:/i);
 assert.doesNotMatch(html,/<form\b/i);
 for(const script of ['commercial-brief.js','commercial-estimate.js','caption-controls.js'])assert.ok(html.includes(script));
});
test('security contact file is RFC-style, host-scoped and points to verified published contact',()=>{
 const txt=read('public/.well-known/security.txt');
 assert.match(txt,/^Contact: mailto:hello@litgnosis\.com$/m);
 assert.match(txt,/^Canonical: https:\/\/lityfied\.com\/\.well-known\/security\.txt$/m);
 assert.match(txt,/^Policy: https:\/\/lityfied\.com\/trust#security-reporting$/m);
 assert.ok(Number.isFinite(Date.parse(txt.match(/^Expires: (.+)$/m)[1])));
 const trust=read('public/corporate/trust.html');assert.ok(trust.includes('id="security-reporting"'));
 assert.ok(trust.includes('not a bug-bounty offer'));
 assert.ok(config.includes("source: '/security.txt', destination: '/.well-known/security.txt'"));
 assert.ok(config.includes("source: '/privacy', destination: '/policies#privacy'"));
 assert.ok(config.includes("source: '/terms', destination: '/policies#terms'"));
 assert.ok(config.includes("value: 'max-age=86400'"));
 assert.ok(config.includes('poweredByHeader: false'));
});
