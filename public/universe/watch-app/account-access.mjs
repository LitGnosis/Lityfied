/* Explicit guest capability check. No authenticated API request, cookie, form or write. */
export async function invitedAccountAvailable(){
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),7000);
 try{
  const result=await fetch('/adult/api/account/status',{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal});
  if(!result.ok)return false;
  const value=await result.json();return value?.enabled===true;
 }catch{return false;}finally{clearTimeout(timeout);}
}
