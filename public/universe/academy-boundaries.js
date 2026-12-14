'use strict';
const quiz=document.querySelector('#quiz'),result=document.querySelector('#result'),copy=document.body.dataset,key=['0','2','1'];
quiz.addEventListener('submit', event=>{
 event.preventDefault();
 const pick=new FormData(quiz),answers=key.map((_,i)=>pick.get('q'+i));
 if(answers.some(a=>a===null)){result.textContent=copy.retry;return;}
 const correct=key.filter((v,i)=>v===answers[i]).length;
 result.textContent=copy.score+' '+Math.round(correct*100/3)+'%. '+(correct===3?copy.pass:copy.fail);
});
