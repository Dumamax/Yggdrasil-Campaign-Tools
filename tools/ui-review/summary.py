import json,collections,re,sys
d=json.load(open(sys.argv[1]))
print('ERRORS',len(d['errors']))
for e in {re.sub(r'\d','',x['e'])[:150]:x for x in d['errors']}.values(): print(' -',e['where'][:70],'::',e['e'][:250])
for k in ['offscreen','page-hscroll','modal-wide','modal-tall-noscroll','text-clipped-x','text-clipped-y','text-spills','junk-text','broken-img','empty-button','overlap','ellipsis','small-tap','tiny-font','navigated']:
    c=collections.Counter(); ex={}
    for i in d['issues']:
        if i['k']!=k: continue
        key=re.sub(r'"[^"]*"','',i['d'].split(' :: ')[0]); key=re.sub(r'\d+x\d+|\d+>\d+|\[[-\d.]+\]|[\d.]+px','',key).strip()
        if k=='navigated': key=i['where'][:60]+' -> '+i['d']
        c[key]+=1; ex.setdefault(key,i)
    if not c: continue
    print('==',k,sum(c.values()))
    for key,n in c.most_common(int(sys.argv[2]) if len(sys.argv)>2 else 25): print(f'  x{n:4} {key[:80]} || {ex[key]["d"][-110:]} @ {ex[key]["where"][:60]}')
