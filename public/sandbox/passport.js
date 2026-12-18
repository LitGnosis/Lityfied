(() => {
  'use strict';
  const endpoint = '/api/sandbox';
  const sessionKey = 'lityfied.passport.sandbox.session.v1';
  const visitSet = new Set(['pillar-0','pillar-1','pillar-2','pillar-3','pillar-4','pillar-5','pillar-6','feature-0','feature-2','feature-3','feature-4','feature-5']);
  const titles = {
    'first-awakening-v1':'First Awakening · Archetype Wars',
    'illusion-breaker':'Illusion Breaker · Arena',
    'sovereign-protector':'Sovereign Protector · Boundary Blitz'
  };
  const byId = id => document.getElementById(id);
  const notice = byId('notice');
  const signin = byId('signin');
  const dashboard = byId('dashboard');
  const requestForm = byId('auth-request');
  const verifyForm = byId('auth-verify');
  const emailField = byId('auth-email');
  const codeField = byId('auth-code');
  const checkoutNotice = byId('checkout-notice');
  let session = null;
  let busy = false;

  const remembered = name => {
    try {
      const value = localStorage.getItem(name);
      return value && value.length <= 16384 ? value : '';
    } catch { return ''; }
  };
  const readJSON = name => {
    try { return JSON.parse(remembered(name)); } catch { return null; }
  };
  function browserProgress() {
    const visits = readJSON('lityfied.frontdoor.xp.v1');
    const arcade = readJSON('lityfied.arcade.v1');
    const unlocks = [];
    if (remembered('lityfied.passport.archetype-wars.v1') === 'first-awakening-v1') unlocks.push('first-awakening-v1');
    if (Array.isArray(arcade?.arena?.badges) && arcade.arena.badges.includes('illusion-breaker')) unlocks.push('illusion-breaker');
    if (Array.isArray(arcade?.blitz?.badges) && arcade.blitz.badges.includes('sovereign-protector')) unlocks.push('sovereign-protector');
    return {unlocks, visits: Array.isArray(visits) ? [...new Set(visits.filter(entry => visitSet.has(entry)))] : []};
  }
  async function api(path, body, authenticated = false) {
    const headers = {};
    if (authenticated && session?.token) headers.Authorization = 'Bearer ' + session.token;
    if (body) headers['Content-Type'] = 'application/json';
    try {
      const res = await fetch(endpoint+path,{
        method:body?'POST':'GET',headers,body:body?JSON.stringify(body):undefined,
        cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(10000)
      });
      return {status:res.status,data:await res.json()};
    } catch {
      return {status:503,data:{}};
    }
  }
  function forget() {
    session = null;
    try {sessionStorage.removeItem(sessionKey);} catch {}
  }
  function showSignIn() {
    requestForm.reset();
    verifyForm.reset();
    dashboard.hidden = true;
    signin.hidden = false;
    verifyForm.hidden = true;
    requestForm.hidden = false;
  }
  function stateMessage(message) { notice.textContent=message; }
  function expired() {
    forget();
    showSignIn();
    stateMessage('Your test session ended. Sign in again to continue.');
  }
  function render(data) {
    const mode = {
      free:'Free test account',
      'sovereign-monthly':'Sovereign Pass · Monthly test subscription',
      'sovereign-annual':'Sovereign Pass · Annual test subscription'
    };
    const xp = data.progress?.xp;
    byId('xp').textContent = Number.isSafeInteger(xp) && xp>=0 ? xp+' saved XP' : 'Not available';
    byId('tier').textContent = Object.hasOwn(mode,data.tier)?mode[data.tier]:'Not available';
    const list = byId('badges');
    list.replaceChildren();
    const unlocks = data.progress?.unlocks;
    const visits = data.progress?.visits;
    for (const key of Array.isArray(unlocks) ? unlocks : []) {
      if (!Object.hasOwn(titles,key)) continue;
      const item = document.createElement('li');
      item.textContent=titles[key];
      list.appendChild(item);
    }
    if (Number.isSafeInteger(xp) && Array.isArray(visits) && xp>=100) {
      const item = document.createElement('li');
      item.textContent = 'The Lantern Beyond the Gate · At the seventh door, the Architect left a lantern by the exit so every traveler could find a way home.';
      list.appendChild(item);
    }
    if (!list.children.length) {
      const item = document.createElement('li');
      item.textContent='No saved unlocks yet.';
      list.appendChild(item);
    }
  }
  const pending = async action => {
    if (busy) return;
    busy = true;
    document.querySelectorAll('button').forEach(x=>x.disabled=true);
    try { await action(); }
    finally { document.querySelectorAll('button').forEach(x=>x.disabled=false); busy=false; }
  };
  const refresh = async () => {
    const result = await api('/passport',null,true);
    if (result.status === 401) {expired();return false;}
    if (result.status !== 200 || !result.data.progress) {
      stateMessage('The sandbox Passport couldn’t load. Try refreshing the account.');
      return false;
    }
    render(result.data);
    return true;
  };
  function showDashboard() {
    signin.hidden=true;
    dashboard.hidden=false;
  }
  requestForm.addEventListener('submit',event=>{
    event.preventDefault();
    if (!requestForm.reportValidity()) return;
    void pending(async()=>{
      stateMessage('Requesting your test sign-in code…');
      const result=await api('/passport-auth',{action:'request',email:emailField.value.trim()});
      if (result.status===202) {
        requestForm.hidden=true;
        verifyForm.hidden=false;
        codeField.focus();
        stateMessage('If this address is an invited tester, check your inbox for a six-digit code.');
      } else stateMessage(result.status===429?'Wait about a minute before requesting another code.':'Couldn’t request a code. Confirm the test email or try again.');
    });
  });
  verifyForm.addEventListener('submit',event=>{
    event.preventDefault();
    if (!verifyForm.reportValidity()) return;
    void pending(async()=>{
      stateMessage('Checking your test code…');
      const result=await api('/passport-auth',{action:'verify',email:emailField.value.trim(),code:codeField.value});
      codeField.value='';
      if (result.status===200 && typeof result.data.token==='string' && Number.isFinite(result.data.expiresIn)) {
        session={token:result.data.token, expires:Date.now()+result.data.expiresIn*1000};
        try {sessionStorage.setItem(sessionKey,JSON.stringify(session));} catch {}
        stateMessage('');
        showDashboard();
        await refresh();
        if(!dashboard.hidden) byId('dash-title').focus();
      } else stateMessage('That code didn’t work or expired. Try again or request a new code.');
    });
  });
  byId('change-email').addEventListener('click',()=>{showSignIn();stateMessage('');emailField.focus();});
  byId('refresh').addEventListener('click',()=>void pending(async()=>{if(await refresh())stateMessage('Account refreshed.');}));
  byId('save-progress').addEventListener('click',()=>void pending(async()=>{
    const progress=browserProgress();
    const result=await api('/passport',progress,true);
    if (result.status===401) return expired();
    if (result.status===200 && result.data.progress) {
      render(result.data);
      stateMessage(progress.unlocks.length||progress.visits.length
        ? 'Saved this browser’s eligible exploration and badges.'
        : 'There’s no eligible local progress to add. Your saved Passport was not changed.');
    } else stateMessage('Couldn’t confirm the save. Your browser progress is still here, and you can safely retry.');
  }));
  byId('signout').addEventListener('click',()=>void pending(async()=>{
    const result = await api('/passport-auth',{action:'signout'},true);
    forget();showSignIn();emailField.focus();
    stateMessage(result.status===200?'Signed out of the test Passport.':'Test session cleared in this tab.');
  }));
  byId('start-checkout').addEventListener('submit',event=>{
    event.preventDefault();
    if (!event.currentTarget.reportValidity()) return;
    void pending(async()=>{
      checkoutNotice.textContent='Opening Stripe test checkout…';
      const result=await api('/checkout',{sku:byId('sku').value},true);
      if (result.status===401) {checkoutNotice.textContent='';return expired();}
      if (result.status===200 && typeof result.data.url==='string') {
        try {
          const next = new URL(result.data.url);
          if (next.origin==='https://checkout.stripe.com' && !next.username && !next.password &&
              /(?:^|\/)cs_test_[A-Za-z0-9]+(?:\/|$)/.test(next.pathname)) {
            location.assign(next.href);
            return;
          }
        } catch {}
      }
      checkoutNotice.textContent=result.status===409
        ? 'A test subscription or checkout is already open for this account. Refresh the Passport or finish that attempt first.'
        : 'Test checkout isn’t available for this selection. Ask the sandbox owner to verify its test Price ID.';
    });
  });
  async function start() {
    const config=await api('/passport-auth');
    if (config.status!==200 || config.data.enabled!==true) {
      stateMessage('The test account and checkout are off. Your browser’s Passport still works.');
      return;
    }
    const url=new URL(location.href);
    const outcome=url.searchParams.get('checkout');
    if (outcome) history.replaceState(null,'',url.pathname);
    try {
      const cached=JSON.parse(sessionStorage.getItem(sessionKey)||'null');
      if (typeof cached?.token==='string' && cached.expires>Date.now()) session=cached;
    } catch {}
    if (!session) {showSignIn();stateMessage('');return;}
    showDashboard();
    stateMessage('');
    await refresh();
    if (outcome==='success' && !dashboard.hidden) checkoutNotice.textContent='Returned from test checkout. A verified Stripe event, not this return page, updates your Pass. Refresh the account to check.';
    if (outcome==='canceled' && !dashboard.hidden) checkoutNotice.textContent='Test checkout closed without completing.';
  }
  void start();
})();
