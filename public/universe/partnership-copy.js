import {contactAddress} from '/config/partnership-intake.js';
for(const block of document.querySelectorAll('[data-partnership-contact]')){
  const address=contactAddress(block.dataset.partnershipContact);
  const button=block.querySelector('button[data-copy-contact]');
  const status=block.querySelector('[role=status]');
  if(!address||!button||!status||typeof navigator.clipboard?.writeText!=='function')continue;
  button.hidden=false;
  button.addEventListener('click',async()=>{
    try {await navigator.clipboard.writeText(address);status.textContent=' Studio email address copied. No email was sent.';}
    catch {status.textContent=' Could not copy automatically. Select the visible email address to copy it. No email was sent.';}
  });
}
