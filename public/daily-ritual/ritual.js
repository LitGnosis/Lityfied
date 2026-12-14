'use strict';
const status=document.getElementById('offline');
if('serviceWorker' in navigator&&location.pathname==='/daily-ritual/index.html'){
 navigator.serviceWorker.register('/daily-ritual/sw.js',{scope:'/daily-ritual/'}).then(()=>{
  if(navigator.serviceWorker.controller)status.textContent='Available on this device after the first successful setup.';
  else navigator.serviceWorker.ready.then(()=>{status.textContent='Offline setup completed. Reload once to use offline.';});
 }).catch(()=>{status.textContent='Offline setup unavailable. Online use still works.';});
}

