#!/usr/bin/env python3
"""Discover first-party non-US organization leads; prepare private, unsent drafts."""
import argparse
import csv
import datetime as dt
from email.message import EmailMessage
from email import policy
import html
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import re
import sys
import urllib.parse as url
import urllib.request as req
import xml.etree.ElementTree as ET
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
FIELDS = ("run_timestamp_cst","slot","country_region","category","lead_name",
          "website_url","contact_email","pitch_subject","pitch_body","status","source_url","country_evidence_url")
COUNTRIES = {"UK","France","Germany","Spain","Mexico","Brazil","Colombia","Argentina","Nigeria",
             "South Africa","Kenya","India","Japan","South Korea","Philippines","Australia","Canada"}
MAIL = re.compile(r"(?<![-.\w])[\w.+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+", re.I | re.ASCII)
ROLE = re.compile(r"(?:info|hello|contact|enquiries|inquiries|partnerships|commercial|rights|distribution|admin|publishers|pitchsmifa)(?:[.+-][a-z0-9]+)*", re.I)
DEAL_LANES = {
    "F": "Publishing advances and literary agents",
    "G": "Brand endorsements and representation",
    "H": "International co-production funds",
    "I": "Global retail and wholesale distribution",
}
BANNED = {"gmail.com","outlook.com","hotmail.com","yahoo.com","icloud.com","proton.me","example.com"}
UTC = dt.timezone.utc

class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.emails, self.links = set(), set()
    def handle_starttag(self, tag, attrs):
        v = dict(attrs)
        if tag == "a" and (href := v.get("href","")):
            if href.lower().startswith("mailto:"):
                self.emails.update(MAIL.findall(url.unquote(href[7:].split("?")[0])))
            else:
                self.links.add(href)
    def handle_data(self, data):
        self.emails.update(MAIL.findall(data))

def host(value):
    return (url.urlsplit(value).hostname or "").lower().rstrip(".")

def org_host(value):
    return host(value).removeprefix("www.")


def valid(value, allowed):
    p = url.urlsplit(value)
    h = host(value)
    return p.scheme == "https" and not p.username and not p.password and p.port in (None,443) \
        and h in allowed and not h.endswith((".edu",".gov",".us"))

class Redirect(req.HTTPRedirectHandler):
    def __init__(self, allowed):
        self.allowed = allowed
    def redirect_request(self, r, fp, code, msg, headers, newurl):
        if not valid(newurl, self.allowed):
            raise ValueError("redirect left verified scope")
        return super().redirect_request(r, fp, code, msg, headers, newurl)

def get(value, allowed):
    if not valid(value, allowed):
        raise ValueError("source outside verified scope")
    opener = req.build_opener(Redirect(allowed))
    request = req.Request(value, headers={"User-Agent":"LityfiedLeadResearch/1.0 (public pages only)"})
    with opener.open(request, timeout=7) as res:
        if not valid(res.geturl(), allowed):
            raise ValueError("result outside verified scope")
        return res.geturl(),res.read(1_200_000).decode(res.headers.get_content_charset() or "utf-8", errors="replace")

def relevant_feed(source, allowed):
    """Return the newest clean feed item published by this source, not an unvetted third-party contact."""
    final, body = get(source, allowed)
    if re.search(r"<!\s*(?:doctype|entity)\b", body, re.I):
        raise ValueError("unexpected XML declaration")
    for item in ET.fromstring(body).iter():
        if item.tag.split("}")[-1].lower() not in {"item","entry"}:
            continue
        fields = {ch.tag.split("}")[-1]:ch for ch in item}
        node = fields.get("title")
        link = fields.get("link")
        if node is None or link is None:
            continue
        target = url.urljoin(final, link.attrib.get("href") or link.text or "")
        title = re.sub(r"[\x00-\x1f<>]+"," "," ".join(node.itertext())).strip()[:110]
        if title and valid(target, allowed):
            return title,target
    return "",final

def usable(email, allowed):
    local, domain = email.lower().rsplit("@", 1)
    return domain in allowed and domain not in BANNED and not domain.endswith((".gov",".edu",".us")) and bool(ROLE.fullmatch(local))

ANGLES = {
"A": ("a short editorial conversation about attention and independent storytelling",
      "una breve entrevista editorial sobre atención y narrativa independiente",
      "uma breve conversa editorial sobre atenção e narrativa independente"),
"B": ("an exploratory conversation about nonexclusive translation rights for published titles",
      "una conversación exploratoria sobre derechos de traducción no exclusivos de títulos publicados",
      "uma conversa exploratória sobre direitos não exclusivos de tradução dos títulos publicados"),
"C": ("a short, nonbinding discussion about an original adult animation or localization pilot",
      "una conversación no vinculante sobre un piloto original de animación para adultos o localización",
      "uma conversa sem compromisso sobre um piloto original de animação adulta ou localização"),
"D": ("a review of nonclinical guided audio and a 30-Day Mastery Tracker concept",
      "una revisión de audio guiado no clínico y un concepto de seguimiento de 30 días",
      "uma avaliação de áudio guiado não clínico e de um conceito de acompanhamento de 30 dias"),
"E": ("a referral to the right person for a small cross-border creator collaboration",
      "una presentación al equipo adecuado para una pequeña colaboración creativa internacional",
      "uma apresentação à equipe certa para uma pequena colaboração criativa internacional"),

"F": ("whether you review previously published US nonfiction for representation and advance-backed editions in currently available territories",
      "si consideran representar obras de no ficción ya publicadas en EE. UU. para nuevas ediciones con anticipo en territorios disponibles",
      "se avaliam representar obras de não ficção já publicadas nos EUA para novas edições com adiantamento em territórios disponíveis"),
"G": ("your Canadian team's intake for sponsored, clearly disclosed adult educational content with an independent author and creator",
      "el proceso para evaluar contenido educativo dirigido a adultos, patrocinado y debidamente identificado, con un autor y creador independiente",
      "o processo para avaliar conteúdo educacional para adultos, patrocinado e claramente identificado, com um autor e criador independente"),
"H": ("whether an original adult animation pilot led by an independent US studio may participate through a qualifying local producer, and which current program rules apply",
      "si un piloto original de animación para adultos de un estudio independiente estadounidense podría participar mediante un productor local elegible y qué reglas vigentes se aplicarían",
      "se um piloto original de animação para adultos de um estúdio independente dos EUA pode participar com um produtor local elegível e quais regras vigentes se aplicam"),
"I": ("whether you review finished English-language books from independent US publishers and offer purchase-order-first or nonexclusive trade distribution",
      "si evalúan libros terminados en inglés de editoriales independientes estadounidenses y ofrecen compras mediante orden previa o distribución comercial no exclusiva",
      "se avaliam livros prontos em inglês de editoras independentes dos EUA e oferecem compras mediante pedido prévio ou distribuição comercial não exclusiva"),
}
def pitch(entry, route):
    name, focus = entry["name"], entry["focus"]
    a,b,c = ANGLES[entry["category"]]
    lang = entry.get("lang","en")
    sig = "\n\nJoey Sosa (@JoeyGotMeLit)\nFounder, Lit Gnosis & Lityfied Studio\nhttps://litgnosis.com\nhttps://lityfied.com"
    if lang == "es":
        return f"Consulta para {name} | Lit Gnosis y Lityfied Studio", (
            f"Hola, equipo de {name}:\n\nVi su trabajo en {focus}. Soy Joey Sosa, fundador de Lit Gnosis y Lityfied Studio. "
            f"Me interesa {b}. ¿Podrían indicarme el canal adecuado o a la persona responsable?\n\n"
            "No adjunto manuscritos ni ofrezco derechos o compromisos en este primer contacto. "
            "Si no desean recibir más mensajes, basta con indicármelo por respuesta." + sig)
    if lang == "pt":
        return f"Consulta para {name} | Lit Gnosis e Lityfied Studio", (
            f"Olá, equipe de {name}!\n\nVi seu trabalho em {focus}. Sou Joey Sosa, fundador da Lit Gnosis e da Lityfied Studio. "
            f"Gostaria de propor {c}. Poderiam me indicar o canal adequado ou a pessoa responsável?\n\n"
            "Não envio manuscritos nem ofereço direitos ou compromissos neste primeiro contato. "
            "Se não desejarem receber novas mensagens, basta me avisar na resposta." + sig)
    return f"Right contact at {name}? | Lit Gnosis / Lityfied Studio", (
        f"Hello {name} team,\n\nI saw your work on {focus}. I’m Joey Sosa, founder of Lit Gnosis and Lityfied Studio. "
        f"I’d like to ask about {a}. If that fits what your team considers, could you point me to the right submission route or colleague?\n\n"
        "No manuscript, rights grant, fee commitment, or paid participation is proposed in this note. "
        "If you prefer no further outreach, simply reply and I’ll respect that." + sig)

def atomic_write(path, text):
    tmp = path.with_suffix(path.suffix+".tmp")
    with tmp.open("w", encoding="utf-8", newline="") as fp:
        fp.write(text)
    tmp.replace(path)

def is_git_checkout_root(directory):
    marker = directory / ".git"
    # A worktree's .git is a file; a repository's .git directory has HEAD.
    # Empty read-only sentinel directories are not Git repositories.
    return marker.is_file() or marker.is_symlink() or (marker.is_dir() and (marker / "HEAD").is_file())

def last_slot(now):
    if now.hour < 11:
        return (now.date() - dt.timedelta(days=1), "11PM_CST")
    return (now.date(), "11AM_CST" if now.hour < 23 else "11PM_CST")


def run(args):
    os.umask(0o077)
    now = dt.datetime.now(ZoneInfo("America/Chicago"))
    slot_day, automatic_slot = last_slot(now)
    slot = args.slot or automatic_slot
    sources = json.loads(args.sources.read_text())
    data = args.data_dir.resolve()
    gitroots = [p for p in [data, *data.parents] if is_git_checkout_root(p)]
    if not args.summary_only and gitroots:
        raise ValueError("place private output outside every Git checkout")
    if not args.summary_only and os.environ.get("GITHUB_ACTIONS","").lower()=="true":
        raise ValueError("public Actions may run only with --summary-only")
    allrows, suppressed = [], set()
    db = data/"leads_database.csv"
    if not args.summary_only:
        data.mkdir(mode=0o700,parents=True,exist_ok=True)
        if data.stat().st_mode & 0o077:
            raise ValueError("private data directory must have mode 0700")
        if db.exists():
            with db.open(encoding="utf-8", newline="") as fp:
                allrows=list(csv.DictReader(fp))
        f=data/"suppressed_emails.txt"
        if f.exists():
            suppressed={line.strip().lower() for line in f.read_text().splitlines() if line.strip() and not line.startswith("#")}
    seen_url={org_host(row["website_url"]) for row in allrows}
    seen_mail={row["contact_email"].lower() for row in allrows if row.get("contact_email")}
    new, checked, failures = [], 0, 0
    for lane in sorted(ANGLES):
        group=[e for e in sources if e.get("category")==lane]
        if not group: continue
        shift=(slot_day.toordinal()*2+(slot=="11PM_CST"))%len(group)
        for e in (group[shift:]+group[:shift])[:args.per_lane]:
            allow=e["hosts"]
            h=org_host(e["website"])
            if e["country"] not in COUNTRIES or not valid(e["website"], allow) or h in seen_url: continue
            if not valid(e["country_evidence"], allow): continue
            try:
                # New commercial entries must use a documented intake path.
                # Do not repurpose a generic address or generate an email for a closed route.
                if lane in DEAL_LANES and not e.get("form_only"):
                    raise ValueError("deal lanes require human review of official submission rules")
                source, content=get(e["contact"],allow)
                if lane in DEAL_LANES and e["country_evidence"] != e["contact"]:
                    get(e["country_evidence"],allow)
                page=Page(); page.feed(content)
                emails=sorted({m.lower() for m in page.emails if usable(m, e.get("email_hosts",allow))})
                checked+=1
                if emails and all(m in seen_mail or m in suppressed for m in emails): continue
                email=next((m for m in emails if m not in seen_mail|suppressed),"")
                if e.get("form_only"): email=""
                ep=e
                if e.get("feed"):
                    try:
                        title,_=relevant_feed(e["feed"],allow)
                        if title: ep=dict(e, focus=e["focus"]+" (recent public item: "+title+")")
                    except (ValueError,OSError,ET.ParseError): pass
                subject,body=pitch(ep,source)
                row=dict(zip(FIELDS,(now.isoformat(),slot,e["country"],lane,e["name"],e["website"],email,subject,body,
                        "DRAFT_READY",source,e["country_evidence"])))
                new.append(row);seen_url.add(h)
                if email: seen_mail.add(email)
            except (ValueError,OSError): failures+=1
    summary={"slot":slot,"checked_sources":checked,"unavailable_sources":failures,
             "new_leads":len(new),"countries_reached":len({r["country_region"] for r in new}),
             "ready_to_review":len(new),"routable_email_drafts":sum(bool(r["contact_email"]) for r in new),"sent":0}
    if not args.summary_only:
        import io
        out=io.StringIO(newline="")
        writer=csv.DictWriter(out,fieldnames=FIELDS,extrasaction="ignore")
        writer.writeheader()
        writer.writerows(allrows+new)
        atomic_write(db,out.getvalue())
        outbox=data/"outbox_drafts"
        outbox.mkdir(mode=0o700,exist_ok=True)
        blocks=["# Latest Chicago outreach discovery", "", now.isoformat(),"",json.dumps(summary),"",
                "Draft only. Check prior correspondence, jurisdiction, route, and approve the exact recipient and text before sending.",""]
        for r in new:
            blocks.extend([f"## {r['lead_name']} ({r['country_region']})","",
                f"Lane: {DEAL_LANES.get(r['category'], r['category'])}",
                f"Verified source: {r['source_url']} | Location evidence: {r['country_evidence_url']}",
                f"Route: {r['contact_email'] or 'Official page or form only'}","",
                f"Subject: {r['pitch_subject']}","",r["pitch_body"],""])
            if not r["contact_email"]: continue
            m=EmailMessage(policy=policy.SMTP)
            m["To"]=r["contact_email"]
            m["Subject"]=r["pitch_subject"]
            m.set_content(r["pitch_body"])
            stem=re.sub(r"[^a-z0-9.-]","-",host(r["website_url"]))
            atomic_write(outbox/(stem+".eml"),m.as_string())
        atomic_write(data/"LATEST_11AM_11PM_PITCHES.md","\n".join(blocks)+"\n")
        log=data/"RUN_LOG.md"
        history=log.read_text(encoding="utf-8").splitlines()[2:] if log.exists() else []
        history.append(f"- {now.isoformat()} · {slot} · {json.dumps(summary, sort_keys=True)}")
        atomic_write(log,"# Private Chicago discovery run log\n\n"+"\n".join(history[-200:])+"\n")
    print(json.dumps(summary))

def fixture_test():
    """Exercise the four deal lanes without network access or writing private output."""
    from contextlib import redirect_stdout
    from io import StringIO
    from types import SimpleNamespace
    from unittest.mock import patch

    fixtures = []
    for lane in DEAL_LANES:
        h = f"{lane.lower()}.test.invalid"
        root = "https://" + h
        fixtures.append({"name": lane, "country": "Canada", "category": lane, "lang": "en",
                         "website": root, "country_evidence": root + "/location",
                         "contact": root + "/intake", "hosts": [h],
                         "focus": "example intake", "form_only": True})
    fixtures.extend([dict(fixtures[0], country="US"),
                     dict(fixtures[1], country_evidence="https://us.test.invalid"),
                     dict(fixtures[2], website="https://extra.test.invalid", hosts=["extra.test.invalid"],
                          country_evidence="https://extra.test.invalid/location", form_only=False)])

    def fake_fetch(address, allowed):
        assert valid(address, allowed)
        return address, f'<a href="mailto:info@{host(address)}">Test</a>'

    expected = {"new_leads": 4, "checked_sources": 4, "routable_email_drafts": 0, "sent": 0}
    args = SimpleNamespace(sources=SimpleNamespace(read_text=lambda: json.dumps(fixtures)),
                           data_dir=HERE, summary_only=True, slot="11AM_CST", per_lane=5)
    buf = StringIO()
    with patch(__name__ + ".get", side_effect=fake_fetch), redirect_stdout(buf):
        run(args)
    result = json.loads(buf.getvalue())
    assert all(result[key] == value for key, value in expected.items()), result
    assert result["unavailable_sources"] == 1, result

def self_test():
    p=Page();p.feed('<a href="mailto:hello%40test.co.uk">Contact</a> private-person@test.co.uk')
    assert p.emails=={"hello@test.co.uk","private-person@test.co.uk"}
    assert usable("hello@test.co.uk",{"test.co.uk"})
    assert not usable("private-person@test.co.uk",{"test.co.uk"})
    assert not usable("hello@test.gov",{"test.gov"})
    assert not valid("https://x.test.co.uk/",{"test.co.uk"})
    assert not valid("https://test.co.uk@localhost/",{"test.co.uk"})
    assert not valid("https://test.co.uk:8443/",{"test.co.uk"})
    assert not valid("https://test.gov/",{"test.gov"})
    assert org_host("https://www.test.example/contact")==org_host("https://test.example")
    assert pitch({"name":"Test","focus":"derechos","lang":"es","category":"B"},"")[0].startswith("Consulta")
    assert pitch({"name":"Test","focus":"criadores","lang":"pt","category":"E"},"")[0].startswith("Consulta")
    chicago=ZoneInfo("America/Chicago")
    first=dt.datetime(2026,12,19,10,59,tzinfo=chicago)
    assert last_slot(first)==(dt.date(2026,12,18),"11PM_CST")
    assert last_slot(first.replace(hour=11,minute=0))[1]=="11AM_CST"
    assert last_slot(first.replace(hour=23,minute=0))[1]=="11PM_CST"
    assert first.replace(hour=11,minute=0).astimezone(UTC).hour==17
    assert first.replace(month=7,hour=11,minute=0).astimezone(UTC).hour==16
    assert set(DEAL_LANES) <= ANGLES.keys()
    for lane in DEAL_LANES:
        for lang, marker in [("en","Right contact"),("es","Consulta"),("pt","Consulta")]:
            entry = {"name":"Fixture","focus":"sample route","category":lane,"lang":lang}
            subject, body = pitch(entry, "")
            assert subject.startswith(marker) and ANGLES[lane][{"en":0,"es":1,"pt":2}[lang]] in body
    fixture_test()
    print("Lead engine self-test passed (including four offline deal-lane fixtures)")


if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--sources",type=Path,default=HERE/"global_sources.json")
    p.add_argument("--data-dir",type=Path,default=Path.home()/".local/state/lityfied-leads")
    p.add_argument("--per-lane",type=int,choices=range(1,6),default=2)
    p.add_argument("--slot",choices=("11AM_CST","11PM_CST"))
    p.add_argument("--dry-run",action="store_true",help="Prepare private drafts and CRM rows; never send mail (the default).")
    p.add_argument("--summary-only",action="store_true")
    p.add_argument("--self-test",action="store_true")
    args=p.parse_args()
    if os.environ.get("ENABLE_AUTO_SEND","").lower()=="true":
        sys.exit("Discovery never sends. Use the separate private reviewed-dispatch command if authorized.")
    if args.self_test: self_test()
    else: run(args)

