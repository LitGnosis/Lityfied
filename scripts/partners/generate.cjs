const fs = require('node:fs');
const copy = require('./locales.json');
const topics = require('./topics.json');
const interest = require('./affiliate-interest.json');
const matrix = require('./media-matrix.json');
const { affiliateCard, bundleCard, withBuyerPromo } = require('./gumroad-bundle.cjs');
const path = require('node:path');
function build(options={}) {
const { root='https://lityfied.com', output='public/universe', sitemapPath='public/sitemap.xml', assets={ css:'/styles/global-promoters.css', script:'/components/GlobalPromotersHub.js', seal:'/assets/brand/official-candle-seal.png', logo:'/assets/brand/official-lit-gnosis-logo.png' }, mailbox='LitGnosisLLC@gmail.com', siteName='Lityfied Studio', routes={}, affiliateModule='/components/GlobalPromotersAffiliate.js' } = options;
const {homeRoute='/',booksRoute='/books',clippersRoute='/clippers',bioRoute='/joey-sosa',wholesaleRoute='/wholesale',guildRoute='/guild',licensingRoute='/licensing',privacyRoute='/policies#privacy'}=routes;
fs.mkdirSync(output,{recursive:true});
const urls = Object.fromEntries(Object.keys(copy).map(l=>[l,root+(l==='en'?'':'/'+l)+'/partners']));
const langs = ['English','Español','Português','Français','हिन्दी','日本語'];
const titles = ['Where Illusions End and Illumination Begins','Nice Gets Played, Lit Gets Respected','Why Being Poor Is Expensive','Canonical Reflection Guide','Lil Lit: Adventures from Lantern Valley'];
const esc = v => v.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const alts = {...urls,'x-default':urls.en};
const htmlAlt = Object.entries(alts).map(([l,u])=>`<link rel="alternate" hreflang="${l}" href="${u}">`).join('\n');
const xmlAlt = Object.entries(alts).map(([l,u])=>`<xhtml:link rel="alternate" hreflang="${l}" href="${u}" />`).join('');
let sitemap=sitemapPath?fs.readFileSync(sitemapPath,'utf8'):null;
if(sitemap)sitemap=sitemap.split('\n').filter(line=>!Object.values(urls).some(u=>line.includes('<loc>'+u+'</loc>'))).join('\n');
for(const [lang,data] of Object.entries(copy)){
 const [title,headline,intro,reviews,reviewText,request,media,mediaText,bio,clips,clipText,guild,well,wellText,wholesale,affiliate,affiliateText,source,handle,region,adult,prepare,close,status,open,availability,choose,email,privacy,home,books,error,subject,thanks,production,creatorGuild,license] = data.map(esc);
 const [topicHeading,...topicItems]=topics[lang].map(esc);
 const [interestNote,interestLink]=interest[lang].map(esc);
 const interestSubject=encodeURIComponent(interest[lang][2]);
 const topicList=topicItems.map(t=>`<li>${t}</li>`).join('');
 const nav=Object.entries(urls).map(([l,u],j)=>`<a lang="${l}" hreflang="${l}" href="${u.slice(root.length)}"${l===lang?' aria-current="page"':''}>${langs[j]}</a>`).join(' ');
 const promotion = matrix[lang];
 const matrixLanes = ['screen','audio','press','performance','review','community'];
 if (!promotion || promotion.lanes.length !== matrixLanes.length) throw Error('Incomplete promotion matrix: ' + lang);
 const matrixRows = promotion.lanes.map(([label,description,cta], i) => {
   const link=matrixLanes[i]==='review' ? '#open-request' : 'mailto:'+mailbox+'?subject='+encodeURIComponent(label);
   return `<li class="card" data-media-lane="${matrixLanes[i]}"><h3>${esc(label)}</h3><p>${esc(description)}</p><p class="matrix-action"><a href="${link}">${esc(cta)}</a></p></li>`;
 }).join('\n');
 const page=`<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} | ${siteName}</title><meta name="description" content="${intro}"><link rel="canonical" href="${urls[lang]}">
${htmlAlt}
<link rel="stylesheet" href="${assets.css}"><script type="module" src="${assets.script}"></script>${affiliateModule?`<script type="module" src="${affiliateModule}"></script>`:''}</head>
<body><header class="shell"><nav aria-label="Lityfied Studio"><a href="${homeRoute}">${home}</a><a href="${booksRoute}">${books}</a><a href="${clippersRoute}">${guild}</a></nav><nav class="locales" aria-label="Languages">${nav}</nav></header>
<main class="shell">
<section class="hero"><p class="eyebrow"><img src="${assets.seal}" alt="" width="38" height="38"><img src="${assets.logo}" alt="" width="38" height="38"> Lityfied Studio · Lit Gnosis LLC</p><h1>${headline}</h1><p>${intro}</p></section>
<section class="media-matrix" id="media-promotion-matrix" aria-labelledby="media-matrix-title"><h2 id="media-matrix-title">${esc(promotion.heading)}</h2><p class="matrix-intro">${esc(promotion.intro)}</p><ol class="media-matrix-steps">
${matrixRows}
</ol></section>
<div class="lane-grid">
<section class="card"><h2>${reviews}</h2><p>${reviewText}</p><p>${availability}</p><a id="open-request" class="cta" href="mailto:${mailbox}?subject=${encodeURIComponent(data[32])}">${request}</a></section>
<section class="card"><h2>${media}</h2><p>${mediaText}</p><h3>${topicHeading}</h3><ul>${topicList}</ul><p><a href="${bioRoute}">${bio}</a> · <a href="mailto:${mailbox}?subject=Lityfied%20podcast%20or%20newsletter%20proposal">${email}</a></p></section>
<section class="card"><h2>${clips}</h2><p>${clipText}</p><a href="${clippersRoute}">${guild}</a></section>
<section class="card"><h2>${well}</h2><p>${wellText}</p><a href="${wholesaleRoute}">${wholesale}</a> · <a href="mailto:${mailbox}?subject=Adult%20organizer%20partnership%20inquiry">${email}</a></section>
</div>
${affiliateCard(lang,{heading:affiliate}) ?? `<section class="card"><h2>${affiliate}</h2><p id="affiliate-status">${affiliateText}</p><p>${interestNote}</p><p><a id="affiliate-interest" href="mailto:${mailbox}?subject=${interestSubject}">${interestLink}</a></p><a hidden id="affiliate-signup" aria-describedby="affiliate-status" rel="noopener noreferrer" referrerpolicy="no-referrer"></a></section>`}
${bundleCard(lang)}
<section class="card"><h2>${production}</h2><p><a href="${guildRoute}">${creatorGuild}</a> · <a href="${licensingRoute}">${license}</a></p></section>
<dialog id="arc-dialog" aria-labelledby="arc-title"><div class="dialog-title"><h2 id="arc-title">${request}</h2><button type="button" id="close-request">${close}</button></div>
<p>${availability}</p><form id="arc-form" data-mailbox="${mailbox}" autocomplete="off">
<label for="arc-book">${source}</label><select id="arc-book" name="title" required><option value="">${choose}</option>${titles.map(t=>`<option>${t}</option>`).join('')}</select>
<label for="arc-handle">${handle}</label><input id="arc-handle" name="handle" type="text" minlength="2" maxlength="60" required autocapitalize="none" spellcheck="false">
<label for="arc-region">${region}</label><input id="arc-region" name="region" type="text" minlength="2" maxlength="60" required>
<label class="consent"><input id="arc-adult" type="checkbox" required> ${adult}</label>
<button type="submit" class="cta">${prepare}</button>
</form><p id="arc-status" role="status" aria-live="polite" data-ready="${status}" data-error="${error}"></p>
<div id="arc-result" hidden><label for="arc-draft">${subject}</label><textarea readonly id="arc-draft" rows="6" data-subject="${subject}" data-thanks="${thanks}"></textarea><a id="arc-mail" class="cta">${open}</a></div>
</dialog></main>
<footer class="shell"><p>Lit Gnosis LLC · Joey Sosa (@JoeyGotMeLit) · Stay Lit</p><a href="${privacyRoute}">${privacy}</a></footer>
</body></html>\n`;
 fs.writeFileSync(path.join(output,(lang==='en'?'partners':'partners-'+lang)+'.html'),page);
 if(sitemap)sitemap=sitemap.replace('</urlset>',`  <url><loc>${urls[lang]}</loc>${xmlAlt}</url>\n</urlset>`);
}
if(sitemap)fs.writeFileSync(sitemapPath,sitemap);
return urls;
}
module.exports=build;
if(require.main===module){
  build();
  for (const [file,anchor,cls] of [
    ['public/books.html', /<section id="published-editions"/, 'panel'],
    ['public/universe/shop.html', /<\/main>/i, 'card']
  ]) {
    fs.writeFileSync(file,withBuyerPromo(fs.readFileSync(file,'utf8'),anchor,cls));
  }
}
