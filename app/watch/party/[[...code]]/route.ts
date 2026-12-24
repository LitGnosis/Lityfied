export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store, private','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'};
export async function GET(_:Request,{params}:{params:Promise<{code?:string[]}>}){
 const {code}=await params;
 if(code?.length&& (code.length!==1||!/^[A-Za-z0-9_-]{24}$/.test(code[0])))return new Response('Invitation not found.',{status:404,headers});
 // Prefer sharing /watch/party#CODE: fragments are never sent to web servers.
 // A deliberate /watch/party/CODE path is accepted as a one-use invite alias.
 return new Response(null,{status:307,headers:{...headers,Location:'/universe/watch-party/index.html'+(code?.length?'#'+code[0]:'')}});
}
