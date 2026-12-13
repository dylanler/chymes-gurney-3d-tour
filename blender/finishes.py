"""Seamless finish samples and a plan-registered tile / parquet texture."""
import cv2
import numpy as np
from PIL import Image,ImageDraw
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / 'public'
rng = np.random.default_rng(41)
def noise(size,h,w):
    return cv2.resize(rng.normal(0,1,(h,w)),(size,size),interpolation=cv2.INTER_CUBIC)
def save(name,arr):
    Image.fromarray(np.uint8(arr.clip(0,255))).save(OUT/(name+'.jpg'),quality=93)
def color(c):
    return np.array(list(bytes.fromhex(c)))
def timber(size):
    y,x = np.indices((size,size))
    f = (noise(size,7,1024)*6+noise(size,10,220)*7+noise(size,6,32)*5+
         noise(size,120,550)*4+noise(size,70,128)*2)
    f = cv2.remap(f,(x+noise(size,5,8)*2).astype('float32'),y.astype('float32'),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
    return f+noise(size,size,size)*3
save('grain',timber(1024)+220)
y,x=np.indices((1024,1024))
save('linen',211+rng.normal(size=(1024,1024))*15+12*np.sin(1.571*x)+11*np.sin(1.571*y))
save('stone',227+noise(1024,300,300)*4+noise(1024,40,40)*3+noise(1024,12,12)*3+noise(1024,1024,1024)*4)
S=2048
y,x=np.indices((S,S))
def tile(step,c,grout):
    q=rng.normal(0,3,(S//step+1,S//step+1))
    data=q[y//step,x//step]+noise(S,S,S)*3
    data[(x%step<1)|(y%step<1)]=grout
    return data[:,:,None]+color(c)
a=tile(96,'e8e0d2',-43)
a+=noise(S,120,120)[:,:,None]*1.5+noise(S,19,19)[:,:,None]*2
b=tile(25,'91b6b1',22)
save('bath',b[:1000,:1000])
c=tile(50,'beafa0',-39)
wood=timber(S).T.copy()
for j in range(0,S,23):
    k=-rng.integers(5,183)
    while k<S:
        wood[j:j+23,max(0,k):k+189]+=rng.normal(0,7)
        if k>0: wood[j:j+23,k]-=46
        k+=189
    wood[j,:]-=32
w=wood[:,:,None]+color('d9b085')
for (x1,y1,x2,y2),mat in [((288,484,800,762),w),((557,759,955,1100),w),((290,240,484,485),b),((462,845,557,1060),b),((362,846,462,1058),c)]:
    roi=np.s_[int(y1*1.8):int(y2*1.8),int(x1*1.8):int(x2*1.8)]
    a[roi]=mat[roi]
save('floor',a)

# Chevron weave and a mottled, short-pile velvet. The rug mesh carries one UV island.
x,y=np.meshgrid(np.arange(1024),np.arange(1024))
v = (y/1024*12+np.abs((x/1024*3)%1-.5)*3.3)%1
rug = np.where(v<.5,193,245) + rng.normal(0,8,x.shape) + 4*np.sin(x*2.1)
save('chevron',rug[:,:,None]+np.array([1.,0.,1.]))
save('velvet',211+noise(1024,32,32)*6+noise(1024,170,170)*5+noise(1024,1024,1024)*8)
boards=timber(1024)
for i in range(0,1024,62):
    start=-rng.integers(0,260)
    while start<1024:
        end=start+rng.integers(170,400)
        boards[max(0,start):end,i:i+62]+=rng.uniform(-19,19)
        if start>0:boards[start,i:i+62]-=17
        start=end
    boards[:,i]-=10
save('butcher',boards[:,:,None]*.86+color('e9c998'))
save('quilt',238+3*noise(1024,68,68)+2*noise(1024,128,410)+3*np.cos((x+y)*np.pi/64))
from PIL import ImageFont
print_panel=Image.new('RGB',(512,512),(232,231,228))
draw=ImageDraw.Draw(print_panel)
for s,size,dy in [('The',25,162),('Makeover',68,181),('Guys',68,239)]:
    font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',size)
    draw.text((74,dy),s,font=font,fill=(31,29,33))
save('cushion',np.array(print_panel).astype(float)+rng.normal(0,6,(512,512,1)))
# Regrade the original city plate for the cool daylight in the listing.
view=np.array(Image.open(OUT/'kl.jpg').convert('RGB'),dtype=float)
lum=view@np.array([.29,.58,.13])
haze=np.clip((.56-np.arange(len(view))/len(view))*1.7,.12,.84)[:,None,None]
view=(view*.33+lum[:,:,None]*.67)*np.array([.86,.97,1.05])+[26,33,40]
save('daylight',view*(1-haze)+haze*np.array([214,231,248]))
# Narrow pale grout between rectangular chocolate tiles.
grout=(x%256<2)|(y%205<2)
save('mocha',color('58483f')+np.where(grout,52,noise(1024,1024,1024)*1.7)[:,:,None])
