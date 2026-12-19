// Set released:true only after the exact title/format listing and delivery are verified.
// Do not use generic retailer homepages as purchase links.
export const endpoints = {
  core: {
    direct: {released:false,url:''},
    amazon: {released:false,url:''},
    ingram: {released:false,url:''},
    digital: {released:false,url:''},
    audio: {released:false,url:''},
  },
  reflection: {
    direct: {released:false,url:''},
    amazon: {released:false,url:''},
    ingram: {released:false,url:''},
    digital: {released:false,url:''},
  },
  continuum: { direct: {released:false,url:''} },
};
export const resources = Object.freeze({
  catalog:'https://litgnosis.com/books.html',
  workbook:'https://litgnosis.com/vault.html',
  tracker:'https://litgnosis.com/inner-circle.html',
  reflection:'/architect-ai.html',
  lore:'/universe/programming-theater/index.html',
});
const amazon = /^(?:www\.)?amazon\.(?:com|co\.uk|de|fr|it|es|nl|pl|se|co\.jp|ca|com\.au|in|com\.br|com\.mx|ie|com\.be)$/;
export function releasedUrl(kind,entry){
  if(entry?.released!==true || typeof entry.url!=='string')return null;
  try{
    const u=new URL(entry.url),h=u.hostname,p=u.pathname;
    if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash)return null;
    const product=/^\/(?:dp|gp\/product)\/[A-Z0-9]{10}\/?$/i.test(p);
    const ubl=h==='books2read.com'&&/^\/u\/[\w-]+\/?$/.test(p);
    const ok=kind==='direct'?((/^[\w-]+\.gumroad\.com$/.test(h)&&/^\/l\/[\w-]+\/?$/.test(p))||(/^[\w-]+\.fourthwall\.com$/.test(h)&&/^\/products\/[\w-]+\/?$/.test(p))):
      kind==='amazon'?((amazon.test(h)&&product)||ubl):
      kind==='ingram'?((/^(?:www\.)?barnesandnoble\.com$/.test(h)&&/^\/w\/.+/.test(p))||(/^(?:www\.)?bookshop\.org$/.test(h)&&/^\/(?:p\/books|books)\/.+/.test(p))||ubl):
      kind==='digital'? (ubl|| (h==='books.apple.com'&&/\/book\/.+\/id\d+/.test(p))||(/^(?:www\.)?kobo\.com$/.test(h)&&/\/ebook\/.+/.test(p))):
      kind==='audio'? (ubl||(/^(?:www\.)?audible\.(?:com|co\.uk|ca|com\.au|de|fr|it|es|in|co\.jp)$/.test(h)&&/\/pd\/.+/.test(p))|| (h==='open.spotify.com'&&/^\/audiobook\/[\w]+$/.test(p))):false;
    return ok?u.href:null;
  }catch{return null;}
}

// Digital formats are separate from legacy print/direct links. A bundle must deliver
// both files; only mark released after a real checkout/fulfillment test.
export const digitalEditions = {
  core: {
    bundle:{released:false,url:''}, books2read:{released:false,url:''}, kindle:{released:false,url:''},
    appleEbook:{released:false,url:''}, kobo:{released:false,url:''}, nook:{released:false,url:''},
    bookshop:{released:false,url:''}, library:{released:false,url:''},
    spotify:{released:false,url:''}, audible:{released:false,url:''}, appleAudio:{released:false,url:''},
    libro:{released:false,url:''}, chirp:{released:false,url:''}, audioLibrary:{released:false,url:''},
    sample:{released:false,url:'/media/audio/lit-gnosis-sample.mp3'},
  },
  reflection: {
    bundle:{released:false,url:''}, books2read:{released:false,url:''}, kindle:{released:false,url:''},
    appleEbook:{released:false,url:''}, kobo:{released:false,url:''}, nook:{released:false,url:''},
    bookshop:{released:false,url:''}, library:{released:false,url:''},
    spotify:{released:false,url:''}, audible:{released:false,url:''}, appleAudio:{released:false,url:''},
    libro:{released:false,url:''}, chirp:{released:false,url:''}, audioLibrary:{released:false,url:''},
  },
  workbook: {
    books2read:{released:false,url:''}, kindle:{released:false,url:''}, appleEbook:{released:false,url:''},
    kobo:{released:false,url:''}, nook:{released:false,url:''}, bookshop:{released:false,url:''},library:{released:false,url:''},
    spotify:{released:false,url:''},audible:{released:false,url:''},appleAudio:{released:false,url:''},
    libro:{released:false,url:''},chirp:{released:false,url:''},audioLibrary:{released:false,url:''},
  },
};
export function editionUrl(kind,entry) {
  if(entry?.released!==true||typeof entry.url!=='string')return null;
  if(kind==='sample')return /^\/media\/audio\/[a-z0-9-]+\.mp3$/.test(entry.url)?entry.url:null;
  if(kind==='bundle')return releasedUrl('direct',entry);
  try {
    const u=new URL(entry.url),h=u.hostname,p=u.pathname;
    if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash)return null;
    const rules={
      books2read:h==='books2read.com'&&/^\/u\/[\w-]+\/?$/.test(p),
      kindle:amazon.test(h)&&/^\/(?:dp|gp\/product)\/[A-Z0-9]{10}\/?$/i.test(p),
      appleEbook:h==='books.apple.com'&&/\/book\/.+\/id\d+\/?$/.test(p),
      kobo:/^(?:www\.)?kobo\.com$/.test(h)&&/\/ebook\/[^/]+\/?$/.test(p),
      nook:/^(?:www\.)?barnesandnoble\.com$/.test(h)&&/^\/w\/.+\/\d+\/?$/.test(p),
      bookshop:/^(?:www\.)?bookshop\.org$/.test(h)&&/^\/(?:p\/books|ebooks|books)\/.+/.test(p),
      library:(/^(?:[\w-]+\.)?overdrive\.com$/.test(h)&&/\/media\/\d+/.test(p))||(h==='libbyapp.com'&&/\/(?:library\/[\w-]+\/)?(?:detail|title)\/\d+/.test(p)),
      spotify:h==='open.spotify.com'&&/^\/audiobook\/[A-Za-z0-9]+\/?$/.test(p),
      audible:/^(?:www\.)?audible\.(?:com|co\.uk|ca|com\.au|de|fr|it|es|in|co\.jp)$/.test(h)&&/^\/pd\/.+/.test(p),
      appleAudio:h==='books.apple.com'&&/\/audiobook\/.+\/id\d+\/?$/.test(p),
      libro:/^(?:www\.)?libro\.fm$/.test(h)&&/^\/audiobooks\/[^/]+\/?$/.test(p),
      chirp:/^(?:www\.)?chirpbooks\.com$/.test(h)&&/^\/audiobooks\/[^/]+\/?$/.test(p),
    };
    return (kind==='audioLibrary'?rules.library:rules[kind]===true)?u.href:null;
  }catch{return null;}
}
