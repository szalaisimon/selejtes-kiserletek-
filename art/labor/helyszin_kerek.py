"""Hörcsögkerék: napos római aréna, homokpálya márványszegéllyel. python art/labor/helyszin_kerek.py
A kamera párja a src/minigames/kerek/view.ts `shot` értéke. A rajt x=-10, a cél x=8,2, a pálya fele 9,3 mély. A sávok és a célvonal a játékban élnek."""
from kulter import *
import lib
KOZEP=(0,-9); R0=24.5
def ivsav(nev,r0,r1,z0,z1,m,a0=8,a1=172,b=.12,db=72):
    """Körív alakú tömb: a lelátó egy foka."""
    f=lambda r,a:(KOZEP[0]+r*math.cos(a),KOZEP[1]+r*math.sin(a)); A=[math.radians(a0+(a1-a0)*i/db) for i in range(db+1)]
    sil(nev,[([f(r1,a) for a in A]+[f(r0,a) for a in reversed(A)],False)],z1-z0,b,m,loc=(0,0,(z0+z1)/2))
def ivre(a,r,z=0): a=math.radians(a); return (KOZEP[0]+r*math.cos(a),KOZEP[1]+r*math.sin(a),z)
def jelenet():
    reset(); lib.S=bpy.context.scene; P=kpal(); eg('#b9dcef','#f7fbff')
    marvany=mat('marvany','#efe8e2',.36,coat=.35); marvany2=mat('marvany2','#dcd4d0',.4,coat=.3); arny=mat('fulke','#bfa092',.7); homokk=mat('homokko','#e2cdbb',.6)
    talaj(mat('arenahomok','#e2cdb8',.75),hatul=70)
    # Pálya: világos homok, márványszegéllyel. A sávokat a játék rajzolja, mert a létszámtól függenek.
    slab('palya',25.2,18.6,.3,.5,.05,mat('palya','#e3ccb2',.75),loc=(-.6,0,-.29)); kerm=mat('szegely','#c79a89',.45,coat=.2)
    for s in (-1,1):
        slab('szegely',26.6,.62,.42,.16,.1,kerm,loc=(-.6,s*9.35,0)); slab('szegely',.62,18.4,.42,.16,.1,kerm,loc=(-.6+s*13,0,0))
    # Lelátó: körbefutó fal, fölötte öt fok, a tetején oszlopsor.
    ivsav('fal',R0,R0+1.3,0,2.7,homokk); ivsav('parkany',R0-.18,R0+1.4,2.7,3.05,marvany,b=.1)
    FOK=[(R0+1.2+i*1.75,2.2+i*1.1) for i in range(5)]
    for i,(r,z) in enumerate(FOK): ivsav('fok',r,R0+14,z-1.1,z,marvany if i%2 else marvany2)
    for a in range(16,166,10):
        x,y,z=ivre(a,R0-.02)
        with grp('fulke',loc=(x,y,0),rot=(0,0,a+90)):
            pts=[(-.75,0),(-.75,1.2)]+[(.75*-math.cos(math.pi*i/14),1.2+.75*math.sin(math.pi*i/14)) for i in range(1,14)]+[(.75,1.2),(.75,0)]
            sil('iv',[(pts,False)],.1,.03,arny,rot=(90,0,0),loc=(0,.0,.12))
    R1=R0+10.6; zt=FOK[-1][1]
    for a in range(10,172,5):
        x,y,_=ivre(a,R1)
        with grp('oszlop',loc=(x,y,zt)):
            slab('lab',1.0,1.0,.3,.1,.06,marvany); lathe('torzs',[(0,.3),(.4,.3,.05),(.34,3.6,.05),(0,3.6)],marvany,n=32); slab('fo',1.0,1.0,.32,.1,.08,marvany,loc=(0,0,3.6))
    ivsav('gerenda',R1-.7,R1+.7,zt+3.9,zt+4.7,marvany2); ivsav('gerenda2',R1-.9,R1+.9,zt+4.7,zt+5.0,marvany)
    # Közönség: halvány, egyszerű bábuk. Aki mozog, az a játékban él, a két szélen.
    r=random.Random(4); sz=[mat('nezo%d'%i,c,.55) for i,c in enumerate(('#e9b8a8','#b9d3e0','#cdc0e2','#f0d79f','#b9d8c2','#e6d8cc'))]; bor=mat('nezofej','#ecc9b0',.55)
    PAH=(80,96)
    for i,(rr_,z) in enumerate(FOK[:4]):
        for k in range(int(150/ (2.35-.1*i))):
            a=15+k*(2.35-.1*i)+r.uniform(-.35,.35)
            if r.random()<.2 or (PAH[0]-7<a<PAH[1]+7): continue
            x,y,_=ivre(a,rr_+.75)
            with grp('nezo',loc=(x,y,z),rot=(0,0,a+90),scale=r.uniform(.86,1.05)):
                lathe('test',[(0,0),(.44,0,.1),(.36,.75,.25),(0,.95,.1)],r.choice(sz),n=20); ball('fej',.31,bor,seg=16,loc=(0,0,1.16))
    # Császári páholy: bíbor helyett halvány korall baldachin, a trón helyén elszabadult lombik.
    x,y,_=ivre(88,R0+2.6)
    with grp('paholy',loc=(x,y,0),rot=(0,0,-2)):
        slab('talp',8.6,5.4,4.3,.3,.14,marvany); slab('perem',9.0,5.8,.3,.3,.1,marvany2,loc=(0,0,4.3))
        for s in (-1,1):
            for q in (-2.2,2.2): cyl('rud',.2,4.4,P['feher'],loc=(s*3.7,q,4.6),n=24)
        k=mat('baldachin',SZIN['korall'],.55); slab('teto',9.0,5.6,.4,.4,.16,k,loc=(0,0,9.0))
        for i in range(9): slab('fodor',.94,.16,.95,.07,.05,k if i%2 else P['feher'],loc=(-4+i,-2.85,8.2))
        erlenmeyer(P,s=.62,loc=(0,-.6,4.6)); selejt(P,1.5,loc=(0,-2.76,2.1),rot=(90,0,0))
    for a in (40,62,114,136):
        x,y,_=ivre(a,R0-.12); 
        with grp('drapp',loc=(x,y,0),rot=(0,0,a+90)):
            m=mat('drapp%d'%(a%4),SZIN['korall2' if a%4 else 'levendula2'],.6); sil('szovet',[([(-.95,2.85),(.95,2.85),(.95,.75,.1),(0,.2,.1),(-.95,.75,.1)],False)],.1,.04,m,rot=(90,0,0),loc=(0,.0,0)); 
    for a,c in ((28,'korall2'),(36,'vanilia2'),(46,'levendula2'),(56,'korall2'),(66,'menta2'),(75,'vanilia2'),(101,'korall2'),(109,'vanilia2'),(118,'levendula2'),(127,'korall2'),(136,'menta2'),(145,'vanilia2'),(153,'levendula2')): x,y,_=ivre(a,R0+.6); zaszlo(P,c,3.6,loc=(x,y,3.0))
    # A pálya melletti kellékek.
    def urna(x,y,s):
        with grp('urna',loc=(x,y,0),scale=s):
            slab('talapzat',1.5,1.5,1.3,.15,.1,marvany); lathe('vaza',[(0,1.3),(.4,1.3,.05),(.25,1.6,.1),(.75,2.5,.4),(.4,3.2,.2),(.55,3.4,.05),(0,3.4)],P['homok2'],n=48); bokor(P,.55,loc=(0,0,3.3))
    urna(-15.6,10.4,1); urna(15.4,10.4,1); urna(14.6,-10.6,.95)
    with grp('torottoszlop',loc=(-16.4,3.2,0)):
        slab('lab',1.7,1.7,.4,.15,.1,marvany); lathe('torzs',[(0,.4),(.62,.4,.05),(.58,2.1,.2),(0,2.3)],marvany,n=40); cyl('darab',.56,2.3,marvany2,loc=(-.6,-2.6,.56),rot=(0,90,-52),n=40)
    szikla(P,.8,mag=3,m=P['homok1'],loc=(-14.8,8.6,0)); szikla(P,.6,mag=6,m=P['homok1'],loc=(13.9,-10.9,0))
    jatekkamera(-.5,2.1,0,29,14.5,35,21,tavol=1,fordul=11); nappal(.98,(0,2,2)); area((-10,2,40),(0,22,3),24,6000,'#fff6e8')
if __name__=='__main__':
    jelenet(); jatekba('kerek',mit=('lap',),szeles=1920,spp=16)
