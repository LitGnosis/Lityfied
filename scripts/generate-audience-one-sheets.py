from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader
from PIL import Image
root=Path(__file__).resolve().parents[1]
out=root/'public/studio-licensing'
art=Image.open(root/'public/universe/studio-front/hero-studio.webp').convert('RGB')
w,h=art.size;ch=int(w/4.5);art=art.crop((0,(h-ch)//2,w,(h+ch)//2))
def create(slug,kicker,title,sub,items,ask,cta,path,disclaimer):
 c=Canvas(str(out/(slug+'.pdf')),pagesize=(612,792),invariant=1,pageCompression=1)
 c.setTitle('Lityfied Studio | '+kicker);c.setAuthor('Lityfied Studio / Lit Gnosis LLC')
 def box(x,y,w,h,color):
  c.setFillColor(HexColor(color));c.rect(x,y,w,h,fill=1,stroke=0)
 def tex(x,y,s,size=11,font='Helvetica',color='#F7F1FF'):
  c.setFillColor(HexColor(color));c.setFont(font,size);c.drawString(x,y,s)
 def para(x,y,s,width=540,size=11,leading=15,color='#D7CBE4',font='Helvetica'):
  line=''
  for word in s.split():
   n=(line+' '+word).strip()
   if c.stringWidth(n,font,size)>width:tex(x,y,line,size,font,color);y-=leading;line=word
   else:line=n
  if line:tex(x,y,line,size,font,color);y-=leading
  return y
 def link(x,y,s,url):
  tex(x,y,s,11,'Helvetica-Bold','#F3D286');c.linkURL(url,(x,y-4,x+c.stringWidth(s,'Helvetica-Bold',11),y+12))
 box(0,0,612,792,'#120D1D');box(36,751,30,3,'#F3D286');tex(76,747,'LITYFIED STUDIO / LIT GNOSIS LLC',10,'Helvetica-Bold','#F3D286')
 tex(36,707,kicker.upper(),11,'Helvetica-Bold','#F3D286');tex(36,671,title,30,'Times-Roman')
 para(36,643,sub);c.drawImage(ImageReader(art),36,480,width=540,height=120)
 tex(36,465,'THE PROGRAMMING / EXISTING STUDIO CONCEPT ART',8,'Helvetica-Bold','#D7CBE4')
 tex(36,439,'PROPOSED STARTING PACKAGES' if slug=='sponsor-one-sheet' else 'WHAT EXISTS TODAY',11,'Helvetica-Bold','#F3D286');y=418
 for head,body in items:
  tex(36,y,head,12,'Helvetica-Bold');y=para(36,y-15,body,size=10.5,leading=14)-11
 assert y>=250,(slug,y)
 box(36,143,540,116,'#2A1C39');tex(50,238,'THE PARTNER ASK',10,'Helvetica-Bold','#F3D286');para(50,217,ask,width=510,size=12,leading=16,color='#F7F1FF')
 link(36,121,cta,'https://lityfied.com'+path);link(36,101,'hello@litgnosis.com','mailto:hello@litgnosis.com?cc=litgnosisllc%40gmail.com')
 tex(36,81,'JOEY SOSA (@JOEYGOTMELIT)   /   WILMINGTON, DE   /   DECEMBER 2026',8,'Helvetica-Bold','#D7CBE4');box(36,71,540,1,'#80649B');para(36,57,disclaimer,size=8.5,leading=11)
 c.showPage();c.save()
create('strategic-partner-one-sheet','Corporate development / strategic partner','Build original worlds with us.','Founder-led independent studio spanning screen media, browser entertainment, publishing and commissioned creative.',[
 ('Public proof of work','The Programming: The Signal Beneath the Signal is a released 3:44 motion-comic episode. Additional shorts and documentary listings.'),
 ('Interactive & commercial capability','Crystal Awakening is a public playable puzzle demo. Commercial Studio offers $297, $797 and $1,497 starting packages; quotes required.'),
 ('Commercial pathways','Commissioned creative, licensing, distribution and publishing. Growth priorities: package rights-cleared work, validate engagement and scale confirmed projects.')],
 'Discuss a strategic partnership, paid pilot, co-production or potential financing conversation for one defined project. Share your proposed role, scope, territory, timing and budget. Qualified proposals are reviewed individually.',
 'Corporate development | Lityfied.com/invest','/invest','Public introduction only. Not a securities or investment offer. No verified standalone audience, revenue or valuation is claimed. No funds or agreements are accepted here.')
create('licensee-one-sheet','Distribution / licensing buyer','Bring stories to your audience.','Original screen, interactive and publishing properties for title-specific discussions with distributors, platforms and institutional buyers.',[
 ('The Programming: The Signal Beneath the Signal','Released motion-comic episode, 3:44, English captions. Public viewing version; request the exact delivery specification.'),
 ('Lantern Signal: The Night the Beacons Went Dark','Animated short with public listing. Runtime, caption options and technical delivery require confirmation.'),
 ('Crystal Awakening & publishing','Public playable browser puzzle demo, 30 gates. Print, digital, translation and audio rights reviewed title by title.')],
 'Propose a screening, distribution license, adaptation or platform pilot; discuss a fee or minimum guarantee subject to clearance. Specify title, use, territory, language, term, window, technical delivery and indicative budget.',
 'Review properties | Lityfied.com/rights','/rights','Public viewing editions are not broadcast masters or usage licenses. Rights, exclusivity, asset clearances and existing obligations require written title-level review.')
create('sponsor-one-sheet','Brand partners / sponsorship','Support original entertainment.','Discuss eligible general-audience placements and branded creative. USD starting rates are proposed and require written confirmation.',[
 ('Network Bumper Spot  |  $150 / week','Request a 10-second animated or voiced bumper. Continuous-feed availability is not guaranteed.'),
 ('Episode & Audio Drama Integration  |  $450 / episode','Request a disclosed 30-second host-read integration by Joey Sosa for an eligible episode or audio drama.'),
 ('Season Founding Partner  |  $1,500 / month','Discuss custom lore integration and social cutdowns. Placement, timing and language requirements are agreed in writing.')],
 'Request a scoped sponsorship proposal. Share your organization, target audience, product, proposed creative, channels, dates and budget. Inventory, disclosure, reporting and approvals must be confirmed before booking.',
 'View sponsor rates | Lityfied.com/sponsors','/sponsors','General-audience programming only; no Lil Lit or Glowville ad placements. On-demand inventory and reporting confirmed individually. No audience reach or placement guarantee.')
