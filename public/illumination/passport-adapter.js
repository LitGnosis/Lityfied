/* Quiz reward is isolated to the existing Lityfied device-local challenge ledger. */
const quizId = 'quiz:illumination-complete';
const lityfiedHosts = new Set(['lityfied.com','www.lityfied.com']);
let pending;
function loadScouter() {
  if (window.LityfiedScouter) return Promise.resolve(window.LityfiedScouter);
  pending ??= new Promise(resolve => {
    const script = document.createElement('script');
    script.src = '/universe/scouter-progress.js';
    script.onload = () => resolve(window.LityfiedScouter ?? null);
    script.onerror = () => resolve(null);
    document.head.append(script);
  });
  return pending;
}
export function awardQuizXP(scouter) {
  try {
    const before = scouter?.read();
    if (!before?.available) return 'unavailable';
    if (before.ids.includes(quizId) || before.ids.includes(quizId + ':redeemed')) return 'duplicate';
    if (scouter.record(quizId) !== true) return 'unavailable';
    const after = scouter.read();
    return after.available && after.ids.includes(quizId) && after.score - before.score === 35
      ? 'earned' : 'unavailable';
  } catch { return 'unavailable'; }
}
export async function awardForThisSite() {
  if (!lityfiedHosts.has(window.location.hostname)) return 'not-applicable';
  return awardQuizXP(await loadScouter());
}

const socialCodes = new Set(['tiktok','ig','yt','x','snap','tg']);
// A campaign tag is only an eligibility check, not a verified referrer.
// Never persist or emit the channel, raw URL, or quiz answers.
export function eligibleSocialVisit(browser = globalThis.window) {
  const where = browser?.location;
  if (!where || !lityfiedHosts.has(where.hostname) || where.pathname !== '/illumination/index.html') return false;
  const params = new URLSearchParams(where.search);
  const direct = params.getAll('src');
  const utm = params.getAll('utm_source');
  if (direct.length > 1 || utm.length > 1 || (direct.length && utm.length && direct[0] !== utm[0])) return false;
  return socialCodes.has(direct[0] ?? utm[0]);
}

export async function awardSocialQuizXP(browser = globalThis.window) {
  if (!eligibleSocialVisit(browser)) return 'unavailable';
  try {
    const scouter = await loadScouter();
    const before = scouter?.read();
    if (!before?.available) return 'unavailable';
    if (before.socialBonusClaimed) return 'duplicate';
    if (scouter.claimSocialQuizBonus?.() !== true) return 'unavailable';
    const after = scouter.read();
    return after.available && after.socialBonusClaimed && after.score - before.score === 15 ? 'earned' : 'unavailable';
  } catch { return 'unavailable'; }
}
