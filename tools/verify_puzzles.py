import sys,json;sys.path.insert(0,'.')
from tg import *
from collections import Counter
f=sys.argv[1]; d=json.load(open(f,encoding='utf-8'))
err=[]; subs=Counter(p['subject'] for p in d['puzzles'])
if d['version']!=4: err.append('version')
if len(d['puzzles'])!=24: err.append('count')
for lv in '하중상':
    n=sum(1 for p in d['puzzles'] if p['level']==lv)
    if n!=8: err.append(f'{lv} {n}')
for s,c in subs.items():
    if c>1: err.append('dup subject '+s)
for p in d['puzzles']:
    ps=p['pieces']
    for q in ps:
        if sorted(map(tuple,verts(q['type'],q['rot'],q['flip'],q['pos'])))!=sorted(map(tuple,q['vertices'])): err.append(p['id']+' verts '+q['id'])
    types=Counter(q['type'] for q in ps)
    if p['level']!='하' and types!=Counter({'L':2,'S':2,'M':1,'Q':1,'P':1}): err.append(p['id']+' set')
    r,S=check(ps)
    if not r['ok'] or r['area']!=sum(AREA[q['type']] for q in ps): err.append(p['id']+' check '+str(r))
    if p['level']!='하' and r['area']!=16: err.append(p['id']+' area16')
    cols=[q['color'] for q in ps]
    if len(set(cols))!=len(cols): err.append(p['id']+' colors')
    for sol in p['solutions']:
        cov=Counter()
        for x in sol: cov.update(cells_of(x['vertices']))
        if set(cov)!=S or max(cov.values())!=1: err.append(p['id']+' bad solution')
    main=sorted((q['type'],tuple(sorted(map(tuple,q['vertices'])))) for q in ps)
    if sorted((x['type'],tuple(sorted(map(tuple,x['vertices'])))) for x in p['solutions'][0])!=main: err.append(p['id']+' sol0!=pieces')
    if p['level']=='상':
        pf=[]
        for sol in p['solutions']:
            x=[x for x in sol if x['type']=='P'][0]
            fl=[fl for rot in (0,90,180,270) for fl in (False,True) if sorted(map(tuple,verts('P',rot,fl,(min(v[0] for v in x['vertices']),min(v[1] for v in x['vertices'])))))==sorted(map(tuple,x['vertices']))]
            pf.append(fl[0])
        if p['needFlip']!=all(pf): err.append(p['id']+' needFlip')
print('puzzles',len(d['puzzles']),'errors',err if err else 'none')
