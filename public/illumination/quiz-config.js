/* Public deployment settings; no API secrets or unverified offers. */
export const settings = Object.freeze({
  emailDelivery: null,
  hostedSignup: null,
  bundle: null,
});
/* To opt in after end-to-end verification:
emailDelivery: { enabled: true, endpoint: '/api/illumination/subscribe' }
The same-origin backend must validate and rate limit requests, handle consent,
and return JSON {accepted:true} only after confirmed provider acceptance.
hostedSignup: { enabled: true, url: 'verified provider-hosted HTTPS signup URL' }
bundle: { enabled: true, url: 'verified hosted checkout HTTPS URL' }
The merchant product must be the $27 digital ebook and audiobook offer named 'Complete Book & Audio Bundle'.
*/
