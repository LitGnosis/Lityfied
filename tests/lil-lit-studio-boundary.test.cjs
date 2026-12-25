'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
test('Lityfied family alias serves free activities only; adult books page retains the purchase route',()=>{
 const next=read('next.config.ts'), family=read('public/universe/lil-lit.html'), books=read('public/books.html');
 assert.match(next,/source: '\/lil-lit', destination: '\/universe\/lil-lit\.html'/);
 assert.deepEqual(Array.from(family.matchAll(/<a\b[^>]* href="([^"]+)"/g),m=>m[1]),['#main','https://litgnosis.com/lil-lit-classroom.html#english','https://litgnosis.com/lil-lit-classroom.html#espanol','https://litgnosis.com/lil-lit-classroom.html#francais','https://litgnosis.com/lil-lit-classroom.html#portugues','https://litgnosis.com/universe/lil-lit-family-circle.html#en','https://litgnosis.com/universe/lil-lit-family-circle.html#es','https://litgnosis.com/universe/lil-lit-family-circle.html#pt-BR','https://litgnosis.com/universe/lil-lit-family-circle.html#fr','https://litgnosis.com/universe/lil-lit-family-circle.html#hi','https://litgnosis.com/universe/lil-lit-family-circle.html#ar','https://litgnosis.com/lil-lit/bell-in-the-box.html','https://litgnosis.com/lil-lit/bell-in-the-box-large-print.pdf','/universe/glowville-lanterns.html']);
 assert.doesNotMatch(family,/<script|<form|<iframe|localStorage|sessionStorage|document\.cookie|\$[0-9]|checkout|affiliate|www\.lulu\.com/i);
 assert.match(books,/aria-labelledby="parent-edition-title"[\s\S]+?href="https:\/\/litgnosis\.com\/books\/lil-lit-educator-order\?locale=en&amp;sku=lil-lit-pb"/);
});

test('Lityfied links directly to all four worksheet and six family guide languages with explicit reading format',()=>{
 const family=read('public/universe/lil-lit.html');
 for(const [id,lang,label] of [["english","en","English"],["espanol","es","Español"],["francais","fr","Français"],["portugues","pt-BR","Português (Brasil)"]])assert.ok(family.includes('href="https://litgnosis.com/lil-lit-classroom.html#'+id+'" lang="'+lang+'">'+label+'</a>'),id);
 for(const [id,lang,label] of [["en","en","English"],["es","es","Español"],["pt-BR","pt-BR","Português (Brasil)"],["fr","fr","Français"],["hi","hi","हिन्दी"],["ar","ar","العربية"]])assert.ok(family.includes('href="https://litgnosis.com/universe/lil-lit-family-circle.html#'+id+'" lang="'+lang+'"'+(lang==='ar'?' dir="rtl"':'')+'>'+label+'</a>'),id);
 assert.match(family,/four languages/);assert.match(family,/guide in six languages/);
 assert.doesNotMatch(family,/Read and listen|English and Spanish<\/a>/);
 assert.match(family,/Read The Bell in the Box \(English, HTML\)/);
 assert.match(family,/large-print PDF \(English, 5 pages\)/);
 assert.doesNotMatch(family,/<(?:input|audio|video|img|object|embed)\b|\s(?:src|action)\s*=/i);
});
