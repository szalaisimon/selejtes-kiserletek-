"""Csurig (`csurig`) = óriáslombik alulról, az asztallapról nézve.

A lombik toronyként magasodik, a szörnyek hátulról, egy állványról hajolnak a szája fölé. Jobbra a nagy skála a jelölővel, balra hat mérőcső: ki mennyit gyűjtött.
A modell a játék koordinátáiban épül. Futtatás a projekt gyökeréből:
.venv-blender/bin/python art/labor/csurig.py [proba|kesz] | jatek [lap|glb] [kicsi]
Mozgó részek: `lombik` (az üveg, hogy a lé ELŐTT is látszódjon), `jelolo` (origója a mutató hegye), `kancso` (origója a füle, a csőre +x felé), `szintalp` (egy állás színes alja).
A `szin` anyagot a játék a játékos színére festi.
"""
from lib import *; import lib
from props import *
import hatter as H; from szinek import *
# state.ts: SZAJ, HELY, SKALA, CSOVEK
HELY=((-7.7,8.7,.1),(-4.75,9.2,-1.2),(-1.6,9.65,-2.9),(1.6,9.65,-2.9),(4.75,9.2,-1.2),(7.7,8.7,.1))
SK=dict(x=6.5,y=-1.6,z0=.95,egy=.54)      # a skála közepe, alja, egy osztás magassága
CS=dict(x=-6.6,y=-1.6,koz=.86,z0=.75,h=5.0,r=.31)
FAL=[(0,.95),(2.3,.95,.6),(3.25,2.1,1.2),(3.2,4.3,1.6),(2.2,6.5,1.4),(2.2,7.3,.5),(2.75,8.0)]

def lombik(P,loc=(0,0,0)):
    with mozgo('lombik',loc=loc):
        lathe('fal',FAL,P['G'],n=112,seg=10); lathe('perem',[(2.68,7.94),(2.86,7.98,.05),(2.86,8.14,.06),(2.68,8.12)],P['G2'],n=112)
        F=mat('feny2','#ffffff',.3,emit=1.2)
        for a,w,z0,z1 in ((-128,.16,2.3,5.6),(-118,.06,2.6,4.7),(-52,.09,2.4,5.0)):
            pts=[]; k=16
            for i in range(k+1):
                z=z0+(z1-z0)*i/k; r=sugar(z)+.04; t=math.radians(a); pts.append((r*math.cos(t),r*math.sin(t),z))
            tube('csillan',pts,w*.5,F,radii=[max(.15,math.sin(math.pi*(i+.4)/(k+.8))**.5) for i in range(k+1)])
        # matrica: senki sem tudja, hol a határ
        r=sugar(5.55)
        with grp('matrica',loc=(0,0,0)):
            H.ivlap('matr',r+.05,2.5,.95,5.55,P['CER'],off=.03); H.ivszoveg('MAX. KB.',.62,P['INK'],r+.05,5.53,off=.05)
        for i in range(8):
            z=2.2+i*.38; rr_=sugar(z); H.ivlap('oszt',rr_+.02,.9 if i%2 else .5,.05,z,P['CER'],off=.02,kozep=26)
def sugar(z):
    p=fillet(FAL,24); 
    for (r0,z0),(r1,z1) in zip(p,p[1:]):
        if z1>z0 and z0<=z<=z1: return r0+(r1-r0)*(z-z0)/(z1-z0)
    return 2.5

def alap(P):
    """Fűtőkosár: ebben ül a lombik."""
    lathe('kosar',[(0,0),(3.7,0,.1),(3.7,.55,.2),(3.35,1.25,.25),(2.9,1.25,.1),(2.4,.92),(0,.92)],P['W'],n=128); lathe('kosarcsik',[(3.69,.16),(3.73,.16,.02),(3.73,.36,.02),(3.69,.36)],P['B2'],n=128)
    for i in range(24):
        t=TAU*i/24; boxes('res',[(3.52*math.cos(t),3.52*math.sin(t),.86,.05,.34,.26,math.degrees(t))],P['INK'],bev=.02)
    with grp('kapcs',loc=(0,-3.74,.0)): knob(P,.2,.16,loc=(1.0,0,.28),rot=(90,0,0)); lathe('l',[(0,0),(.1,0),(.1,.06,.04),(0,.08)],P['LAMP'],loc=(1.6,0,.27),rot=(90,0,0),n=20)

def allvany(P):
    """Hat kis dobogó cső állványon, a lombik mögött. Az aljuk látszik, ezért az a színes."""
    ST=P['ST']
    for i,(x,y,z) in enumerate(HELY):
        with grp('dobogo',loc=(x,-z,y)):
            lathe('lap',[(0,-.12),(1.22,-.12,.05),(1.28,-.06,.05),(1.28,0,.04),(0,0)],P['W'],n=72); lathe('el',[(1.27,-.1),(1.31,-.1,.02),(1.31,-.02,.02),(1.27,-.02)],P['B2'],n=72)
            lathe('nyak',[(0,-1.1),(.24,-1.1),(.3,-.5,.1),(.75,-.27,.05),(0,-.27)],P['B1'],n=40)
        cyl('oszlop',.17,y-.9,ST,loc=(x,-z,0),n=28); lathe('lab',[(0,0),(.55,0,.06),(.42,.22,.06),(.17,.3),(0,.3)],P['RUB'],loc=(x,-z,0),n=36)
        for h in (3.2,6.1): slab('bilincs',.62,.5,.4,.12,.06,P['B2'],loc=(x,-z,h))
    # vízszintes csövek, korlát hátul
    for h in (3.4,6.3): tube('merev',[(x,-z,h) for x,y,z in HELY],.1,ST,smooth=False)
    tube('korlat',[(-8.9,.5,9.9)]+[(x*1.04,-z+1.15,y+1.25) for x,y,z in HELY]+[(8.9,.5,9.9)],.075,P['B2'])
    # létra a jobb szélen
    X=9.35; [cyl('letraszar',.09,9.6,ST,loc=(X+s*.42,-.1,0),n=20) for s in (-1,1)]; [tube('fok',[(X-.42,-.1,.7+k*.72),(X+.42,-.1,.7+k*.72)],.06,ST,smooth=False) for k in range(12)]

def skala(P):
    """A nagy skála: minél feljebb, annál szélesebb a lépcső. Fölül a csíkos sáv már mellémegy."""
    e=SK['egy']; H_=12.5*e; W=2.5
    with grp('skala',loc=(SK['x'],SK['y'],0)):
        slab('talapzat',3.1,1.5,.3,.25,.1,P['W2']); [cyl('lab',.13,.8,P['ST'],loc=(s*.8,.1,.2),n=24) for s in (-1,1)]
        with grp('tabla',loc=(0,0,SK['z0']-.3),rot=(90,0,0)):
            stack('test',rr(W+.5,H_+.75,.35),[(.05,-.3),(0,-.2,.1),(0,.0,.05),(.05,.03)],P['W'],loc=(0,(H_+.6)/2,0)); stack('csik',rr(W+.54,H_+.79,.37),[(0,-.16),(0,-.08)],P['B2'],loc=(0,(H_+.6)/2,0))
            for k in range(10):
                w=.5+k*.125; c=mat('fok%d'%k,'#%02x%02x%02x'%tuple(int(a+(b-a)*k/9) for a,b in zip((0xdc,0xee,0xf8),(0x56,0xb0,0xe4))),.45,coat=.2)
                slab('lepcso',w,e-.07,.09,.07,.03,c,loc=(-W/2+.72+w/2-.15,.3+(k+.5)*e,.02)); text(str(k+1),.42 if k<9 else .46,P['INK'],loc=(-W/2+.27,.3+(k+.5)*e,.05),font='tabla',ex=.004)
            y0=.3+10*e; h=2.5*e; stack('melle',rr(1.62,h-.12,.12),[(0,.02),(0,.07,.02),(.02,.09)],P['CER'],loc=(-W/2+.57+.81,y0+h/2,0))
            for i in range(5): sil('atlo',[([(-.62+i*.32,-h/2+.12),(-.46+i*.32,-h/2+.12),(-.2+i*.32,h/2-.12),(-.36+i*.32,h/2-.12)],False)],.03,.004,P['INK'],loc=(-W/2+.57+.81-.12,y0+h/2,.1))
            boxes('sin',[(W/2-.02,.3+H_/2,.06,.1,H_,.08)],P['ST'],bev=.02); boxes('hatar',[(0,y0,.06,W-.1,.05,.06)],P['INK'])
            for k in range(51): boxes('oszt',[(W/2-.2,.3+k*e/5*1.0*1.25,.04,.2 if k%4 else .3,.02,.02)],P['INK'])
def jelolo(P,loc=(0,0,0)):
    with mozgo('jelolo',loc=loc):
        with grp('a',rot=(90,0,0)):
            sil('ny',[([(0,0,.04),(.62,.36,.1),(1.25,.36,.12),(1.25,-.36,.12),(.62,-.36,.1)],False)],.3,.06,P['INK'],loc=(0,0,.2)); lathe('lencse',[(0,.34),(.2,.34),(.17,.42,.05),(0,.45)],P['LAMP'],loc=(.85,0,.02),n=32)
            boxes('szal',[(-1.05,0,.16,2.1,.06,.04)],P['INK'])

def csovek(P):
    """Hat mérőcső, egy-egy a figurák sorrendjében."""
    k,z0,h,r=CS['koz'],CS['z0'],CS['h'],CS['r']; W=6*k+.4
    with grp('csovek',loc=(CS['x'],CS['y'],0)):
        slab('talp',W+.3,1.5,.4,.25,.1,P['W']); stack('talpcsik',rr(W+.33,1.53,.27),[(0,.1),(0,.22)],P['B2'])
        stack('hatlap',rr(W,h+.7,.3),[(0,-.1),(0,0,.04),(.04,.05)],P['B1'],loc=(0,.6,z0+h/2-.05),rot=(90,0,0))
        for j in range(5): boxes('vonal',[(0,.53,z0+.12+j*h/5,W-.3,.02,.035)],P['W'])
        for i in range(6):
            x=(i-2.5)*k; lathe('cso',[(0,0),(r*.7,.0,.1),(r,.28,.2),(r,h-.05),(r+.06,h,.02),(r+.06,h+.08,.03),(r-.02,h+.08)],P['G2'],loc=(x,0,z0-.12),n=40); lathe('fog',[(r+.0,0),(r+.1,0,.03),(r+.1,.16,.03),(r+.0,.16)],P['ST'],loc=(x,0,z0+h*.8),n=32); boxes('fogk',[(x,.35,z0+h*.8+.08,.1,.4,.1)],P['ST'])
def kancso(P,loc=(0,0,0)):
    S_=mat('szin','#ff4d4d',.35,coat=.3)
    with mozgo('kancso',loc=loc):
        with grp('k',loc=(.75,0,-.5)):
            lathe('fal',[(.0,0),(.44,0,.08),(.5,.95),(.46,.95),(.4,.06),(0,.06)],P['W'],n=40); lathe('sav',[(.462,.3),(.5,.3),(.52,.62),(.482,.62)],S_,n=40); lathe('le',[(0,.8),(.46,.8)],S_,n=32)
            sil('cs',[([(.4,.62),(.72,.98),(.44,.98)],False)],.3,.05,P['W'],rot=(90,0,0)); tube('ful',path3([(-.46,0,.82),(-.82,0,.82),(-.82,0,.2),(-.46,0,.2)],.18),.075,S_,smooth=False)
def talp(P,loc=(0,0,0)):
    S_=mat('szin','#ff4d4d',.45)
    with mozgo('szintalp',loc=loc): lathe('t',[(.72,-.17),(1.16,-.17,.04),(1.2,-.12)],S_,n=56); lathe('t2',[(1.285,-.125),(1.35,-.125,.02),(1.35,.02,.03),(1.27,.02)],S_,n=56)

def hely(P):
    zoldit(); falszin(P,'menta','#fff5f0'); V=H.tavoli(P,.38,'#eef5f6'); F=17; LE_=('le_barack','le_levendula','le_menta','le_vanilia'); KU=('barack','levendula','menta','vanilia')
    boxes('asztal',[(0,-6,-.6,110,62,1.2)],P['PAD'])
    H.csempefal(V,110,18.4,seed=5,loc=(0,F-.2,0)); H.festettfal(V,110,44,loc=(0,F,18)); H.parkany(V,110,loc=(0,F-.2,18.2))
    H.ablak(V,15,15,redony=.3,loc=(-15.5,F,6.2)); H.polc(V,17,5,loc=(14.5,F-.2,10.5)); H.polc(V,17,5,loc=(14.5,F-.2,17.2))
    for i,(n,c) in enumerate((('szem',1),('agy',.95),('csap',1),('fogsor',.9))): H.preparatum(valt(V,B2=KU[i]),n,loc=(8.6+i*4.0,F-3.2,10.5),scale=c*.86)
    for i in range(3): H.csavaros(valt(V,LQ2=LE_[i],B2=KU[i]),('LÉ','MÉG LÉ','???')[i],loc=(9.4+i*4.6,F-3.2,17.2),scale=.8)
    H.falora(V,2.4,loc=(0.6,F-.1,15.4)); H.csatorna(V,40,4,loc=(4,F-.4,3.0))
    # lámpa a lombik fölött: alulról a búrája látszik
    for x,y,s in ((-9.5,7,1.0),(11,6,.9)):
        with grp('lampa',loc=(x,y,17.2),scale=s): lathe('bura',[(.35,1.7),(.5,1.5,.1),(2.4,.1,.2),(2.5,0),(2.3,.02),(.4,1.3)],szin('menta',.5,.1),n=72); lathe('izzo',[(0,.1),(.7,.35,.2),(.4,1.1,.1),(0,1.2)],P['LAMP'],n=40); cyl('zsinor',.07,22,P['B2'],loc=(0,0,1.6),n=12)
    # az asztalon, közel a kamerához: alacsony holmik a sarkokban
    H.bogre(valt(P,B2='korall'),'FŐNÖK',loc=(-13.6,-2.2,0),rot=(0,0,18),scale=.85); H.kaktusz(P,loc=(12.1,-2.4,0),scale=.62); H.gumidugo(P,loc=(9.6,-4.6,0),scale=.55); H.gemkapocs(P,loc=(-2.4,-6.4,.06),rot=(0,0,24),scale=.8)
    H.erlenmeyer(valt(P,LQ='le_barack',B2='barack'),1.0,.4,loc=(-13.5,6.5,0)); H.merohenger(valt(P,LQ='le_vanilia'),1.0,9,loc=(12.6,6.2,0)); H.gomblombik(valt(P,LQ='le_levendula',LQ2='le_levendula'),2.2,2.6,loc=(15.6,4.5,0))
    lathe('tocsa',[(0,.0),(1.0,.0),(.96,.05,.04),(0,.06)],P['VIZ'],loc=(2.0,-5.6,0),n=48); lathe('tocsa2',[(0,.0),(.4,.0),(.38,.05,.04),(0,.06)],P['VIZ'],loc=(3.1,-5.2,0),n=32)

def epit():
    S=reset(); lib.S=S; P=H.hpal(); hely(P); alap(P); allvany(P); skala(P); csovek(P); return P
def mozgok(P,proba=False):
    lombik(P); jelolo(P,(SK['x']+1.25,SK['y']-.05,SK['z0']+(7 if proba else 0)*SK['egy'])); t=(0,0,0) if proba else (0,0,60)
    talp(P,(HELY[0][0],-HELY[0][2],HELY[0][1]) if proba else (5,0,60)); kancso(P,(-6.6,-1.0,10.0) if proba else (10,0,60))
def nezet(): jatekkamera(0,6.15,0,21.6,12.15,-14,32,tavol=1.08,fordul=-9)   # a view.ts `shot` számai
def feny(): laborfeny(); area((-4,-26,2.5),(0,0,8),12,1500,'#e6f6ff'); area((8,-14,.6),(2,0,10),6,500,'#ffffff')
MOZOG={'lombik','jelolo','kancso','szintalp'}
def allo(): return {o['mozgo'] for o in lib.S.objects if o.get('mozgo')}-MOZOG

if __name__=='__main__':
    mit=sys.argv[1] if len(sys.argv)>1 else 'proba'
    if mit=='jatek':
        r=dict(szeles=1000,spp=12) if 'kicsi' in sys.argv else {}
        for nev in ('lap','glb'):
            if nev in sys.argv or not {'lap','glb'}&set(sys.argv):
                lib.Q[0]=1 if nev=='lap' else .4; P=epit(); mozgok(P); nezet(); feny(); jatekba('csurig',sut=allo(),mit=(nev,),**r)
    else:
        P=epit(); mozgok(P,True)
        lathe('le',[(0,1.0)]+[(sugar(1.0+k*.2)*.96,1.0+k*.2) for k in range(1,22)]+[(0,5.2)],P['LQ2'],n=80)
        for i,(x,y,z) in enumerate(HELY): character(i,'Carry',.1*i,(x,-z,y),rotz=-x*2.2,tilt=(16,0))
        nezet(); feny(); kep('csurig',kesz=mit=='kesz')
