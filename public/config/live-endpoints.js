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
