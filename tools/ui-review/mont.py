# mont.py outdir name files... : place images (segmented to H px) 3 per row, labelled
import sys,os
from PIL import Image,ImageDraw
out,name,*files=sys.argv[1:]
H=int(os.environ.get('SEG','915')); COLS=int(os.environ.get('COLS','3'))
segs=[]
for f in files:
    im=Image.open(f).convert('RGB'); w,h=im.size
    for y in range(0,h,H):
        segs.append((os.path.basename(f)[:40]+(f' @{y}' if h>H else ''),im.crop((0,y,w,min(h,y+H)))))
os.makedirs(out,exist_ok=True)
n=0
for i in range(0,len(segs),COLS):
    row=segs[i:i+COLS]; W=sum(s[1].size[0] for s in row)+8*(len(row)-1)
    sheet=Image.new('RGB',(W,H+18),'white'); x=0; d=ImageDraw.Draw(sheet)
    for lab,im in row: sheet.paste(im,(x,18)); d.text((x+2,2),lab,fill='black'); x+=im.size[0]+8
    n+=1; sheet.save(f'{out}/{name}-{n:02d}.png')
print(n)
