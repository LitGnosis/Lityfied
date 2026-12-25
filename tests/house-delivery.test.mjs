import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {PATHS,TAG,MEDIA,CONTENT,mount} from '../public/universe/house-delivery/demo.mjs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('exact paths allow only adult advertiser demonstration; all normal and family routes refuse mount',()=>{
 assert.deepEqual(PATHS,['/watch/advertise/demo','/universe/house-delivery/demo.html']);
 for(const pathname of ['/','/watch','/watch/live','/watch/tv','/watch/kids','/watch/mindset','/lil-lit','/universe/tv.html','/family/lil-lit-coloring/','/watch/advertise','/watch/advertise/demo/']){
   const win={location:{pathname}};win.top=win.self=win;
   assert.equal(mount({getElementById(){throw Error('Touched denied route')}},win),null);
 }
 const framed={location:{pathname:PATHS[0]},top:{},self:{}};
 assert.equal(mount({getElementById(){throw Error('Touched frame')}},framed),null);
});
test('advertiser entry only and exact separate first-party security boundary',()=>{
 assert.match(read('public/universe/watch-advertise.html'),/href="\/watch\/advertise\/demo"/);
 assert.match(read('next.config.ts'),/source: '\/watch\/advertise\/demo', destination: '\/universe\/house-delivery\/demo\.html'/);
 assert.match(read('public/universe/house-delivery/demo.html'),/connect-src 'self'; media-src 'self'/);
 assert.match(read('public/universe/watch-advertise.html'),/connect-src 'none'; media-src 'none'/);
 assert.doesNotMatch(read('public/universe/house-delivery/demo.html'),/<video[^>]+ src=/);
 assert.match(read('public/universe/house-delivery/demo.html'),/unpaid|Unpaid/);
 assert.match(read('public/universe/house-delivery/demo.html'),/House bumper transcript/);
 assert.match(read('public/universe/house-delivery/house-bumper.vast.xml'),/xmlns="http:\/\/www\.iab\.com\/VAST" version="4\.0"/);
 assert.equal(TAG,'/universe/house-delivery/house-bumper.vast.xml');
 assert.equal(MEDIA,'/universe/house-delivery/house-bumper.mp4');
 assert.equal(CONTENT,'/universe/lityfied-studio-ident.mp4');
 for(const f of ['public/universe/tv.html','public/universe/tv-mode.html','public/universe/live-guide.html','public/universe/mindset.html','public/universe/open-catalog.html','public/universe/glowville-lanterns.html','public/universe/lil-lit.html','public/universe/hospitality-family.html',...fs.readdirSync(new URL('../public/family/',import.meta.url),{recursive:true}).filter(x=>x.endsWith('.html')).map(x=>'public/family/'+x)]){
   assert.doesNotMatch(read(f),/house-delivery|watch\/advertise\/demo/);
 }
});
