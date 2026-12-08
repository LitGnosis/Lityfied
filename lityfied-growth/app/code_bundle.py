"""Validate and package generated source without executing it."""
import ast,io,zipfile
from app.project_contract import valid_path

def validate_bundle(files):
    if not isinstance(files,list) or not 1<=len(files)<=12:raise ValueError('Expected 1 to 12 files')
    total=0;names=set();result=[]
    for f in files:
        path=f['path'];text=f['content']
        if not valid_path(path) or path.casefold() in names or not isinstance(text,str) or not text.strip() or len(text)>20000:raise ValueError('Invalid code file')
        names.add(path.casefold());total+=len(text)
        if total>60000:raise ValueError('Code project exceeds pilot size')
        check='not executed'
        if path.endswith('.py'):
            try:ast.parse(text);check='Python syntax parsed'
            except SyntaxError:check='Python syntax error — review required'
        result.append({'path':path,'content':text,'validation':check})
    return result

def zip_bundle(files):
    files=validate_bundle(files);b=io.BytesIO()
    with zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED) as z:
        for f in files:z.writestr(f['path'],f['content'])
    return b.getvalue()
