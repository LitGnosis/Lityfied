'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,'..',file),'utf8');
test('Lityfied family alias serves free activities only; adult books page retains the purchase route',()=>{
 const next=read('next.config.ts'), family=read('public/universe/lil-lit.html'), books=read('public/books.html');
 assert.match(next,/source: '\/lil-lit', destination: '\/universe\/lil-lit\.html'/);
 assert.deepEqual(Array.from(family.matchAll(/<a\b[^>]* href="([^"]+)"/g),m=>m[1]),['#main','https://litgnosis.com/lil-lit-classroom.html','/universe/glowville-lanterns.html']);
 assert.doesNotMatch(family,/<script|<form|<iframe|localStorage|sessionStorage|document\.cookie|\$[0-9]|checkout|affiliate|www\.lulu\.com/i);
 assert.match(books,/aria-labelledby="parent-edition-title"[\s\S]+?href="https:\/\/litgnosis\.com\/books\/lil-lit-educator-order\?locale=en&amp;sku=lil-lit-pb"/);
});
