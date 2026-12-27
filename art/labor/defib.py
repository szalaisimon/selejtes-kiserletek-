"""Defibrillátor (`defib`) = műtőasztal pontosan felülről, a műtőlámpa szemszögéből.

Középen egy óriási szív a gépében, köréje csillag alakban a hat ágy. A modell a játék koordinátáiban épül. Futtatás a projekt gyökeréből:
.venv-blender/bin/python art/labor/defib.py [proba|kesz] | jatek [lap|glb] [kicsi]
Mozgó részek: `sziv` (közepe az origója), `keret` (egy ágy színes kerete, +x felé fekszik), `monkeret` (monitor színes kerete), `lapat` (egy defibrillátor-lapát), `csont` (csontváz, áll, mint egy alany).
A `szin` anyagot a játék a játékos színére festi.
"""
from lib import *; import lib
from props import *
import hatter as H; from szinek import *
# Ezek a számok a state.ts-ben is ugyanezek.
IRANY=(120,60,-120,-60,180,0); AGY=dict(r0=2.62,r1=6.02,w=2.1,z=1.0)
MON=((-5.95,3.8),(5.95,3.8),(-5.95,-3.8),(5.95,-3.8),(-8.15,0),(8.15,0)); MW,MH,MZ=3.3,1.9,1.15
GEPR=2.3; GEPZ=1.55

def agy(P,i):
    r0,r1,w,z=AGY['r0'],AGY['r1'],AGY['w'],AGY['z']; L=r1-r0; cx=(r0+r1)/2
    with grp('agy',rot=(0,0,IRANY[i])):
        cyl('lab',.62,.16,P['W2'],loc=(cx,0,0),n=48); cyl('lab2',.3,z-.3,P['ST'],loc=(cx,0,.1),n=32)
        for a in (45,135,225,315): lathe('kerek',[(0,0),(.17,0,.05),(.17,.2,.05),(0,.2)],P['RUB'],loc=(cx+1.15*math.cos(math.radians(a))*1.05,.82*math.sin(math.radians(a))*1.1,0),n=24)
        slab('vaz',L,w,.22,.34,.07,P['B2'],loc=(cx,0,z-.5)); slab('test',L-.16,w-.16,.24,.3,.08,P['W'],loc=(cx,0,z-.3))
        slab('matrac',L-.5,w-.5,.2,.24,.09,mat('matrac','#dcedf7',.7),loc=(cx,0,z-.1)); slab('fejparna',.62,1.2,.16,.2,.08,mat('parna','#f7fbfd',.8),loc=(r1-.66,0,z+.06))
        for s in (-1,1):
            tube('korlat',path3([(cx-1.0,s*(w/2-.02),z-.28),(cx-1.0,s*(w/2+.17),z-.2),(cx+1.0,s*(w/2+.17),z-.2),(cx+1.0,s*(w/2-.02),z-.28)],.12),.045,P['ST'],smooth=False)
        for x in (r0+.5,): boxes('szij',[(x,0,z+.1,.16,w-.42,.03)],P['B2'],bev=.01)

def monitor(P,i):
    x,y=MON[i]; a=math.radians(IRANY[i]); r=AGY['r1']-.3; tx,ty=r*math.cos(a),r*math.sin(a)
    tube('kar',path3([(tx,ty,.7),((tx+x)/2,y if abs(y)>.1 else ty,.72),(x,y,.72)],.4),.13,P['ST'],smooth=False)
    with grp('monitor',loc=(x,y,0)):
        slab('haz',MW,MH,.5,.3,.1,P['W'],loc=(0,0,MZ-.5)); slab('hat',MW-.5,MH-.4,.4,.2,.05,P['B2'],loc=(0,0,MZ-.8))
        stack('lcd',rr(MW-.34,MH-.34,.18),[(0,MZ-.02),(0,MZ+.012)],P['LCD'])
        g=mat('racs','#1c4453',.4); boxes('racs',[(-MW/2+.45+k*.4,0,MZ+.014,.014,MH-.5,.003) for k in range(7)]+[(0,-.5+k*.333,MZ+.014,MW-.5,.014,.003) for k in range(4)],g)

def gep(P):
    """A szív gépe: kerek kád, peremén nyolc lámpahely, köréje futó csövek."""
    R=GEPR; Z=GEPZ
    lathe('kad',[(1.92,.5),(1.92,Z-.05,.06),(2.0,Z,.04),(R-.06,Z,.1),(R,Z-.18,.1),(R,.5,.1),(R+.18,.3,.1),(R+.18,0)],P['W'],n=160)
    lathe('gallér',[(R-.01,.62),(R+.05,.62,.02),(R+.05,.9,.02),(R-.01,.9)],P['B2'],n=160)
    lathe('fenek',[(0,.42),(1.93,.42)],mat('kadfenek','#6fb4da',.5),n=96); lathe('viz',[(0,.62),(1.93,.62)],P['VIZ'],n=96)
    for k in range(8):
        t=math.radians(90-k*45); x,y=2.13*math.cos(t),2.13*math.sin(t); lathe('foglalat',[(.0,Z-.01),(.15,Z-.01),(.15,Z+.03,.015),(.105,Z+.03),(.105,Z+.012),(0,Z+.012)],P['B2'],loc=(x,y,0),n=32); 
    for k in range(6):
        t=math.radians(30+60*k); c,s=math.cos(t),math.sin(t)
        tube('cso',[(R*c*.98,R*s*.98,.75),((R+.45)*c,(R+.45)*s,.7),((R+1.15)*c-.25*s,(R+1.15)*s+.25*c,.2),((R+2.1)*c+.2*s,(R+2.1)*s-.2*c,.14)],.13,szin('korall1') if k%2 else P['SZIL']); lathe('csatl',[(0,0),(.22,0,.05),(.22,.3,.05),(0,.3)],P['ST'],loc=(R*c,R*s,.75),rot=(0,90,math.degrees(t)),n=32)

def kabelek(P):
    """Ágyanként egy kábel a géptől a monitorig, elegánsan hanyagul."""
    for i,(x,y) in enumerate(MON):
        a=math.radians(IRANY[i]+(20 if x*y>0 or i==4 else -20)); r=GEPR+.1
        q=[(r*math.cos(a),r*math.sin(a),.4),((r+.9)*math.cos(a),(r+.9)*math.sin(a),.08)]
        if i<4: q+=[(x*.62+(.55 if x>0 else -.55),y*.36,.08),(x*.93,y*.5,.08),(x*.98,y-math.copysign(.8,y),.3)]
        else: q+=[(x*.55,1.55 if x>0 else -1.55,.08),(x*.78,1.75 if x>0 else -1.75,.08),(x*.93,.9 if x>0 else -.9,.3)]
        tube('kabel',q,.055,P['INK'] if i%2 else P['B3'],res=14)

def sziv(P,loc=(0,0,0)):
    """Rajzfilmes, de anatómiailag majdnem rendes szív, hanyatt fekszik, a csúcsa balra lent."""
    M=mat('szivhus','#f0a39b',.3,coat=.45); M2=mat('szivpitvar','#e58f8c',.32,coat=.4); K=P['B2']; F=mat('szivzsir','#fbe7c9',.45,coat=.2)
    def ho(name,c,s,m,rz=0,seg=48): return ball(name,1,m,seg=seg,loc=c,scale=s,rot=(0,0,rz))
    with mozgo('sziv',loc=loc):
        with grp('b',rot=(0,0,-14)):
            # kamrák: egy lekerekített csepp, hálóból
            def b(bm):
                bmesh.ops.create_uvsphere(bm,u_segments=q(56)//2*2,v_segments=q(56)//4*2,radius=1)
                for v in bm.verts:
                    x,y,z=v.co; t=(1-y)/2; w=1.18*(1-.52*t**1.7); v.co=(x*w+.32*t*t+.05*math.sin(3*y),y*1.42-.12,z*.78*(1-.25*t))
            join_mesh('kamra',b,M)
            ho('pj',(-.86,.78,.1),(.62,.58,.5),M2,20); ho('pb',(.9,.86,.05),(.55,.5,.45),M2,-20)
            ho('ful',(-.56,.92,.42),(.36,.24,.2),M2,30,24); ho('ful2',(.72,.8,.4),(.34,.2,.18),M2,-35,24)
            # főerek
            tube('aorta',[(-.1,.7,.4),(-.12,1.25,.55),(.25,1.62,.5),(.75,1.5,.2),(.95,1.2,-.2)],.27,K,res=12); 
            for x,y,dx in ((-.05,1.55,-.12),(.22,1.68,.02),(.48,1.62,.14)): tube('ag',[(x,y,.5),(x+dx,y+.42,.52)],.1,K); torus('agv',.1,.035,P['W'],n=24,k2=8,loc=(x+dx,y+.42,.52),rot=(90,0,0))
            tube('tudo',[(.35,.55,.55),(.2,1.0,.72),(-.3,1.28,.66),(-.72,1.22,.4)],.21,P['B1'],res=12); tube('vena',[(-.85,.9,.2),(-.86,1.5,.15),(-.84,1.8,.1)],.2,P['B3']); torus('venav',.2,.05,P['W'],n=32,k2=8,loc=(-.84,1.8,.1),rot=(90,0,0))
            # koszorúerek
            tube('kosz1',[(.2,.62,.62),(.12,.1,.78),(.2,-.45,.72),(.32,-1.0,.5)],.055,P['B3'],radii=[1.2,1,.8,.4]); tube('kosz2',[(.12,.1,.78),(-.3,-.15,.7),(-.55,-.5,.48)],.045,P['B3'],radii=[1,.8,.4]); tube('kosz3',[(.16,-.2,.76),(.55,-.4,.56),(.72,-.75,.3)],.04,P['B3'],radii=[1,.8,.4])
            tube('zsir',[(-.75,.5,.5),(-.2,.45,.7),(.35,.5,.66),(.85,.52,.42)],.1,F)
            # öltés és ragtapasz: selejt, azért működik
            tube('heg',[(-.78,-.1,.5),(-.42,-.42,.66),(-.08,-.86,.55)],.03,P['INK'])
            for x,y,z in ((-.66,-.2,.57),(-.42,-.42,.67),(-.22,-.68,.62)): tube('olt',[(x-.13,y-.1,z),(x,y,z+.03),(x+.13,y+.1,z)],.03,P['INK'])

def keret(P,loc=(0,0,0)):
    """Egy ágy színes kerete, a +x irányú ágyra illik."""
    S_=mat('szin','#ff4d4d',.45); r0,r1,w,z=AGY['r0'],AGY['r1'],AGY['w'],AGY['z']; L=r1-r0
    with mozgo('keret',loc=loc):
        f=rr(L-.1,w-.1,.32); g=rr(L-.42,w-.42,.22); cx=(r0+r1)/2
        def b(bm):
            for zz,flip in ((0,1),):
                a=[bm.verts.new((x+cx,y,z-.06)) for x,y in f(0)]; a2=[bm.verts.new((x+cx,y,z+.03)) for x,y in f(.03)]; c=[bm.verts.new((x+cx,y,z+.03)) for x,y in g(-.02)]; d=[bm.verts.new((x+cx,y,z-.06)) for x,y in g(0)]; n=len(a)
                for u,v in ((a,a2),(a2,c),(c,d)):
                    for i in range(n): bm.faces.new((u[i],u[(i+1)%n],v[(i+1)%n],v[i]))
        join_mesh('k',b,S_)
        slab('takaro_csik',.34,w-.5,.05,.05,.02,S_,loc=(r0+.98,0,z+.1))
def monkeret(P,loc=(0,0,0)):
    S_=mat('szin','#ff4d4d',.45)
    with mozgo('monkeret',loc=loc):
        f=rr(MW-.06,MH-.06,.28); g=rr(MW-.32,MH-.32,.19)
        def b(bm):
            a=[bm.verts.new((x,y,-.03)) for x,y in f(0)]; a2=[bm.verts.new((x,y,.05)) for x,y in f(.02)]; c=[bm.verts.new((x,y,.05)) for x,y in g(0)]; d=[bm.verts.new((x,y,-.03)) for x,y in g(0)]; n=len(a)
            for u,v in ((a,a2),(a2,c),(c,d)):
                for i in range(n): bm.faces.new((u[i],u[(i+1)%n],v[(i+1)%n],v[i]))
        join_mesh('k',b,S_)
def lapat(P,loc=(0,0,0)):
    """Defibrillátor-lapát felülről: talp, nyél, gomb. A talpa +x felé néz, erre csap a mellkasra."""
    S_=mat('szin','#ff4d4d',.45)
    with mozgo('lapat',loc=loc):
        with grp('t',rot=(0,90,0)): stack('talp',rr(.62,.78,.2),[(0,-.02),(0,.12,.04)],P['ST'],loc=(0,0,.0)); stack('hat',rr(.54,.68,.2),[(0,-.2,.06),(0,0)],P['W'])
        tube('nyel',path3([(-.16,-.24,.1),(-.52,-.24,.16),(-.52,.24,.16),(-.16,.24,.1)],.16),.115,S_,smooth=False); lathe('gomb',[(0,0),(.09,0),(.09,.06,.03),(0,.06)],P['INK'],loc=(-.52,0,.27),n=20)
def csont(P,loc=(0,0,0)):
    """Röntgenkép: sötét paca, benne világos csontok. Áll, -y felé néz, 2,3 magas."""
    D=mat('rontgen','#17323d',.6,emit=.0); C=mat('csontfeny','#f4fdff',.5,emit=.6)
    def z(name,pts,t,m,y): return sil(name,[(pts,True)],t,.02,m,res=6,rot=(90,0,0),loc=(0,y,0))
    with mozgo('csont',loc=loc):
        z('test',[(-.35,-.02),(-.5,.35),(-.72,.7),(-1.05,1.05),(-.98,1.25),(-.68,1.15),(-.82,1.7),(-.6,2.25),(0,2.45),(.6,2.25),(.82,1.7),(.68,1.15),(.98,1.25),(1.05,1.05),(.72,.7),(.5,.35),(.35,-.02),(.12,.1),(0,.25),(-.12,.1)],.1,D,0)
        sil('kop',[([(-.46,1.62),(-.5,2.0),(-.28,2.28),(.28,2.28),(.5,2.0),(.46,1.62),(.27,1.52),(.24,1.32),(-.24,1.32),(-.27,1.52)],True),(circ(-.21,1.82,.14,16),False),(circ(.21,1.82,.14,16),False),([(0,1.68),(-.06,1.57),(.06,1.57)],False)],.08,.015,C,res=5,rot=(90,0,0),loc=(0,-.09,0))
        boxes('fogak',[(x,-.14,1.41,.02,.02,.13) for x in (-.14,-.05,.05,.14)],D)
        boxes('gerinc',[(0,-.09,.55+k*.13,.13,.07,.09) for k in range(6)],C)
        for k in range(3): 
            w=.42-.05*k; tube('borda',[(-w,-.09,1.1-k*.2),(-w*.6,-.1,1.19-k*.2),(0,-.1,1.16-k*.2),(w*.6,-.1,1.19-k*.2),(w,-.09,1.1-k*.2)],.045,C)
        sil('medence',[([(-.32,.5),(-.2,.36),(0,.4),(.2,.36),(.32,.5),(.12,.52),(0,.48),(-.12,.52)],True)],.07,.01,C,res=4,rot=(90,0,0),loc=(0,-.09,0))
        for s in (-1,1):
            for a,b_ in (((s*.2,.36),(s*.3,.06)),((s*.5,1.02),(s*.92,1.14))):
                tube('cs',[(a[0],-.09,a[1]),(b_[0],-.09,b_[1])],.05,C); [ball('v',.075,C,seg=12,loc=(p[0]+d,-.09,p[1])) for p in (a,b_) for d in (-.03,.05)]

def hely(P):
    """A műtőasztal: kék lepedő, rajta óriási eszközök, minden felülről olvasható."""
    boxes('pult',[(0,0,-.5,90,60,.6)],P['PAD'])
    # steril lepedő gyűrődéssel, közepén csillagminta
    with grp('lepel'):
        slab('lepedo',31,20.5,.14,1.2,.05,mat('lepedo','#e6e2f7',.75),loc=(0,0,-.2)); stack('szegely',rr(30.2,19.7,1.0),[(0,-.07),(0,-.055)],mat('szegely','#f4f2fd',.7)); stack('kozep',rr(29.7,19.2,.9),[(0,-.06),(0,-.045)],mat('lepedo','#e6e2f7',.75))
        F1=mat('minta','#f1effb',.75); lathe('kor',[(0,-.046),(3.4,-.046),(3.4,-.036),(0,-.036)],F1,n=160)
        for a in IRANY:
            with grp('sugar',rot=(0,0,a)): stack('s',rr(4.6,2.75,.6),[(0,-.044),(0,-.034)],F1,loc=(4.5,0,0))
    # felső és alsó sáv: szerszámok
    H.vesetal(P,loc=(.1,4.9,0),rot=(0,0,176),scale=.3)
    with grp('also',loc=(0,-5.2,0)): H.stopper(P,rot=(0,0,12),scale=.42)
    # oldalt: kiterített szerszámok
    M=mat('kendo','#bfe8da',.8)
    for s,y in ((-1,2.35),(1,-2.35)): stack('kendo',rr(4.9,2.2,.25),[(0,-.045),(0,-.02,.01)],M,loc=(s*9.6,y,0),rot=(0,0,s*3)); stack('kendoszeg',rr(4.6,1.9,.2),[(0,-.02),(0,-.014)],mat('kendo2','#e4f7f0',.7),loc=(s*9.6,y,0),rot=(0,0,s*3))
    H.szike(P,5,loc=(-9.5,2.85,.05),rot=(0,0,4),scale=.8); H.csipesz(P,5,loc=(-9.5,2.0,.05),rot=(0,0,1),scale=.8)
    H.ollo(P,L=5.4,nyil=22,loc=(9.5,-2.4,.08),rot=(0,0,92),scale=.62)
    H.fecskendo(valt(P,LQ='le_barack',LQ2='le_barack',B2='barack'),L=5,loc=(9.6,2.65,.3),rot=(0,0,-14),scale=.55); H.rongy(valt(P,RONGY=szin('vanilia',.9,0)),3.2,2.6,loc=(-9.9,-2.75,.0),rot=(0,0,12),scale=.8)
    for x,y,r in ((-8.6,-1.95,.34),(-10.2,-1.7,.26),(8.6,1.95,.3)): lathe('vattagomb',[(0,0),(r,.1,.2),(r*.9,r*1.5,.2),(0,r*1.7)],P['VATTA'],loc=(x,y,0),n=24)
    zoldit(); H.jegyzet(valt(P,B2='vanilia'),cim='MŰTÉTI NAPLÓ',pecset='ÉL?',loc=(-13.4,5.6,-.1),rot=(0,0,10),scale=.5); H.befott(P,n=7,color='#fac3b8',loc=(13.0,5.4,-.1),scale=.7); H.preparatum(P,'szemek',loc=(-13.2,-5.6,-.1),scale=.62); H.bogre(valt(P,B2='korall',B3='korall2'),loc=(13.1,-5.9,-.1),rot=(0,0,20),scale=.7)
    H.kesztyusdoboz(P,loc=(0,-11,-.2),scale=.6); H.vonalzo(P,14,loc=(-4.5,9.6,-.1),rot=(0,0,3),scale=.7)

def epit():
    S=reset(); lib.S=S; P=H.hpal(); hely(P); gep(P); kabelek(P)
    for i in range(6): agy(P,i); monitor(P,i)
    return P
def mozgok(P,proba=False):
    sziv(P,(0,0,1.0)); d=(0,0,0) if proba else (0,0,40); keret(P,d); monkeret(P,(MON[5][0],0,MZ) if proba else (6,0,40)); lapat(P,(4.4,1.3,1.8) if proba else (12,0,40)); csont(P,(0,-30,30))
def nezet(): jatekkamera(0,1,-.25,21.6,12.15,90,20,tavol=1.1)   # a view.ts `shot` számai
def feny(): laborfeny()
MOZOG={'sziv','keret','monkeret','lapat','csont'}
def allo(): return {o['mozgo'] for o in lib.S.objects if o.get('mozgo')}-MOZOG

if __name__=='__main__':
    mit=sys.argv[1] if len(sys.argv)>1 else 'proba'
    if mit=='jatek':
        r=dict(szeles=1000,spp=12) if 'kicsi' in sys.argv else {}
        for nev in ('lap','glb'):
            if nev in sys.argv or not {'lap','glb'}&set(sys.argv):
                lib.Q[0]=1 if nev=='lap' else .4; P=epit(); mozgok(P); nezet(); feny(); jatekba('defib',sut=allo(),mit=(nev,),**r)
    else:
        P=epit(); mozgok(P,True)
        for i,a in enumerate(IRANY):
            t=math.radians(a); character(i,'Idle',.1*i,(2.95*math.cos(t),2.95*math.sin(t),1.75),rotz=a-90,tilt=(-90,0))
        nezet(); feny(); kep('defib',kesz=mit=='kesz')
