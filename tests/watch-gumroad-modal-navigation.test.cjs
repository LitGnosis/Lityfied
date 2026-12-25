const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
test('legacy book modal offers visible target with dialog-close focus and no purchase expansion',()=>{
 const s=fs.readFileSync('public/components/UniversalBookEditionModal.js','utf8');
 const browser=fs.readFileSync('scripts/books-browser-smoke.py','utf8');
 assert.match(s,/offerDestination=offer;\s*dialog.close\(\);\s*window.location.hash=offer.id/);
 assert.match(s,/heading.focus\(\{preventScroll:true\}\);\s*offer.scrollIntoView/);
 assert.match(s,/else opener\?\.focus\(\)/);
 assert.match(browser,/sovereign-bundle-title'\)\)\.to_be_focused/);
});
