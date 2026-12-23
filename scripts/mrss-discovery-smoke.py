"""Exercise the actual route and parse its XML with Python's standard library."""
import json
import subprocess
from pathlib import Path
from xml.etree import ElementTree as ET

root = Path(__file__).resolve().parent.parent
js = """
import('./app/feed/mrss/route.ts').then(async m => {
 const r = await (m.GET || m.default.GET)();
 if (r.status !== 200 || r.headers.get('content-type') !== 'application/rss+xml; charset=utf-8') process.exit(1);
 console.log(await r.text());
});
"""
xml = subprocess.check_output(['node', '--import', 'tsx', '-e', js], cwd=root, text=True)
ns = {'media': 'http://search.yahoo.com/mrss/', 'atom': 'http://www.w3.org/2005/Atom'}
tree = ET.fromstring(xml)
assert tree.tag == 'rss' and tree.attrib['version'] == '2.0'
channel = tree.find('channel')
assert channel.find('atom:link', ns).attrib['href'] == 'https://lityfied.com/feed/mrss'
assert 'not a broadcast delivery feed' in channel.findtext('description')
source = json.loads((root / 'public/universe/screening-technical-manifest.json').read_text())
expected = {t['viewingPage']:t for t in source['titles'] if t['id'] != 'partner-showreel'}
items = channel.findall('item')
assert len(items) == len(expected) == 5
seen = set()
for item in items:
    page = item.findtext('link')
    assert page not in seen
    seen.add(page)
    t = expected[page]
    assert item.findtext('title') == t['title']
    assert item.findtext('guid') == page
    assert t['programType'] in item.findtext('description')
    assert 'permission' in item.findtext('description')
    media = item.find('media:content', ns)
    assert media.attrib['url'] == t['media']['url']
    assert media.attrib['fileSize'] == str(t['media']['bytes'])
    assert int(media.attrib['duration']) == round(t['media']['durationSeconds'])
    assert int(media.attrib['width']) == t['media']['video']['width']
    assert int(media.attrib['height']) == t['media']['video']['height']
    assert media.find('media:thumbnail', ns).attrib['url'] == t['publicPoster']['url']
    assert media.find('media:restriction', ns).attrib == {'type': 'sharing', 'relationship': 'deny'}
    assert 'Prior written permission' in media.findtext('media:copyright', namespaces=ns)
    assert [(s.attrib['lang'], s.attrib['href']) for s in media.findall('media:subTitle', ns)] == [(c['language'], c['url']) for c in t['captions']]
    for outgoing in [page, media.attrib['url'], media.find('media:thumbnail', ns).attrib['url']] + [c['url'] for c in t['captions']]:
        assert outgoing.startswith('https://lityfied.com/universe/')
        assert (root / 'public' / outgoing.split('https://lityfied.com/')[1]).is_file()
        assert not any(x in outgoing.lower() for x in ('private', 'master', 'lil-lit', 'glowville'))
assert seen == set(expected)
assert 'EIDR' not in xml and 'ISAN' not in xml
assert 'Media RSS discovery feed' in (root / 'public/universe/screening-slate.html').read_text()
assert 'expression="sample"' in xml and 'expression="full"' in xml
print('PASS: parsed RSS 2.0; 5 allowlisted public titles, exact measured URLs/metadata, caption links and sharing denial; no family/private assets or unknown industry IDs.')
