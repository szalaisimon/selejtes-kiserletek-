"""blender -b -t 6 -P art/labor/probak.py -- beka (játékonként külön folyamat)"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from szoba import *
from szinek import falszin, szinben, SZIN
import lib

# Szélesség, kameraközép, dőlés, fal. Lásd a színpadok shot értékeit.
rooms = {
    'beka': (21, 2.3, 19, 'zsalya'),
    'kerek': (29, 0.8, 41, 'vanilia'),
    'karate': (21, 1.8, 18, 'feher'),
    'csirke': (32, 1.7, 32, 'barack'),
    'mosoda': (23, 1, 33, 'menta'),
    'vagas': (21, 3, 11, 'levendula'),
    'puki': (22, 2.9, 14, 'levendula'),
}
name = sys.argv[-1]
w, y, pitch, color = rooms[name]
reset()
os.makedirs('/tmp/selejtes/labor', exist_ok=True)
for font in ('inter','semi'):
    lib.FONTS[font] = bpy.data.fonts.load(os.path.join(ITT,'tabla.ttf'))
P, Q = palette(), palyaszin()
falszin(Q, color)
edge = 14 if pitch > 25 else 10
side = -1 if name in ('karate','vagas','kerek') else 1
if name=='puki':
    # A terített asztal mögött szék áll, ezért a fal a padlóig ér.
    edge = 13
    with grp('mélyfal',loc=(0,0,-6)): fal(P,Q,y=edge,ztop=19)
    with grp('mélyfal2',loc=(0,0,7.6)): fal(P,Q,y=edge+.02)
else:
    fal(P,Q,y=edge)
    with grp("asztal",loc=(0,0,-.81)): pult(P,Q,front=-28,back=edge-.2)
def vacsora():
    """Óriási asztal kockás terítővel, mögötte a két sztár széke. Minden más él a játékban."""
    ter=mat('teritő','#fbfaf4',.8); koc=mat('kocka','#cfe6ee',.8); koc2=mat('kocka2','#b3d7e4',.8); csip=mat('csipke','#ffffff',.7)
    X,D,Y=17.8,10.6,-1.1; el=Y-D/2
    slab('abrosz',X,D,.7,1.5,.3,ter,loc=(0,Y,-.7))
    # Kockás szegély körben: a közepe tiszta marad, ott játszanak.
    a,b=[],[]; s=.62
    nx,ny=int((X-1.6)//s)//2*2-1,int((D-1.2)//s)//2*2-1
    for i in range(nx):
        for j in range(ny):
            k=min(i,j,nx-1-i,ny-1-j)
            if k>2 or (i%2==0 and j%2==0): continue
            (b if i%2 and j%2 else a).append(((i-(nx-1)/2)*s,Y+(j-(ny-1)/2)*s,.003,s,s,.004))
    boxes('kockak',a,koc); boxes('kockak2',b,koc2)
    # Elöl lelógó csipke.
    slab('lelog',X-.6,.3,2.4,.12,.08,ter,loc=(0,el+.14,-2.9))
    boxes('csik',[(0,el-.03,-1.35,X-.7,.05,.36)],koc2)
    n=17
    for i in range(n):
        x=(i-(n-1)/2)*(X-.9)/n
        cyl('fodor',.57,.28,csip,loc=(x,el+.27,-2.75),rot=(90,0,0),n=40); cyl('lyuk',.2,.04,koc2,loc=(x,el-.03,-2.95),rot=(90,0,0),n=24)
    for x,sz,h,szin,szin2 in ((-6.3,5.5,8.3,'menta1','menta'),(6.5,4.1,6.9,'barack1','barack')):
        m=mat('szék_'+szin,SZIN[szin],.45,coat=.3); m2=mat('szék2_'+szin,SZIN[szin2],.5)
        with grp('szék',loc=(x,7.1,0)):
            slab('támla',sz,h,.75,1.35,.3,m,loc=(0,0,h/2-1.6),rot=(90,0,0)); slab('párna',sz-1.1,h-1.5,.35,1.0,.17,m2,loc=(0,-.62,h/2-1.6),rot=(90,0,0))
            for q in (-1,0,1):
                for z in (.62,.36): ball('gomb',.13,P['W'],loc=(q*sz*.24,-1.0,h*z),scale=(1,.5,1),seg=20)
            for q in (-1,1): ball('csúcs',.42,P['ST'],loc=(q*(sz/2-.75),-.3,h-1.25)); cyl('oszlop',.24,6,P['ST'],loc=(q*(sz/2-.75),-.35,-6.6),n=32)
    polc(P,0,edge-.3,6.6,8.6)
    with szinben(LQ='le_vanilia'):
        fozopohar(P,1.25,3.1,.5,loc=(-2.9,edge-2.6,7.1)); erlenmeyer(P,s=.62,loc=(.1,edge-2.6,7.1)); fozopohar(P,1.05,2.4,.62,loc=(2.9,edge-2.6,7.1),rod=False)
if name=='puki': vacsora()
else:
    polc(P,side*w*.39,edge-.3,5.3,10)
    with szinben(LQ='le_'+('menta' if color=='feher' else color)):
        kemcsotarto(P,n=4,loc=(-side*w*.39,edge-2.6,.02),rot=(0,0,side*12))
        erlenmeyer(P,s=.85,loc=(side*w*.4,edge-2.5,5.8))
        fozopohar(P,1.42,3.8,.52,loc=(side*(w*.4-3.5),edge-2.6,5.8))
        spricni(P,loc=(side*w*.46,edge-3,.04),rot=(0,0,side*22))
        fozopohar(P,1.6,4.6,.63,loc=(side*(w*.46-3.4),edge-3,.02))
        if pitch>25:
            ceruza(P,loc=(-w*.47,1,.28),rot=(0,0,92))
            gemkapocs(P,loc=(w*.45,-5,.18),rot=(0,0,-18))
            gemkapocs(P,loc=(w*.46,-2,.18),rot=(0,0,25))
    if name == 'mosoda':
        tube('csap',path3([(-7,7,.1),(-7,7,5),(-7,4,5),(-7,4,4)],1),.43,P['ST'],smooth=False)
        cyl('talp',.94,.55,P['W'],loc=(-7,7,0))
    if name in ('vagas','karate'):
        for x in (-5.8,5.8):
            for z in (4.6,5.1,5.6,6.1):
                slab('rács',3,.25,.26,.1,.07,P['ST2'],loc=(x,edge-.6,z))
    # A szörnyek talpa a munkalap síkján van.
    with grp('tálca',loc=(0,0,-.8)):
        depth = {'beka':12,'karate':10,'vagas':10,'kerek':19,'csirke':19,'mosoda':16}[name]
        slab('perem',w*.9,depth,.63,1.3,.19,P['B2'])
        slab('zománc',w*.9-.32,depth-.32,.8,1.2,.22,P['W'])
        slab('betét',w*.9-1,depth-1,.81,1,.1,P['B1'])
        for s in (-1,1):
            for t in (-1,1):
                cyl('csavar',.15,.06,P['ST2'],loc=(s*(w*.45-.75),t*(depth/2-.75),.79))
jatekkamera(0,y,0,w,w*.5,pitch,21,tavol=1)
laborfeny()
jatekba(name,mit=('lap',),szeles=1920,spp=12)
