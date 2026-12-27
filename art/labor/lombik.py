"""Forró lombik (`lombik`) = óriási kerek főzőlap a laborasztalon, középen az égő, amely a lombikokat kilövi.

A modell a játék koordinátáiban épül (state.ts): a lap teteje z=0, a közepe az origó. Futtatás a projekt gyökeréből:
.venv-blender/bin/python art/labor/lombik.py [proba|kesz] | jatek [lap|glb] [kicsi]
Mozgó részek: `lombik` (a feneke az origója; a `lombikle` anyagot a játék a gazdája színére festi), `szikra` (a kanóc végén, a lombikon belül).
"""
from lib import *; import lib
from props import *
from szoba import palyaszin
import hatter as H; from szinek import *
SUGAR,OSZLOP,MAG=8.6,1.45,1.0      # state.ts: SUGAR, OSZLOP, OSZLOP_MAGAS
ASZTAL=-1.9
SHOT=dict(t=1.7,y=.6,w=21.33,h=12,pitch=34,fov=55,tavol=1.1,yaw=-25)      # a view.ts `shot` számai

def lap_(P):
    with grp('fozolap'):
        for i in range(8): a=TAU*(i+.5)/8; lathe('lab',[(0,ASZTAL),(.8,ASZTAL,.08),(.65,-1.3),(0,-1.3)],P['RUB'],loc=(8.2*math.cos(a),8.2*math.sin(a),0),n=36)
        lathe('haz',[(0,-1.55),(9.5,-1.55,.12),(9.95,-1.2,.2),(9.95,-.25,.25),(9.45,.0,.08),(0,0)],P['W'],n=200)
        lathe('hazcsik',[(9.9,-.98),(9.98,-.98,.02),(9.98,-.72,.02),(9.9,-.72)],P['B2'],n=200)
        # a lap: kerámia, rajta fűtőkörök
        lathe('tanyer',[(0,-.02),(SUGAR+.12,-.02),(SUGAR+.12,.004),(0,.004)],mat('foz','#d9e9f3',.26,coat=.45),n=180)
        for r,w,m in ((2.35,.1,'B2'),(3.3,.34,'B1'),(4.5,.34,'B1'),(5.7,.34,'B1'),(6.9,.34,'B1'),(8.0,.1,'B2')): ring('kor',r-w/2,r+w/2,.004,P[m],h=.01,n=180)
        ticks('beoszt',8.12,8.42,.006,120,.05,P['B3'],skip=lambda i:i%10==0); ticks('beoszt2',8.08,8.46,.006,12,.14,P['INK'])
        # csíkos ütköző a peremen
        n=48; o=lathe('perem',[(SUGAR+.18,-.02),(SUGAR+.14,.3,.12),(SUGAR+.62,.34,.14),(SUGAR+.66,-.02)],P['CER'],n=192); multimat(o,[P['CER'],P['INK']],lambda c:int((math.atan2(c.y,c.x)%TAU)/TAU*n)%2)
    # kezelőszervek a ház homlokán, a néző felé
    for a,mi in ((-128,'kijelzo'),(-104,'gomb'),(-152,'gomb')):
        w=math.radians(a)
        with grp('kez',loc=(9.75*math.cos(w),9.75*math.sin(w),-.62),rot=(78,0,a+90)):
            if mi=='gomb': ring('skala',.62,.68,.1,P['B2'],h=.03,n=64); knob(P,.5,.75,teeth=16,rot=(0,0,-60+a))
            else:
                stack('kk',rr(3.4,1.0,.25,8),[(0,-.1),(0,.3,.05),(.08,.3)],P['B1']); stack('k',rr(3.0,.7,.16,8),[(0,.2),(0,.34,.03),(.03,.34)],P['LCD']); text('666 °C',.58,P['GLOW'],loc=(0,-.01,.345),font='tabla',ex=.004)

def ego(P):
    """Az égő: középen áll, ebből ugranak ki a lombikok."""
    with grp('ego'):
        lathe('egotest',[(0,0),(OSZLOP+.05,0,.02),(OSZLOP,.16,.08),(OSZLOP-.08,.2),(OSZLOP-.1,.62),(OSZLOP-.02,.66,.05),(OSZLOP-.02,MAG-.08,.12),(OSZLOP-.24,MAG,.05),(.86,MAG,.05),(.8,MAG-.5),(0,MAG-.5)],P['W'],n=96)
        lathe('egocsik',[(OSZLOP-.12,.3),(OSZLOP-.06,.3),(OSZLOP-.06,.52),(OSZLOP-.12,.52)],P['B2'],n=96)
        lathe('egoszaj',[(0,MAG-.48),(.8,MAG-.48)],P['GLOW'],n=48)
        for i in range(12): a=TAU*i/12; elek('egobord',[(math.cos(a)*(OSZLOP-.42),math.sin(a)*(OSZLOP-.42),MAG+.02,.36,.1,.07,math.degrees(a))],P['INK'],.02)

def lombik(P,loc=(0,0,0)):
    """A forró lombik: gömblombik, tintafekete dugóval és égő kanóccal. Kb. 1,9 magas."""
    with mozgo('lombik',loc=loc):
        r=.74; g=lambda R,z1:[(R*math.sin(t),r-R*math.cos(t)) for t in [math.pi*i/26 for i in range(27)] if r-R*math.cos(t)<z1]
        lathe('fal',g(r,1.36)+[(.3,1.4,.05),(.27,1.55),(.27,1.78),(.35,1.81,.03),(.35,1.9,.03),(.28,1.91)],P['G'],n=56)
        a=g(r-.05,1.34); lathe('le',a+[(.25,1.42,.06),(.23,1.6),(0,1.6)],mat('lombikle','#dfeaf0',.18,coat=.5),n=56)
        lathe('gallér',[(.27,1.5),(.37,1.52,.04),(.37,1.66,.04),(.27,1.68)],P['CER'],n=40); lathe('szaj',[(.27,1.76),(.4,1.78,.04),(.4,1.9,.04),(.27,1.92)],P['CER'],n=40)
        lathe('dugo',[(0,1.72),(.24,1.72),(.34,2.12,.06),(0,2.12)],P['INK'],n=32); tube('kanoc',[(0,0,2.1),(.02,0,2.3),(.14,.03,2.44),(.3,0,2.46)],.05,P['RUB'])
        with mozgo('szikra',loc=(.32,0,2.47)):
            pts=[]
            for i in range(16): t=TAU*i/16; R=.3 if i%2==0 else .12; pts.append((R*math.cos(t),R*math.sin(t)))
            m=mat('szikra','#fff3c2',.5,emit=3)
            for rx in ((0,0,0),(90,0,0),(0,90,0)): sil('sz',[(pts,False)],.05,.01,m,rot=rx)

def hely(P):
    Q_=palyaszin(); zoldit(); falszin(P,'vanilia','vanilia1')
    with grp('hely',loc=(0,0,ASZTAL)):
        stack('pultlap',rr(150,70,1.2),[(.3,-1.6),(0,-1.5,.2),(0,0,.45),(.6,0)],Q_['PAD'],loc=(20,-13,0))
        H.csempefal(P,w=119.6,h=13.8,loc=(26,21.5,0)); H.festettfal(P,120,loc=(26,21.7,13.6))
        slab('hatperem',120,1.0,1.1,.2,.2,P['W'],loc=(26,20.9,0))
        H.csatorna(P,26,5,loc=(10,21.2,4.4))
        # hátul magas üvegek sora: a nagy látószögtől eltörpülnek a lap mögött
        with szinben(LQ='le_levendula',LQ2='le_levendula'): H.allvany(P,h=11,kar=7.6,loc=(-3.4,16.6,0),scale=.9); H.gazego(P,loc=(-3.4,12.9,0),scale=.42)
        H.erlenmeyer(valt(P,LQ='le_barack',B2='barack'),1.25,.45,loc=(4.6,15.2,0),rot=(0,0,-20)); H.merohenger(P,.95,7.6,loc=(8.7,17.2,0)); H.fozopohar(valt(P,LQ='le_menta'),2.1,4.8,keverobot=True,loc=(12.6,14.8,0))
        with grp('kt',loc=(18.6,16.4,0),rot=(0,0,-12)), szinben(LQ='le_barack',LQ2='le_levendula',B2='levendula'): H.kemcsotarto(P)
        H.tuzogep(valt(P,B2='korall'),loc=(10.6,10.4,0),rot=(0,0,-30),scale=.8)
        H.befott(P,1,'#fac3b8',loc=(24.6,14.4,0),scale=.95)
        H.reagens(valt(P,LQ2='le_barack',B2='korall'),'ÉÉÉG',loc=(-9.4,15.4,0),rot=(0,0,-20)); H.kaktusz(P,loc=(-13.6,13.0,0),rot=(0,0,-20),scale=.85)
        H.bogre(valt(P,B3='korall2',B2='menta2'),loc=(16.4,8.6,0),rot=(0,0,-30),scale=.95)
        # bal oldalt és jobbra elöl
        with grp('tab',loc=(-14.4,5.8,0),rot=(0,0,-40)): H.mozsar(P,scale=.8)
        with grp('cs',loc=(13.6,1.4,0),rot=(0,0,24)): H.csipesz(P,7)
        H.rongy(valt(P,RONGY=szin('menta',.9,0)),w=5.4,d=4.0,seed=4,loc=(14.8,-4.4,0),rot=(0,0,-18))
        with grp('gy',loc=(-11.8,-.6,0),rot=(0,0,40)): H.gemkapocs(P,P['B3'],scale=.9)
        with grp('st',loc=(20.6,6.2,0),rot=(0,0,-30)): H.stopper(P,scale=.9)
        tube('kabel',[(9.4,3.2,.9),(11.0,4.6,.3),(12.6,6.6,.18),(13.2,10.5,.18),(15.4,13.0,.18),(16.0,20,.3),(16.0,20.6,3.4)],.17,P['RUB'])
def elek(name,items,m,bev=.03,**k): return H.elek(name,items,m,bev,**k)

def epit():
    S=reset(); lib.S=S; P=H.hpal(); lap_(P); ego(P); hely(P); return P
def nezet():
    s=SHOT; a=math.radians(s['yaw']); jatekkamera(s['t']*math.sin(a),s['y'],s['t']*math.cos(a),s['w'],s['h'],s['pitch'],s['fov'],tavol=s['tavol'],fordul=s['yaw'])
def feny(): laborfeny()
MOZOG={'lombik','szikra'}
def allo(): return {o['mozgo'] for o in lib.S.objects if o.get('mozgo')}-MOZOG

if __name__=='__main__':
    mit=sys.argv[1] if len(sys.argv)>1 else 'proba'
    if mit=='jatek':
        r=dict(szeles=1000,spp=12) if 'kicsi' in sys.argv else {}
        for nev in ('lap','glb'):
            if nev in sys.argv or not {'lap','glb'}&set(sys.argv):
                lib.Q[0]=1 if nev=='lap' else .4; P=epit(); lombik(P,(0,0,0) if nev=='glb' else (0,0,3)); nezet(); feny(); jatekba('lombik',sut=allo(),takaro=('perem','egotest'),mit=(nev,),**r)
    else:
        P=epit(); lombik(P,(2.2,-6.4,2.2))
        for i,(x,y,a,c) in enumerate(((2.2,-6.4,60,'Carry'),(5.4,-3.6,70,'Run'),(-5.8,-1.8,250,'Run'),(-1.8,5.6,180,'Run'),(5.6,4.6,130,'Run'),(-4.6,-5.6,-25,'Idle'))): character(i,c,.13*i+.1,(x,y,0),rotz=a)
        nezet(); feny(); kep('lombik',kesz=mit=='kesz')
