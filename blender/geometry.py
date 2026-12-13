"""Plan space mesh construction. XY follows the source drawing, Z points up."""
from math import sin,cos,pi,sqrt,ceil,hypot,atan2
import random
from collections import defaultdict
import numpy as np

random.seed(141)
rng = random.uniform
# Facade follows the successive glazing bays. The A/C shelf has its own slab.
facade=[(16,103),(95,140),(166,180),(236,221),(311,275),(330,290),
        (408,353),(482,428),(545,488),(599,549),(651,611),(710,695),
        (754,759),(806,854),(853,956),(895,1056)]
outline=facade+[(16,1056)]
def area(poly):
    return abs(sum(x*v-y*u for (x,y),(u,v) in zip(poly,poly[1:]+poly[:1])))/2
SCALE = sqrt(995*.09290304/area(outline))
H=222
batches=defaultdict(lambda: [[],[],[],[],[]])
lights=[]
layer='unit'
def lamp(x,y,z,strength=1.1,radius=75):
    lights.append((x,y,z,strength,radius))
def group(name):
    global layer
    layer=name
def paint(c):
    col,_,tex=c.partition(':')
    return (*batches[layer,tex],tuple(bytes.fromhex(col)))
def point(batch,p,n,uv=None):
    P,N,C,T,F,col=batch
    P.append(p);N.append(n);C.append(col)
    if uv is None:
        x,y,z=p
        if abs(n[2])>.64: uv=(x/145,y/145)
        else: uv=((x*n[1]-y*n[0])/145,-z/145)
    T.append(uv)
def grid(batch,start,n,m,flip=False):
    faces=batch[4]
    for i in range(m):
        for j in range(n):
            a=start+i*(n+1)+j;b=a+n+1
            if flip: faces.extend([(a,b,a+1),(a+1,b,b+1)])
            else: faces.extend([(a,a+1,b),(a+1,b+1,b)])
def box(x,y,z,w,d,h,c,r=0,a=0,tilt=0,step=7):
    """Soft bevels with interior grid vertices for baked contact lighting."""
    batch=paint(c)
    co,si=cos(a),sin(a)
    ct,st=cos(tilt),sin(tilt)
    def rotate(u,v,q):
        t=v*ct-q*st
        return u*co-t*si,t*co+u*si,q*ct+v*st
    half=(w/2,d/2,h/2)
    r=min(r,min(half)*.98)
    def axis(l):
        gap=l-r
        count=max(1,ceil(2*gap/step))
        points=[gap*(2*i/count-1) for i in range(count+1)]
        if r: points=[-l,-l+r*.38]+points+[l-r*.38,l]
        return points
    axes=list(map(axis,half))
    for k in (0,1,2):
        u,v=(k+1)%3,(k+2)%3
        for sign in (-1,1):
            start=len(batch[0])
            for j in axes[v]:
                for i in axes[u]:
                    p=[0,0,0];p[k]=half[k]*sign;p[u]=i;p[v]=j
                    n=[0,0,0];n[k]=sign
                    if r:
                        base=[max(-l+r,min(l-r,q)) for l,q in zip(half,p)]
                        delta=[q-b for q,b in zip(p,base)]
                        length=sqrt(sum(t*t for t in delta))
                        n=[t/length for t in delta]
                        p=[b+r*t for b,t in zip(base,n)]
                    X,Y,Z=rotate(*p)
                    point(batch,(X+x,Y+y,Z+z),rotate(*n))
            grid(batch,start,len(axes[u])-1,len(axes[v])-1,sign<0)
def line(x,y,x2,y2,z,w,h,c,r=0,step=7):
    box((x+x2)/2,(y+y2)/2,z,hypot(x2-x,y2-y),w,h,c,r,atan2(y2-y,x2-x),step=step)
def lathe(x,y,z,profile,c,ratio=1,a=0,N=24,tilt=0):
    batch=paint(c);start=len(batch[0])
    co,si=cos(a),sin(a);ct,st=cos(tilt),sin(tilt)
    def rotate(u,v,q):
        t=v*ct-q*st
        return u*co-t*si,t*co+u*si,q*ct+v*st
    for i,(rad,elev) in enumerate(profile):
        before=profile[max(0,i-1)];after=profile[min(i+1,len(profile)-1)]
        if before==(rad,elev):before=(rad,elev)
        dz=after[1]-before[1];dr=before[0]-after[0]
        for j in range(N+1):
            u=cos(j*2*pi/N);v=sin(j*2*pi/N)
            X,Y,Z=rotate(u*rad,v*rad*ratio,elev)
            nx=u*dz;ny=v*dz/ratio
            l=sqrt(nx*nx+ny*ny+dr*dr)+1e-12
            point(batch,(x+X,y+Y,z+Z),rotate(nx/l,ny/l,dr/l))
    grid(batch,start,N,len(profile)-1)
def drum(x,y,z,r,h,c,ratio=1,a=0,N=32,tilt=0):
    t=h/2
    lathe(x,y,z,[(0,-t),(r,-t),(r,-t),(r,t),(r,t),(r*.68,t),(r*.31,t),(0,t)],c,ratio,a,N,tilt)
def ball(x,y,z,r,c,ratio=1,height=1,a=0,N=16,tilt=0):
    lathe(x,y,z,[(r*cos(i*pi/10),r*height*sin(i*pi/10)) for i in range(-5,6)],c,ratio,a,N,tilt)
def stem(start,end,r,c,N=8):
    x,y,z=start;dx,dy,dz=[i-j for i,j in zip(end,start)]
    drum(x+dx/2,y+dy/2,z+dz/2,r,hypot(hypot(dx,dy),dz),c,1,atan2(dx,-dy),N,atan2(hypot(dx,dy),dz))
def slab(poly,z,c,spacing=5):
    batch=paint(c)
    # Polygon scan conversion on horizontal bands, shared by the roof and floor.
    bands=sorted(set(y for x,y in poly))
    for y0,y1 in zip(bands,bands[1:]):
        edges=[]
        for (x,y),(u,v) in zip(poly,poly[1:]+poly[:1]):
            if min(y,v)<=y0 and max(y,v)>=y1:
                edges.append((x+(y0-y)*(u-x)/(v-y),x+(y1-y)*(u-x)/(v-y)))
        (l0,l1),(r0,r1)=sorted(edges,key=sum)
        n=ceil(max(r0-l0,r1-l1)/spacing);m=ceil((y1-y0)/spacing)
        start=len(batch[0])
        for i in range(m+1):
            y=y0+(y1-y0)*i/m;l=l0+(l1-l0)*i/m;r=r0+(r1-r0)*i/m
            for j in range(n+1):
                x=l+(r-l)*j/n
                point(batch,(x,y,z),(0,0,1 if z==0 else -1),(x*1.8/2048,y*1.8/2048))
        grid(batch,start,n,m,z!=0)

# Finishes shared between the baked model, Cycles and WebGL.
ivory='fdfbf8';white='fffefa';oak='e3be92:grain';walnut='78523d:grain';dark='765535:grain'
ink='23262b';brass='d0a466:brass';metal='adb0b1:steel';glass='cde5ff:glass'
flax='fff9f1:linen';lit='fff6df:lit';taupe='ccb699';greige='bcb2a4';cocoa='986d52'
def arch():
    slab(outline,0,'ffffff:floor',3.5)
    slab(outline,-14,'393530',30)
    for p,q in zip(outline,outline[1:]+outline[:1]):
        line(*p,*q,-7,4,14,'6f665b',.65,step=25)
    group('ceiling')
    slab(outline,H,'fffdfa',6)
    group('unit')
    def wall(x,y,X,Y,width=12,cut=100,c=ivory):
        dist=hypot(X-x,Y-y)
        for bottom,top,name,color in [(0,cut,'unit',c),(cut,H,'tall',c),(cut,cut+1,'cap','423934')]:
            group(name)
            line(x,y,X,Y,(top+bottom)/2,width+(2 if name=="cap" else 0),top-bottom,color,step=6)
        group('unit')
        line(x,y,X,Y,3,width+1.8,6,'c9c1b6')
    wall(16,103,16,1056,15,53)
    wall(16,1056,790,1056,16,55)
    wall(16,994,36,994,13,40)
    wall(120,994,141,994,13,40)
    wall(141,858,141,1056,14,83)
    wall(289,329,289,767,14,83)
    wall(289,484,344,484,13,103)
    wall(398,484,549,484,13,103)
    wall(481,421,481,484,10,103)
    wall(361,759,754,759,15,103)
    wall(360,840,360,928,11,75)
    wall(360,994,360,1056,11,75)
    wall(379,846,379,922,11,75)
    wall(379,923,360,923,10,75)
    wall(379,846,468,846,12,97)
    wall(522,846,558,846,12,97)
    wall(462,846,462,1056,12,72)
    wall(558,833,558,1056,12,79)
    wall(558,759,558,771,12,84)
    wall(280,333,321,282,17,125)
    def door(x,y,X,Y,b,c=white):
        ang=atan2(Y-y,X-x);w=hypot(X-x,Y-y)
        group('tall')
        line(x,y,X,Y,196,12,52,ivory)
        line(x,y,X,Y,169,14,5,c)
        group('unit')
        for p,q in [(x,y),(X,Y)]:
            for lo,hi,layerName in [(0,78,'unit'),(78,171,'tall')]:
                group(layerName)
                box(p,q,(lo+hi)/2,3,14,hi-lo,c,a=ang)
        u,v=cos(b),sin(b)
        for lo,hi,layerName in [(0,78,'unit'),(78,165,'tall')]:
            group(layerName)
            line(x+u*2,y+v*2,x+u*(w-2),y+v*(w-2),(lo+hi)/2,3.2,hi-lo,c)
        group('unit')
        for i in (-1,1):
            px=x+u*(w-9)+i*v*3;py=y+v*(w-9)-i*u*3
            box(px,py,73,3,3,8,metal,a=b)
            line(px+i*v,py-i*u,px-8*u+i*v,py-8*v-i*u,75,2,1.4,metal)
    door(36,994,120,994,0,'382d29:grain')
    door(299,759,361,759,-pi/2)
    door(395,484,344,484,-pi/2+.43)
    door(470,846,522,846,pi/2)
    door(558,770,558,833,0)


    # Door closer with a jointed arm, entry latch and threshold.
    group('tall')
    box(53,989,159,20,4,5,metal,.5)
    stem((50,987,162),(62,980,165),.75,metal)
    stem((62,980,165),(74,987,169),.75,metal)
    group('unit')
    box(78,993,.4,86,9,.8,metal)
    # The glazed utility door and hall screen slide into their wall returns.
    for a,b in [((369,848),(369,923)),((360,995),(360,1051))]:
        line(*a,*b,82,1,163,glass)
        for z in (3,162):line(*a,*b,z,4,5,ink)
        for x,y in [a,b]:box(x,y,82,4,4,164,ink)
    for y in [929,995]:box(360,y,82,10,4,164,ink)
    group('tall')
    box(360,962,193,11,68,58,'54443e')
    group('unit')
    windows()
    # A/C shelf, compressor, fan and safety grille.
    a=-.485
    box(816,825,-4,62,146,8,ivory,a=a)
    box(816,822,34,34,80,65,'e8e3d8',2,a)
    for j in range(28):
        box(832,815,j*1.95+6,1.5,71,.8,ink,a=a)
    for j in range(17):
        box(840+sin(-a)*(j-8)*8,812+cos(a)*(j-8)*8,26,3,3,52,metal)
    box(840,812,53,4,137,3,metal,a=a)

    lighting()
    # Sky card spans the full field of view from all glazing bays.
    group('sky')
    batch=paint('ffffff:kl')
    for v in (1,0):
        for i in range(129):
            a=2*pi*(i/128-.5)
            x=400+sin(a)*1350
            y=615-cos(a)*1350
            u=(a+.235)/1.53+.255
            point(batch,(x,y,111+(.42-v)*1320),(-sin(a),cos(a),0),(1-abs(u%2-1),v))
    grid(batch,0,128,1)
    group('unit')

def curtain(p,q,side):
    """Ruled pleats gathered in a fabric tie. More fabric pools below the tie."""
    x,y=p
    a=atan2(q[1]-y,q[0]-x)
    co,si=cos(a),sin(a)
    span=hypot(q[0]-x,q[1]-y)
    def sample(u,z):
        f=(z-78)/(141 if z>=78 else 77)
        spread=(abs(f)**.79)*(span*.5-6 if f>=0 else 4)
        w=6.6+spread
        phase=2*pi*(u*6+.11*sin(f*3+u*4))
        fold=.76+2.14*abs(f)**.7
        t=span*.5+side*(u*w-.38)
        v=12.2+fold*(sin(phase)+.16*sin(phase*2))+1.9*abs(f)
        slope=fold*(cos(phase)+.32*cos(phase*2))*12*pi/(w*side)
        length=sqrt(1+slope*slope)
        return (x+co*t-si*v,y+si*t+co*v,z+.47*sin(phase)*max(0,1-z/26)),((-co*slope-si)/length,(-si*slope+co)/length,0)
    for lo,hi,name in [(1,78,'unit'),(78,219,'tall')]:
        group(name)
        batch=paint('e4d6c2:linen');start=len(batch[0])
        m=ceil((hi-lo)/5)
        for i in range(m+1):
            z=lo+(hi-lo)*i/m
            for j in range(49):
                pos,n=sample(j/48,z)
                point(batch,pos,n,(j/48,-z/75))
        grid(batch,start,48,m,side>0)
    group('unit')
    t=span*.5
    drum(x+co*t-si*12,y+si*t+co*12,78,7.2,5.4,'d9c9b3:linen',.55,a)

def windows():
    frame='26313b'
    # Retain the drawing's perimeter and recess the window returns at the corners.
    bays=facade+[(786,1056)]
    for i,(p,q) in enumerate(zip(bays,bays[1:])):
        if i in (4,7,11,12):
            for z,h,name in [(59,118,'unit'),(170,104,'tall'),(118,1,'cap')]:
                group(name)
                line(*p,*q,z,14,h,'423934' if name=='cap' else ivory)
            continue
        dx,dy=q[0]-p[0],q[1]-p[1]
        n=2
        for z,h,name,c in [(18,36,'unit',ivory),(79,86,'unit',glass),(162,80,'tall',glass),(212,20,'tall',ivory)]:
            group(name)
            if i in (5,6) and c==glass:c='cedadd:bath'
            line(*p,*q,z,12 if c==ivory else 1,h,c)
        for z,h,name in [(79,86,'unit'),(162,80,'tall')]:
            group(name)
            for j in range(n+1):
                box(p[0]+j*dx/n,p[1]+j*dy/n,z,4.8,7,h,frame,a=atan2(dy,dx))
        for z,name in [(36,'unit'),(83,'unit'),(161,'tall'),(201,'tall'),(122,'cap')]:
            group(name)
            line(*p,*q,z,7.2,4.8,frame,.42)
        if i not in (5,6):
            group('tall')
            line(p[0]-9*sin(atan2(dy,dx)),p[1]+9*cos(atan2(dy,dx)),
                 q[0]-9*sin(atan2(dy,dx)),q[1]+9*cos(atan2(dy,dx)),220,6,3,'c1b3a2')
    # Each pair runs on its own rail and gathers at the mullions.
    for start,end,panels in [(0,4,3),(8,11,3),(13,15,2),(15,16,1)]:
        def along(t):
            j=min(end-1,int(t))
            x,y=bays[j];X,Y=bays[j+1]
            return x+(X-x)*(t-j),y+(Y-y)*(t-j)
        for k in range(panels):
            p,q=[along(start+(end-start)*i/panels) for i in [k,k+1]]
            if k==0 and start==0:p=(p[0]+14,p[1]+9)
            for side in [1,-1]:curtain(p,q,side)
    group('unit')

def lighting():
    group('ceiling')
    for x,y in [(77,901),(228,810),(69,436),(213,343),(393,409),(279,964),
                (602,824),(461,559),(694,919),(414,964),(514,926),(393,803),
                (218,540),(95,274),(71,598),(552,671),(359,637),(773,1003)]:
        drum(x,y,221,6.5,2,'e1dbd3')
        drum(x,y,219.8,5.7,.75,lit)
        lamp(x,y,208,.77,76)
    for x,y,X,Y in [(39,146,39,857),(269,355,269,753),(313,502,313,740),(600,1036,845,1036)]:
        line(x,y,X,Y,216,23,12,ivory)
        line(x,y,X,Y,209.6,3,.6,'ad9178')
        count=ceil(hypot(X-x,Y-y)/110)
        for j in range(count):
            t=(j+.5)/count;lamp(x+(X-x)*t,y+(Y-y)*t,201,.78,49)
    box(245,856,201,216,16,42,ivory)
    box(248,946,211,208,204,22,ivory)
    drum(256,947,199,6,2,lit)
    # Four swept white fan blades with a stepped motor housing.
    x,y=150,396
    drum(x,y,219,6,5,white);drum(x,y,205,1.5,26,white)
    for j in range(4):
        a=.35+j*pi/2
        batch=paint(white)
        for dz in [-.55,.55]:
            start=len(batch[0])
            for r,w,lag in [(6,2,0),(16,5,0),(33,6,1),(54,6,4),(58,5,5),(60,2,5),(60.4,.2,5)]:
                for side in (-1,1):
                    v=lag+w*side
                    point(batch,(x+r*cos(a)-v*sin(a),y+r*sin(a)+v*cos(a),193+dz+w*side*.14),(0,0,1 if dz>0 else -1))
            grid(batch,start,1,6,dz>0)
    lathe(x,y,193,[(0,-6),(6,-5),(10,-2),(11,1),(10,4),(6,5),(0,5)],white)
    group('unit')
    for x,y in [(93,184),(211,251),(584,578),(663,693),(798,932),(784,1014)]:
        lamp(x,y,132,.83,146)

class Wall:
    """Local coordinates along a partition, with depth measured into the room."""
    def __init__(self,axis,plane,sign,cut):
        self.axis,self.plane,self.sign,self.cut=axis,plane,sign,cut
    def at(self,u,d=0):
        v=self.plane+self.sign*d
        return (u,v) if self.axis=='x' else (v,u)
    def block(self,u,z,w,h,d,c,depth=1,r=0):
        box(*self.at(u,d),z,w if self.axis=='x' else depth,depth if self.axis=='x' else w,h,c,r)
    def panel(self,l,r,b,t,c,corners=(0,0,0,0),depth=.19):
        # Arc radii are lower left, lower right, upper right, upper left in plan order.
        bl,br,tr,tl=corners
        def inset(z,lo,hi):
            rad,delta=(lo,z-b) if z<b+lo else (hi,t-z)
            return rad-sqrt(max(0,rad**2-(rad-delta)**2)) if delta<rad else 0
        for z0,z1,name in [(b,min(self.cut,t),'lowpaint'),(max(self.cut,b),t,'paint')]:
            if z0>=z1:continue
            group(name)
            batch=paint(c);start=len(batch[0])
            n=ceil((r-l)/5)
            rows=set(np.linspace(z0,z1,ceil((z1-z0)/5)+1))
            for rad,top in [(bl,False),(br,False),(tl,True),(tr,True)]:
                for i in range(21):
                    dz=rad*(1-cos(i*pi/40))
                    z=t-dz if top else b+dz
                    if z0<z<z1:rows.add(z)
            for z in sorted(rows):
                a=l+inset(z,bl,tl);w=r-inset(z,br,tr)-a
                for j in range(n+1):
                    u=a+w*j/n
                    point(batch,(*self.at(u,depth),z),(0,self.sign,0) if self.axis=='x' else (self.sign,0,0))
            grid(batch,start,n,len(rows)-1)
        group('unit')
    def frame(self,l,r,b,t):
        group('tall')
        for u in [l,r]:self.block(u,(b+t)/2,1.55,t-b+1.55,1.15,white,1.85,.25)
        for z in [b,t]:self.block((l+r)/2,z,r-l,1.55,1.15,white,1.85,.25)
        group('unit')
    def ac(self,u,z=183):
        group('tall')
        self.block(u,z,75,23,8,white,16,2.4)
        self.block(u,z+2,74.6,17,15.5,'fcfcfa',3,1.1)
        self.block(u,z-7.5,65,3.7,15.85,'343536',1.1,.35)
        self.block(u,z-9,66,1.4,16.5,'cbcaca',2,.4)
        self.block(u+29,z-3.7,2.4,.65,17.1,'a1ecdd:lit',.5)
        self.block(u-31,z+7,4.4,1.1,17.1,'7994a3',.35)
        group('unit')
    def outlet(self,u,z,w=12):
        self.block(u,z,w,7,1.05,white,1.6,.36)
        for t in [-2,2]:self.block(u+t,z-.4,1,1.4,1.9,ink,.28)

def loop(points,r,c):
    for p,q in zip(points,points[1:]):stem(p,q,r,c,6)

def bouquet(x,y,z,bedside=False):
    if bedside:
        lathe(x,y,z,[(0,0),(5,0),(5,16),(4.5,18),(2,23),(2,29),(1.5,29),(1.5,25)],'61727b')
        for i in range(24):
            a=i*pi/12
            stem((x+cos(a)*5,y+sin(a)*5,z+1),(x+cos(a)*5,y+sin(a)*5,z+16),.21,'829097',5)
    else:
        lathe(x,y,z,[(0,0),(5,0),(5,2),(4,3),(6,6),(6.3,11),(5,13),(4,14),(5.6,15),
                     (5.6,17),(4,18),(4.3,28),(3,29),(3,25)],'efddbf:stone')
    for i in range(45):
        a=i*2.399
        reach=rng(3,10 if bedside else 12)
        h=rng(7,14) if bedside else rng(12,25)
        def pos(t):
            return x+t*reach*cos(a),y+t*reach*sin(a),z+26+h*t
        stem(pos(0),pos(1),.21,'535d32',5)
        for t in [.68,1]:
            ball(*pos(t),1.45 if bedside else 1.7,random.choice(['385333','4b622e','637745','354920','526636']),.25,2.1,a+pi/2,7,rng(.3,1.14))

def sofa(x,y,w,a,channels):
    velvet='51525d:velvet'
    def xy(u,v):return x+u*cos(a)-v*sin(a),y+u*sin(a)+v*cos(a)
    def pad(u,v,z,W,D,H,r,c=velvet,tilt=0):
        box(*xy(u,v),z,W,D,H,c,r,a,tilt,3.5)
    for i in [-1,1]:
        for j in [-1,1]:
            stem((*xy(i*(w/2-5),j*28),1),(*xy(i*(w/2-8),j*25),11),1.35,metal)
    pad(0,0,14,w-4,63,13,3)
    pad(0,26,35,w-10,13,52,5,'454954:velvet',-.085)
    pad(0,-6,27,w-17,53,16,6,'5b5d68:velvet')
    pad(0,-32,24,w-25,.65,.65,.28,'424757')
    for j in [-1,1]:
        pad(j*(w/2-5),-.5,28,10.5,66,40,4.7)
        pad(j*(w/2-5),-33.45,28,4.6,.6,32,.26,'686872:velvet')
    # Rounded channel backs lean away from the seat.
    pitch=(w-18)/channels
    for i in range(channels):
        u=(i-(channels-1)/2)*pitch
        pad(u,19,48,pitch+.36,19,38,7.4,velvet,-.22)


def coffee_table(x,y):
    # Rolled steel hoops form the open basket below the walnut top.
    drum(x,y,30,34,3.2,'714c3a:grain',N=72)
    for z,r in [(2.5,27),(28,33)]:
        loop([(x+r*cos(i*pi/30),y+r*sin(i*pi/30),z) for i in range(61)],.69,ink)
    for i in range(8):
        a=i*pi/4
        loop([(x+(27+6*t+4*sin(t*pi))*cos(a+.39*cos(t*pi)),
               y+(27+6*t+4*sin(t*pi))*sin(a+.39*cos(t*pi)),2.6+25.4*t)
              for t in np.linspace(0,1,13)],.53,ink)
    z=31.6
    porcelain='fffefd:china'
    # Tea service, including the hollow flared cup and the teapot lid.
    lathe(x-2,y,z,[(0,0),(4,0),(5.6,1),(6,4),(5,9),(4,10),(0,10)],porcelain)
    drum(x-2,y,z+10.1,4.2,.7,porcelain)
    ball(x-2,y,z+11,1.15,porcelain)
    stem((x-6,y,z+4),(x-11,y,z+9.8),1.45,porcelain)
    drum(x-11,y,z+10,1,.25,ink)
    for u,v,r,h in [(4,0,3.4,6),(-20,4,2,4.7)]:
        loop([(x+u+r*sin(t)*(1 if u>0 else -1),y+v,z+h+r*cos(t)) for t in np.linspace(0,pi,13)],.55,porcelain)
    lathe(x-16,y+4,z,[(0,0),(5,0),(6.3,.94),(6,1.24),(4,.6),(0,.6)],porcelain)
    lathe(x-16,y+4,z+.6,[(0,0),(2.6,0),(4.6,6),(4.2,6),(2,1),(0,1)],porcelain)
    box(x+13,y-7,z+3.1,12,19,6.2,'9c9c9f:linen',.8,.13)
    drum(x+13,y-7,z+6.3,1,.15,'363639',4,.13)
    lathe(x+12,y+10,z,[(0,0),(3.1,0),(3.15,6),(1.6,8),(1.5,10),(0,10)],'222432:steel')
    for i in range(9):
        stem((x+12,y+10,z+9),(x+rng(8,16),y+rng(7,13),z+rng(20,25)),.24,ink,5)
    box(x-4,y-21,z+.85,3.4,11,1.7,ink,.65,-.34)

def lounge():
    # Bound rug with a continuous woven herringbone field.
    box(150,374,1,158,188,1.4,'a5a1a0',.64)
    batch=paint('ffffff:chevron');start=len(batch[0])
    for j in range(65):
        for i in range(53):
            u,v=i/52,j/64
            point(batch,(72+156*u,281+186*v,1.77),(0,0,1),(u,v))
    grid(batch,start,52,64)
    sofa(243,374,164,-pi/2,6)
    sofa(188,501,126,0,5)
    coffee_table(143,373)
    wall=Wall('y',282,-1,83)
    wall.panel(321,537,100,139,taupe,(0,19.5,19.5,0))
    wall.panel(321,484,139,144,cocoa)
    wall.panel(496,702,187,193,cocoa)
    wall.panel(577,705,132,180,greige)
    wall.panel(675,704,166,195,taupe,(0,0,14,14),.32)
    wall.panel(614,743,6,86,taupe,(0,0,16,16))
    wall.panel(608,614,6,64,cocoa)
    wall.panel(743,766,6,64,greige)
    wall.frame(484,572,52,186)
    wall.frame(577,705,132,180)
    wall.frame(666,705,132,180)
    wall.ac(399,176)
    wall.outlet(748,20)
    # Media console with low plinth, two flush drawers and thin flat screen on feet.
    box(40,375,3,27,136,6,'c9c4ba')
    box(40,375,18,32,146,29,ivory,.9)
    for y in [338.6,411.4]:box(56.5,y,18,1.5,72,27,white,.55)
    box(40,375,33,34,148,2,white,.5)
    for y in [336,414]:
        for side in [-1,1]:
            stem((43,y,40),(43+9*side,y+side*3,34),1,ink)
    box(42,375,68,3,106,60,'121419',.9)
    box(43.65,375,68,.55,104,57,'15202b:screen')
    box(48,436,38,9,10,8,'706658:stone',.6)
    box(48,436,42.1,7.5,9,.2,ink)
    group('tall')
    box(32,379,126,17,98,2.7,white,.45)
    lathe(33,357,127.5,[(0,0),(5,0),(6.2,3),(7,11),(3,16),(3,22),(2,22),(2,19)],'e1c9a8:stone')
    group('unit')
    tv=Wall('y',23.5,1,53)
    tv.frame(304,484,11,187)
    tv.panel(305,459,183,187,cocoa)
    tv.panel(305,363,127,168,taupe,(0,0,28,28))

def dining():
    x,y=120,695
    for j in [-1,1]:
        v=y+45*j
        for s in [-1,1]:
            stem((x+30*s,v+3*j,1),(x+16*s,v,59),3,ink,4)
        box(x,v,28,47,4,5,ink)
    box(x,y,60,66,130,4,'fff2d6:butcher',.68)
    bouquet(x,y,62)
    for j in [-1,1]:
        for s in [-1,1]:
            cx,cy=x+j*42,y+s*26
            for k in [-1,1]:
                for m in [-1,1]:
                    stem((cx+17*m,cy+16*k,.5),(cx+13*m,cy+14*k,34),1.83,oak)
                stem((cx+11*j,cy+14*k,30),(cx+20*j,cy+14*k,57),1.62,oak)
                box(cx+5*j,cy+15*k,49,27,2.8,3.6,oak,.65)
            box(cx,cy,30,33,33,5,oak,1.25)
            box(cx,cy,35,34,33,6.8,'bcb5b0:linen',3.35)
            box(cx+18*j,cy,54,35,5.6,18,'cdc6c1:linen',2.74,pi/2,.19*j)
    # Linear five-globe pendant. Individual smoked shells enclose warm filament lamps.
    group('tall')
    for u in [-26,26]:
        drum(x,y+u,221,3.6,2,brass)
        drum(x,y+u,187,.48,66,ink)
    stem((x,y-46,155),(x,y+46,155),1.15,brass)
    for i,(dx,dy,dz) in enumerate([(0,-55,0),(8,-27,11),(-9,-2,-12),(6,21,11),(0,55,0)]):
        center=x+dx,y+dy,155+dz
        stem((x,y+min(45,max(-45,dy)),155),center,1.1,brass)
        ball(*center,10.5,'988679:smoke',N=32)
        ball(*center,3.25,lit,N=20)
        lamp(center[0],center[1],center[2]-4,.58,56)
    group('unit')
    wall=Wall('y',23.5,1,53)
    wall.panel(536,606,125,222,greige,(35,35,0,0))
    wall.panel(668,748,6,134,taupe,(0,0,40,40))
    wall.panel(661,668,6,96,cocoa)
    wall.panel(804,855,6,222,greige)
    wall.panel(798,804,100,222,cocoa)
    group('tall')
    wall.block(711,107,10,24,2,'e6d7b8',4,1)
    wall.block(713,107,5,23,5,'f5e7cb',4,1.6)
    for z in [98,116]:wall.block(713,z,6,5,6,'f6e7cb',5,1.45)
    loop([(29,713+2.4*sin(t),97-16*sin(t/2)) for t in np.linspace(0,2*pi,19)],.52,'fff9eb')
    for u,w,h,z,c in [(883,22,22,151,white),(936,34,17,144,'d4c7ae')]:
        wall.block(u,z,w,h,5,c,10,1.1)
        wall.block(u,z,w-3,h-5,10.2,'989993' if u==883 else 'bba98c',.7)
        wall.block(u,z-4,3,1.6,10.7,ink,.5)
    for u in [876,905,919]:wall.block(u,110,11,7,1.5,ivory,2.8,.35)
    group('unit')

def mattress(x,y,w,d,queen=False):
    base='cbc8c6:linen' if queen else white
    box(x,y,3,w-5,d-5,6,'9b9387')
    box(x,y,13,w,d,20,base,2.5)
    if queen:
        box(x,y,18,w+.2,d+.2,.7,'a7a5a4:linen')
    box(x,y,30.8,w-.4,d-.4,16,'eeeae2:linen',3.3)
    box(x,y,37,w,d,5,'fffdf9:linen',2.1)
    # Quilted pillow top, inset buttons and piped perimeter.
    batch=paint('fffefa:quilt')
    start=len(batch[0])
    cols,rows=round(w/18),round(d/18)
    n,m=cols*8,rows*8
    for j in range(m+1):
        for i in range(n+1):
            u,v=i/n,j/m
            X=x+(u-.5)*(w-5);Y=y+(v-.5)*(d-5)
            a,b=u*cols*pi,v*rows*pi
            dent=(sin(a)*sin(b))**8
            z=39.95-.48*dent+.16*sin(a+b)*sin(a-b)+.15*sin(a*.7)*cos(b)
            point(batch,(X,Y,z),(.135*sin(2*a)*sin(b)**2,.135*sin(2*b)*sin(a)**2,1),(u*cols,v*rows))
    grid(batch,start,n,m)
    for i in range(cols):
        for j in range(rows):
            drum(x+((i+.5)/cols-.5)*(w-5),y+((j+.5)/rows-.5)*(d-5),39.58,.58,.51,'ada496',N=8)

def pillow(x,y,z):
    # Crown and pinched corners on both sides, with the print mapped in fabric space.
    batch=paint('968f95:cushion')
    n=36
    for side in [-1,1]:
        start=len(batch[0])
        for j in range(n+1):
            for i in range(n+1):
                u,v=2*i/n-1,2*j/n-1
                puff=((1-u*u)*(1-v*v))**.54
                pleat=(sin(19*u+.5)*abs(v)**4+sin(21*v)*abs(u)**5)*.6
                X=x-u*(15.6+1.9*v*v)
                Y=y+v*3.5+side*(.2+9*puff+pleat*puff)
                Z=z+v*(15+2*u*u)+u*.66
                point(batch,(X,Y,Z),(-u*.54,side*.9,v*.56),((u+1)/2 if side<0 else .005,(1-v)/2))
        grid(batch,start,n,n,side>0)
    box(x-16,y-1,z-11,1.7,1,5,'242320',.4,.2)

def wardrobe(x,y,w,guest):
    # The mirror is a separate surface for both the ray-traced and real-time views.
    for lo,hi,name in [(0,88,'unit'),(88,157,'tall')]:
        group(name)
        z=(lo+hi)/2
        box(x,y,z,w if guest else 41,41 if guest else w,hi-lo,'eeeae1')
        for j in [-1,0,1]:
            width=w*(.204 if j==0 else .398)-.54
            offset=w*j*.301
            if guest:
                box(x+offset,y+21,z,width,1.8,hi-lo,white)
                if j==0:box(x,y+22,z,width,.18,hi-lo,'dededb:mirror')
            else:
                box(x+21,y+offset,z,1.8,width,hi-lo,white)
    group('unit')

def master():
    wall=Wall('x',751.5,-1,103)
    wall.block(553,3.5,381,7,.8,dark,1.45)
    box(297,594,3.5,2,205,7,dark)
    wall.panel(395,526,7,90,'dac4a8',(0,0,25,25))
    wall.panel(435,508,90,96,greige)
    wall.panel(363,395,7,62,cocoa)
    wall.panel(613,657,110,222,'c9bbaa',(22,22,0,0))
    wall.panel(607,613,166,222,cocoa)
    wall.panel(656,738,7,222,greige)
    wall.panel(420,456,148,184,'d7b881',(18,18,18,18),.4)
    wall.panel(438,456,148,166,cocoa,(0,18,0,0),.62)
    wall.panel(438,564,160,166,greige)
    wall.panel(574,612,160,166,greige)
    wall.frame(438,565,38,166)
    wall.frame(574,614,38,166)
    wall.ac(499,190)
    group('tall')
    for u in [398,405]:
        wall.block(u,129,5.6,13,2,white,3,.65)
        wall.block(u,132,4,3.5,3.6,'837f76',.45)
        for dz in [-1,-3,-4.5]:wall.block(u,129+dz,3,.68,3.6,'aba399',.4)
    # Two independently curved swan-neck wall lights.
    for u,z in [(586,94),(601,110)]:
        drum(u,748,z,4.7,4,brass,tilt=pi/2)
        stem((u,745,z-12),(u,745,z+14),.51,brass)
        ball(u,745,z-12,.85,brass)
        loop([(u+3-3*cos(t),738+7*cos(t),z+14+7*sin(t)) for t in np.linspace(0,pi,17)],.54,brass)
        drum(u+6,731,z+13,2,3,brass)
        ball(u+6,731,z+7,6.7,'fffef1:lit',N=24)
        lamp(u+6,730,z+7,1.03,27)
    wall.outlet(587,70)
    group('unit')
    x=503
    box(x,745,41,124,9,77,'c8c6c5:linen',2.5)
    mattress(x,663,122,154,True)
    pillow(x-3,725,55.6)
    box(595,732,21,36,34,40,ivory,.7)
    for z in [12,31]:box(595,714,z,35.5,2,18.1,white,.45)
    box(595,731,42,38,37,2,white,.35)
    bouquet(595,731,43,True)
    wardrobe(317,551,110,False)

def bedroom():
    back=Wall('x',1048,-1,55)
    back.panel(565,662,6,222,greige)
    back.panel(652,704,110,222,taupe,(26,26,0,0),.41)
    back.panel(704,710,157,222,cocoa)
    back.block(678,3.5,226,7,.7,dark,1.5)
    for wall,l,r in [(Wall('y',564,1,79),834,1048),(Wall('x',766.5,1,103),564,748)]:
        wall.panel(l,r,6,68,greige)
        wall.panel(l,r,70,76,cocoa)
        wall.block((l+r)/2,3.5,r-l,7,.9,dark,1.5)
    side=Wall('y',564,1,79)
    side.outlet(984,24,23)
    side.panel(923,1037,170,177,cocoa)
    side.panel(878,914,178,214,taupe,(18,18,18,18))
    wardrobe(684,788,106,True)
    mattress(602,968,73,154)
    mattress(718,1007,152,74)

def kitchen():
    for z,h,name in [(40,80,'unit'),(140,120,'tall')]:
        group(name)
        box(251,1046,z,204,3,h,'ffffff:mocha')
        box(149,952,z,2,188,h,'ffffff:mocha')
        box(353,892,z,2,72,h,'ffffff:mocha')
    group('unit')
    # Push-latch oak base joinery, L-shaped stone counter, white wall units.
    box(250,1024,33,196,39,64,oak)
    box(173,978,33,43,54,64,oak)
    for i in range(5):
        box(207+31*i,1002,35,30.4,3.8,58,oak,.37)
    for i in range(2):box(195,964+i*26,35,2,25.4,58,oak,.3)
    box(251,1022,67,200,46,4,white,.64)
    box(174,975,67,46,48,4,white,.64)
    box(262,1021,69.1,46,30,.5,metal,.21)
    box(262,1021,69.4,43,27,.3,'767777')
    box(262,1021,69.7,38,23,.4,'9d9c98')
    drum(262,1021,70,2.6,.3,ink)
    loop([(262,1039,69),(262,1039,86)]+[(262,1031+8*cos(t),86+8*sin(t)) for t in np.linspace(0,pi,16)],.69,metal)
    box(177,978,69.5,32,39,1.1,ink,.45)
    for y in [969,987]:drum(177,y,70.2,7.3,.28,'575456')
    group('tall')
    for i in range(4):
        box(171+i*39,1030,146,38.6,29,59,white,.45)
        box(171+i*39,1014,146,38.5,3,58.5,white,.44)
    for z in [117,146,175]:box(328,1029,z,42,30,2,oak)
    for x in [308,348]:box(x,1029,146,2,30,60,oak)
    box(328,1043,146,42,2,59,oak)
    box(166,978,145,29,54,59,white,.5)
    box(173,978,115,43,54,4,'474544',1)
    lamp(239,999,113,.55,57)
    # Freezer and refrigerator doors on the end of the return.
    for z,h,name in [(40,79,'unit'),(113,65,'tall')]:
        group(name)
        box(175,917,z,49,56,h,'3d4047:steel',1.3)
        box(201,917,z,5.5,55,h-.5,'44474e:steel',1.24)
        box(204,894,z,1.7,2.2,h*.65,'292b30',.75)
    box(204,935,138,.45,10,2,metal)
    group('unit')
def plant(x,y,z,s=1,pot='c47a50:stone',N=25):
    lathe(x,y,z,[(0,0),(11*s,0),(15*s,24*s),(13*s,24*s),(13*s,21*s)],pot)
    drum(x,y,z+21*s,13*s,1,dark)
    for i in range(N):
        a=i*2.399;length=rng(23,46)*s
        f=i/N
        dz=s*(34+f*64)*rng(.91,1.08)
        reach=(1.1-f*.6)*length
        t=(x+cos(a)*reach*.56,y+sin(a)*reach*.56,z+dz)
        stem((x,y,z+20*s),t,s*.49,'495229',5)
        batch=paint(random.choice(['55672c','7e9341','314d29','38603b','67823d','829748']))
        v=len(batch[0])
        for j in range(8):
            u=j/7
            for side in [-1,0,1]:
                w=length*.23*sin(pi*u)**.7*side
                height=length*(u*f*.75+.205*sin(pi*u)-.22*u**2-abs(side)*.06)
                X=t[0]+length*.7*u*cos(a)-w*sin(a)
                Y=t[1]+length*.7*u*sin(a)+w*cos(a)
                n=u-f*.75-.45
                point(batch,(X,Y,t[2]+height),(cos(a)*n-.28*side*sin(a),sin(a)*n+.28*side*cos(a),.84))
        grid(batch,v,2,7)
def tap(x,y,z,a=0):
    drum(x,y,z+10,1.35,20,metal)
    stem((x,y,z+20),(x+8*sin(a),y+8*cos(a),z+20),1.35,metal)
    drum(x+8*sin(a),y+8*cos(a),z+18,1.24,4,metal)
def laundry():
    # Stacked washer and dryer, laundry basket, louvered screen.
    for z in [34,100]:
        if z>40:group('tall')
        box(418,882,z,55,56,65,white,1.8)
        for r,y,col in [(21,911,ink),(18,913,metal),(15,914,'313c41'),(11,915,'222d35')]:
            drum(418,y,z-3,r,2,col,tilt=pi/2)
        box(430,911,z+24,22,2,6,ink)
        drum(408,911,z+24,4,3,metal,tilt=pi/2)
    for j in range(36):
        group('unit' if j<14 else 'tall')
        box(411,1042,j*6+3,87,5,3.3,'a1927e',tilt=.3)
    group('unit')
    drum(428,1016,17,19,34,'bc9664:linen')
    for i in range(9):drum(428,1016,4+i*4,19.6,1,'dfbd88')
    ball(426,1016,35,18,flax,1,.51)
    lamp(408,1016,116,1.2,68)

def bathroom(main):
    if main:
        xs,ys,xw,yw=317,447,453,448
        tile=(298,410,151)
        box(316,447,36,35,56,53,walnut,1)
        box(316,447,64,39,58,4,ivory,1)
        box(298,444,111,2,55,67,metal)
        tap(304,447,65,pi/2)
        line(295,411,356,411,80,1.5,160,glass)
        line(295,411,356,411,158,2,2,metal)
        stem((382,340,97),(382,340,155),1.3,metal)
        stem((382,340,155),(373,359,155),1.5,metal)
        drum(373,359,153,10,2,metal)
    else:
        xs,ys,xw,yw=532,900,526,958
        tile=(550,951,193)
        box(535,900,35,33,49,56,walnut,1)
        box(535,900,64,35,51,4,ivory)
        box(550,900,116,2,48,65,metal)
        tap(545,893,65,-pi/2)
        line(509,996,551,996,81,2,162,glass)
        line(509,996,551,996,161,2,2,metal)
        stem((491,1043,87),(491,1043,155),1.3,metal)
        stem((491,1043,155),(491,1020,155),1.3,metal)
        drum(491,1020,153,11,2,metal)
    tx,ty,d=tile
    for z,h,name in [(39,78,'unit'),(148,140,'tall')]:
        group(name)
        box(tx,ty,z,1,d,h,'ffffff:bath')
        box(xw+5,477 if main else 1048,z,34 if main else 82,1,h,'ffffff:bath')
    group('unit')
    lathe(xs,ys,65,[(0,0),(9,0),(13,7),(13,10),(11,10),(10,6),(5,2),(0,2)],white)
    drum(xs,ys,68,2,.4,metal)
    ball(xw-6,yw,18,18,white,.81,1.04)
    drum(xw-5,yw,32,19,5,white,.82)
    drum(xw-5,yw,35,16,1,'d4d8d4',.76)
    drum(xw-5,yw,36,18,2,white,.83)
    box(xw+16,yw,29,14,32,53,white,2)
    drum(xw+16,yw,56,2.6,1,metal)
    lamp(xs,ys,137,1,48)
    for j in range(3):
        box(xs,ys+(-19 if main else 19),71+j*5,20,10,5,flax,2)
    if not main:
        plant(480,1028,0,.44,ivory,13)
    else:plant(322,372,0,.37,ivory,13)

def construct():
    arch()
    lounge()
    dining()
    kitchen()
    laundry()
    master()
    bedroom()
    bathroom(True)
    bathroom(False)
