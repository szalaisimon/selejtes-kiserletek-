"""Klóncsirke: tanyaudvar hosszú, nyírt réttel. python art/labor/helyszin_csirke.py [proba]
A kamera párja a src/minigames/csirke/view.ts `shot` értéke. A mérőszalag x=-9,5-nél nulla, 10 méter 2,1 egység."""
from kulter import *
import lib
def jelenet():
    reset(); lib.S=bpy.context.scene; P=kpal(); eg('#b7dcf0','#f6fbff')
    talaj(P['fu'],hatul=70)
    # Nyírt sávok tízméterenként: a rét maga a mérőszalag.
    boxes('savok',[(-9.5+2.1*(2*i+.5),-1,.012,2.1,22,.02) for i in range(6)],P['fu1'])
    dombsor(P['fu1'],db=5,szel=110,y=58,h=6.5,mag=4); dombsor(P['fu2'],db=4,szel=120,y=68,h=10,mag=9)
    # Hátsó kerítés, mögötte a tanya.
    kerites(P,66,1.7,loc=(0,11.6,0))
    kor=mat('pajta',SZIN['korall'],.45,coat=.2); teto=mat('pajtateto',SZIN['barack2'],.45,coat=.2)
    with grp('pajta',loc=(-10.5,22,0),rot=(0,0,8)):
        sil('fal',[([(-5.2,0),(5.2,0),(5.2,5.2,.3),(3.3,7.9,.4),(0,9.4,.5),(-3.3,7.9,.4),(-5.2,5.2,.3)],False)],9,.12,kor,loc=(0,4.5,0),rot=(90,0,0))
        for s in (-1,1):
            for (x0,z0),(x1,z1) in (((5.6,4.9),(3.4,8.15)),((3.5,8.0),(0,9.75))):
                d=math.hypot(x1-x0,z1-z0); slab('teto',d+.3,10,.36,.16,.12,teto,loc=(s*(x0+x1)/2,4.5,(z0+z1)/2),rot=(0,s*math.degrees(math.atan2(z1-z0,x0-x1)),0))
        slab('kapu',4.2,4.4,.3,.2,.1,P['feher'],loc=(0,-.05,2.2),rot=(90,0,0))
        for a in (43,-43): slab('x',5.2,.34,.16,.1,.05,kor,loc=(0,-.36,2.2),rot=(90,a,0))
        slab('szeno',1.7,1.5,.3,.3,.1,P['feher'],loc=(0,-.05,6.6),rot=(90,0,0)); selejt(P,.95,loc=(0,-.1,5.15),rot=(90,0,0))
    # Víztorony lombikból: elszabadult laboreszköz.
    with grp('viztorony',loc=(3.2,25,0)):
        for x in (-1.5,1.5):
            for y in (-1.5,1.5): tube('lab',[(x*1.35,y*1.35,0),(x*.8,y*.8,5.6)],.17,P['deszka2'],smooth=False)
        cyl('talp',2.2,.35,P['deszka'],loc=(0,0,5.5)); erlenmeyer(P,s=1.25,loc=(0,0,5.85))
    for x,y,s,m in ((-24,24,1.5,'lomb'),(12.5,27,1.35,'lomb1'),(17,22,1.15,'lomb'),(-19,19,1.0,'lomb1'),(25,28,1.6,'lomb')): fa(P,s,mag=int(x),m=P[m],loc=(x,y,0))
    for x,y,s in ((-3.5,13.2,.9),(6,13.4,1.1),(20,13.3,1.2),(-15.6,13.1,1)): bokor(P,s,mag=int(x),loc=(x,y,0))
    # Szalmabála a sarokban, tehén a kerítés mögött (a feje a játékban él).
    for x,y,z in ((14.8,16.4,1.2),(18,16.6,1.2),(16.4,16.5,3.3)): cyl('bala',1.25,2,mat('szalma',SZIN['vanilia'],.7),b=.2,loc=(x,y+1,z),rot=(90,0,0)); [torus('csik',r,.05,mat('szalma2',SZIN['vanilia2'],.7),n=48,k2=8,loc=(x,y-1.0,z),rot=(90,0,0)) for r in (.45,.85)]
    foltos=mat('tehenfolt','#8d9aa6',.5); 
    with grp('tehen',loc=(9.6,14.2,0)):
        ball('has',1,P['feher'],loc=(.9,0,2.2),scale=(2.1,1.1,1.25)); [cyl('lab',.3,1.4,P['feher'],loc=(x,y,0)) for x in (-.4,2.2) for y in (-.5,.5)]
        for x,z,r in ((.3,2.7,.62),(1.7,2.45,.75),(1.0,1.6,.45)): ball('folt',r,foltos,loc=(x,-.78,z),scale=(1,.42,.85))
    for x,y,s in ((-15.2,9.2,1),(14.6,9.6,1.1),(4.4,10.4,.8),(-3,-11.5,1.2),(13.4,-9.8,1),(-14.6,-9.6,1.1)): fucsomo(P,s,loc=(x,y,0))
    for x,y,c in ((-14.4,9.4,'korall2'),(13.8,9.9,'vanilia2'),(6.2,10.6,'levendula2'),(14.2,-10.4,'korall2'),(-15.2,-10.6,'vanilia2')): virag(P,.95,c,loc=(x,y,0))
    felho(P,1.7,loc=(-6,60,24)); felho(P,1.2,mag=3,loc=(16,62,27)); felho(P,1.0,mag=5,loc=(-26,60,25))
    jatekkamera(0,4.5,0,33,16.5,20,21,tavol=1); nappal(1.2,(0,2,2)); area((-14,6,40),(2,34,0),26,18000,'#fff8ea')
if __name__=='__main__':
    jelenet(); jatekba('csirke',mit=('lap',),szeles=1920,spp=16)
