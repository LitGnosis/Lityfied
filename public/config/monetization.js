// Existing published navigation, not payment links or enrollment activation.
const paths = Object.freeze({
  books: 'https://litgnosis.com/books.html',
  workbook: 'https://litgnosis.com/vault.html',
  shop: 'https://lit-gnosis.printify.me/products',
});
export const adultResources = paths;
export const optionalTargets = Object.freeze({shop: paths.shop, workbook: paths.workbook});
export function validateOptionalTarget(key, value) {
  return Object.hasOwn(optionalTargets,key) && value === optionalTargets[key] ? value : null;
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
