from pathlib import Path
import ast,yaml
p=Path(__file__).resolve().parents[1]
for folder in ('app','tools','tests'):
    for f in (p/folder).rglob('*.py'): ast.parse(f.read_text(),filename=str(f))
for file in ('render.yaml','render.live.yaml'):
    y=yaml.safe_load((p/file).read_text()); services=y['services']; names={s['name'] for s in services}; dbs={s['name'] for s in y['databases']}; groups={g['name'] for g in y['envVarGroups']}
    assert len(names)==len(services)==5
    for s in services:
        for var in s.get('envVars',[]):
            if 'fromService' in var: assert var['fromService']['name'] in names
            if 'fromDatabase' in var: assert var['fromDatabase']['name'] in dbs
            if 'fromGroup' in var: assert var['fromGroup'] in groups
        if s['type'] in ('web','worker'):
            assert s['rootDir']=='lityfied-growth' and (p/'Dockerfile').exists()
            if 'dockerCommand' in s: assert (p/(s['dockerCommand'].split()[-1].replace('.','/')+'.py')).exists()
    assert y['databases'][0]['ipAllowList']==[]
    vars={v['key']:v.get('value') for v in y['envVarGroups'][0]['envVars']}
    assert vars['FILM_SALES_ENABLED']=='false' and vars['FILM_ENABLED']=='false'
print('PASS: Python AST, both YAML files, service references, safety flags, worker entry points')
