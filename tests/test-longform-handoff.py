"""Actual exported JS screenplay JSON -> Python production pack, no media generation."""
import json, subprocess, sys, tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory(prefix='lityfied-handoff-test-') as t:
    base=Path(t)
    for target,expected,acts in [(30,226,2),(120,904,8)]:
        manifest=base/f'screenplay-{target}.json'
        code="const {planScript}=require('./public/creator-lab/screenplay-core.js');process.stdout.write(JSON.stringify(planScript('INT. QA STUDIO - DAY\\nA lantern glows.',"+str(target)+",{style:'Anime',language:'ar',title:'Fictional QA'})))"
        manifest.write_bytes(subprocess.check_output(['node','-e',code],cwd=ROOT))
        out=base/f'pack-{target}'
        subprocess.run([sys.executable,str(ROOT/'public/creator-lab/longform-tools/production-pack.py'),str(manifest),str(out),'--style','anime'],check=True)
        p=json.loads((out/'plan.json').read_text());a=json.loads((out/'assembly-template.json').read_text())
        assert len(p['shots'])==expected and p['duration_frames']==target*60*24
        assert len(a['acts'])==acts and a['expected_total_seconds']==target*60 and a['expected_total_frames']==target*60*24
        edl=(out/'planned-cut-001.edl').read_text()
        assert edl.count('* FROM CLIP NAME:')==expected
        assert '01:00:00:00' in edl and f'{1+target//60:02d}:{target%60:02d}:00:00' in edl
        assert all(sum(c['expected_frames'] for c in group['clips'])==900*24 for group in a['acts'])
        assert sum(len(g['clips']) for g in a['acts'])==expected
        assert all(sum(c['expected_seconds'] for c in group['clips'])==900 for group in a['acts'])
        assert all(5<=c['expected_seconds']<=8 for group in a['acts'] for c in group['clips'])
        print(f'PASS {target}min, {expected} shot durations, {acts} strict 15min acts. Clips remain unrendered.')

