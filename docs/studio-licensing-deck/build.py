"""Build the Lityfied 8-page Studio Press & Licensing Deck from its bundled art.
Run from any directory: python docs/studio-licensing-deck/build.py
Needs Python, reportlab, Pillow, and Playfair Display plus DejaVu Sans.
The crop-neutral art inputs are committed with this source, not fetched at build time.
"""
import argparse
from io import BytesIO
from pathlib import Path
from PIL import Image, ImageOps
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.lib.utils import ImageReader, simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
ART = HERE / "assets"
W, H = 960, 540
INK = "#1f192a"
DEEP = "#1c1727"
PANEL = "#292235"
PALE = "#f6efe6"
PAPER = "#fbf8f2"
ASH = "#534c5b"
MUTED = "#c7bacb"
LILAC = "#e5d5f0"
RULE = "#d8cbd5"
GOLD = "#f0c87b"
DARKGOLD = "#735225"
WHITE = "#fff8ee"
STUDIO = "https://lityfied.com"
PUBLISHER = "https://litgnosis.com"
CONTACT = "LitGnosisLLC@gmail.com"
MAIL = "mailto:" + CONTACT

def color(c): return HexColor(c)

def fonts(playfair, sans):
    for key, path in {
        "title": playfair / "PlayfairDisplay_400Regular.ttf",
        "italic": playfair / "PlayfairDisplay_400Regular_Italic.ttf",
        "body": sans / "DejaVuSans.ttf",
        "bold": sans / "DejaVuSans-Bold.ttf",
    }.items():
        pdfmetrics.registerFont(TTFont(key, str(path)))

def rect(c, x, top, w, h, fill, stroke=None):
    c.setFillColor(color(fill))
    if stroke: c.setStrokeColor(color(stroke))
    c.rect(x, H-top-h, w, h, fill=1, stroke=bool(stroke))

def line(c, x1, top1, x2, top2, col, width=0.6):
    c.setStrokeColor(color(col)); c.setLineWidth(width)
    c.line(x1, H-top1, x2, H-top2)

def txt(c, x, top, s, size, font="body", col=INK, limit=None):
    if limit is not None:
        assert pdfmetrics.stringWidth(s, font, size) <= limit + .01, (s, limit)
    c.setFillColor(color(col)); c.setFont(font, size)
    c.drawString(x, H-top-size, s)

def words(c, x, top, s, width, size=13, leading=19, font="body", col=INK, maxlines=None):
    lines = simpleSplit(s, font, size, width)
    if maxlines is not None: assert len(lines) <= maxlines, s
    for i, item in enumerate(lines): txt(c, x, top+i*leading, item, size, font, col, width)
    return top+len(lines)*leading

def tag(c, x, top, s, dark=True):
    txt(c,x,top,s.upper(),10,"bold",GOLD if dark else DARKGOLD)

def rulefooter(c, page, dark=False):
    tone = MUTED if dark else ASH
    line(c,46,502,914,502,"#5f5163" if dark else RULE)
    txt(c,46,514,"LITYFIED STUDIO   /   LIT GNOSIS",8,"bold",tone)
    txt(c,790,514,f"PRESS & LICENSING  /  {page:02d}",8,"bold",tone)

def bg(c, dark=False):
    rect(c,0,0,W,H,DEEP if dark else PAPER)

def framed(c, label, x, top, w, h, mode="cover", center=(.5,.5)):
    with Image.open(ART/(label+".jpg")) as im:
        im = im.convert("RGB")
        if mode == "cover":
            im = ImageOps.fit(im, (round(w*1.5),round(h*1.5)), Image.Resampling.LANCZOS, centering=center)
        else:
            im.thumbnail((round(w*1.5),round(h*1.5)),Image.Resampling.LANCZOS)
        iw,ih = im.size
        scale = min(w/iw,h/ih)
        aw,ah = iw*scale,ih*scale
        jpeg = BytesIO()
        im.convert("RGB").save(jpeg,"JPEG",quality=89,optimize=True,subsampling=0)
        jpeg.seek(0)
        c.drawImage(ImageReader(jpeg),x+(w-aw)/2,H-top-(h-ah)/2-ah,aw,ah)

def link(c, x, top, label, destination, dark=False, width=None):
    fs=11
    fg=GOLD if dark else "#59356b"
    width=width or pdfmetrics.stringWidth(label,"bold",fs)
    txt(c,x,top,label,fs,"bold",fg,width)
    line(c,x,top+15,x+width,top+15,fg,0.6)
    c.linkURL(destination,(x,H-top-21,x+width+4,H-top+3),relative=0,thickness=0)

def header(c, eyebrow, title, sub, dark=False):
    tag(c,46,36,eyebrow,dark)
    txt(c,46,53,title,41,"title",WHITE if dark else INK,868)
    words(c,48,115,sub,860,13,18,col=MUTED if dark else ASH,maxlines=2)

def page(c):
    c.showPage()

def cover(c):
    bg(c, True)
    framed(c,"cover-hero",405,0,555,502,center=(.58,.48))
    rect(c,0,0,47,500,DEEP)
    rect(c,46,45,406,420,DEEP)
    line(c,46,45,452,45,GOLD)
    line(c,452,45,452,466,"#634d67")
    tag(c,66,69,"Lityfied Studio")
    txt(c,62,102,"Studio Press",49,"title",WHITE,375)
    txt(c,62,160,"& Licensing",49,"title",WHITE,375)
    txt(c,62,218,"Deck",55,"italic",GOLD,375)
    words(c,66,300,"Original entertainment, publishing and partner opportunities from the Lit Gnosis Universe.",349,15,23,col=LILAC,maxlines=3)
    txt(c,66,394,"FOUNDED BY JOEY SOSA  /  @JOEYGOTMELIT",9,"bold",GOLD)
    link(c,66,421,"Visit Lityfied Studio",STUDIO,True)
    rulefooter(c,1,True)
    page(c)

def studio(c):
    bg(c)
    tag(c,46,36,"01  /  Studio & founder",False)
    txt(c,46,58,"Stories you can",44,"title",INK)
    txt(c,46,110,"step inside.",44,"italic",INK)
    words(c,48,185,"Lityfied Studio is the entertainment and creative technology arm of the Lit Gnosis Universe. Its work spans animated stories, browser games and original media.",430,15,22,col=INK,maxlines=4)
    line(c,48,286,473,286,RULE)
    txt(c,48,308,"Joey Sosa",21,"title",INK)
    words(c,49,342,"Founder of Lit Gnosis and Lityfied Studio. An author and creator, he is also known as @JoeyGotMeLit. The L.I.T. Method stands for Living Intentionally Today: Awaken, Protect, Evolve.",421,13,19,col=ASH,maxlines=5)
    link(c,49,456,"Official press page",STUDIO+"/press")
    framed(c,"joey",550,38,364,424,center=(.5,.38))
    txt(c,550,473,"JOEY SOSA  /  OFFICIAL FOUNDER PORTRAIT",8,"bold",DARKGOLD)
    rulefooter(c,2)
    page(c)

def screen(c):
    bg(c,True)
    header(c,"02  /  Screening network","Watch the work.","Three public previews for buyers, curators and prospective creative partners.",True)
    cards=[
      ("seventh","ANIMATED LORE SHORT","Vespera and the Seventh Window","Vespera follows a signal through the Outer Ring. A 60-second animated short with an illustrated lore chapter and English captions.","View short & story",STUDIO+"/franchise-encyclopedia/vespera-and-the-seventh-window.html"),
      ("studio-hero","TRAILER","The Programming","An original Lityfied trailer and visual introduction to the studio’s speculative worlds.","Open screening network",STUDIO+"/watch"),
      ("ident","STUDIO SAMPLE","Lityfied Studio Ident","A short studio signature. Preview it in the commercial portfolio and screening lineup.","View studio samples",STUDIO+"/commercial-studio.html#selected-work"),
    ]
    for i,(art,label,title,desc,cta,url) in enumerate(cards):
        x=46+i*294
        framed(c,art,x,169,280,156)
        rect(c,x,325,280,158,PANEL)
        tag(c,x+14,339,label)
        txt(c,x+14,357,title,16 if i==0 else 22,"title",WHITE,252)
        words(c,x+14,391,desc,252,11,15,col=MUTED,maxlines=4)
        link(c,x+14,460,cta,url,True)
    rulefooter(c,3,True)
    page(c)

def rights(c):
    bg(c)
    header(c,"03  /  Rights & licensing","Start with the intended use.","Rights discussions are tailored to a specific work, use, territory, language and term.")
    box=[
      ("01","Screen & exhibition","Film or animation adaptation, screenings, educational streaming and related uses may be discussed separately."),
      ("02","Publishing & audio","Translation, territorial publishing, audiobook or spoken-word uses depend on the specific work and proposed edition."),
      ("03","Interactive & consumer","Browser games, character uses, merchandising and interactive experiences require project-by-project review."),
      ("04","Education & workplace","Ask about classroom use, institutional licenses or adult professional-development pilots as separate formats."),
    ]
    for i,(no,title,copy) in enumerate(box):
        x=46+(i%2)*291
        y=163+(i//2)*123
        rect(c,x,y,273,108,PALE)
        tag(c,x+13,y+11,no,False)
        txt(c,x+13,y+27,title,19,"title",INK,248)
        words(c,x+13,y+54,copy,246,11,15,col=ASH,maxlines=3)
    framed(c,"gameplay",632,163,282,160)
    words(c,632,338,"Gameplay image: Seven Gates of Discernment",280,10,14,"bold",ASH,maxlines=2)
    words(c,632,376,"No license, exclusivity or availability is implied. All rights are subject to verification and a signed agreement.",282,11,16,col=ASH,maxlines=4)
    link(c,632,460,"Request rights information",STUDIO+"/rights")
    rulefooter(c,4)
    page(c)

def commercial(c):
    bg(c,True)
    header(c,"04  /  Commercial studio","The brief comes first.","For publishers, brands and organizations commissioning original creative work.",True)
    rows=[
      ("01","Short-form campaigns","Book trailers, visual essays and short campaign pieces designed around a defined audience and use."),
      ("02","Illustrated & animated work","Anime-influenced, stylized 3D or illustrated storytelling. Samples show selected styles, not a production guarantee."),
      ("03","Brand worlds & characters","A scoped world-building proposal, with character treatments and adaptation options where rights and capacity permit."),
    ]
    for i,(no,title,desc) in enumerate(rows):
        y=165+i*92
        line(c,48,y,521,y,"#63546a")
        tag(c,48,y+14,no)
        txt(c,92,y+10,title,23,"title",WHITE,420)
        words(c,93,y+43,desc,414,11,16,col=MUTED,maxlines=2)
    framed(c,"detail",554,165,360,206,center=(.53,.52))
    words(c,555,386,"To scope a project: tell us the audience, format, usage and deadline. A written proposal defines price, deliverables and terms.",353,11,16,col=MUTED,maxlines=4)
    link(c,555,460,"Open the commercial portfolio",STUDIO+"/commercial-studio.html#selected-work",True)
    rulefooter(c,5,True)
    page(c)

def books(c):
    bg(c)
    header(c,"05  /  Lit Gnosis publishing","The adult book catalog.","By Joey Sosa. Published by Lit Gnosis LLC. See the official sell sheet for edition and ordering information.")
    cards=[
      ("cover-illusions","Where Illusions End and Illumination Begins","Awakening, discernment and examining the assumptions beneath everyday choices."),
      ("cover-nice","Nice Gets Played, Lit Gets Respected","Self-respect, clear boundaries and how to interrupt patterns of people-pleasing."),
      ("cover-poor","Why Being Poor Is Expensive","Financial pressure and the hidden costs that can compound when money is tight."),
    ]
    for i,(art,title,copy) in enumerate(cards):
        x=46+i*294
        rect(c,x,166,280,287,PALE)
        framed(c,art,x+23,176,234,158,mode="contain")
        words(c,x+14,343,title,252,17,21,"title",INK,maxlines=2)
        words(c,x+14,398,copy,252,11,15,col=ASH,maxlines=3)
    link(c,46,470,"Open the official four-title trade sell sheet",PUBLISHER+"/sell-sheet")
    rulefooter(c,6)
    page(c)

def lil(c):
    bg(c)
    tag(c,46,36,"06  /  Family & education",False)
    txt(c,46,54,"A separate family shelf.",42,"title",INK,868)
    words(c,48,116,"Lil Lit is the family publishing and education line, distinct from adult Lit Gnosis material.",860,13,18,col=ASH,maxlines=2)
    rect(c,46,158,300,310,"#ebd9f1")
    framed(c,"cover-lil",65,176,262,254,mode="contain")
    txt(c,70,443,"OFFICIAL FRONT-COVER ART",9,"bold",DARKGOLD)
    tag(c,380,170,"Read aloud  /  Ages 5–9",False)
    txt(c,380,192,"Lil Lit: Adventures from Lantern Valley",26,"title",INK,531)
    words(c,381,234,"Short stories for young readers and their grown-ups about thoughtful choices, emotional awareness and looking out for one another.",491,13,20,col=ASH,maxlines=3)
    line(c,381,311,914,311,RULE)
    txt(c,381,329,"For educators, librarians and adult buyers",17,"bold",INK,512)
    words(c,381,363,"Preview the family classroom resources. Ask separately about reading programs, order quantities and institutional terms.",509,12,18,col=ASH,maxlines=3)
    link(c,381,452,"Preview family classroom resources",PUBLISHER+"/lil-lit-classroom.html")
    rulefooter(c,7)
    page(c)

def contact(c):
    bg(c,True)
    header(c,"07  /  Contact & next steps","Start a conversation.","Tell us what you want to do, where and when. We will review fit, rights, capacity and terms.",True)
    topics=[
      ("Screenings & events","Name the title, venue, format, dates and audience.","Screening and event inquiries",STUDIO+"/studio-licensing?track=screening#brief"),
      ("Rights & commercial","Include the work, proposed use, territory, languages and term.","Start a licensing brief",STUDIO+"/studio-licensing?track=rights#brief"),
      ("Educators & wholesale","Include the title, format, country, quantity and intended use.","Wholesale and institutional inquiries",STUDIO+"/studio-licensing?track=wholesale#brief"),
      ("Media & press","Include the outlet, topic, deadline and assets requested.","Studio press page",STUDIO+"/press"),
    ]
    for i,(title,desc,cta,url) in enumerate(topics):
      x=46+(i%2)*445
      y=164+(i//2)*107
      rect(c,x,y,422,94,PANEL)
      txt(c,x+13,y+9,title,20,"title",WHITE,396)
      words(c,x+13,y+37,desc,394,11,15,col=MUTED,maxlines=2)
      link(c,x+13,y+72,cta,url,True)
    tag(c,46,400,"Business contact")
    link(c,46,422,CONTACT,MAIL,True)
    txt(c,46,459,"Lityfied Studio  /  Lit Gnosis LLC  /  Joey Sosa (@JoeyGotMeLit)",10,"bold",LILAC,865)
    rulefooter(c,8,True)
    page(c)

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--output",type=Path,default=ROOT/"public/studio-licensing/lityfied-press-licensing-deck.pdf")
    ap.add_argument("--playfair",type=Path,default=Path("/usr/share/fonts/truetype/artifacts/playfair-display"))
    ap.add_argument("--sans",type=Path,default=Path("/usr/share/fonts/truetype/dejavu"))
    a=ap.parse_args()
    fonts(a.playfair,a.sans)
    a.output.parent.mkdir(parents=True,exist_ok=True)
    c=canvas.Canvas(str(a.output),pagesize=(W,H),pageCompression=1,invariant=1)
    c.setTitle("Lityfied Studio Press & Licensing Deck")
    c.setAuthor("Lityfied Studio | Lit Gnosis LLC | Joey Sosa")
    c.setSubject("Press, screening, publishing, rights and commercial opportunities")
    for create in (cover,studio,screen,rights,commercial,books,lil,contact):
        create(c)
    c.save()

if __name__=="__main__": main()
