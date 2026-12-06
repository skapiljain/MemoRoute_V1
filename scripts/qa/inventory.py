"""Produce a content-free inventory for audit scope and source size measurements."""
from pathlib import Path
import hashlib, json, subprocess
root = Path(__file__).resolve().parents[2]
tracked = subprocess.check_output(['git', 'ls-files'], cwd=root, text=True).splitlines()
files = set(tracked)
for base in ['apps/api/src', 'apps/api/tests', 'apps/web/src']:
    files.update(str(p.relative_to(root)) for p in (root/base).rglob('*') if p.is_file())
rows=[]
for name in sorted(files):
    p=root/name
    if not p.is_file(): continue
    if any(x in p.parts for x in ['node_modules','.git','storage']): continue
    if p.name.startswith('.env') and p.name != '.env.example': continue
    data=p.read_bytes()
    source=p.suffix in ['.ts','.tsx','.js','.cjs','.mjs'] and '/src/' in name
    text=data.decode('utf8',errors='replace')
    rows.append({'path':name,'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest(),'source':source,'physicalLines':len(text.splitlines()) if source else None})
out=root/'artifacts/qa/source-inventory.json'
out.write_text(json.dumps({'method':'tracked paths plus API/web source and test additions; content-free hashes, source physical lines include blanks/comments','files':rows,'sourcePhysicalLines':sum(r['physicalLines'] or 0 for r in rows)},indent=2)+'\n')
print(f'{len(rows)} files indexed; {sum(r["physicalLines"] or 0 for r in rows)} source physical lines')
