#!/usr/bin/env python3
"""Discover first-party non-US organization leads; prepare private, unsent drafts."""
import argparse
import csv
import datetime as dt
from email.message import EmailMessage
from email.utils import format_datetime, make_msgid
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
SENDER_EMAIL = os.getenv("SMTP_FROM", "joey@outreach.litgnosis.com")
REPLY_TO = "LitGnosisLLC@gmail.com"

def validated_sender():
    sender = SENDER_EMAIL.strip()
    if not re.fullmatch(r"[A-Za-z0-9._+%-]+@outreach\.litgnosis\.com", sender, re.I):
        raise ValueError("outreach sender must use the dedicated subdomain")
    return sender
FIELDS = ("run_timestamp_cst","slot","country_region","category","lead_name",
          "website_url","contact_email","pitch_subject","pitch_body","status","source_url","country_evidence_url","track")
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
    def __init__(self, collect_contacts=True):
        super().__init__()
        self.collect_contacts = collect_contacts
        self.emails, self.links = set(), set()
        self.visible, self.hidden = [], 0
    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style", "template"}:
            self.hidden += 1
        v = dict(attrs)
        if self.collect_contacts and tag == "a" and (href := v.get("href","")):
            if href.lower().startswith("mailto:"):
                self.emails.update(MAIL.findall(url.unquote(href[7:].split("?")[0])))
            else:
                self.links.add(href)
    def handle_endtag(self, tag):
        if tag in {"script", "style", "template"} and self.hidden:
            self.hidden -= 1

    def handle_data(self, data):
        if self.collect_contacts:
            self.emails.update(MAIL.findall(data))
        if not self.hidden:
            self.visible.append(data)

    def plain(self):
        return " ".join(" ".join(self.visible).casefold().split())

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
# Keep draft-only invites separate from editorial reviews; the affiliate program
# has no verified signup URL, terms, payout basis or effective date yet.
PROMOTER_PITCHES = {
    "broadcast": {
        "en": ("Editorial TV or radio guest inquiry", "Would your team consider a remote editorial segment about {focus}? I can share relevant clips and a short segment outline on request. This is not a request to purchase airtime."),
        "es": ("Propuesta editorial para televisión o radio", "¿Considerarían una participación editorial a distancia sobre {focus}? Puedo compartir clips relevantes y un breve esquema si les interesa. No estoy solicitando comprar tiempo de emisión."),
        "pt": ("Sugestão de pauta para TV ou rádio", "Sua equipe consideraria uma participação editorial remota sobre {focus}? Posso compartilhar trechos relevantes e um breve roteiro se houver interesse. Não estou solicitando a compra de espaço na programação."),
    },
    "press": {
        "en": ("Newspaper or magazine editorial pitch", "Would your desk consider a reported piece or written Q&A about {focus}? I can offer my firsthand experience as an independent publisher and share public material for fact-checking. I am not seeking paid placement or favorable coverage."),
        "es": ("Propuesta editorial para prensa escrita", "¿Consideraría su redacción un reportaje o entrevista escrita sobre {focus}? Puedo aportar mi experiencia como editor independiente y compartir fuentes públicas para la verificación. No busco un espacio pagado ni cobertura favorable."),
        "pt": ("Sugestão de pauta para jornal ou revista", "Sua redação consideraria uma reportagem ou entrevista por escrito sobre {focus}? Posso contribuir com minha experiência como editor independente e compartilhar fontes públicas para a checagem. Não busco espaço pago nem cobertura favorável."),
    },
    "agency": {
        "en": ("No-upfront-cost partnership eligibility inquiry", "Does your team consider partnerships on {focus} that require no retainer, setup fee, ad spend, or paid placement? This is a fit check only; no commission rate, referral link, client data, or commercial commitment is offered."),
        "es": ("Consulta sobre colaboración sin costo inicial", "¿Evalúan colaboraciones sobre {focus} sin anticipo, gastos de configuración, inversión publicitaria ni espacio pagado? Solo consulto por elegibilidad; no ofrezco una tasa de comisión, un enlace de afiliado, datos de clientes ni compromisos comerciales."),
        "pt": ("Consulta sobre parceria sem custo inicial", "Vocês avaliam parcerias sobre {focus} sem mensalidade antecipada, taxa de implantação, investimento em anúncios ou espaço pago? É apenas uma consulta de elegibilidade; não ofereço comissão, link de afiliado, dados de clientes nem compromisso comercial."),
    },
    "podcast": {
        "en": ("Editorial podcast guest inquiry", "Would your show consider a remote guest conversation about {focus}? I can send a short outline or two sample questions. This is an editorial guest inquiry, not a paid booking or request to promote a product."),
        "es": ("Propuesta editorial para un pódcast", "¿Considerarían una conversación a distancia sobre {focus}? Puedo compartir un breve esquema o dos preguntas. Es una propuesta editorial, no una reserva pagada ni una solicitud para promocionar un producto."),
        "pt": ("Sugestão de entrevista para podcast", "Seu programa consideraria uma conversa remota sobre {focus}? Posso enviar um breve roteiro ou duas perguntas. É uma proposta editorial, sem contratação paga ou pedido de promoção de produto."),
    },
    "reviewer": {
        "en": ("Published-book review copy inquiry", "Would you consider an approved digital review copy of {title}, if available in your preferred format? Reading and reviewing are optional; there is no payment, commission, or expectation of coverage or a positive review."),
        "es": ("Consulta sobre un ejemplar de lectura", "¿Considerarían un ejemplar digital autorizado de {title}, si está disponible en el formato que prefieren? Leerlo o reseñarlo es opcional; no hay pago, comisión ni expectativa de cobertura o de una reseña favorable."),
        "pt": ("Consulta sobre um exemplar para leitura", "Vocês considerariam um exemplar digital autorizado de {title}, se estiver disponível no formato de sua preferência? A leitura e a resenha são opcionais; não há pagamento, comissão ou expectativa de divulgação ou avaliação positiva.")
    },
    "newsletter": {
        "en": ("Editorial collaboration inquiry", "Would you consider a conversation about {focus}? This is an editorial inquiry, with no paid placement or promotional requirement."),
        "es": ("Consulta sobre una colaboración editorial", "¿Les interesaría hablar sobre {focus}? Es una consulta editorial, sin pago por publicación ni obligación de promoción."),
        "pt": ("Consulta sobre colaboração editorial", "Vocês teriam interesse em conversar sobre {focus}? É uma consulta editorial, sem pagamento por publicação nem obrigação de divulgação.")
    },
    "parenting": {
        "en": ("Family reading collaboration inquiry", "Would you consider a read-aloud discussion of Lil Lit: Adventures from Lantern Valley for your adult audience of caregivers? I can confirm review-copy availability separately if useful. No child information, tracking, purchases, commission, or review is requested."),
        "es": ("Consulta sobre lectura en familia", "¿Considerarían una charla sobre la lectura en voz alta de Lil Lit: Adventures from Lantern Valley para su público adulto de cuidadores? Si resulta útil, puedo confirmar por separado la disponibilidad de un ejemplar. No solicito datos de menores, seguimiento, compras, comisiones ni reseñas."),
        "pt": ("Consulta sobre leitura em família", "Vocês considerariam uma conversa sobre a leitura em voz alta de Lil Lit: Adventures from Lantern Valley para seu público adulto de cuidadores? Se for útil, posso confirmar separadamente se há um exemplar disponível. Não solicito dados de menores, rastreamento, compras, comissões ou resenhas.")
    }
}
PROMOTER_LABELS = {
    "broadcast": "TV / radio producer",
    "press": "Newspaper / magazine editor",
    "agency": "Performance / affiliate agency",
    "podcast": "Podcast host",
    "reviewer": "Book reviewer",
    "newsletter": "Newsletter writer",
    "parenting": "Adult parenting publication",
}
STARTERS = {
    "en": ("Hello {name},", "I’m Joey Sosa, founder of Lit Gnosis."),
    "es": ("Hola, equipo de {name}:", "Soy Joey Sosa, fundador de Lit Gnosis."),
    "pt": ("Olá, equipe de {name}!", "Sou Joey Sosa, fundador da Lit Gnosis.")
}
REVIEW_TITLES = {
    "Where Illusions End and Illumination Begins",
    "Nice Gets Played, Lit Gets Respected",
    "Why Being Poor Is Expensive"
}


def promoter_pitch(entry):
    lang = entry.get("lang", "en")
    subject, question = PROMOTER_PITCHES[entry["track"]][lang]
    greeting, bio = STARTERS[lang]
    body = question.format(title=entry.get("title"), focus=entry["focus"])
    family = entry["track"] == "parenting"
    website = "https://lityfied.com/lil-lit" if family else "https://litgnosis.com"
    if entry["track"] in {"broadcast", "agency"}:
        website += "\nhttps://lityfied.com"
    return f"{subject} | {entry['name']}", f"{greeting.format(name=entry['name'])}\n\n{bio} {body}\n\nJoey Sosa (@JoeyGotMeLit)\n{website}"


def promoter_match(content, marker):
    if not isinstance(marker, str) or len(marker.strip()) < 8:
        return False
    page = Page(collect_contacts=False)
    page.feed(content)
    needle = " ".join(marker.casefold().split())
    return needle in page.plain()


def eligible_promoter(entry, source_content, country_content):
    track = entry.get("track")
    return (
        track in PROMOTER_PITCHES and entry.get("lang", "en") in STARTERS
        and (track != "reviewer" or entry.get("title") in REVIEW_TITLES)
        and promoter_match(source_content, entry.get("invitation_marker"))
        and promoter_match(country_content, entry.get("country_marker"))
        and not any(term in source_content.casefold() for term in (
            "not accepting review requests", "submissions are closed",
            "no longer accepting", "not accepting unsolicited", "do not accept unsolicited",
        ))
    )


def pitch(entry, route):
    if entry["category"] == "J":
        return promoter_pitch(entry)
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
    sources = [entry for entry in json.loads(args.sources.read_text()) if entry.get("category") != "J"]
    data = args.data_dir.resolve()
    gitroots = [p for p in [data, *data.parents] if is_git_checkout_root(p)]
    if not args.summary_only and gitroots:
        raise ValueError("place private output outside every Git checkout")
    if not args.summary_only and os.environ.get("GITHUB_ACTIONS","").lower()=="true":
        raise ValueError("public Actions may run only with --summary-only")
    allrows, suppressed = [], set()
    promoter_registry = data / "promoter_sources.json"
    db = data/"leads_database.csv"
    if not args.summary_only:
        data.mkdir(mode=0o700,parents=True,exist_ok=True)
        if data.stat().st_mode & 0o077:
            raise ValueError("private data directory must have mode 0700")
        if promoter_registry.exists():
            if promoter_registry.is_symlink() or not promoter_registry.is_file() or promoter_registry.stat().st_mode & 0o077:
                raise ValueError("private promoter registry must be a regular mode-0600 file")
            sources.extend(entry for entry in json.loads(promoter_registry.read_text(encoding="utf-8"))
                           if entry.get("category") == "J")
        if db.exists():
            with db.open(encoding="utf-8", newline="") as fp:
                allrows=list(csv.DictReader(fp))
        f=data/"suppressed_emails.txt"
        if f.exists():
            suppressed={line.strip().lower() for line in f.read_text().splitlines() if line.strip() and not line.startswith("#")}
    seen_url={org_host(row["website_url"]) for row in allrows}
    seen_mail={row["contact_email"].lower() for row in allrows if row.get("contact_email")}
    new, checked, failures = [], 0, 0
    for lane in (*sorted(ANGLES), "J"):
        group=[e for e in sources if e.get("category")==lane]
        if not group: continue
        shift=(slot_day.toordinal()*2+(slot=="11PM_CST"))%len(group)
        if lane == "J":
            # Each subtype rotates separately so one large group cannot starve the other lanes.
            batch = []
            for track in PROMOTER_PITCHES:
                matches = [entry for entry in group if entry.get("track") == track]
                if matches:
                    index = (slot_day.toordinal()*2+(slot=="11PM_CST"))%len(matches)
                    batch.extend((matches[index:]+matches[:index])[:args.per_lane])
        else:
            batch = (group[shift:]+group[:shift])[:args.per_lane]
        for e in batch:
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
                if lane == "J":
                    _, evidence = get(e["country_evidence"],allow)
                    if not eligible_promoter(e, content, evidence):
                        continue
                    # Keep this cohort private and native-route only. Never harvest
                    # names/emails from editorial pages or prepare sendable .eml files.
                    emails = []
                else:
                    if lane in DEAL_LANES and e["country_evidence"] != e["contact"]:
                        get(e["country_evidence"],allow)
                    page=Page(); page.feed(content)
                    emails=sorted({m.lower() for m in page.emails if usable(m, e.get("email_hosts",allow))})
                checked+=1
                if emails and all(m in seen_mail or m in suppressed for m in emails): continue
                email=next((m for m in emails if m not in seen_mail|suppressed),"")
                if e.get("form_only"): email=""
                ep=e
                if lane != "J" and e.get("feed"):
                    try:
                        title,_=relevant_feed(e["feed"],allow)
                        if title: ep=dict(e, focus=e["focus"]+" (recent public item: "+title+")")
                    except (ValueError,OSError,ET.ParseError): pass
                subject,body=pitch(ep,source)
                row=dict(zip(FIELDS,(now.isoformat(),slot,e["country"],lane,e["name"],e["website"],email,subject,body,
                        "ROUTE_REVIEW_REQUIRED" if lane == "J" else "DRAFT_READY",source,e["country_evidence"],e.get("track", "") if lane == "J" else "")))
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
                f"Lane: {PROMOTER_LABELS.get(r['track']) or DEAL_LANES.get(r['category'], r['category'])}",
                f"Verified source: {r['source_url']} | Location evidence: {r['country_evidence_url']}",
                f"Route: {r['contact_email'] or 'Use published submission instructions only; review eligibility before contact'}","",
                f"Subject: {r['pitch_subject']}","",r["pitch_body"],""])
            if not r["contact_email"]: continue
            m=EmailMessage(policy=policy.SMTP)
            m["From"]=validated_sender()
            m["Reply-To"]=REPLY_TO
            m["Date"]=format_datetime(now)
            m["Message-ID"]=make_msgid(domain="outreach.litgnosis.com")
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

def promoter_fixture_test():
    """Test the actual private review queue without real partner data or network traffic."""
    from contextlib import redirect_stdout
    from io import StringIO
    from tempfile import TemporaryDirectory
    from types import SimpleNamespace
    from unittest.mock import patch

    with TemporaryDirectory(prefix="lityfied-promoters-test-") as directory:
        tmp = Path(directory)
        registry = tmp / "promoter_sources.json"
        routes = []
        for track in PROMOTER_PITCHES:
            name = f"{track}.test.invalid"
            website = f"https://{name}"
            routes.append(dict(name=track, website=website, category="J", track=track, country="Canada",
                               lang="en", contact=website+"/intake", country_evidence=website+"/about",
                               hosts=[name], focus="reading", title="Where Illusions End and Illumination Begins",
                               invitation_marker="welcome collaboration proposals", country_marker="based in Canada"))
        registry.write_text(json.dumps(routes), encoding="utf-8")
        registry.chmod(0o600)
        args = SimpleNamespace(sources=SimpleNamespace(read_text=lambda: "[]"), data_dir=tmp,
                               summary_only=False, slot="11AM_CST", per_lane=1)
        def fake_fetch(address, allowed):
            assert valid(address, allowed)
            return address, "<p>Based in Canada; we welcome collaboration proposals.</p>"
        with patch(__name__+".get", side_effect=fake_fetch), redirect_stdout(StringIO()):
            run(args)
        with (tmp/"leads_database.csv").open(encoding="utf-8") as fp:
            rows = list(csv.DictReader(fp))
        assert len(rows) == len(PROMOTER_PITCHES) and all(r["status"] == "ROUTE_REVIEW_REQUIRED" and not r["contact_email"] for r in rows)
        assert {row["track"] for row in rows} == set(PROMOTER_PITCHES)
        digest = (tmp/"LATEST_11AM_11PM_PITCHES.md").read_text(encoding="utf-8")
        assert all(f"Lane: {label}" in digest for label in PROMOTER_LABELS.values())
        assert "50%" not in digest
        assert not list((tmp/"outbox_drafts").glob("*.eml"))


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
    lead={"name":"Fixture","focus":"attention","title":"Where Illusions End and Illumination Begins",
          "category":"J","track":"reviewer","invitation_marker":"accept digital copies","country_marker":"based in Canada"}
    assert eligible_promoter(lead,"We accept <b>digital</b> copies.","We are based in Canada.")
    assert not eligible_promoter(lead,"We accept digital copies; submissions are closed.","We are based in Canada.")
    assert not eligible_promoter(lead,"<script>accept digital copies</script>","We are based in Canada.")
    assert not eligible_promoter(lead,"We accept digital copies.","We are based in the USA.")
    assert "reviewing are optional" in pitch(lead,"")[1]
    assert not eligible_promoter(dict(lead,title="Unreleased draft"),"accept digital copies","based in Canada")
    assert "https://litgnosis.com" not in pitch(dict(lead,track="parenting"),"")[1]
    assert all("50%" not in pitch(dict(lead,track=tr,lang=ln),"")[1] for tr in PROMOTER_PITCHES for ln in STARTERS)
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
    promoter_fixture_test()
    print("Lead engine self-test passed (deal and promoter queue fixtures)")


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


