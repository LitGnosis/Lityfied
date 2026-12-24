const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const lobby=read('public/universe/arcade.html');
const adult=lobby.split('id="continuum-games"')[1].split('</div><aside aria-labelledby="arcade-reflection-heading">')[0];
test('all adult arcade cards have a real image with honest cover or gameplay caption',()=>{
 const cards=[...adult.matchAll(/<article\b[^>]*>.*?<\/article>/gs)];
 assert.equal(cards.length,32);
 for(const [card] of cards){
  assert.match(card,/<figure[^>]*>/);
  assert.match(card,/<img[^>]*src="\//);
  assert.match(card,/<figcaption>/);
  assert.doesNotMatch(card,/arcade-art-mark/);
  for(const [,src] of card.matchAll(/<img[^>]*src="([^"]+)"/g)){
   const file=path.join(root,'public',src);
   assert.ok(fs.existsSync(file),src);
   if(src.includes('/arcade-key-art/')){
    assert.match(src,/\.webp$/);
    assert.ok(fs.statSync(file).size<150_000,src);
    assert.equal(fs.readFileSync(file).subarray(8,12).toString(),'WEBP');
    if(!src.includes('-capture.'))assert.match(card,/Original promotional cover art · not gameplay/);
   }
  }
 }
});
test('family gateway remains a separate pair of external family play links, without adult key art',()=>{
 const family=lobby.split('<section aria-labelledby="family"')[1].split('</section>')[0];
 assert.equal((family.match(/<article>/g)||[]).length,2);
 assert.match(family,/https:\/\/litgnosis\.com\/glowville-game\.html/);
 assert.match(family,/https:\/\/litgnosis\.com\/lityfied-gaming-arcade\/lantern-valley-quest\.html/);
 assert.doesNotMatch(family,/arcade-key-art|<script|<iframe/);
});
