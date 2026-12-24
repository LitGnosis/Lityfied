import { VIDEO, eligible } from '../../../public/universe/watch-app/longform-catalog.mjs';
export const dynamic = 'force-dynamic';
const origin='https://lityfied.com';
const escape=(s:unknown)=>String(s).replace(/[<>&"']/g,c=>({ '<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;' }[c]!));
export async function GET(){
 const body=`<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><title>Lityfied — Reviewed HD screenings</title><link>${origin}/watch</link><description>Reviewed silent NASA video references only; 10-minute minimum, HD; no Lityfied ownership, broadcast or licensing grant.</description>${VIDEO.filter(eligible).map(t=>`<item><title>${escape(t.title)}</title><link>${origin+t.href}</link><description>${escape(t.description+' Silent NASA visualization. Credit: '+t.credit+'. Source usage: '+t.rights+'. No affiliation or license grant.')}</description><media:content url="${escape(t.src)}" type="video/webm" medium="video" expression="full" duration="${Math.floor(Number(t.duration))}" width="${t.width}" height="${t.height}"><media:thumbnail url="${origin+t.poster}"/><media:credit role="producer">${escape(t.credit)}</media:credit></media:content></item>`).join('')}</channel></rss>`;
 return new Response(body,{headers:{'Content-Type':'application/rss+xml; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
