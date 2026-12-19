(() => {
 const q=document.getElementById("cosmic-search"), kind=document.getElementById("cosmic-kind"), out=document.getElementById("cosmic-results");
 if(!q||!kind||!out)return;
 const entries=[...document.querySelectorAll("#cosmic-index [data-cosmic]")];
 function filter(){
   const search=q.value.trim().toLocaleLowerCase();
   let count=0;
   for(const entry of entries){
     const visible=(!kind.value||entry.dataset.cosmic===kind.value)&&entry.textContent.toLocaleLowerCase().includes(search);
     entry.hidden=!visible;
     if(visible)count++;
   }
   out.textContent=count?count+(count===1?" guide":" guides"):"No guides match. Try a different word or category.";
 }
 function openQuest(){if(location.hash==="#scouter-quest")document.getElementById("scouter-quest")?.closest("details")?.setAttribute("open","");}
 document.querySelector('#cosmic-index a[href="#scouter-quest"]')?.addEventListener("click",()=>document.getElementById("scouter-quest")?.closest("details")?.setAttribute("open",""));
 window.addEventListener("hashchange",openQuest);openQuest();
 q.addEventListener("input",filter);kind.addEventListener("change",filter);
})();
