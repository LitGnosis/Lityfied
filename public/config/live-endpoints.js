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

// The owner approved this exact adult product referral offer on 2026-12-25.
// Provider settings and no-charge buyer-library delivery were verified. Application
// does not guarantee approval, attributed sales, earnings or payment; Creator Co-Op
// work, clipping rights and fan-page advertising are separate and not activated here.
export const creatorAffiliateOffer = Object.freeze({
  approved: true,
  provider: 'gumroad',
  signupUrl: 'https://litgnosis.gumroad.com/affiliates',
  productUrl: 'https://litgnosis.gumroad.com/l/xwxgsz',
  offerLabel: 'Lit Gnosis Sovereign Foundations – Digital Edition (US$19)',
  commissionPercent: 50,
  verifiedOn: '2026-12-25',
});
const isIsoDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10)===value;
function cleanMerchantUrl(value) {
  if (typeof value !== 'string' || !value) return null;
  try {
    const u=new URL(value);
    if (u.protocol!=='https:' || u.username || u.password || u.port || u.hash || u.search || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.gumroad\.com$/.test(u.hostname)) return null;
    return u;
  } catch { return null; }
}
export function verifiedCreatorAffiliateOffer(offer=creatorAffiliateOffer) {
  if (offer?.approved!==true || offer.provider!=='gumroad' || offer.commissionPercent!==50 ||
      !isIsoDay(offer.verifiedOn) || Date.parse(offer.verifiedOn)>Date.now() ||
      typeof offer.offerLabel!=='string' || !offer.offerLabel.trim() || offer.offerLabel.length>90) return null;
  const signup=cleanMerchantUrl(offer.signupUrl);
  const product=cleanMerchantUrl(offer.productUrl);
  if (!signup || !product || signup.hostname!==product.hostname ||
      !/^\/affiliates\/?$/.test(signup.pathname) || !/^\/l\/[A-Za-z0-9_-]+\/?$/.test(product.pathname)) return null;
  return Object.freeze({signupUrl:signup.href,productUrl:product.href,offerLabel:offer.offerLabel.trim(),commissionPercent:offer.commissionPercent});
}

// Exact public title/channel destinations, not publisher login or search pages.
// Change a single entry to released:true only after signed-out title/ownership review.
export const worldwideChannelListings = Object.freeze({
  spotifyDispatch: {released:false,url:''},
  applePodcasts: {released:true,url:'https://podcasts.apple.com/us/podcast/l-i-t-tactical-dispatch/id6845738586'},
  amazonMusicPodcast: {released:true,url:'https://music.amazon.in/podcasts/5ee47edc-f5d1-4fd1-a6a2-3da6d5245275/l-i-t-tactical-dispatch'},
  spotifyWhereIllusions: {released:true,url:'https://open.spotify.com/show/1skdOKa0WdvH9gU4IaXIpl'},
  spotifyNice: {released:true,url:'https://open.spotify.com/show/10u3Ik3jkwZBypehyo6wu3'},
  spotifyWhy: {released:true,url:'https://open.spotify.com/show/5cNy7CylEaKUeywSEpnRKo'},
  jioSaavn: {released:false,url:''},
  audiomack: {released:false,url:''},
  boomplay: {released:false,url:''},
  telegram: {released:true,url:'https://t.me/LitGnosisGlobal'},
  whatsAppChannel: {released:false,url:''},
  youtubeLitGnosis: {released:true,url:'https://www.youtube.com/channel/UCr3wNibi_s3Mck5GvwCV_pA'},
  youtubeJoey: {released:false,url:''}, youtubeEspanol: {released:false,url:''},
  kickJoey: {released:false,url:''}, kickEspanol: {released:false,url:''},
  rumbleStudioIdent: {released:true,url:'https://rumble.com/v7jzxro-lityfied-studio-ident.html'},
  rumbleJoey: {released:false,url:''}, rumbleEspanol: {released:false,url:''},
  instagramLitGnosis: {released:true,url:'https://www.instagram.com/litgnosisllc/'},
  instagramJoey: {released:false,url:''},
  xJoey: {released:true,url:'https://x.com/joeygotmelit'}, xLitGnosis: {released:false,url:''},
  snapchatJoey: {released:false,url:''}, snapchatLitGnosis: {released:true,url:'https://www.snapchat.com/@litgnosis'},
  tiktokLitGnosis: {released:true,url:'https://www.tiktok.com/@litgnosis'}, tiktokJoey: {released:false,url:''}, tiktokEspanol: {released:false,url:''},
  bilibiliJoey: {released:false,url:''}, bilibiliEspanol: {released:false,url:''},
  niconicoJoey: {released:false,url:''}, niconicoEspanol: {released:false,url:''},
});
const profile = /^\/[A-Za-z0-9_][A-Za-z0-9_.-]{1,48}\/?$/;
const youtubeChannel = /^\/(?:channel\/UC[A-Za-z0-9_-]{22}|@[A-Za-z0-9_.-]{3,40})\/?$/;
const spotifyShow = /^\/show\/[A-Za-z0-9]{22}\/?$/;
const primary = (host,base) => host===base || host===`www.${base}`;
export function worldwideChannelUrl(key,entry=worldwideChannelListings[key]) {
  if (!Object.hasOwn(worldwideChannelListings,key) || entry?.released!==true || typeof entry.url!=='string') return null;
  try {
    const u=new URL(entry.url),h=u.hostname,p=u.pathname;
    if (u.protocol!=='https:' || u.username || u.password || u.port || u.hash || u.search) return null;
    let ok=false;
    if (key.startsWith('spotify')) ok=h==='open.spotify.com'&&spotifyShow.test(p);
    else if (key==='applePodcasts') ok=h==='podcasts.apple.com'&&/^\/[a-z]{2}\/podcast\/[A-Za-z0-9-]+\/id\d+\/?$/.test(p);
    else if (key==='amazonMusicPodcast') ok=/^music\.amazon\.(?:com|in|de|it|fr|es|ca|com\.au|co\.jp|co\.uk|com\.br|com\.mx)$/.test(h)&&/^\/podcasts\/[a-f0-9-]{36}(?:\/[A-Za-z0-9-]+)?\/?$/.test(p);
    else if(key==='jioSaavn') ok=primary(h,'jiosaavn.com')&&/^\/(?:shows|album)\/[A-Za-z0-9,._%-]+\/[A-Za-z0-9,._%-]+\/?$/.test(p);
    else if(key==='audiomack') ok=primary(h,'audiomack.com')&&/^\/[A-Za-z0-9_-]+\/(?:song|album)\/[A-Za-z0-9_-]+\/?$/.test(p);
    else if(key==='boomplay') ok=primary(h,'boomplay.com')&&/^\/(?:podcasts|albums|songs)\/\d+\/?$/.test(p);
    else if(key==='telegram') ok=h==='t.me'&&/^\/(?:s\/)?[A-Za-z][A-Za-z0-9_]{4,31}\/?$/.test(p);
    else if(key==='whatsAppChannel') ok=primary(h,'whatsapp.com')&&/^\/channel\/[A-Za-z0-9]{12,40}\/?$/.test(p);
    else if(key.startsWith('youtube')) ok=primary(h,'youtube.com')&&youtubeChannel.test(p);
    else if(key.startsWith('kick')) ok=primary(h,'kick.com')&&profile.test(p)&&!/^\/(?:login|signup|settings|categories|browse|search|admin)\/?$/i.test(p);
    else if(key==='rumbleStudioIdent') ok=primary(h,'rumble.com')&&/^\/v[a-z0-9]+-[a-z0-9-]+\.html$/.test(p);
    else if(key.startsWith('rumble')) ok=primary(h,'rumble.com')&&/^\/(?:c|user)\/[A-Za-z0-9_.-]+\/?$/.test(p);
    else if(key.startsWith('instagram')) ok=primary(h,'instagram.com')&&/^\/[A-Za-z0-9._]{2,30}\/?$/.test(p)&&!/^\/(?:about|accounts|explore|reels|stories|privacy|legal)\/?$/i.test(p);
    else if(key==='xJoey'||key==='xLitGnosis') ok=(h==='x.com'||h==='twitter.com')&&/^\/[A-Za-z0-9_]{2,15}\/?$/.test(p)&&!/^\/(?:home|explore|i|intent|login|search)\/?$/i.test(p);
    else if(key.startsWith('snapchat')) ok=primary(h,'snapchat.com')&&/^\/(?:add\/|@)[A-Za-z][A-Za-z0-9_.-]{2,19}\/?$/.test(p);
    else if(key.startsWith('tiktok')) ok=primary(h,'tiktok.com')&&/^\/@[A-Za-z0-9_.]{2,30}\/?$/.test(p);
    else if(key.startsWith('bilibili')) ok=h==='space.bilibili.com'&&/^\/\d+\/?$/.test(p);
    else if(key.startsWith('niconico')) ok=primary(h,'nicovideo.jp')&&/^\/user\/\d+\/?$/.test(p);
    return ok?u.href:null;
  } catch {return null;}
}

// Clipper Guild public settings. Leave off until the exact kit is rights-cleared
// for public access and the provider external link and existing affiliate offer
// are independently verified. Never put private Drive URLs or credentials here.
export const clipperGuildEndpoints = Object.freeze({
  RAW_CLIPPING_DRIVE_URL: Object.freeze({ approvedPublicKit: false, url: '' }),
  AFFILIATE_SIGNUP_URL: creatorAffiliateOffer.signupUrl,
});

// Verified editorial archive mirrored in the crawlable founder profile.
export const INTERVIEW_PRESS_LINKS = Object.freeze([{"name":"Beyond the Pages: A Conversation with Joey Sosa","url":"https://www.pyrrhicpress.org/author-spotlight/beyond-the-pages-author-interview-series/3491086_beyond-the-pages-a-conversation-with-joey-sosa"}]);

// The fallback is the verified inbound-only Lityfied address forwarded to business Gmail.
// Set a role to verified only after its separate sending and receiving checks.
export const trustContacts = Object.freeze({
  fallback: 'contact@lityfied.com',
  support: { email: 'support@litgnosis.com', verified: false },
  press: { email: '', verified: false },
  deals: { email: '', verified: false },
});
export function trustEmail(role) {
  const entry = Object.hasOwn(trustContacts, role) ? trustContacts[role] : null;
  return entry?.verified === true && /^[a-z0-9._+-]+@[a-z0-9.-]+[.][a-z]+$/i.test(entry.email)
    ? entry.email : trustContacts.fallback;
}
// Add only staffed sessions with exact ISO UTC start/end and an owner-verified room.
// Region/time-zone labels are displayed in the visitor's local time; no recurring event is inferred.
// {confirmed:true, id:'first-study-room', title:'...', region:'...', startUtc:'YYYY-MM-DDTHH:MM:SSZ', endUtc:'YYYY-MM-DDTHH:MM:SSZ', roomUrl:'https://...'}
export const confirmedStudySessions = Object.freeze([]);

// Separate publisher-approved terms, per locale. Never tie these to a review or
// copy; enable only after verifying eligibility, disclosure terms and fulfillment.
export const promoterAffiliateApproval = Object.freeze({
  termsAndFulfillmentVerified: false,
  translations: Object.freeze({}),
});
