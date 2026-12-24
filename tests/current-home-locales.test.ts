import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderLocalizedHome, isAdultHomeLocale } from '../lib/localized-home';
import { streamKeys, streamHomeCopy } from '../src/data/stream-home-copy';
import { storyCopy } from '../src/data/translations';
const root=readFileSync('public/index.html','utf8');
const languages=['es','pt','fr','hi','ja','ar','de','ko','id'] as const;
const enc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
test('all ten cinematic homepages render current original titles, each exact localized synopsis, control and accessible label',()=>{
 for(const locale of ['en',...languages] as const){
  const html=locale==='en'?root:renderLocalizedHome(root,locale);
  const copy=streamHomeCopy(locale);
  for(const key of streamKeys){
   const marked=[...html.matchAll(new RegExp('data-stream-copy="'+key+'">([^<]*)<','g'))];
   const aria=[...html.matchAll(new RegExp('aria-label="([^"]*)" data-stream-aria="'+key+'"','g'))];
   assert.ok(marked.length+aria.length>0,locale+'/'+key);
   for(const m of [...marked,...aria])assert.equal(m[1],enc(copy[key]),locale+'/'+key);
  }
  assert.match(html,/<h3 lang="en">The Programming<\/h3>/);
  assert.match(html,/<p lang="en">Episode 01 — The Signal Beneath the Signal\.<\/p>/);
  assert.match(html,/<h3 lang="en">The Borrowed Door<\/h3>/);
  assert.match(html,/<h3 lang="en">Vespera and the Seventh Window<\/h3>/);
  assert.ok(html.includes('<p data-story-copy="programming">'+enc(storyCopy[locale].programming)+'</p>'));
  assert.ok(html.includes('href="/universe/watch-programming-episode-one.html"'));
  assert.ok(html.includes('href="/universe/watch-borrowed-door.html"'));
  assert.ok(html.includes('href="/universe/watch-vespera-seventh-window.html"'));
  assert.doesNotMatch(html,/<div class="work-copy" lang="en">/);
  const path=locale==='en'?'/':'/'+locale;
  const lang=locale==='pt'?'pt-BR':locale;
  assert.ok(html.includes('rel="canonical" href="https://lityfied.com'+path+'"'));
  assert.ok(html.includes('property="og:url" content="https://lityfied.com'+path+'"'));
  assert.ok(html.includes('<html lang="'+lang+'"'+(locale==='ar'?' dir="rtl"':'')+'>'));
  assert.ok(html.includes('href="'+path+'" lang="'+lang+'" hreflang="'+lang+'" aria-current="page"'));
  assert.equal((html.match(/rel="alternate" hreflang="/g)||[]).length,11);
  if(locale!=='en'){
   assert.notEqual(copy.borrowedSynopsis,streamHomeCopy('en').borrowedSynopsis);
   assert.notEqual(copy.vesperaSynopsis,streamHomeCopy('en').vesperaSynopsis);
   assert.notEqual(storyCopy[locale].programming,storyCopy.en.programming);
   assert.ok(isAdultHomeLocale(locale));
  }
 }
 assert.equal(isAdultHomeLocale('constructor'),false);
});
