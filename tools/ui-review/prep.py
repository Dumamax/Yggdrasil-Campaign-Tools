#!/usr/bin/env python3
"""Rebuild img/ from data/img (joins the .p0.. pieces of big maps) so the crawl can serve every picture locally."""
import os,glob,base64,re,pathlib
here=pathlib.Path(__file__).parent; src=here.parent.parent/'data'/'img'; out=here/'img'; out.mkdir(exist_ok=True)
names=set()
for f in os.listdir(src):
    m=re.match(r'(.+)\.p(\d+)$',f)
    if m: names.add(m.group(1))
    else: (out/f).write_bytes((src/f).read_bytes())
for n in names:
    parts=sorted(glob.glob(f'{src}/{n}.p*'),key=lambda p:int(p.rsplit('.p',1)[1]))
    (out/n).write_bytes(base64.b64decode(''.join(open(p).read() for p in parts)))
print(len(os.listdir(out)),'pictures ready')
