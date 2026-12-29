"""Hol a béka?: esti tópart, a stég végéről nézve. python art/labor/helyszin_beka.py
A kamera párja a src/minigames/beka/view.ts `shot` értéke. A tavirózsalevelek, amelyeken a maszkok ülnek, a játékban élnek."""
from kulter import *
import lib
VIZ=-.32
def level(P,r,m,**k):
    """Telt tavirózsalevél, a szélén bevágással, felhajló peremmel."""
    a=[math.radians(100+340*i/46) for i in range(47)]
    with grp('rozsalevel',**k):
        sil('lap',[([(0,0)]+[(r*math.cos(t),r*math.sin(t)) for t in a],False)],.16,.06,m)
def rozsa(P,s=1,szin='korall1',**k):
    with grp('tavirozsa',scale=s,**k):
        m=mat('rozsa_'+szin,SZIN[szin],.45,coat=.2,emit=.12)
        for n,R,z,d in ((8,.5,.2,58),(6,.28,.36,32)):
            for i in range(n):
                t=360*i/n+n*4; ball('szirom',.4,m,seg=20,loc=(R*math.cos(math.radians(t)),R*math.sin(math.radians(t)),z),rot=(0,d,t),scale=(.42,.62,1))
        ball('kozep',.24,mat('rozsakozep',SZIN['vanilia2'],.5,emit=.2),seg=20,loc=(0,0,.42))
def nad(P,s=1,mag=0,db=6,**k):
    """Buzogányos nád: kevés, telt szár, két-három levél."""
    r=random.Random(mag); barna=mat('buzogany','#9a8a86',.55); zold=P['NAD']
    with grp('nad',scale=s,**k):
        for i in range(db):
            x,y,h,d=(i-(db-1)/2)*.62+r.uniform(-.12,.12),r.uniform(-.5,.5),r.uniform(3.6,5.6),r.uniform(-7,7)
            with grp('szal',loc=(x,y,0),rot=(0,d,0)):
                cyl('szar',.075,h,zold,b=.02,n=16)
                if i%2==0: lathe('buga',[(0,h-1.35),(.2,h-1.3,.12),(.2,h-.25,.14),(0,h-.2)],barna,n=24)
            lathe('level',[(0,0),(.13,.02,.05),(.17,h*.35,.3),(.02,h*.82,.02),(0,h*.82)],zold,n=16,loc=(x+.3,y-.12,0),rot=(0,d+r.choice((-15,14)),0),scale=(1,.4,1))
def jelenet():
    reset(); lib.S=bpy.context.scene; P=kpal(); eg('#5d739f','#adbdd8',.32,fold='#a2b6d8')
    P['NAD']=mat('nad','#7fae9f',.5); P['LEV']=mat('rozsalev','#86bfa2',.45,coat=.25); P['LEV2']=mat('rozsalev2','#9ccdb0',.45,coat=.25)
    to=mat('to','#8297b7',.16,coat=.5); fold=mat('part','#86a9bd',.7); fold2=mat('part2','#9ab8d3',.7); csik=mat('holdut','#e6eefb',.5,emit=.45); fodor=mat('fodor','#b3c6e0',.4,emit=.05)
    slab('to',240,110,1,2,.1,to,loc=(0,47,VIZ-1))
    # Túlpart: halvány dombok, előttük fenyősor.
    dombsor(fold2,db=6,szel=150,y=78,h=6,mag=5,z=VIZ); dombsor(fold,db=5,szel=130,y=66,h=3.2,mag=2,z=VIZ)
    fm=mat('ejfenyo','#7ba5b4',.6)
    for i,(x,s) in enumerate(((-33,1),(-29.5,1.25),(-25.5,.95),(-21,1.1),(-9,.8),(-6,1),(26,1.05),(30,1.3),(34.5,1))): fenyo(P,s,m=fm,loc=(x,60+(i%3)*1.4,.3))
    # Hold és a híd, amit a vízre rajzol: néhány lapos, világos folt.
    hold(P,r=4.1,loc=(25.5,74,15.3))
    r=random.Random(4)
    for i in range(11):
        y=52*(.80**i); w=(5.6-.32*i)*r.uniform(.75,1.1); x=25.5*(y+19)/93
        ball('fenyfolt',1,csik,seg=40,loc=(x+r.uniform(-.5,.5),y,VIZ-.01),scale=(w*.5*(.35+.65*(y+19)/71),.3+.018*y,.035))
    for x,y,w in ((-14,30,3),(-5,40,4),(3,20,2.2),(-18,14,2.4),(17,9,2),(-9,11,1.6),(24,30,3.4),(-26,44,5)): ball('fodor',1,fodor,seg=32,loc=(x,y,VIZ-.01),scale=(w,.16+.006*y,.03))
    # Nád a két szélen, levelek és rózsák ott, ahol nem játszanak.
    for x,y,s,m,n in ((-14.6,8.5,1.15,1,7),(-17.2,12,1.35,2,7),(-12.8,3.6,.8,3,5),(15.4,9,1.2,4,7),(18.4,13,1.4,5,7),(13.2,3.2,.8,6,4)): nad(P,s,m,n,loc=(x,y,VIZ))
    for x,y,rr_,m,a in ((-11.6,13,1.5,'LEV',20),(-8.6,15.5,1.1,'LEV2',130),(12.4,14.5,1.5,'LEV2',210),(9.4,17,1.1,'LEV',70),(-11.4,1.4,.95,'LEV2',310),(11.6,1.1,1.0,'LEV',160),(1.6,19,1.2,'LEV',30)): level(P,rr_,P[m],loc=(x,y,VIZ+.06),rot=(0,0,a))
    rozsa(P,1.15,loc=(-11.5,13.1,VIZ+.1)); rozsa(P,1.0,'levendula1',loc=(12.5,14.6,VIZ+.1)); rozsa(P,.62,loc=(11.7,1.2,VIZ+.1))
    # Stég: ezen állnak a szörnyek.
    d1=mat('stegfa','#b9adb6',.6); d2=mat('stegfa2','#aba1b0',.6); lab=mat('steglab','#9790a8',.6)
    for i in range(17): slab('palank',1.27,9.4,.24,.07,.05,d1 if i%2 else d2,loc=((i-8)*1.32,-6.6,-.24))
    slab('gerenda',22.6,.3,.34,.08,.05,lab,loc=(0,-1.98,-.5))
    for x in (-11.5,11.5): cyl('colop',.36,1.75,lab,b=.1,n=32,loc=(x,-2.1,-1)); torus('kotel',.4,.09,P['feher'],loc=(x,-2.1,.32))
    # Elszabadult laboreszköz: egy bedugaszolt lombik sodródik a tavon, SELEJT pecséttel.
    with grp('palack',loc=(-5.6,24,VIZ-.55),rot=(8,16,0)): erlenmeyer(P,s=.62); selejt(P,.62,loc=(0,-1.2,.95),rot=(74,0,0))
    jatekkamera(0,3.5,0,21,11.8,9,34,tavol=1); este(.7,(0,2,2)); area((-20,20,40),(0,62,0),30,26000,'#dcebff')
if __name__=='__main__':
    jelenet(); jatekba('beka',mit=('lap',),szeles=1920,spp=16)
