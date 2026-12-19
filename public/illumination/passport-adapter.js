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
