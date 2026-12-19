// Optional CTA overrides. An empty or invalid value hides the CTA.
export const optionalTargets = Object.freeze({
  shop: '',
  workbook: '',
});
const allowed = Object.freeze({
  shop: new Set(['/shop', '/store', '/#books']),
  workbook: new Set(['/workbook', '/workbooks', '/vault']),
});
export function validateOptionalTarget(key, value) {
  if (!Object.hasOwn(allowed, key) || typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value);
    if (url.origin !== 'https://litgnosis.com' || url.username || url.password || url.search
      || !allowed[key].has(url.pathname + url.hash)) return null;
    return url.href;
  } catch {
    return null;
  }
}

// Supply an exact, owner-verified destination and explicitly set released:true
// only after reviewing the offer, rights, pricing, checkout and fulfillment.
export const providerOffers = Object.freeze({
  gumroadPwyw: Object.freeze({ released: false, url: '' }),
  itch: Object.freeze({ released: false, url: '' }),
  fourthwallMerch: Object.freeze({ released: false, url: '' }),
  printfulMerch: Object.freeze({ released: false, url: '' }),
  kofi: Object.freeze({ released: false, url: '' }),
  stripe: Object.freeze({ released: false, url: '' }),
});
const providerRules = {
  gumroadPwyw: [/^[a-z0-9-]+\.gumroad\.com$/, /^\/l\/[a-zA-Z0-9_-]+\/?$/],
  itch: [/^[a-z0-9-]+\.itch\.io$/, /^\/[a-zA-Z0-9_-]+\/?$/],
  fourthwallMerch: [/^[a-z0-9-]+\.fourthwall\.com$/, /^\/products\/[a-zA-Z0-9_-]+\/?$/],
  printfulMerch: [/^[a-z0-9-]+\.printful\.me$/, /^\/product\/[a-zA-Z0-9_-]+\/?$/],
  kofi: [/^ko-fi\.com$/, /^\/[a-zA-Z0-9_-]+\/?$/],
  stripe: [/^buy\.stripe\.com$/, /^\/(?!test_)[a-zA-Z0-9]+$/],
};
export function validateProviderOffer(key, offer) {
  if (!Object.hasOwn(providerRules, key) || offer?.released !== true || typeof offer.url !== 'string') return null;
  try {
    const url = new URL(offer.url);
    const [host, path] = providerRules[key];
    if (url.protocol !== 'https:' || url.port || url.username || url.password || url.search || url.hash
      || !host.test(url.hostname) || !path.test(url.pathname)) return null;
    return url.href;
  } catch {
    return null;
  }
}
