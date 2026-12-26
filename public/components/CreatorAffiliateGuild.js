import { verifiedCreatorAffiliateOffer } from '/config/live-endpoints.js';
const $ = id => document.getElementById(id);
const affiliate = $('affiliate-draft-builder');
const platforms = ['TikTok','YouTube','Kick','Rumble','Telegram','Instagram','Other public creator channel'];
const langs = Object.freeze({en:'English',es:'Español',pt:'Português (Brasil)',fr:'Français',hi:'हिन्दी',ja:'日本語',ar:'العربية',de:'Deutsch',ko:'한국어',id:'Bahasa Indonesia'});
const offer = verifiedCreatorAffiliateOffer();
if (offer && $('offer-status') && $('offer-active') && $('offer-apply')) {
  $('offer-status').textContent = `Adult creators can apply for ${offer.commissionPercent}% commission on eligible attributed sales of ${offer.offerLabel} only. Gumroad reviews applications and sets its terms. Applying does not guarantee approval, earnings or payment. Product referrals are separate from clipping rights, Creator Co-Op compensation, reviews and video ad revenue.`;
  $('offer-apply').href = offer.signupUrl;
  $('offer-active').hidden = false;
}
const clean = value => value.trim().normalize('NFC');
const noControls = value => !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(value);
const validHandle = value => /^@?[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}_.-]{0,78}$/u.test(value) && !value.includes('..') && noControls(value);
const validRegion = value => /^[\p{L}\p{M}][\p{L}\p{M}\p{N} ,().'’/\-]{0,79}$/u.test(value) && noControls(value);
const CONTACT = 'contact@lityfied.com';
const SUBJECT = 'Creator affiliate interest — Lityfied Studio';
const focusNote = (input, copy) => {
  $('affiliate-status').textContent=copy;
  input.focus();
};
function clearDraft() {
  $('affiliate-message').value='';
  $('affiliate-mail').removeAttribute('href');
  $('affiliate-output').hidden=true;
}
function prepare() {
  clearDraft();
  const handle = clean($('creator-handle').value);
  const region = clean($('creator-region').value);
  const platform = $('creator-platform').value;
  const language = $('creator-language').value;
  if (!validHandle(handle)) return focusNote($('creator-handle'),'Enter a public handle, not an email address or profile URL.');
  if (!validRegion(region)) return focusNote($('creator-region'),'Enter your country or a broad region, not a mailing address.');
  if (!platforms.includes(platform) || !Object.hasOwn(langs,language)) return;
  const body = [
    'Hello Lityfied Studio,','',
    'I am interested in learning about your adult Creator Affiliate Guild.',
    `Public creator handle: ${handle}`,
    `Primary platform: ${platform}`,
    `Country or region: ${region}`,
    `Preferred language: ${langs[language]}`,'',
    'Could you let me know if an eligible offer is open and what the terms are?','',
    'Thank you',
  ].join('\n');
  $('affiliate-message').value = body;
  $('affiliate-mail').href = `mailto:${CONTACT}?subject=${encodeURIComponent(SUBJECT)}&body=${encodeURIComponent(body.replaceAll('\n','\r\n'))}`;
  $('affiliate-output').hidden=false;
  $('affiliate-status').textContent='Draft ready. Review it before opening your email app.';
  $('affiliate-message').focus();
}
async function copyText(content, status, fallback) {
  try {
    if (!navigator.clipboard?.writeText) throw new Error();
    await navigator.clipboard.writeText(content);
    status.textContent='Copied to your clipboard.';
  } catch {
    status.textContent='Clipboard access is unavailable. Select and copy the text manually.';
    fallback.focus();
    if (fallback instanceof HTMLTextAreaElement) fallback.select();
    else {
      const selection = window.getSelection();
      if (!selection) return;
      const range = document.createRange();
      range.selectNodeContents(fallback);
      selection.removeAllRanges();
      selection.addRange(range);
    }
  }
}
if (affiliate) {
  affiliate.hidden=false;
  const inputs=['creator-handle','creator-platform','creator-region','creator-language'];
  for (const id of inputs) $(id).addEventListener('input',()=>{
    clearDraft();
    $('affiliate-status').textContent='';
  });
  $('affiliate-draft').addEventListener('click',prepare);
  $('affiliate-copy').addEventListener('click',()=>copyText($('affiliate-message').value,$('affiliate-status'),$('affiliate-message')));
  $('affiliate-reset').addEventListener('click',()=>{
    for (const id of inputs) {
      const el = $(id);
      if (el instanceof HTMLSelectElement) el.selectedIndex = 0;
      else el.value = '';
    }
    clearDraft();
    $('affiliate-status').textContent='Creator details cleared.';
    $('creator-handle').focus();
  });
}
const kit = $('kit-picker');
if (kit) {
  kit.hidden=false;
  let generation=0;
  function clearKit() {
    $('kit-text').textContent='';
    $('kit-text').hidden=true;
    $('kit-copy').hidden=true;
  }
  $('kit-language').addEventListener('change',()=>{generation++;clearKit();$('kit-status').textContent='';});
  $('kit-preview').addEventListener('click',async ()=>{
    const lang=$('kit-language').value;
    if (!Object.hasOwn(langs,lang)) return;
    const current=++generation;
    clearKit();
    $('kit-status').textContent='Loading the starter kit…';
    try {
      const response=await fetch(`/kits/creator/${lang}.txt`,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
      if (!response.ok || !response.headers.get('content-type')?.includes('text/plain')) throw new Error();
      const text=await response.text();
      if (current!==generation) return;
      $('kit-text').textContent=text;
      $('kit-text').lang=lang==='pt'?'pt-BR':lang;
      $('kit-text').dir=lang==='ar'?'rtl':'ltr';
      $('kit-text').hidden=false;
      $('kit-copy').hidden=false;
      $('kit-status').textContent=`${langs[lang]} kit ready.`;
    } catch {
      if (current===generation) $('kit-status').textContent='Preview unavailable. Use the direct download above.';
    }
  });
  $('kit-copy').addEventListener('click',()=>copyText($('kit-text').textContent,$('kit-status'),$('kit-text')));
}
