"""Söprögető (`kar`) = mágneses keverő a nagy középső asztalon, a csempefal előtt.

A modell a játék koordinátáiban épül: a tányér teteje z=0, a közepe az origó. A játékban a tányér minden létszámnál R=6,2. A `kar` (forgó) a +z felé mutat 0 szögnél, mint a játékban.
Futtatás: .venv-blender/bin/python art/labor/kar.py [proba|kesz|glb|jatek] [játékosszám]
"""
from lib import *; import lib
from props import *
from szoba import *
import hatter as H; from szinek import *
R=6.2; TULLOG=.5; ASZTAL=-2.05       # a kiesett itt áll az asztalon (kieses.ts, FLOAT.y)

def teljes(n): return 3.8+.4*n

def gep(P,s=1):
    """Az álló rész: ház, tányér, hátul ferde kezelőpult."""
    with mozgo('gep',scale=(s,s,1)):
        for x,y in ((-4.3,-4.4),(4.3,-4.4),(-4.3,4.3),(4.3,4.3),(-3,8.1),(3,8.1)): lathe('lab',[(0,ASZTAL),(.66,ASZTAL,.07),(.56,-1.7),(0,-1.7)],P['RUB'],loc=(x,y,0),n=40)
        # talp, ház: a kép keverőjének arányai, laposabban
        stack('talp',rr(11.3,11.6,2.15,14),[(.1,-1.88),(0,-1.82,.06),(0,-1.45)],P['B2']); stack('talp2',rr(8.3,4.6,1.0,12),[(.1,-1.88),(0,-1.82,.06),(0,-1.45)],P['B2'],loc=(0,6.75,0))
        prof=[(.28,-1.6),(.04,-1.55,.05),(0,-1.3),(0,-1.17),(.06,-1.14),(.06,-1.07),(0,-1.04)]
        stack('haz',rr(11.7,12.0,2.35,14),prof+[(0,-.6,.36),(.62,-.6)],P['W']); stack('hazbetet',rr(10.6,10.9,1.95,14),[(.02,-.63),(0,-.6),(0,-.57,.02),(.05,-.57)],P['W2'])
        # kezelőpult
        A,B=(6.3,-.5),(8.05,1.42); a=math.atan2(B[1]-A[1],B[0]-A[0]); W=8.6
        sil('pult',[([(5.6,-1.35,.1),(5.6,-.75,.05),(6.05,-.72,.12),(A[0],A[1],.3),(B[0],B[1],.42),(8.95,B[1],.55),(9.15,-1.35,.1)],False)],W,.26,P['W'],rot=(90,0,90))
        with grp('panel',loc=(0,(A[0]+B[0])/2,(A[1]+B[1])/2),rot=(math.degrees(a),0,0)):
            stack('panellap',rr(7.75,2.02,.46),[(0,-.1),(0,.05,.04),(.05,.05)],P['B1'])
            stack('kijelzokeret',rr(3.75,1.34,.34),[(0,0),(0,.13,.05),(.08,.13)],P['W']); stack('kijelzo',rr(3.4,1.0,.22),[(0,.05),(0,.16,.03),(.03,.16)],P['LCD'])
            z=.165
            # fordulatszám: a `szint` x irányban nyúlik (0-1) a mostani tempóval, a `cel` nyíl a következőt mutatja, már a váltás előtt
            boxes('szintalj',[(0,-.12,z-.006,2.9,.46,.01)],mat('lcd2','#1d4453',.2))
            with mozgo('szint',loc=(-1.45,-.12,z)): boxes('szintsav',[(1.45,0,.004,2.9,.46,.01)],P['GLOW'])
            boxes('oszto',[(-1.45+2.9*i/12,-.12,z+.012,.05,.5,.012) for i in range(13)],P['LCD'])
            with mozgo('cel',loc=(-1.45,.16,z)): sil('nyil',[([(0,0),(.17,.26),(-.17,.26)],False)],.02,.003,P['CER'])
            for x in (-2.95,2.95):
                ring('skala',.8,.84,.045,P['B2'],h=.03,loc=(x,0,0),n=72); ticks('osztas',.8,.93,.07,11,.035,P['INK'],a0=-40,a1=220,loc=(x,0,0),skip=lambda i:i>7 and x<0)
            A2=[math.radians(t) for t in range(-40,31,5)]; me=[(.95*math.cos(t),.95*math.sin(t)) for t in A2]+[(.8*math.cos(t),.8*math.sin(t)) for t in reversed(A2)]; sil('piros',[(me,False)],.03,.004,P['INK'],loc=(-2.95,0,.07))
            with mozgo('gomb-fordulat',loc=(-2.95,0,.03),rot=(0,0,-70)): knob(P,.6,.56,teeth=16)
            knob(P,.6,.56,teeth=16,loc=(2.95,0,.03),rot=(0,0,35))
        for s_ in (-1,1): boxes('szellozo',[(s_*4.31,8.35-i*.3,.55-.0*i,.04,.13,.9-.12*i) for i in range(5)],P['RUB'],bev=.02)
        for x in (-4.72,4.72): 
            screw(.23,P['ST'],P['INK'],loc=(x,-4.8,-.55),rot=(0,0,x*13)); 
            screw(.23,P['ST'],P['INK'],loc=(x*1.0,4.85,-.55),rot=(0,0,x*31))
        vonzott(P)
        # tányér: a pereme pont a játék korongja
        lathe('nyak',[(0,-.62),(5.0,-.62),(5.0,-.4),(0,-.4)],P['ST2'])
        lathe('tanyer',[(0,-.45),(R-.5,-.45),(R,-.28,.16),(R,.05,.12),(R-.24,.05,.04),(R-.28,0),(0,0)],P['CER'],n=176)
        ring('gyuru1',R-.62,R-.4,-.002,P['B2'],n=176); ring('gyuru2',3.5,3.55,-.002,P['B2']); ring('gyuru3',1.62,1.66,-.002,P['B2'])
        ticks('beoszt',R-.9,R-.72,.012,72,.04,P['B3'],skip=lambda i:i%6==0,h=.016); ticks('beoszt2',R-1.06,R-.72,.012,12,.08,P['B3'],h=.016)
        for i in range(12):
            t=math.radians(90-30*i); r=R-1.42; text(str(i*30),.36,P['B3'],loc=(r*math.cos(t),r*math.sin(t),.014),rot=(0,0,-30*i+(180 if 3<i<9 else 0)),ex=.004)

def rud(prof,m,n=56,**k): return lathe('rud',prof,m,n=n,rot=(90,0,0),**k)   # a tengelye -y (játékban +z)

def kar(P,full,szog):
    """A forgó: agy, acél belső cső, rajta a csíkos kar. A karnak egy ága van, mint a szabályban; túloldalt rövid ellensúly."""
    L=full+TULLOG; H=.43
    with mozgo('kar',rot=(0,0,szog)):
        lathe('agytalp',[(0,.004),(1.28,.004),(1.24,.14,.07),(1.0,.22,.08),(.95,.3),(0,.3)],P['W'],n=80)
        lathe('agy',[(0,.2),(.95,.2),(.94,1.06,.3),(.5,1.36,.2),(0,1.4)],P['W'],n=80)
        lathe('agygyuru',[(.9,.9),(1.0,.9,.03),(.97,1.04,.03),(.86,1.04)],P['INK'],n=80)
        with mozgo('lampa',loc=(0,0,1.36)): lathe('agysapka',[(0,0),(.62,0),(.56,.2,.08),(0,.2)],mat('lampa','#6db9e8',.3,coat=.6),n=56)   # váltás előtt villog
        # csonk, belső cső a 2-6 játékos jeleivel
        rud([(.0,.6),(.4,.6),(.4,1.02,.05),(.3,1.06),(0,1.06)],P['B2'],loc=(0,0,H)); rud([(0,.8),(.215,.8),(.215,4.3),(0,4.3)],P['ST'],loc=(0,0,H),n=40)
        for i in range(1,5): rud([(.2,1.22+.4*i-.025),(.222,1.22+.4*i-.025),(.222,1.22+.4*i+.025),(.2,1.22+.4*i+.025)],P['INK'],loc=(0,0,H),n=40)
        # ellensúly
        rud([(0,-1.2),(.2,-1.2),(.2,-.8),(0,-.8)],P['ST'],loc=(0,0,H),n=32); stack('ellensuly',knurl(.37,18,.035),[(.06,-1.62),(0,-1.56,.04),(0,-1.18,.04),(.06,-1.12)],P['B2'],rot=(90,0,0),loc=(0,0,H),ang=50)
        with mozgo('karveg',loc=(0,-(L-(R+TULLOG)),H)):
            E=R+TULLOG; r=.32; st=.5; e0=E-.62
            pr=[(0,E-3.9),(.24,E-3.9),(r,E-3.9)]+[(r,e0-st*i) for i in range(6,-1,-1)]+[(r*math.cos(t*math.pi/20),E-r+r*math.sin(t*math.pi/20)) for t in range(0,11)]
            o=rud(pr,P['CER']); multimat(o,[P['CER'],P['INK']],lambda c: 1 if e0-6*st<c.z<e0 and int((e0-c.z)/st)%2==0 and math.hypot(c.x,c.y)>r*.9 else 0)
            rud([(.3,E-4.0),(.41,E-4.0,.04),(.41,E-3.62,.04),(.3,E-3.62)],P['B2'],loc=(0,0,0))
            with grp('szorito',loc=(0,-(E-3.81),.36)): cyl('szar',.06,.16,P['ST'],n=20,b=.01); stack('szarnyas',knurl(.17,10,.03),[(.02,.12),(0,.15,.02),(0,.3,.03),(.03,.33)],P['W'],ang=50)
        suhintas(P,full)

def suhintas(P,full):
    """A kar húzta csík a tányéron, a forgóval együtt fordul. A kar a szög növekedésével halad, a csík mögötte van.
    Nem áttetsző: szeletenként olvad a tányér színébe, a beosztás fölötte marad."""
    k=full/R; N=44 if Q[0]>=1 else 16; a_,b_=lin('#4ba7e0'),lin('#f6fafb')
    with mozgo('suhintas'):
        for i in range(N):
            vs=[]; fs=[]
            for (ra,rb),ln in zip(((1.75,2.45),(2.65,3.75),(3.95,5.4)),(105,135,120)):
                for h in (2*i,2*i+1):
                    j=len(vs)
                    for g in (h,h+1): a=math.radians(-90-3-ln*g/N/2); w=(rb-ra)*.5*(1-.6*g/N/2)*k; mid=(ra+rb)/2*k; vs+=[((mid-w)*math.cos(a),(mid-w)*math.sin(a),.007),((mid+w)*math.cos(a),(mid+w)*math.sin(a),.007)]
                    fs.append((j+2,j+3,j+1,j))
            me=bpy.data.meshes.new('s'); me.from_pydata(vs,[],fs); add('suhintas_szelet',me,m=mat(f'suhintas{i}',[y+(x-y)*(1-i/N)**1.15 for x,y in zip(a_,b_)],.18,coat=.5))

# ------------------------------------------------------------------ helyszín
def iranytu(P,szog,**k):
    """Iránytű: a mutatója a keverő mágnese után fordul."""
    with grp('iranytudoboz',**k):
        lathe('haz',[(0,0),(1.2,0,.08),(1.25,.4,.12),(1.05,.48,.05),(1.02,.36),(0,.36)],P['ST'],n=80); lathe('szamlap',[(0,.37),(1.01,.37)],P['CER'],n=64)
        ticks('osz',.82,.95,.375,24,.03,P['INK'],skip=lambda i:i%6==0,h=.01)
        for i,c in enumerate('ÉKDN'): 
            t=math.radians(90-90*i); text(c,.3,P['B3'],loc=(.72*math.cos(t),.72*math.sin(t),.38),font='tabla',ex=.003)
        with mozgo('iranytu',loc=(0,0,.44),rot=(0,0,szog)):
            sil('tu1',[([(-.13,0),(.13,0),(0,-.62)],False)],.03,.005,P['INK']); sil('tu2',[([(-.13,0),(.13,0),(0,.62)],False)],.03,.005,P['B2']); cyl('tutengely',.08,.06,P['ST'],n=24,b=.02)
        lathe('uveg',[(0,.56),(.7,.53),(1.04,.46)],P['G2'],n=64); torus('ful',.24,.06,P['ST'],loc=(0,1.42,.2),n=32)

def palca(P,l=1.5,r=.2,**k):
    """Tartalék keverőbot."""
    c=[(r*math.sin(t*math.pi/16),-l/2+r-r*math.cos(t*math.pi/16)) for t in range(0,9)]; lathe('palca',c+[(a,-b) for a,b in reversed(c)],P['CER'],n=32,**k); 
def palcagyuru(P,l=1.5,r=.2,**k): lathe('palcagyuru',[(r-.02,-.12),(r+.045,-.08,.03),(r+.045,.08,.03),(r-.02,.12)],P['CER'],n=32,**k)

def bogre(P,**k):
    """Főzőpohárból ivott valami."""
    with grp('bogre',**k):
        lathe('test',[(0,0),(1.35,0,.2),(1.5,.35,.3),(1.5,2.9,.07),(1.36,2.9,.05),(1.34,2.3),(0,2.3)],P['CER'],n=96); lathe('talpcsik',[(1.49,.42),(1.515,.42),(1.515,.62),(1.49,.62)],P['B2'],n=96)
        lathe('ital',[(0,2.45),(1.36,2.45)],mat('nemkave','#3f6f86',.08,coat=.8),n=64)
        tube('ful',path3([(1.4,0,2.35),(2.35,0,2.35),(2.35,0,.85),(1.4,0,.85)],.6),.19,P['CER'],smooth=False)
        text_iv('NEM KÁVÉ',.5,P['INK'],1.51,1.55)
def text_iv(s,size,m,r,z,a0=-90,sp=.62):
    """Felirat hengerpaláston, betűnként."""
    w=[size*(.34 if c in 'I1 ' else sp) for c in s]; x=-sum(w)/2
    for c,q_ in zip(s,w):
        t=(x+q_/2)/r; x+=q_
        if c!=' ': text(c,size,m,loc=(r*math.cos(math.radians(a0)+t),r*math.sin(math.radians(a0)+t),z),rot=(90,0,math.degrees(t)+a0+90),font='tabla',ex=.006)

def baleset(P,**k):
    """Lapozós asztali tábla: balesetmentes napok, 0."""
    with grp('baleset',**k), grp('dontve',loc=(0,0,1.42),rot=(-20,0,0)):
        sil('tamasz',[([(0,1.2,.1),(1.9,-1.55,.2),(1.6,-1.55,.1),(0,.7,.05)],False)],3.2,.05,P['ST'],rot=(90,0,90))
        slab('lap',7.4,2.7,.22,.36,.08,P['W'],rot=(90,0,0)); stack('sav',rr(7.0,2.3,.24),[(0,.21),(0,.235)],P['B3'],rot=(90,0,0)); stack('belso',rr(6.86,2.16,.18),[(0,.22),(0,.245)],P['CER'],rot=(90,0,0))
        text('BALESETMENTES',.56,P['INK'],loc=(-1.05,-.25,.42),rot=(90,0,0),font='tabla',ex=.004); text('NAPOK SZÁMA',.56,P['INK'],loc=(-1.05,-.25,-.36),rot=(90,0,0),font='tabla',ex=.004)
        with grp('lapszam',loc=(2.45,-.24,-.05),rot=(90,0,0)):
            stack('szamlap',rr(1.35,1.75,.16),[(0,0),(0,.12,.04),(.04,.12)],P['INK']); boxes('csik',[(0,0,.122,1.35,.03,.01)],P['LCD']); text('0',1.45,P['CER'],loc=(0,-.04,.125),font='tabla',ex=.004)
            for x in (-.35,.35): torus('gyuru',.15,.035,P['ST'],loc=(x,.88,.05),rot=(0,90,0),n=28)

def konnektor(P,**k):
    with grp('konnektor',**k):
        slab('keret',4.2,2.2,.2,.3,.08,P['W'],rot=(90,0,0))
        for x in (-1,1):
            lathe('tal',[(.78,.2),(.78,.26,.03),(.68,.26),(.64,.05),(0,.05)],P['W2'],loc=(x,0,0),rot=(90,0,0),n=64)
            for s in (-.2,.2): cyl('lyuk',.07,.02,P['INK'],loc=(x+s,-.05,0),rot=(90,0,0),n=20,b=0.001)
        with grp('dugasz',loc=(1,-.1,0),rot=(90,0,0)): lathe('dug',[(0,0),(.62,0,.05),(.62,.35,.08),(.34,.62,.12),(.26,1.15,.08),(0,1.15)],P['RUB'],n=48)

def cimke(P,s,w,h,size,**k):
    with grp('cimke',**k): slab('lap',w,h,.02,.08,.005,mat('papir','#fbfdfe',.75)); text(s,size,P['INK'],loc=(0,-.02,.022),font='tabla',ex=.002)

def hatter(P,szog):
    """A nagy középső asztal: alátét, mérés közben otthagyott holmik, mögötte a csempefal."""
    Q_=palyaszin(); rnd=random.Random(8); zoldit(); falszin(Q_,'feher'); mat('alatet','#c9ebde',.55); mat('alatetvonal','#f1fbf7',.6); mat('alatetvonal2','#97d3bd',.6)
    with grp('hatter',loc=(0,0,ASZTAL-.17)):
        pult(P,Q_,front=-16,back=12.7); fal(P,Q_,y=13.3,x0=-32.2,x1=68.0); alatet(P,0,-.6,27.4,20.4)
        # hátul balra: kémcsövek, tábla, bögre
        with grp('m',loc=(-12.7,9.8,.05),rot=(0,0,9),scale=.7), szinben(LQ='le_barack',LQ2='le_levendula',B2='levendula'): kemcsotarto(P)
        baleset(P,loc=(10.6,10.4,.05),scale=.88,rot=(0,0,-9))
        bogre(valt(P,B2='korall'),loc=(-6.9,10.4,.05),rot=(0,0,8),scale=.92)
        # hátul jobbra: konnektor, a gép kábele, főzőpohár a tartalék keverővel
        H.csatorna(P,34,5,loc=(.4,13.05,2.75))
        tube('kabel',[(3.4,9.0,1.0),(3.7,9.7,.6),(4.7,10.2,.22),(6.0,9.7,.2),(7.0,10.6,.3),(7.2,11.2,1.4),(7.2,11.35,2.5),(7.2,11.7,2.75)],.14,P['RUB']); lathe('dugasz',[(0,0),(.55,0,.05),(.55,.3,.08),(.3,.55,.12),(.22,1.0,.06),(0,1.0)],P['RUB'],n=48,loc=(7.2,12.3,2.75),rot=(90,0,0))
        H.kaktusz(P,loc=(14.9,7.3,.05),rot=(0,0,12),scale=.56)
        # jobbra: jegyzőkönyv, ceruza
        with grp('j',loc=(11.7,2.6,.17),rot=(0,0,-9),scale=.45): jegyzet(valt(P,B2='korall'))
        with grp('c',loc=(11.7,5.6,.42),rot=(0,0,-14),scale=.5): ceruza(valt(P,B3='vanilia2'),L=9.5,rot=(0,90,0),loc=(-4,0,0))
        # elöl: iránytű, tartalék botok csészében, a géphez vándorolt gemkapcsok
        iranytu(P,szog-14,loc=(9.9,-1.9,.17),rot=(0,0,0))
        petri(P,1.55,loc=(-9.9,-2.1,.17))
        for x,y,a,z in ((-.35,.3,20,.3),(.4,-.15,75,.3),(-.2,-.55,-25,.3)): palca(P,1.35,.19,loc=(-9.9+x,-2.1+y,.17+z),rot=(90,0,a)); palcagyuru(P,1.35,.19,loc=(-9.9+x,-2.1+y,.17+z),rot=(90,0,a))
        cimke(P,'TARTALÉK',1.9,.55,.36,loc=(-9.9,-4.15,.17),rot=(0,0,5))
        H.csipesz(P,loc=(-8.4,-5.9,.17),rot=(0,0,-72),scale=.4); H.cetli(valt(P,B1='vanilia'),'HA JÖN,\nUGORJ!',s=3.1,loc=(10.3,-5.2,.17),rot=(0,0,-8),scale=.76); H.papirkupac(P,7,loc=(-16.2,1.2,.05),rot=(0,0,11),scale=.62)
        for x,y,a in ((-11.6,3.4,72),(-10.6,1.3,95),(-9.9,5.6,48),(-12.2,6.1,35)): gemkapocs(P,P['ST'] if x>-11 else P['B3'],loc=(x,y,.24),rot=(0,0,a),scale=.72)

def vonzott(P):
    """Gemkapcsok, amiket a mágnes a gép oldalához húzott."""
    for x,y,z,rx,ry,rz in ((-5.93,-1.2,-1.02,90,18,90),(-5.93,.1,-1.2,90,-35,90),(-5.96,-2.3,-1.3,90,70,90)): gemkapocs(P,P['ST'],loc=(x,y,z),rot=(rx,ry,rz),scale=.6)

def epit(n=6,szog=0):
    S=reset(); lib.S=S; P=H.hpal(); full=teljes(n); s=full/R
    gep(P,s); kar(P,full,szog); hatter(P,szog)
    return S,P,full

def J(th,r): t=math.radians(th); return (r*math.sin(t),-r*math.cos(t))
def alanyok(full):
    """Játék közbeni pillanat: a kar balra jár. Az egyik lekési, a másik átugorja, a többi várja."""
    def a(i,akcio,f,th,r,z,nez,tilt=(0,0)): character(i,akcio,f,(*J(th,r),z),rotz=nez,tilt=tilt)
    k=full/R
    a(2,'Jump',.7,-69,3.5*k,1.12,20); a(3,'Hit',.5,-64,7.9*k,1.5,48,(12,-24)); a(0,'Jump',.35,-20,4.4*k,.5,-4); a(1,'Idle',.3,38,4.5*k,0,-22); a(5,'Win',.35,100,3.9*k,0,-26)
    x,y=J(118,full+1.9); character(4,'Idle',.6,(x,y,ASZTAL),rotz=math.degrees(math.atan2(-x,9+y)))

MOZOG={'kar','lampa','iranytu','szint','cel','gomb-fordulat','suhintas'}   # a játékban csak ezek mozognak, a többi a képbe sül
def allo(): return {o['mozgo'] for o in lib.S.objects if o.get('mozgo')}-MOZOG

if __name__=='__main__':
    mit=sys.argv[1] if len(sys.argv)>1 else 'proba'; n=int(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2].isdigit() else 6
    if mit=='jatek':
        probal=dict(szeles=1000,spp=12) if 'kicsi' in sys.argv else {}
        # A csíkot a játék maga rajzolja, a tempóhoz igazítva.
        for nev in ('lap','glb'):
            if nev in sys.argv or not {'lap','glb'}&set(sys.argv):
                lib.Q[0]=1 if nev=='lap' else .4; epit(6,0); jatekkamera(0,.75,0,2*R+7,1.5*R+3.4,30,24,tavol=1.15,fordul=-32); laborfeny(); jatekba('kar',sut=allo(),kihagy=('alany','kepi','suhintas'),mit=(nev,),**probal)
    elif mit=='glb': lib.Q[0]=.45; epit(6,0); kiir('kar')
    else:
        S,P,full=epit(n,-72); alanyok(full); jatekkamera(0,.75,0,2*full+7,1.5*full+3.4,30,24,tavol=1.15,fordul=-32); laborfeny(); kep('kar' if n==6 else f'kar-{n}',kesz=mit=='kesz')
