"""A döntő (`donto`) = futószalag egy iratmegsemmisítő torkába, a csempefal előtti asztalon.

A modell a játék koordinátáiban épül: a szalag teteje z=0, a közepe az origó, -x felé visz a daráló. Futtatás a projekt gyökeréből:
.venv-blender/bin/python art/labor/donto.py [proba|kesz] | jatek [lap|glb] [kicsi]
Mozgó részek: `dob1`, `dob2` (a z tengelyük körül forognak), `sopro` (x mentén jár a sínen), `karlampa`, `prestalp` (a talp alja az origója), `d_*` (a lerepülő darabok).
"""
from lib import *; import lib
from props import *
from szoba import *
import hatter as H; from szinek import *
HX,HZ=8.5,3.4; ASZTAL=-3.4; MEZO=3.4
ERK=(1.5,5.9)      # az erkély magassága és mélysége (state.ts, ERKELY)
PULT=dict(loc=(0,-6.05,-.42),rot=(16,0,0))   # az elülső pult lapja, a view.ts `PULT`-ja ugyanez
IKON_X=(-3.1,0,3.1)

def szalag(P):
    """Az álló rész: ház, szalag, a két torok."""
    with grp('gep'):
        for x in (-10.4,10.4):
            for y in (-4.2,4.6): lathe('lab',[(0,ASZTAL),(.85,ASZTAL,.08),(.7,-2.8),(0,-2.8)],P['RUB'],loc=(x,y,0),n=40)
        # ház: két hosszú oldalfal, köztük fut a szalag
        for s in (-1,1):
            stack('oldal',rr(26.6,1.35,.5,10),[(.1,-2.95),(0,-2.88,.06),(0,.02,.2),(.22,.02)],P['W'],loc=(-.4,s*(HZ+.82),0))
            stack('oldalcsik',rr(26.62,1.37,.5,10),[(0,-2.5),(0,-2.25)],P['B2'],loc=(-.4,s*(HZ+.82),0))
            # sín és bakjai: ezen jár a kar
            tube('sin',[(-11.5,s*4.25,.3),(11.7,s*4.25,.3)],.12,P['ST'],smooth=False)
            for i in range(7): elek('bak',[(-11.1+i*3.75,s*4.25,.1,.5,.42,.24)],P['B2'],bev=.05)
            # osztás a peremen, a prés mezőinek határán nagyobb
            boxes('osz',[(-HX+i*.34,s*(HZ+.36),.026,.03,.2 if i%10 else .34,.012) for i in range(51)],P['B3'])
        slab('szalag',2*HX+1.2,2*HZ+.1,.3,.12,.05,mat('szalaglap','#e9f3f9',.55),loc=(0,0,-.3))
        for y in (-HZ+.12,HZ-.12): boxes('szel',[(0,y,.003,2*HX+1.0,.1,.008)],P['B2'])
        boxes('alja',[(0,0,-2.2,24.5,2*HZ+.4,1.2)],P['RUB'])
        # daráló: sötét torok, mögötte a gép feje
        boxes('torok',[(-10.0,0,-1.55,2.9,2*HZ+.1,.1)],P['BLK']); boxes('torokfal',[(-8.62,0,-.75,.12,2*HZ+.1,1.3)],P['RUB'])
        sil('darálo',[([(-13.9,-2.9,.3),(-13.9,3.1,.9),(-12.6,3.1,.9),(-11.35,1.5,.6),(-11.35,-2.9,.05)],False)],9.6,.2,P['W'],loc=(0,.0,0),rot=(90,0,0))
        n=15
        for i in range(n): boxes('csik',[(-11.33,-3.9+7.8*(i+.5)/n,.72,.06,7.8/n,.62)],P['INK'] if i%2==0 else P['CER'])
        a=math.degrees(math.atan2(1.6,-1.25))
        with grp('cim',loc=(-11.93,0,2.33),rot=(0,52,0)):
            stack('cimlap',rr(1.35,6.6,.2),[(0,0),(0,.05,.02),(.03,.05)],P['B1']); text('DARÁLÓ',1.15,P['INK'],loc=(-.02,0,.055),rot=(0,0,90),font='tabla',ex=.004,space=1.1)
        # trutyiakna a másik végén
        boxes('akna',[(9.75,0,-1.2,1.75,2*HZ+.1,.1)],mat('aknaalj','#2f6a1c',.5)); boxes('aknafal',[(8.9,0,-.6,.1,2*HZ+.1,1.1)],P['B2'])
        boxes('aknale',[(9.75,0,-.5,1.7,2*HZ,.1)],mat('trutyi','#8fdc2a',.12,coat=.8,emit=.12))
        sil('tartaly',[([(10.7,-2.9,.05),(10.7,.9,.5),(11.5,2.0,.7),(14.5,2.0,.6),(14.5,-2.9,.3)],False)],9.6,.2,P['W'],rot=(90,0,0))
        with grp('ablak',loc=(11.02,0,1.52),rot=(0,-54,0)):
            stack('ak',rr(.95,6.6,.4),[(0,0),(0,.1,.04),(.06,.1)],P['B2']); stack('al',rr(.72,6.3,.3),[(0,.05),(0,.14,.03),(.03,.14)],mat('trutyi','#8fdc2a'))
        elojelzes(P)
        erkely(P)

def ikon_pres(P):
    sil('t',[([(-.75,-.1,.08),(.75,-.1,.08),(.75,.2,.08),(.2,.2),(.2,.62),(-.2,.62),(-.2,.2),(-.75,.2,.08)],False)],.05,.01,P['INK']); boxes('p',[(0,-.52,0,1.5,.1,.05)],P['INK'])
    for x in (-.45,0,.45): sil('ny',[([(x-.1,-.18),(x+.1,-.18),(x,-.38)],False)],.05,.004,P['INK'])
def ikon_kar(P):
    boxes('k',[(.42,-.5+i*.5,0,.3,.3,.05) for i in range(3)],P['INK']); boxes('k2',[(.42,0,-.012,.34,1.34,.05)],P['B3'])
    for x in (-.02,-.5): sil('ny',[([(x+.14,.5),(x-.02,.5),(x-.32,0),(x-.02,-.5),(x+.14,-.5),(x-.14,0)],False)],.05,.004,P['INK'])
def ikon_trutyi(P):
    sil('csepp',[([(0,.72,.05),(.36,.12,.3),(.3,-.24,.3),(-.3,-.24,.3),(-.36,.12,.3)],False)],.05,.004,P['INK']); stack('tocsa',rr(1.7,.3,.14,8),[(0,-.02),(0,.03)],P['INK'],loc=(0,-.5,0))
def elojelzes(P):
    """Elülső pult: a három gép képe. A játék rajzolja rá, melyik megy éppen, és ki mire szavaz."""
    sil('pulttest',[([(-4.75,-2.95,.05),(-4.75,-.13,.1),(-7.3,-.86,.4),(-7.3,-2.95,.2)],False)],12.6,.18,P['W'],rot=(90,0,90))
    with grp('pult',**PULT):
        stack('pultlap',rr(10.6,2.1,.4),[(0,-.1),(0,.05,.03),(.04,.05)],P['B1'])
        for x,f in zip(IKON_X,(ikon_pres,ikon_kar,ikon_trutyi)):
            stack('kepkeret',rr(2.75,1.76,.3),[(0,0),(0,.1,.03),(.05,.1)],P['W'],loc=(x,0,0))
            with grp('ikon',loc=(x,.0,.13),scale=.86): f(P)
        for x in (-4.95,4.95): screw(.14,P['ST'],P['INK'],loc=(x,.0,.05),rot=(0,0,x*9))

def erkely(P):
    z,y=ERK
    slab('erkely',13.6,2.3,.42,.45,.12,P['W'],loc=(0,y,z-.42)); stack('erkelycsik',rr(13.64,2.34,.47),[(0,z-.3),(0,z-.18)],P['B2'],loc=(0,y,0))
    for x in (-5.9,0,5.9): cyl('oszlop',.22,z+2.5,P['ST'],loc=(x,y+.3,-2.9),n=28)
    for x in (-5.2,-2.6,0,2.6,5.2): ring('hely',.72,.8,z+.002,P['B2'],h=.012,n=64,loc=(x,y,0))
    # kapaszkodó hátul
    tube('korlat',path3([(-6.5,y+.95,z),(-6.5,y+.95,z+1.3),(6.5,y+.95,z+1.3),(6.5,y+.95,z)],.4),.09,P['ST'],smooth=False)

def dobok(P):
    """Két fogas henger, egymás felé forognak."""
    for nev,x in (('dob1',-9.3),('dob2',-10.55)):
        with mozgo(nev,loc=(x,0,-.42)):
            rud=[(0,-HZ),(.36,-HZ),(.36,HZ),(0,HZ)]; lathe('mag',rud,P['INK'],rot=(90,0,0),n=24)
            for i in range(9):
                yy=-HZ+.42+i*.745+(.37 if nev=='dob2' else 0)
                if yy>HZ-.1: continue
                pts=[]
                for k in range(9): t=TAU*k/9+i*.35; pts+=[(.5*math.cos(t),.5*math.sin(t)),(.72*math.cos(t+.12),.72*math.sin(t+.12)),(.52*math.cos(t+.4),.52*math.sin(t+.4))]
                sil('fog',[(pts,False)],.3,.03,P['INK'] if i%2 else P['ST2'],loc=(0,yy,0),rot=(90,0,0),res=2)

def kar(P,x=0):
    """Csíkos rúd a szalag fölött, két végén kocsi fut a sínen."""
    with mozgo('sopro',loc=(x,0,0)):
        L=2*HZ+1.1; st=L/15
        o=lathe('rud',[(0,-L/2),(.32,-L/2)]+[(.32,-L/2+st*i) for i in range(1,15)]+[(.32,L/2),(0,L/2)],P['CER'],rot=(90,0,0),loc=(0,0,.5),n=40); multimat(o,[P['CER'],P['INK']],lambda c:1 if int((c.z+L/2)/st)%2==0 else 0)
        for s in (-1,1):
            slab('kocsi',1.5,.86,.62,.24,.1,P['W'],loc=(0,s*4.28,.3)); slab('kocsisav',1.52,.88,.14,.25,.03,P['B2'],loc=(0,s*4.28,.48))
            lathe('gyuru',[(.33,-.09),(.44,-.09,.03),(.44,.09,.03),(.33,.09)],P['B2'],rot=(90,0,0),loc=(0,s*3.78,.5),n=40)
        with mozgo('karlampa',loc=(0,4.28,.92)): lathe('l',[(0,0),(.3,0),(.3,.2,.1),(.16,.42,.12),(0,.42)],mat('karlampa','#6db9e8',.3,coat=.6),n=32)
        with mozgo('karlampa2',loc=(0,-4.28,.92)): lathe('l',[(0,0),(.3,0),(.3,.2,.1),(.16,.42,.12),(0,.42)],mat('karlampa2','#6db9e8',.3,coat=.6),n=32)

def prestalp(P,loc=(0,0,0)):
    """Egy mezőnyi présfej a rúdján."""
    w=MEZO-.14
    with mozgo('prestalp',loc=loc):
        stack('talp',rr(w,w,.55,8),[(.16,0),(0,.1,.06),(0,.62,.1),(.12,.67)],P['CER'])
        # tinta-fehér csíkos szoknya
        n=8; it=[[],[]]
        for i in range(n):
            t=-w/2+.55+(w-1.1)*(i+.5)/n
            for s in (-1,1): it[i%2]+=[(t,s*w/2,.33,(w-1.1)/n,.05,.34)]; it[i%2]+=[(s*w/2,t,.33,.05,(w-1.1)/n,.34)]
        boxes('sotet',it[0],P['INK'])
        stack('gyuru',rr(w-.4,w-.4,.42,8),[(0,.62),(0,.78,.05),(.08,.78)],P['B2']); lathe('nyak',[(0,.76),(.95,.76,.1),(.5,1.12,.2),(.36,1.5,.05),(0,1.5)],P['W'],n=48)
        lathe('rud',[(0,1.4),(.21,1.4),(.21,16),(0,16)],P['W2'],n=28); lathe('karmantyu',[(.21,1.5),(.34,1.5,.05),(.34,1.75,.05),(.21,1.75)],P['B2'],n=36)

def darabok(P,loc=(0,0,0)):
    """A lerepülő darabok, nagyjából 1 egység nagyok, középen az origójuk. A `darab` anyagot a játék a játékos színére festi."""
    D=mat('darab','#dfe9ee',.45); V=mat('darab2','#fbfcfb',.15,coat=.7)
    def hely(i): return (loc[0]+i*1.6,loc[1],loc[2])
    with mozgo('d_agy',loc=hely(0)):
        for s in (-1,1):
            for k,(x,y,z,r) in enumerate(((.24,0,.12,.34),(.22,.3,.05,.3),(.22,-.3,.05,.3),(.4,.08,-.1,.28),(.36,-.3,-.12,.22))): ball('b',r,D,seg=20,loc=(s*x,y,z))
        ball('t',.2,D,seg=16,loc=(0,.3,-.28))
    with mozgo('d_sziv',loc=hely(1)): sil('sz',[([(0,-.55),(-.5,-.05),(-.52,.32),(-.26,.5),(0,.28),(.26,.5),(.52,.32),(.5,-.05)],True)],.42,.18,D,res=5,rot=(90,0,0)); tube('er',[(.1,0,.3),(.16,0,.62),(.36,0,.7)],.09,D)
    with mozgo('d_szem',loc=hely(2)):
        ball('sz',.46,V,seg=28); lathe('ir',[(0,.0),(.24,-.02,.03),(.24,-.1),(0,-.1)],D,loc=(0,-.45,0),rot=(90,0,0),n=28); lathe('pu',[(0,.03),(.12,.02),(.12,-.05),(0,-.05)],P['BLK'],loc=(0,-.45,0),rot=(90,0,0),n=20)
    with mozgo('d_ful',loc=hely(3)):
        sil('f',[([(-.12,-.55),(-.3,-.1),(-.32,.35),(0,.58),(.34,.36),(.3,0),(.1,-.18),(.08,-.5)],True)],.26,.11,D,res=5,rot=(90,0,0)); tube('fb',[(-.14,-.14,.1),(-.02,-.15,.34),(.16,-.15,.22),(.02,-.15,-.02),(.0,-.15,-.2)],.05,V)
    with mozgo('d_kar',loc=hely(4)):
        tube('k',[(-.6,0,-.1),(-.2,0,.08),(.2,0,.05)],.16,D); ball('t',.24,D,seg=20,loc=(.34,0,.05))
        for x,z in ((.56,.24),(.64,.05),(.56,-.14)): ball('u',.11,D,seg=14,loc=(x,0,z))
        ball('u',.1,D,seg=14,loc=(.3,0,.3)); lathe('cs',[(0,0),(.1,0),(.1,.12,.05),(0,.12)],V,loc=(-.6,0,-.1),rot=(0,-70,0),n=16)
    with mozgo('d_lab',loc=hely(5)):
        tube('l',[(-.2,0,.6),(-.18,0,.1),(-.12,0,-.15)],.17,D); ball('f',.26,D,seg=20,loc=(.08,0,-.28),scale=(1.5,.9,.7)); lathe('cs',[(0,0),(.1,0),(.1,.12,.05),(0,.12)],V,loc=(-.2,0,.6),n=16)

def hely(P):
    """Az asztal és a fal: a nagy gép körül otthagyott holmik."""
    Q_=palyaszin(); zoldit(); falszin(Q_,'levendula'); mat('alatet','#c9ebde',.55); mat('alatetvonal','#f1fbf7',.6); mat('alatetvonal2','#97d3bd',.6)
    with grp('hely',loc=(0,0,ASZTAL)):
        pult(P,Q_,front=-16,back=16.2); fal(P,Q_,y=16.8,x0=-36.8,x1=36.8); alatet(P,0,-1.5,33,20)
        H.csatorna(P,34,5,loc=(1.5,16.55,3.4))
        with grp('m',loc=(-9.6,11.6,0),rot=(0,0,8),scale=.82), szinben(LQ='le_barack',LQ2='le_vanilia',B2='barack'): kemcsotarto(P)
        bogre(valt(P,B2='vanilia'),loc=(-2.7,12.2,0),rot=(0,0,8),scale=1.0)
        baleset(P,loc=(11.6,11.6,0),scale=.86,rot=(0,0,-8))
        H.kaktusz(P,loc=(3.2,11.6,0),rot=(0,0,12),scale=.74)
        with grp('j',loc=(-9.6,-9.2,.16),rot=(0,0,11),scale=.42): jegyzet(valt(P,B2='korall'))
        with grp('c',loc=(8.2,-9.0,.42),rot=(0,0,-14),scale=.46): ceruza(valt(P,B3='vanilia2'),L=9.5,rot=(0,90,0),loc=(-4,0,0))
        for x,y,a in ((-15.2,-8.0,72),(12.6,-9.4,20)): gemkapocs(P,P['B3'] if x<0 else P['ST'],loc=(x,y,.24),rot=(0,0,a),scale=.7)

def bogre(P,**k):
    with grp('bogre',**k):
        lathe('test',[(0,0),(1.35,0,.2),(1.5,.35,.3),(1.5,2.9,.07),(1.36,2.9,.05),(1.34,2.3),(0,2.3)],P['CER'],n=96); lathe('talpcsik',[(1.49,.42),(1.515,.42),(1.515,.62),(1.49,.62)],P['B2'],n=96)
        lathe('ital',[(0,2.45),(1.36,2.45)],mat('nemkave','#3f6f86',.08,coat=.8),n=64); tube('ful',path3([(1.4,0,2.35),(2.35,0,2.35),(2.35,0,.85),(1.4,0,.85)],.6),.19,P['CER'],smooth=False)
def baleset(P,**k):
    from kar import baleset as b; b(P,**k)
def elek(name,items,m,bev=.03,**k): return H.elek(name,items,m,bev,**k)

def epit():
    S=reset(); lib.S=S; P=H.hpal(); szalag(P); dobok(P); hely(P); return P
def mozgok(P,x=10.3): kar(P,x); prestalp(P,(0,0,30)); darabok(P,(0,0,30))
def nezet(): jatekkamera(-.6,.9,-.2,21.5,12.1,42,22,tavol=1.12)   # a view.ts `shot` számai
def feny(): laborfeny()

MOZOG={'dob1','dob2','sopro','karlampa','karlampa2','prestalp','d_agy','d_sziv','d_szem','d_ful','d_kar','d_lab'}
def allo(): return {o['mozgo'] for o in lib.S.objects if o.get('mozgo')}-MOZOG

if __name__=='__main__':
    mit=sys.argv[1] if len(sys.argv)>1 else 'proba'
    if mit=='jatek':
        r=dict(szeles=1000,spp=12) if 'kicsi' in sys.argv else {}
        for nev in ('lap','glb'):
            if nev in sys.argv or not {'lap','glb'}&set(sys.argv):
                lib.Q[0]=1 if nev=='lap' else .4; P=epit()
                mozgok(P); nezet(); feny(); jatekba('donto',sut=allo(),mit=(nev,),**r)
    else:
        P=epit(); mozgok(P,-3.5); prestalp_=None
        for i,(x,y) in enumerate(((-6.8,-1.7),(-3.4,1.7),(0,-1.7),(3.4,-1.7),(6.8,1.7),(3.4,1.7))): character(i,'Idle',.1*i,(x*.8+1,y,0),rotz=0)
        nezet(); feny(); kep('donto',kesz=mit=='kesz')
