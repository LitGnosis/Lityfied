/* Local tools stay hidden on public site navigation. */
(() => {
 'use strict';
 if (!['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) return;
 const links = [...document.querySelectorAll('a[data-local-scene-editor]')];
 if (!links.length) return;
 fetch('/studio-editor', {method:'HEAD', credentials:'same-origin', cache:'no-store'}).then(response => {
  if(response.ok && response.headers.get('X-Lityfied-Local-Editor')==='true') links.forEach(link=>{link.hidden=false;});
 }).catch(()=>{});
})();
