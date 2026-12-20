import { verifiedCreatorAffiliateOffer, clipperGuildEndpoints, promoterAffiliateApproval } from '/config/live-endpoints.js';

const anchor = document.getElementById('affiliate-signup');
const status = document.getElementById('affiliate-status');
const offer = verifiedCreatorAffiliateOffer();
const notes = promoterAffiliateApproval?.translations?.[document.documentElement.lang];

// Do not invent payout terms from a URL. Use the verified merchant entry only
// when approved written terms, attribution and product fulfillment were tested.
if (anchor && status && offer && offer.signupUrl === clipperGuildEndpoints.AFFILIATE_SIGNUP_URL &&
    promoterAffiliateApproval?.termsAndFulfillmentVerified === true &&
    typeof notes?.terms === 'string' && notes.terms.trim() &&
    typeof notes?.cta === 'string' && notes.cta.trim()) {
  anchor.href = offer.signupUrl;
  anchor.textContent = notes.cta;
  status.textContent = notes.terms;
  anchor.hidden = false;
}
