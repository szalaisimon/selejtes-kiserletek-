"""Kriokarate: havas hegyi dojo, az udvarról nézve. python art/labor/helyszin_karate.py
A kamera párja a src/minigames/karate/view.ts `shot` értéke. A bakok, a tömbök, a térdelőpárnák, a gong és a hóesés a játékban élnek."""
from kulter import *
import lib
PAD=4.0   # A veranda padlója: itt térdelnek a szörnyek (z=-5,4 a játékban).
def hoparna(P,w,d,h=.3,**k): slab('hoparna',w,d,h,min(w,d)*.3,h*.48,P['ho'],**k)
def lampas(P,s=1,**k):
    """Kőlámpás hósapkával."""
    with grp('kolampas',scale=s,**k):
        cyl('talp',.75,.35,P['ko'],b=.12); cyl('oszlop',.32,1.5,P['ko1'],loc=(0,0,.3)); cyl('tanyer',.72,.26,P['ko'],b=.1,loc=(0,0,1.75))
        slab('haz',.95,.95,.85,.16,.06,P['ko1'],loc=(0,0,2)); slab('ablak',.5,.06,.46,.05,.02,mat('lampafeny','#ffeac2',.5,emit=.5),loc=(0,-.48,2.18))
        lathe('teto',[(0,2.8),(1.05,2.8,.1),(.25,3.35,.2),(0,3.4)],P['ko'],n=48); lathe('ho',[(0,2.98),(.98,2.94,.1),(.3,3.5,.2),(0,3.52)],P['ho'],n=48)
def bonsai(P,s=1,**k):
    """Bonsai, ami egy elszabadult lombikból nő ki."""
    with grp('bonsai',scale=s,**k):
        erlenmeyer(P,s=.52)
        tube('torzs',[(0,0,1.9),(.12,0,2.5),(-.35,0,3.05),(-.1,0,3.7)],.17,P['torzs2'],radii=[1.2,1.05,.9,.6]); tube('ag',[(-.3,0,3.0),(.35,-.05,3.25),(.85,0,3.2)],.1,P['torzs2'])
        for x,z,r in ((-.25,4.0,.82),(.95,3.45,.62),(-1.0,3.3,.55)): ball('lomb',r,P['fenyo'],loc=(x,0,z),scale=(1.15,.8,.62)); ball('ho',r*.86,P['ho'],loc=(x,0,z+r*.2),scale=(1.05,.74,.52))
def dojo(P):
    fa1=mat('dojofa','#e3c7ae',.55,coat=.1); fa2=mat('dojofa2','#cfae97',.55,coat=.1); papir=mat('papir','#fdfaf3',.7,emit=.06); kek=mat('teto','#a9bfd8',.5,coat=.2)
    # Kőalap: nyugodt, világos fal, ez előtt lengenek a kezek.
    slab('alap',25,14,PAD-.35,.5,.2,P['ko1'],loc=(0,11.4,0))
    r=random.Random(8)
    for z,n in ((.55,9),(1.65,8),(2.75,9)):
        for i in range(n): slab('ko',24/n-.16,.24,.96,.2,.09,P['ko1'] if (i+int(z))%3 else mat('ko_v','#dde5ec',.5,coat=.2),loc=(-12+(i+.5)*24/n,4.36,z-.48))
    slab('veranda',25.4,14.6,.36,.14,.08,fa1,loc=(0,11.4,PAD-.36))
    for i in range(20): slab('hezag',.05,4.6,.02,.01,.005,fa2,loc=((i-9.5)*1.27,6.5,PAD-.005))
    hoparna(P,25.6,.55,.24,loc=(0,4.2,PAD-.14))
    # Tolóajtók papírral.
    H=5.0; Y=9.1
    slab('fal',15.8,.4,H,.05,.03,papir,loc=(0,Y+.25,PAD))
    for i in range(6):
        x=(i-2.5)*2.56
        for q_ in (-1.2,1.2): slab('keret',.17,.2,H,.05,.03,fa2,loc=(x+q_,Y,PAD))
        for z in (.12,1.5,2.7,3.9,H-.1): slab('lec',2.4,.12,.09,.03,.02,fa2,loc=(x,Y+.02,PAD+z-.05))
        slab('lec',.08,.1,H,.03,.02,fa2,loc=(x,Y+.03,PAD))
    for x in (-8.2,8.2): cyl('oszlop',.34,H+2.2,fa2,b=.06,n=40,loc=(x,6.2,PAD)); hoparna(P,1.0,1.0,.2,loc=(x,6.2,PAD-.02))
    slab('gerenda',18.6,.5,.55,.14,.08,fa2,loc=(0,6.2,PAD+H-.05))
    # Az eresz alja és a hó a tetőn.
    slab('eresz',22,6.6,.4,.3,.12,kek,loc=(0,8.4,PAD+H+.9),rot=(9,0,0)); slab('tetoho',22.4,6.4,.85,.8,.4,P['ho'],loc=(0,8.5,PAD+H+1.25),rot=(9,0,0))
    # Két falitekercs, az egyiken a pecsét.
    for x in (-7.05,7.05):
        with grp('tekercs',loc=(x,Y-.32,PAD+.9)):
            slab('vaszon',1.05,.06,3.3,.03,.02,P['feher']); [cyl('rud',.1,1.35,fa2,b=.04,n=20,loc=(-.67,0,z),rot=(0,90,0)) for z in (0,3.3)]
    selejt(P,.36,loc=(7.05,Y-.38,PAD+1.7),rot=(90,0,0)); torus('kor',.3,.07,P['ko2'],loc=(7.05,Y-.38,PAD+3.0),rot=(90,0,0)); torus('kor',.3,.07,P['ko2'],loc=(-7.05,Y-.38,PAD+2.6),rot=(90,0,0))
def jelenet():
    reset(); lib.S=bpy.context.scene; P=kpal(); eg('#b9d6ec','#f4f8fd',.42)
    talaj(P['ho'],hatul=110)
    # Hegyek: telt, kék kúpok hósapkával.
    h1,h2=mat('hegy','#b4c9de',.65),mat('hegy2','#c8d8e8',.7)
    for x,y,s,m in ((-27,62,1.25,h1),(-40,74,1.5,h2),(-15,80,1.4,h2),(29,64,1.35,h1),(44,76,1.5,h2),(17,82,1.5,h2)):
        with grp('hegy',loc=(x,y,-2),scale=s): lathe('test',[(0,0),(14,0,1),(3.2,17,3),(0,19.5)],m,n=9,seg=5,ang=60); lathe('sapka',[(0,11.6),(7.0,11.6,1.1),(3.0,17.4,2.6),(0,20)],P['ho'],n=9,seg=5,ang=60)
    dombsor(P['ho2'],db=6,szel=120,y=44,h=7,mag=3)
    for x,y,s in ((-15.4,17,1.25),(-19.2,21,1.6),(-23,15,1.2),(16,18,1.3),(20.4,22,1.65),(23.6,15,1.2)): fenyo(P,s,ho=True,loc=(x,y,1.2))
    dojo(P)
    # Bal oldalt a lombik-bonsai a verandán, a jobb oldali hely a gongé.
    slab('bak',1.7,1.3,.5,.12,.06,P['deszka2'],loc=(-9.5,5.8,PAD)); bonsai(P,.82,loc=(-9.5,5.8,PAD+.5))
    for x,y,s in ((-12.6,1.2,1),(12.8,1.0,1.05)): lampas(P,s,loc=(x,y,0)); hokupac(P,1.1*s,loc=(x+.4,y+1.6,0))
    for x,y,s,m in ((-7,3.2,1.2,1),(8.4,3.3,1.3,2),(.8,3.5,1.0,3),(-14,-5.6,1.3,4),(13.6,-6.2,1.2,5)): hokupac(P,s,m,loc=(x,y,-.25))
    # Lelapátolt gyakorlótér: egy halvány kőlap, ezen állnak a bakok.
    slab('ter',22.6,7.4,.14,1.2,.05,mat('ter','#d3dfea',.6),loc=(0,-2.9,-.12))
    jatekkamera(0,4.2,0,21,11.8,7,30,tavol=1); nappal(1.05,(0,2,4)); area((-10,-16,16),(0,8,PAD+2.5),12,2600,'#fff3e2'); area((-14,10,44),(0,60,4),30,22000,'#f2f8ff')
if __name__=='__main__':
    jelenet(); jatekba('karate',mit=('lap',),szeles=1920,spp=16)
