import json, math
from PIL import Image, ImageDraw, ImageFont
BASE={"L":[(0,2),(4,2),(2,0)],"M":[(0,0),(0,2),(2,2)],"S":[(0,1),(2,1),(1,0)],"Q":[(1,0),(2,1),(1,2),(0,1)],"P":[(1,0),(3,0),(2,1),(0,1)]}
AREA={"L":4,"M":2,"S":1,"Q":2,"P":2}
def verts(t,rot,flip,pos):
    v=BASE[t]
    if flip: v=[(-x,y) for x,y in v]
    for _ in range((rot//90)%4): v=[(-y,x) for x,y in v]
    mx=min(x for x,y in v); my=min(y for x,y in v)
    return [(x-mx+pos[0],y-my+pos[1]) for x,y in v]
def pip(pt,poly):
    x,y=pt;ins=False;n=len(poly)
    for i in range(n):
        x1,y1=poly[i];x2,y2=poly[(i+1)%n]
        if (y1>y)!=(y2>y):
            xi=x1+(y-y1)*(x2-x1)/(y2-y1)
            if x<xi: ins=not ins
    return ins
def cells_of(poly):
    xs=[p[0] for p in poly];ys=[p[1] for p in poly]
    out=set()
    for cx in range(math.floor(min(xs)),math.ceil(max(xs))):
        for cy in range(math.floor(min(ys)),math.ceil(max(ys))):
            for q,(dx,dy) in enumerate([(0.5,0.2),(0.8,0.5),(0.5,0.8),(0.2,0.5)]):
                if pip((cx+dx,cy+dy),poly): out.add((cx,cy,q))
    return out
def nbrs(c):
    x,y,q=c
    r=[(x,y,(q+1)%4),(x,y,(q+3)%4)]
    r.append({0:(x,y-1,2),1:(x+1,y,3),2:(x,y+1,0),3:(x-1,y,1)}[q])
    return r
def check(pieces):
    allc={};overlap=0;area=0
    for p in pieces:
        cs=cells_of(p["vertices"]); 
        assert len(cs)==AREA[p["type"]]*4,(p,len(cs))
        area+=AREA[p["type"]]
        for c in cs:
            if c in allc: overlap+=1
            allc[c]=p["id"]
    S=set(allc)
    # connected
    st=[next(iter(S))];seen={st[0]}
    while st:
        c=st.pop()
        for n in nbrs(c):
            if n in S and n not in seen: seen.add(n);st.append(n)
    conn=len(seen)==len(S)
    xs=[c[0] for c in S];ys=[c[1] for c in S]
    x0,x1,y0,y1=min(xs)-1,max(xs)+1,min(ys)-1,max(ys)+1
    st=[(x0,y0,0)];out={st[0]}
    while st:
        c=st.pop()
        for n in nbrs(c):
            if x0<=n[0]<=x1 and y0<=n[1]<=y1 and n not in S and n not in out: out.add(n);st.append(n)
    tot=(x1-x0+1)*(y1-y0+1)*4
    holes=(tot-len(out)-len(S))/4
    return {"area":area,"overlap":overlap,"connected":conn,"holes":holes,"ok":overlap==0 and conn and holes==0},S
def mk(spec):
    ps=[]
    for s in spec:
        pid,t,rot,flip,pos=s
        ps.append({"id":pid,"type":t,"rot":rot,"flip":flip,"pos":list(pos),"vertices":[list(v) for v in verts(t,rot,flip,pos)]})
    return ps
COL={"L":"#E53935","M":"#FB8C00","S":"#FDD835","Q":"#2E9E44","P":"#1976D2"}
def render(items,path,cols=4,cell=40,label=True,black=False,cw=None,ch=None):
    font=ImageFont.truetype("C:/Windows/Fonts/malgun.ttf",22)
    boxes=[]
    for name,ps in items:
        xs=[v[0] for p in ps for v in p["vertices"]];ys=[v[1] for p in ps for v in p["vertices"]]
        boxes.append((min(xs),min(ys),max(xs),max(ys)))
    W=cw or max(b[2]-b[0] for b in boxes)*cell+80; H=ch or max(b[3]-b[1] for b in boxes)*cell+(110 if label else 80)
    rows=(len(items)+cols-1)//cols
    img=Image.new("RGB",(W*cols,H*rows),"white");d=ImageDraw.Draw(img)
    for i,((name,ps),b) in enumerate(zip(items,boxes)):
        ox=(i%cols)*W;oy=(i//cols)*H
        bw=(b[2]-b[0])*cell;bh=(b[3]-b[1])*cell
        sx=ox+(W-bw)/2-b[0]*cell; sy=oy+(H-bh)/2-b[1]*cell+(15 if label else 0)
        for p in ps:
            pts=[(sx+x*cell,sy+y*cell) for x,y in p["vertices"]]
            if black: d.polygon(pts,fill="black",outline="black",width=2)
            else:
                d.polygon(pts,fill=COL[p["type"]],outline="black",width=2)
                cx=sum(q[0] for q in pts)/len(pts);cy=sum(q[1] for q in pts)/len(pts)
                d.text((cx-8,cy-10),p["id"],fill="black",font=ImageFont.truetype("C:/Windows/Fonts/malgun.ttf",13))
        if label: d.text((ox+10,oy+5),name,fill="black",font=font)
    img.save(path)
