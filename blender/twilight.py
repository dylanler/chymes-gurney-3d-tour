"""Make twilight and moonlit window plates from the tour's KL photograph."""
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1] / 'public'
photo = np.array(Image.open(root / 'kl.jpg'), dtype='f') / 255
h, w = photo.shape[:2]
Y, X = np.indices((h, w), dtype='f')
# Roofline in the photo, for separating cloud and facade exposure.
horizon = [(0,232),(23,234),(33,286),(55,271),(96,268),(97,249),(131,254),(133,307),(150,260),(174,257),(176,283),(248,289),(250,225),(294,228),(296,312),(309,252),(340,247),(340,229),(376,196),(400,218),(405,300),(406,174),(415,120),(424,99),(434,121),(444,207),(445,320),(477,338),(479,183),(487,132),(495,111),(505,144),(515,258),(523,215),(548,218),(551,308),(575,309),(577,288),(600,288),(603,305),(629,280),(676,288),(677,315),(729,295),(781,312),(786,273),(801,272),(808,301),(852,315),(853,267),(878,264),(881,306),(893,306),(894,270),(939,274),(940,325),(952,325),(957,279),(976,274),(977,224),(969,213),(988,208),(981,229),(980,272),(998,280),(1001,294),(1016,294),(1017,238),(1054,244),(1056,313),(1100,291),(1115,345),(1165,302),(1205,345),(1228,282),(1275,283),(1279,332),(1290,302),(1314,300),(1315,280),(1391,288),(1393,323),(1436,334),(1440,296),(1461,292),(1465,344),(1512,335),(1512,312),(1543,327),(1544,305),(1628,295),(1637,266),(1674,264),(1687,297),(1764,296),(1784,269),(1800,265)]
mask = np.zeros((h,w), 'f')
cv2.fillPoly(mask, [np.array([(0,0)]+[(x,y+220) for x,y in horizon]+[(w,0)])], 1)
for x,y in [(424,294),(495,307),(978,380)]:
    cv2.line(mask,(x,y),(x,y+42),0,2)
cv2.line(mask,(445,481),(477,483),0,7)
def blur(img,s):
    return cv2.GaussianBlur(img,(0,0),s)
sky = blur(mask,1.3)[:,:,None]
lum = photo @ np.array([.3,.59,.11],dtype='f')
def channel(x):
    return x[:,:,None]
rng = np.random.default_rng(121)
windows = np.zeros_like(photo)
# Lights follow the facade lines, with finer points on the distant buildings.
for i in range(19000):
    y = int(rng.integers(79,310))*6
    x = int(rng.integers(0,599))*3
    if y>=h or mask[y,x] or lum[y,x]>.55: continue
    color = rng.choice([[1,.65,.23],[1,.52,.22],[1,.82,.49],[.5,.86,1],[1,.94,.82]])
    windows[y:y+2,x:x+2] = color*rng.uniform(.22,1.45)
for x,y in [(424,319),(495,330)]:
    for i in range(0,245,6):
        r = int(min(i*.21+3,19))
        cv2.line(windows,(x-r,y+i),(x+r,y+i),(.5,.75,.84),1)
    cv2.line(windows,(x,y-24),(x,y+3),(.87,.95,1.),1)
    cv2.circle(windows,(x,y-24),1,(2,.25,.1),-1)
cv2.line(windows,(978,405),(978,499),(.97,.63,.45),2)
for i in range(1300):
    x,y = rng.integers(0,w),rng.integers(615,h)
    col = rng.choice([[1,.5,.19],[1,.72,.4],[.53,.79,1]])*rng.uniform(.2,1.5)
    cv2.circle(windows,(x,y),int(rng.uniform(.8,2.5)),tuple(col),-1)
glow = blur(windows,.55)+blur(windows,2.2)*.68+blur(windows,9)*.64
for night in (False,True):
    haze = channel(np.clip((Y-110)/410,0,1)**1.65)
    base = np.array([.04,.09,.19] if night else [.062,.146,.268])
    warmth = [.205,.157,.205] if night else [.98,.48,.226]
    clouds = base + haze*warmth + channel((lum-.55)*.75)*(.5 if night else 1) + (photo-channel(lum))*.4
    clouds = np.maximum(clouds,base*.75)
    buildings = photo*[.36,.41,.51] + [.016,.059,.104]
    towers = channel((X>402)&(X<517)&(Y<580))
    buildings += towers * photo * [.47,.52,.51]
    if night: buildings *= [.38,.48,.65]
    view = clouds*sky + buildings*(1-sky) + glow*(.96 if night else .74)
    Image.fromarray(np.uint8(np.clip(view*255,0,255))).save(root/('midnight.webp' if night else 'dusk.webp'),quality=92)
