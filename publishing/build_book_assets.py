#!/usr/bin/env python3
"""Build 6x9 QR page, reflowable EPUB 3 and print HTML. No paid APIs."""
import argparse, base64, datetime, html, re, shutil, subprocess, uuid, zipfile
from pathlib import Path
import xml.etree.ElementTree as ET

ROOT=Path(__file__).resolve().parent
URL='https://lityfied.com/?reader=gnosis'
STYLE='body{font-family:serif;line-height:1.55;margin:5%}h1,h2{line-height:1.2}p{orphans:3;widows:3}img{max-width:100%}'

def qr_assets():
    import qrcode
    from PIL import Image, ImageDraw, ImageFont
    out=ROOT/'assets'
    out.mkdir(parents=True,exist_ok=True)
    qr=qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M,border=4)
    qr.add_data(URL)
    qr.make(fit=True)
    m=qr.get_matrix()
    n=len(m)
    path=''.join(f'M{x} {y}h1v1h-1z' for y,row in enumerate(m) for x,v in enumerate(row) if v)
    texts=[(105,20,'LIT GNOSIS'),(165,29,'STEP INSIDE THE'),(203,29,'ILLUMINATION CONTINUUM'),(250,17,'Your reading journey continues here.'),(695,19,'+75 LOCAL ARCHITECT XP'),(728,17,'Unlock the 30-Day Digital Tracker.'),(772,16,'lityfied.com/?reader=gnosis'),(808,16,'Reader code: GNOSIS'),(846,13,'No purchase verification or membership required.')]
    svg='<svg xmlns="http://www.w3.org/2000/svg" width="6in" height="9in" viewBox="0 0 600 900"><title>Step Inside the Illumination Continuum</title><desc>'+html.escape(URL)+'</desc><rect width="600" height="900" fill="white"/><g text-anchor="middle" font-family="sans-serif" fill="black">'
    svg+=''.join(f'<text x="300" y="{y}" font-size="{s}">{html.escape(t)}</text>' for y,s,t in texts)
    svg+=f'<g transform="translate(115 285) scale({370/n})" shape-rendering="crispEdges"><path d="{path}"/></g></g></svg>'
    ET.fromstring(svg)
    (out/'reader-qr-insert.svg').write_text(svg,encoding='utf-8')
    im=Image.new('1',(1800,2700),1)
    d=ImageDraw.Draw(im)
    step=1110//n
    left=(1800-step*n)//2
    for y,row in enumerate(m):
        for x,v in enumerate(row):
            if v:
                a,b=left+x*step,855+y*step
                d.rectangle((a,b,a+step-1,b+step-1),fill=0)
    for y,s,t in texts:
        try: font=ImageFont.truetype('DejaVuSans.ttf',s*3)
        except OSError: font=ImageFont.load_default(size=s*3)
        d.text((900,y*3),t,font=font,fill=0,anchor='ms')
    im.save(out/'reader-qr-insert.png',dpi=(300,300),optimize=True)

def md_body(raw):
    # Simple headings, paragraphs, emphasis and bullet lists. Rich inputs require Pandoc.
    if re.search(r'(?m)^\s*(?:\|.*\||\x60{3}|~~~|<\w|!\[|\[\^|\s{4}\S)',raw):
        raise ValueError('Rich Markdown requires Pandoc; refusing silent layout loss.')
    def inline(s):
        s=html.escape(s)
        s=re.sub(r'\*\*([^*]+)\*\*',r'<strong>\1</strong>',s)
        return re.sub(r'(?<!\*)\*([^*]+)\*',r'<em>\1</em>',s)
    blocks=[]; para=[]; listing=[]
    def flush():
        if para:
            blocks.append('<p>'+inline(' '.join(para))+'</p>');para.clear()
        if listing:
            blocks.append('<ul>'+''.join('<li>'+inline(x)+'</li>' for x in listing)+'</ul>');listing.clear()
    for line in raw.splitlines():
        m=re.match(r'^(#{1,6})\s+(.+)$',line)
        if m:
            flush();level=len(m[1]);blocks.append(f'<h{level}>{inline(m[2])}</h{level}>')
        elif re.match(r'^\s*[-*]\s+',line):
            if para: flush()
            listing.append(re.sub(r'^\s*[-*]\s+','',line))
        elif not line.strip(): flush()
        else:
            if listing: flush()
            para.append(line.strip())
    flush()
    return '\n'.join(blocks)

def xhtml(title,body,lang):
    return f'<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xml:lang="{html.escape(lang)}" lang="{html.escape(lang)}"><head><title>{html.escape(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>{body}</body></html>'

def compile_book(src,out,title,author,lang,include_qr):
    out.mkdir(parents=True,exist_ok=True)
    epub=out/(src.stem+'.epub')
    print_html=out/(src.stem+'.print.html')
    pandoc=shutil.which('pandoc')
    if pandoc:
        args=[pandoc,str(src),'--metadata','title='+title,'--metadata','author='+author,'--metadata','lang='+lang]
        subprocess.run(args+['--toc','-t','epub3','-o',str(epub)],check=True)
        body=subprocess.check_output(args+['-t','html5'],text=True)
    else:
        if src.suffix.lower() not in ('.md','.markdown'):
            raise ValueError('Install free Pandoc for HTML or complex Markdown input.')
        body=md_body(src.read_text(encoding='utf-8'))
        chapters=[c for c in re.split(r'(?=<h1>)',body) if c.strip()]
        if not chapters: raise ValueError('Empty manuscript')
        names=[]
        for i,c in enumerate(chapters,1):
            m=re.search(r'<h1>(.*?)</h1>',c)
            names.append(html.unescape(re.sub('<[^>]+>','',m[1])) if m else f'Section {i}')
        nav=xhtml('Contents','<nav xmlns:epub="http://www.idpf.org/2007/ops" epub:type="toc"><h1>Contents</h1><ol>'+''.join(f'<li><a href="chapter-{i}.xhtml">{html.escape(name)}</a></li>' for i,name in enumerate(names,1))+'</ol></nav>',lang)
        ident='urn:uuid:'+str(uuid.uuid5(uuid.NAMESPACE_URL,author+'|'+title+'|'+lang))
        stamp=datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
        manifest=''.join(f'<item id="c{i}" href="chapter-{i}.xhtml" media-type="application/xhtml+xml"/>' for i in range(1,len(chapters)+1))
        spine=''.join(f'<itemref idref="c{i}"/>' for i in range(1,len(chapters)+1))
        opf=f'<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="{html.escape(lang)}"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="uid">{ident}</dc:identifier><dc:title>{html.escape(title)}</dc:title><dc:creator>{html.escape(author)}</dc:creator><dc:language>{html.escape(lang)}</dc:language><meta property="dcterms:modified">{stamp}</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="css" href="style.css" media-type="text/css"/>{manifest}</manifest><spine>{spine}</spine></package>'
        with zipfile.ZipFile(epub,'w',compression=zipfile.ZIP_DEFLATED) as z:
            z.writestr('mimetype','application/epub+zip',compress_type=zipfile.ZIP_STORED)
            z.writestr('META-INF/container.xml','<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>')
            for path,content in [('EPUB/content.opf',opf),('EPUB/nav.xhtml',nav)]+[(f'EPUB/chapter-{i}.xhtml',xhtml(names[i-1],c,lang)) for i,c in enumerate(chapters,1)]:
                ET.fromstring(content);z.writestr(path,content)
            z.writestr('EPUB/style.css',STYLE)
    insert=''
    if include_qr:
        svg=(ROOT/'assets'/'reader-qr-insert.svg').read_bytes()
        insert='<section class="qr"><img alt="Reader QR: '+html.escape(URL)+'" src="data:image/svg+xml;base64,'+base64.b64encode(svg).decode()+'"></section>'
    css='@page{size:6in 9in;margin:0.7in 0.65in}body{font:11pt/1.5 Georgia,serif}h1{break-before:page}h1:first-child{break-before:auto}p{orphans:3;widows:3}img{max-width:100%}.qr{break-before:page;break-after:page;text-align:center}.qr img{max-height:7.5in;width:auto}.title{text-align:center;break-after:page;padding-top:2in}'
    print_html.write_text('<!doctype html><html lang="'+html.escape(lang)+'"><head><meta charset="utf-8"><title>'+html.escape(title)+'</title><style>'+css+'</style></head><body><section class="title"><h1>'+html.escape(title)+'</h1><p>'+html.escape(author)+'</p></section>'+insert+body+insert+'</body></html>',encoding='utf-8')
    with zipfile.ZipFile(epub) as z:
        assert z.testzip() is None and z.namelist()[0]=='mimetype'
        for name in z.namelist():
            if name.endswith(('.xml','.opf','.xhtml')): ET.fromstring(z.read(name))
    print(f'Built {epub} and {print_html}; retailer preview and proof still required.')

def main():
    p=argparse.ArgumentParser(description=__doc__)
    group=p.add_mutually_exclusive_group()
    group.add_argument('--build-sample',action='store_true')
    group.add_argument('--input',type=Path)
    p.add_argument('--out',type=Path,default=ROOT/'dist')
    p.add_argument('--title')
    p.add_argument('--author',default='Joey Sosa')
    p.add_argument('--lang',default='en')
    p.add_argument('--include-qr',action='store_true')
    args=p.parse_args()
    qr_assets()
    if args.build_sample:
        compile_book(ROOT/'manuscripts'/'sample.md',args.out,'Lit Gnosis — Formatting Sample',args.author,args.lang,args.include_qr)
    elif args.input:
        if not args.title: p.error('--title is required for an actual manuscript')
        compile_book(args.input,args.out,args.title,args.author,args.lang,args.include_qr)
    print('Reader assets: '+str(ROOT/'assets'))
if __name__=='__main__':
    main()
