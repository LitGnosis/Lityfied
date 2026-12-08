'use strict';
(function(root){
 const count=s=>s.trim()?s.trim().split(/\s+/u).length:0;
 function split(text,max=4000){
  const result=[];let rest=text;
  while(rest.length>max){
   let cut=rest.lastIndexOf('\n',max);if(cut<max/2)cut=rest.lastIndexOf(' ',max);
   if(cut<max/2)cut=max;else cut++;
   if(/[\uD800-\uDBFF]/.test(rest[cut-1]))cut--;
   result.push(rest.slice(0,cut));rest=rest.slice(cut);
  }
  if(rest.length)result.push(rest);return result;
 }
 function chapters(text){
  const out=[];let title='Opening',body=[];
  function flush(){const s=body.join('\n').trim();if(s)out.push({title,text:s});body=[]}
  for(const line of text.replace(/\r\n?/g,'\n').split('\n')){
   if(/^(?:#{1,2}\s+\S|chapter\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten)\b|prologue\b|epilogue\b)/i.test(line.trim())){flush();title=line.trim().replace(/^#{1,2}\s+/,'').slice(0,160)}
   else body.push(line);
  }
  flush();return out.map(c=>({...c,words:count(c.text),segments:split(c.text)}))
 }
 function plan(text,pace=150){const p=Math.max(90,Math.min(220,Number(pace)||150)),list=chapters(text),words=list.reduce((n,c)=>n+c.words,0);return{words,pace:p,estimatedSeconds:Math.round(words/p*60),segmentCount:list.reduce((n,c)=>n+c.segments.length,0),chapters:list}}
 const api={count,split,chapters,plan};if(typeof module==='object'&&module.exports)module.exports=api;else root.LityfiedWriting=api;
})(typeof globalThis==='object'?globalThis:this);
