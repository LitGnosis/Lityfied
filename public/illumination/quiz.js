import { settings } from './quiz-config.js';
import { awardForThisSite, eligibleSocialVisit, awardSocialQuizXP } from './passport-adapter.js';

export const questions = [
  ['A familiar belief is challenged. What do you usually do?', [
    ['Stick with what I know.',0],['Get curious and ask what changed.',1],['Look for the assumption behind it.',2],['Test a new view and decide what still holds.',3]
  ]],
  ['Someone asks for more time than you want to give. What comes first?', [
    ['Agree, then work out the cost later.',0],['Take a minute before answering.',1],['Say what I can offer and what I can’t.',2],['State a limit clearly and honour it without blame.',3]
  ]],
  ['You catch yourself repeating a pattern you meant to change. What helps?', [
    ['Put it out of my mind and move on.',0],['Notice when it tends to happen.',1],['Try one different response next time.',2],['Plan a small experiment and review what happens.',3]
  ]],
  ['With too many options on the table, how do you pick one?', [
    ['Go with the most familiar choice.',0],['Find one fact that would help me decide.',1],['Compare the options against what matters to me.',2],['Choose a reversible step and give it a clear review date.',3]
  ]],
  ['How do you want to end today?', [
    ['Give myself permission to rest.',0],['Name one thing I noticed about myself.',1],['Choose one habit or boundary to practise tomorrow.',2],['Write the smallest next action and when I’ll do it.',3]
  ]],
];
export const stages = [
  ['Stage 1 · The Programmed','Start with noticing. Pick one routine today and ask what it does for you before changing anything.'],
  ['Stage 2 · Signal Seeker','Follow one good question. Write down something you noticed and what you still want to understand.'],
  ['Stage 3 · Illusion Breaker','Try a small experiment. Take one old assumption and choose a different response you can test this week.'],
  ['Stage 4 · Sovereign Architect','Make a deliberate choice stick. Name a boundary or habit and choose when to review whether it serves you.'],
];
export function scoreAnswers(answers) {
  if (!Array.isArray(answers) || answers.length !== questions.length) throw new TypeError('Five answers required');
  let score = 0;
  for (const value of answers) {
    if (!Number.isInteger(value) || value < 0 || value > 3) throw new TypeError('Invalid answer');
    score += value;
  }
  return score < 4 ? 0 : score < 8 ? 1 : score < 12 ? 2 : 3;
}
export function resolveBrand(host) {
  const lit = host === 'litgnosis.com' || host === 'www.litgnosis.com';
  return lit
    ? { key:'litgnosis', name:'Lit Gnosis', home:'https://litgnosis.com/', intro:'Five choices. One minute. See which L.I.T. habit you might practise next.' }
    : { key:'lityfied', name:'Lityfied Studio', home:'https://lityfied.com/', intro:'Five choices. One minute. See how you move through the world of the Lit Gnosis Universe.' };
}
export function safeBundle(entry) {
  if (entry?.enabled !== true || !entry.url) return null;
  try {
    const u = new URL(entry.url);
    if (u.protocol !== 'https:' || u.username || u.password || u.port || u.search || u.hash) return null;
    const ok = (u.hostname === 'buy.stripe.com' && /^\/[a-z0-9]{8,}\/?$/i.test(u.pathname) && !u.pathname.startsWith('/test_'))
      || (/^[a-z0-9-]+\.gumroad\.com$/i.test(u.hostname) && /^\/l\/[a-z0-9_-]+\/?$/i.test(u.pathname))
      || (/^[a-z0-9-]+\.fourthwall\.com$/i.test(u.hostname) && /^\/products\/[a-z0-9_-]+\/?$/i.test(u.pathname));
    return ok ? u.href : null;
  } catch { return null; }
}
export function safeSignup(entry) {
  if (entry?.enabled !== true || !entry.url) return null;
  try {
    const u = new URL(entry.url);
    if (u.protocol !== 'https:' || u.username || u.password || u.port || u.search || u.hash) return null;
    if (!/^\/[a-zA-Z0-9_/-]+\/?$/.test(u.pathname)) return null;
    const domain = u.hostname;
    const ok = /^(?:[a-z0-9-]+\.)?sibforms\.com$/.test(domain)
      || ['forms.mailerlite.com','preview.mailerlite.io','subscribepage.io','www.subscribepage.io','subscribepage.com','www.subscribepage.com'].includes(domain);
    return ok ? u.href : null;
  } catch { return null; }
}
function main() {
  const $ = id => document.getElementById(id);
  if (!$('begin')) return;
  const brand = resolveBrand(window.location.hostname);
  const link = brand.home + 'illumination/index.html';
  document.documentElement.dataset.brand = brand.key;
  document.title = '60-Second Illumination Quiz | ' + brand.name;
  $('quiz-canonical').href = link;
  $('brand-intro').textContent = brand.intro;
  $('brand-home').href = $('footer-home').href = brand.home;
  $('brand-home').textContent = brand.name;
  $('footer-home').textContent = 'Back to ' + brand.name;
  const checkout = safeBundle(settings.bundle);
  if (checkout) {
    $('book-link').href = checkout;
    $('book-link').textContent = 'Get the Complete Book & Audio Bundle · $27';
  }
  const form = $('email-form');
  const hosted = safeSignup(settings.hostedSignup);
  const emailEnabled = settings.emailDelivery?.enabled === true &&
    settings.emailDelivery?.endpoint === '/api/illumination/subscribe';
  form.hidden = !emailEnabled;
  if (!emailEnabled && hosted) {
    $('hosted-link').href = hosted;
    $('hosted-signup').hidden = false;
  }
  let stageIndex = 0, index = 0, run = 0;
  const scores = [];
  function showQuestion() {
    $('outcome').hidden = $('resources').hidden = $('books').hidden = $('intro').hidden = true;
    $('question').hidden = false;
    const [prompt, choices] = questions[index];
    $('step-label').textContent = 'Question ' + (index + 1) + ' of ' + questions.length;
    $('quiz-progress').value = scores.length;
    $('prompt').textContent = prompt;
    $('back').hidden = index === 0;
    const nodes = choices.map(([label, value]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'answer';
      button.textContent = label;
      button.setAttribute('aria-pressed', String(scores[index] === value));
      button.addEventListener('click', () => {
        if (!button.isConnected) return;
        scores[index] = value;
        if (index + 1 === questions.length) showResult();
        else { index++; showQuestion(); }
      });
      return button;
    });
    $('answers').replaceChildren(...nodes);
    $('prompt').focus();
  }
  function begin() {
    run++;
    index = 0;
    scores.length = 0;
    $('share-status').textContent = '';
    $('share-manual').hidden = true;
    $('result-xp').hidden = true;
    $('social-quiz-bonus').hidden = true;
    $('social-quiz-claim').disabled = false;
    $('social-quiz-status').textContent = '';
    form.reset();
    $('email-status').textContent = '';
    showQuestion();
  }
  async function showResult() {
    const current = run;
    stageIndex = scoreAnswers(scores);
    $('stage').textContent = stages[stageIndex][0];
    $('result-copy').textContent = stages[stageIndex][1];
    $('question').hidden = true;
    $('outcome').hidden = $('resources').hidden = $('books').hidden = false;
    $('stage').focus();
    const xp = await awardForThisSite();
    if (current !== run || xp === 'not-applicable') return;
    $('result-xp').hidden = false;
    $('result-xp').textContent = xp === 'earned' ? '+35 Architect Passport XP earned on this device.'
      : xp === 'duplicate' ? 'This device has already earned the one-time quiz XP.'
      : 'Passport XP could not be saved. Your result is still available.';
    if ((xp === 'earned' || xp === 'duplicate') && eligibleSocialVisit()) $('social-quiz-bonus').hidden = false;
  }
  $('social-quiz-claim').addEventListener('click', async () => {
    const button = $('social-quiz-claim'), status = $('social-quiz-status');
    if ($('outcome').hidden || $('social-quiz-bonus').hidden || button.disabled) return;
    button.disabled = true;
    const current = run;
    const bonus = await awardSocialQuizXP();
    if (run !== current) return;
    status.textContent = bonus === 'earned' ? '+15 bonus XP saved on this device.'
      : bonus === 'duplicate' ? 'This device has already claimed the social quiz bonus.'
      : 'Bonus XP could not be saved. All free resources are still available.';
    if (bonus === 'unavailable') button.disabled = false;
  });
  $('back').addEventListener('click', () => { if (index > 0) { index--; showQuestion(); } });
  $('begin').addEventListener('click', begin);
  $('restart').addEventListener('click', begin);
  $('begin').hidden = false;
  $('share').addEventListener('click', async () => {
    $('share-status').textContent = '';
    $('share-manual').hidden = true;
    const message = 'My Illumination Quiz result: ' + stages[stageIndex][0] + '.';
    try {
      if (typeof navigator.share === 'function') {
        try { await navigator.share({ title: 'Illumination Quiz', text: message, url: link }); return; }
        catch (error) { if (error?.name === 'AbortError') return; }
      }
      await navigator.clipboard.writeText(message + ' ' + link);
      $('share-status').textContent = 'Result and link copied.';
    } catch {
      $('share-text').value = message + ' ' + link;
      $('share-manual').hidden = false;
      $('share-text').focus();
      $('share-text').select();
      $('share-status').textContent = 'Copy the selected text to share.';
    }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!emailEnabled || $('outcome').hidden) return;
    const status = $('email-status');
    const button = form.querySelector('button');
    if (button.disabled || !form.reportValidity()) return;
    button.disabled = true;
    const current = run;
    status.textContent = 'Submitting your request…';
    try {
      const response = await fetch(settings.emailDelivery.endpoint, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({ email:$('email').value.trim(), marketingConsent:$('optin').checked }),
        credentials:'same-origin', cache:'no-store', redirect:'error',
      });
      const result = response.ok ? await response.json() : null;
      if (result?.accepted !== true) throw new Error();
      if (run === current) {
        form.reset();
        status.textContent = 'Request accepted. Check your inbox for next steps.';
      }
    } catch {
      if (run === current) status.textContent = 'Email is unavailable right now. You can still open the free resources above.';
    } finally { button.disabled = false; }
  });
}
if (typeof document !== 'undefined') main();

