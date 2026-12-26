import { verifiedCreatorAffiliateOffer, clipperGuildEndpoints } from '/config/live-endpoints.js';

const by = id => document.getElementById(id);
const form = by('clipperForm');
const languageLabels = new Map([['en','English'],['es','Spanish'],['pt','Brazilian Portuguese'],['fr','French'],['hi','Hindi']]);
const platforms = new Set(['TikTok','YouTube Shorts','Instagram Reels','Kick','Other public platform']);
const status = by('status'), clipboard = by('clipboard'), output = by('output'), draft = by('draft'), mail = by('mail');

// Configuration is public: never paste a private folder, service token, or unpublished material.
function verifiedFolder(entry) {
  if (entry?.approvedPublicKit !== true || typeof entry.url !== 'string') return null;
  try {
    const url = new URL(entry.url);
    if (url.protocol !== 'https:' || url.hostname !== 'drive.google.com' || url.username ||
        url.password || url.port || url.hash || url.search || !/^\/drive\/folders\/[A-Za-z0-9_-]{10,100}\/?$/.test(url.pathname)) return null;
    return url.href;
  } catch { return null; }
}
const folder = verifiedFolder(clipperGuildEndpoints.RAW_CLIPPING_DRIVE_URL);
if (folder) {
  by('vaultLink').href = folder;
  by('vaultLink').hidden = false;
  by('vaultStatus').textContent = 'Use only the material and terms explicitly cleared in this kit.';
}
const merchant = verifiedCreatorAffiliateOffer();
if (merchant && clipperGuildEndpoints.AFFILIATE_SIGNUP_URL === merchant.signupUrl) {
  by('offerLink').href = merchant.signupUrl;
  by('offerLink').hidden = false;
  by('offerStatus').textContent = `Adult creators can apply to earn ${merchant.commissionPercent}% commission on eligible attributed sales of ${merchant.offerLabel} only. Gumroad reviews applications and sets its terms. Applying does not guarantee approval, earnings or payment. This is a product referral, not video ad revenue or permission to clip footage.`;
}
form.hidden = false;
function resetDraft() {
  output.hidden = true;
  draft.value = '';
  mail.removeAttribute('href');
  clipboard.textContent = '';
}
form.addEventListener('input', () => { resetDraft(); status.textContent = ''; });
form.addEventListener('submit', event => {
  event.preventDefault();
  resetDraft();
  const handle = by('handle').value.trim();
  const region = by('region').value.trim();
  const platform = by('platform').value;
  const language = languageLabels.get(by('language').value);
  if (!/^@?[\p{L}\p{N}_.-]{2,31}$/u.test(handle) || !/^[\p{L}\p{M}\p{N} .,'’()/-]{2,60}$/u.test(region) ||
      !platforms.has(platform) || !language || !by('adult').checked) {
    status.textContent = 'Use a public handle (letters, numbers, dots, dashes or underscores), a country or region, and confirm you’re 18 or older.';
    return;
  }
  const message = [
    'Hello Lityfied Clipper Guild,', '',
    'I’d like to express interest in the single-cut collaboration.',
    'Public handle: ' + handle,
    'Primary platform: ' + platform,
    'Country or broad region: ' + region,
    'Preferred language: ' + language,
    '',
    'Please let me know what sample and asset permissions are needed. Thank you.'
  ].join('\n');
  draft.value = message;
  mail.href = 'mailto:contact@lityfied.com?subject=Clipper%20Guild%20interest&body=' + encodeURIComponent(message);
  output.hidden = false;
  status.textContent = 'Draft ready. Nothing has been sent.';
  draft.focus();
});
by('copy').addEventListener('click', async () => {
  const bio = by('bio');
  try {
    await navigator.clipboard.writeText(bio.value);
    clipboard.textContent = 'Bio template copied.';
  } catch {
    bio.focus();
    bio.select();
    clipboard.textContent = 'Bio template selected. Copy it with your device.';
  }
});
by('clear').addEventListener('click', () => {
  form.reset();
  resetDraft();
  status.textContent = 'Details cleared.';
  by('handle').focus();
});
