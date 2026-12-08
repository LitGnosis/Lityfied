'use strict';
(()=>{const $=s=>document.querySelector(s);
function input(){
 const format=$('#format').value,title=$('#docTitle').value.trim(),sections=[],columns=[],rows=[];
 if(!title)throw Error('Enter a title');
 if(format==='xlsx'){
  const lines=$('#tsv').value.replace(/\r\n/g,'\n').split('\n');while(lines.length&&!lines[lines.length-1].trim())lines.pop();
  columns.push(...(lines.shift()||'').split('\t'));for(const line of lines)rows.push(line.split('\t'));
  if(!rows.length||rows.length>150||columns.length>12||columns.some(v=>!v.trim()||v.length>100)||rows.some(r=>r.length!==columns.length||r.some(v=>v.length>500)))throw Error('Use a rectangular table with 1–12 columns and 1–150 data rows.');
 }else{
  let heading='Overview',buf=[];const flush=()=>{const body=buf.join('\n').trim();if(body)sections.push({heading,body});buf=[]};
  for(const line of $('#body').value.split(/\r?\n/)){if(/^##\s+\S/.test(line)){flush();heading=line.replace(/^##\s+/,'').trim()}else buf.push(line)}flush();
  if(!sections.length||sections.length>16||sections.some(s=>s.heading.length>100||s.body.length>(format==='pptx'?420:2000)))throw Error('Use 1–16 sections with headings up to 100 characters and bodies up to '+(format==='pptx'?420:2000)+' characters.');
 }
 return {format,content:{title,sections,columns,rows}};
}
$('#format').onchange=()=>{const table=$('#format').value==='xlsx';$('#table').hidden=!table;$('#sections').hidden=table};
$('#exportForm').onsubmit=async e=>{e.preventDefault();const b=$('#download'),status=$('#officeStatus');if(b.disabled)return;b.disabled=true;try{const p=input();status.textContent='Creating file…';const r=await fetch('/v1/free-office/export',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p),credentials:'same-origin',cache:'no-store'});if(!r.ok){let msg='Export failed';try{const d=await r.json();if(typeof d.detail==='string')msg=d.detail}catch{}throw Error(msg)}const blob=await r.blob();if(!blob.size)throw Error('Empty file');const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='lityfied-document.'+p.format;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);status.textContent='File created. Check your downloads.'}catch(err){status.textContent=err.message}finally{b.disabled=false}};
})();