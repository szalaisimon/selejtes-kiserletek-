"""Két kosár = kétkarú mérleg a mosogató fölött. A serpenyőket három-három gemkapocs tartja; amelyik nehezebb, az a mosogatóvízbe szakad.

Futtatás: .venv-blender/bin/python art/labor/kosar.py [proba|kesz|glb|jatek [proba|glb]]
"""
from lib import *; import lib
from props import *; from szoba import *
from haz import lemez,szegely,prof,fekvolap
from szinek import *

# ---- a játék állandói (src/minigames/kosar/state.ts és view.ts)
SIDE,SWING,GOO,TOP,YOKE,BIG=4.75,1.2,-2.85,4.85,3.65,1.18
RA,RB=3.75,2.75          # a serpenyő féltengelyei
RUD=.36                  # a kengyel rúdja ennyivel van a gerenda vége alatt
D0=TOP-RUD-YOKE          # a kapocs nyugalmi hossza a két rúd között
PEREM=-2.42              # a mosogató pereme

def ell(a,b,n=None):
    n=n or q(112,36)
    def f(ins): return [((a-ins)*math.cos(TAU*i/n),(b-ins*.92)*math.sin(TAU*i/n)) for i in range(n)]
    return f

# ---------------------------------------------------------------- a mérleg álló része
def allvany(P):
    with grp('allvany'):
        lathe('oszlop',[(0,-6),(1.25,-6),(1.25,-2.75,.12),(1.05,-2.58,.1),(.86,-2.2,.5),(.5,-1.5,.9),(.45,TOP-1.95,.3),(.6,TOP-1.8,.05),(.6,TOP-1.6,.05),(.48,TOP-1.5,.05),(.48,TOP-.86),(0,TOP-.86)],P['W'],n=80)
        for z,r in ((-2.66,1.22),(-1.36,.555),(TOP-2.2,.53)): lathe('gyuru',[(r-.12,z-.09),(r,z-.09,.05),(r,z+.09,.05),(r-.12,z+.09)],P['B2'],n=64)
        for s in (-1,1): lemez('villa',[[(-.48,TOP-1.6,.1),(.48,TOP-1.6,.1),(.6,TOP+.1,.6),(0,TOP+.68,.6),(-.6,TOP+.1,.6)]],.2,.06,P['W'],rot=(90,0,0),loc=(0,s*.56,0))
        # skála: a gerenda dőlését mutatja, a két serpenyő közti résben végig látszik
        with grp('skala',loc=(0,-.68,TOP),rot=(90,0,0)):
            A=[math.radians(-90+x) for x in (-15.6,-13,-10.4,-7.8,-5.2,-2.6,0,2.6,5.2,7.8,10.4,13,15.6)]
            pts=[(3.86*math.cos(t),3.86*math.sin(t)) for t in A]+[(3.02*math.cos(t),3.02*math.sin(t)) for t in reversed(A)]
            lemez('iv',[pts],.14,.045,P['CER']); ticks('osz',3.42,3.68,.075,17,.03,P['INK'],a0=-103.5,a1=-76.5,skip=lambda i:i%4==0); ticks('osz4',3.3,3.68,.075,5,.055,P['INK'],a0=-103.5,a1=-76.5)
        for s in (-1,1): screw(.07,P['ST'],P['INK'],loc=(s*.27,-.75,TOP-3.17),rot=(90,0,30*s)) if False else None
def gerenda(P):
    """A forgó kar a mutatóval. Az origó a csapágy."""
    h=SIDE
    out=[(-h-.55,-.2,.2),(-h-.55,.26,.2),(-h*.52,.72,2),(-.9,1.16,.8),(.9,1.16,.8),(h*.52,.72,2),(h+.55,.26,.2),(h+.55,-.2,.2),(.9,-.72,1.5),(-.9,-.72,1.5)]; holes=[]
    for s in (-1,1): holes+=[[(s*1.12,-.26,.18),(s*1.12,.68,.18),(s*2.15,.43,.18),(s*2.15,-.14,.14)],[(s*2.45,-.1,.14),(s*2.45,.36,.14),(s*3.75,.15,.1),(s*3.75,.0,.07)]]
    lemez('kar',[out]+holes,.56,.12,P['B2'],rot=(90,0,0))
    for s in (-1,1):
        lathe('csapagy',[(0,0),(.95,0,.06),(.95,.16,.08),(.68,.22,.05),(.6,.4,.1),(0,.44)],P['W'],loc=(0,s*.27,0),rot=(90 if s<0 else -90,0,0))
        tube('csap',[(s*h,-.5,0),(s*h,.5,0)],.12,P['ST'],smooth=False); lathe('csapagyfeszek',[(.12,-.32),(.21,-.32,.03),(.21,.32,.03),(.12,.32)],P['ST2'],n=32,loc=(s*h,0,0),rot=(90,0,0))
        cyl('menet',.1,.75,P['ST'],loc=(s*(h+.5),0,.03),rot=(0,90*s,0),b=.02,n=24); stack('anya',knurl(.28,14,.045,p=1),[(.04,0),(0,.05,.03),(0,.27,.04),(.04,.31)],P['W'],loc=(s*(h+.76),0,.03),rot=(0,90*s,0),ang=50)
        screw(.15,P['ST'],P['INK'],loc=(s*4.18,-.285,.03),rot=(90,0,s*35))
    lathe('kozep',[(0,.68),(.34,.68),(.34,.84,.07),(0,.86)],P['INK'],rot=(90,0,0))
    lemez('mutato',[[(-.13,-.4,.08),(.13,-.4,.08),(.03,-3.5,.02),(-.03,-3.5,.02)]],.08,.025,P['INK'],rot=(90,0,0),loc=(0,-.82,0))

# ---------------------------------------------------------------- serpenyő, kengyel, kapcsok
def kapocs(P,m,D=D0):
    """Ép gemkapocs. Az origó az alsó rúd közepe; nyújtáskor a z léptéke (távolság / D0)."""
    lo,hi=-.16,D+.16; tube('kapocs',path3([(-.19,0,lo+.3),(-.19,0,hi),(.19,0,hi),(.19,0,lo),(-.05,0,lo),(-.05,0,hi-.26)],.17,q(8,3)),.046,m,smooth=False)
def szakadt(P,m,fent,s):
    """Elpattant fél kapocs: kiegyenesedve lóg a felső, illetve mered fel az alsó rúdon."""
    if fent: pts=[(-.18*s,0,-.12),(-.18*s,0,.15),(.18*s,0,.15),(.18*s,0,-.28),(.3*s,-.04,-.5)]
    else: pts=[(.18*s,0,.1),(.18*s,0,-.15),(-.18*s,0,-.15),(-.18*s,0,.2),(-.32*s,-.05,.4)]
    tube('szakadt',path3(pts,.16,q(8,3)),.046,m,smooth=False)
def kengyel(P):
    """A gerenda végén lógó trapéz, a rúdjába akadnak a kapcsok. Az origó a gerenda vége."""
    for y in (-.44,.44):
        tube('v',path3([(-.82,y,-RUD),(-.2,y,.1),(.2,y,.1),(.82,y,-RUD)],.22,q(6,2)),.05,P['ST'],smooth=False); lathe('anya',[(0,0),(.19,0,.03),(.19,.1,.04),(0,.11)],P['B2'],n=32,loc=(0,y,0),rot=(90 if y<0 else -90,0,0))
    for x in (-.82,.82): tube('kereszt',[(x,-.49,-RUD),(x,.49,-RUD)],.06,P['ST'],smooth=False)
    tube('rud',[(-.86,0,-RUD),(.86,0,-RUD)],.075,P['ST'],smooth=False)
def serpenyo(P,s,nev):
    """Az origó a serpenyő közepe, ahol az alja a játékban számít (y = 0)."""
    stack('tal',ell(RA,RB),[(2.4,-1.0),(1.8,-1.0),(1.68,-.9,.1),(.72,-.56,.9),(.1,.3,.35),(-.03,.42,.06),(0,.52,.05),(.13,.5,.05),(.22,.3,.3),(.8,.19,.4),(1.7,.185)],P['W'],seg=q(7,2))
    stack('bele',ell(RA,RB),[(.86,.17),(.86,.194),(.9,.198)],P['B1'],seg=2)
    szegely('perem',ell(RA+.1,RB+.1)(0),prof(.24,.33,.6,.09),P['B2'],closed=True)
    stack('talp',ell(RA,RB),[(1.95,-1.14),(1.86,-1.12,.04),(1.76,-.96)],P['B2'])
    with grp('tabla',loc=(0,-RB-.02,-.32),rot=(80,0,0)):
        stack('lap',rr(2.5,1.02,.26,q(8,3)),[(0,-.4),(0,.08,.05),(.05,.08)],P['CER']); stack('keret',rr(2.32,.84,.19,q(8,3)),[(0,.07),(0,.09)],P['INK']); stack('lap2',rr(2.2,.72,.15,q(8,3)),[(0,.08),(0,.1)],P['CER']); text(nev,.68,P['INK'],loc=(0,-.02,.1),font='tabla',ex=.012,space=1.05)
    X=3.62
    for y in (-.74,.74):
        tube('fogo',path3([(-X,y,.5),(-X,y,YOKE),(X,y,YOKE),(X,y,.5)],1.15,q(12,4)),.082,P['ST'],smooth=False)
        for e in (-1,1): lathe('ful',[(0,.44),(.17,.44,.05),(.17,.78,.08),(0,.82)],P['ST'],n=28,loc=(e*X,y,0)); lathe('fulgyuru',[(.17,.56),(.2,.56,.02),(.2,.64,.02),(.17,.64)],P['B2'],n=28,loc=(e*X,y,0))
    for x in (-.98,.98):
        tube('kereszt',[(x,-.74,YOKE),(x,.74,YOKE)],.07,P['ST'],smooth=False)
        for y in (-.74,.74): ball('csomo',.125,P['ST'],seg=20,loc=(x,y,YOKE))
    tube('rud',[(-1.0,0,YOKE),(1.0,0,YOKE)],.075,P['ST'],smooth=False)
    # súlytartó tányér a külső oldalon
    lathe('sulytanyer',[(0,YOKE+.02),(.9,YOKE+.02,.03),(1.0,YOKE+.2,.04),(.95,YOKE+.2,.02),(.88,YOKE+.115),(0,YOKE+.115)],P['W'],n=64,loc=(s*2.35,0,0)); lathe('sulytanyerperem',[(.97,YOKE+.13),(1.04,YOKE+.15,.03),(1.04,YOKE+.22,.03),(.97,YOKE+.23)],P['B2'],n=64,loc=(s*2.35,0,0))
def lepcso(P):
    """Hátsó sor öt és hat játékosnál: fél egységgel följebb állnak."""
    n=q(28,10); pts=[((RA-.62)*math.cos(t),(RB-.72)*math.sin(t)) for t in [math.radians(19+142*i/n) for i in range(n+1)]]
    lemez('fok',[pts],.62,.14,P['W2'],loc=(0,0,.39)); boxes('csik',[(0,(RB-.72)*math.sin(math.radians(19))+.1,.703,5.4,.05,.006)],P['W'])
def sulyfej(P):
    """Hitelesített súly: egy főnek számít."""
    lathe('test',[(0,0),(.8,0,.09),(.8,.16,.05),(.75,.22,.04),(.75,.92,.15),(.3,1.05,.12),(.23,1.16,.08),(.38,1.32,.1),(.33,1.5,.1),(0,1.53)],P['ST'],n=72); lathe('sav',[(.75,.28),(.765,.28),(.765,.37),(.75,.37)],P['B2'],n=72)
    stack('cimke',rr(1.12,.5,.12,q(6,2)),[(0,-.4),(0,.05,.03),(.03,.05)],P['CER'],loc=(0,-.74,.62),rot=(90,0,0)); text('1 FŐ',.42,P['INK'],loc=(0,-.795,.61),rot=(90,0,0),font='tabla',ex=.006)

# ---------------------------------------------------------------- a mosogató és ami körülötte van
MX,MY0,MY1=9.55,-3.35,3.75; MC=(MY0+MY1)/2   # a medence belső széle
def medence(P):
    """Kerámia mosogató. A pereme tinta-fehér: ami ezen belülre esik, annak vége."""
    ker=P['CER']; pm=mat('pult','#eff5f8',.22,coat=.4)
    with grp('mosogato'):
        f=rr(2*MX,MY1-MY0,1.3,q(12,4))
        o=stack('belso',lambda ins: [(x,y+MC) for x,y in f(ins)],[(1.4,-7),(.35,-6.9,.6),(0,PEREM-.2)],mat('medence','#cfe7f4',.25,coat=.4))
        bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.delete(bm,geom=[x for x in bm.faces if x.calc_center_median().z>PEREM-.25],context='FACES'); bmesh.ops.reverse_faces(bm,faces=bm.faces); bm.to_mesh(o.data); bm.free(); o.modifiers.clear()
        szegely('perem',[(x,y+MC) for x,y in f(0)],[(-u,z) for u,z in fillet([(0,PEREM-.62,.05),(.95,PEREM-.62,.05),(.95,PEREM,.3),(0,PEREM,.16)],q(7,2),closed=True)],[P['INK'],P['CER']],blokk=1.0,closed=True)
        # kötény: a mosogató eleje, rajta a mélységjelző tábla
        g=rr(2*MX+1.7,MY1-MY0+1.7,2.0,q(12,4)); szegely('koteny',[(x,y+MC) for x,y in g(0)],[(0,-9),(.3,-9),(.3,PEREM-.55),(0,PEREM-.55)],ker,closed=True)
        with grp('melyviz',loc=(0,MY0-.86,PEREM-1.12),rot=(90,0,0)):
            stack('tabla',rr(4.3,.8,.2,q(6,2)),[(0,-.05),(0,.07,.04),(.04,.07)],P['B3']); text('MÉLY VÍZ',.56,P['CER'],loc=(0,-.01,.075),font='tabla',ex=.005,space=1.1)
            for s in (-1,1): screw(.08,P['ST'],P['INK'],loc=(s*1.93,0,.06),rot=(0,0,40*s))
        # válaszfal a víz alatt, ezen áll a mérleg
        slab('valaszfal',2.6,MY1-MY0-.2,3.6,.3,.2,ker,loc=(0,MC,-7))
        with grp('tulfolyo',loc=(4.9,MY1-.02,PEREM-.31),rot=(90,0,0)): stack('keret',rr(1.5,.3,.15,q(6,2)),[(0,-.02),(0,.04,.02),(.05,.04)],P['ST'])
        # pult kétoldalt és hátul, alatta szekrényajtók
        for s in (-1,1):
            slab('oldalpult',14,8.72,.75,.3,.16,pm,loc=(s*(MX+.8+7),.28,PEREM-.85)); slab('szekrenyajto',13.6,.4,7,.2,.08,P['B1'],loc=(s*(MX+.95+6.8),-3.75,PEREM-8.0)); tube('fogantyu',path3([(s*(MX+1.35),-3.9,PEREM-1.5),(s*(MX+1.35),-4.3,PEREM-1.5),(s*(MX+3.6),-4.3,PEREM-1.5),(s*(MX+3.6),-3.9,PEREM-1.5)],.2),.09,P['ST'],smooth=False)
        slab('hatsopult',50,3.9,.75,.3,.16,pm,loc=(0,MY1+.95+1.9,PEREM-.85))
def torolkozo(P,x,w=2.3,**k):
    """Konyharuha a mosogató peremén átvetve."""
    ut=[(-2.95,PEREM-.75),(-3.1,PEREM-.2),(-3.4,PEREM+.07),(-4.0,PEREM+.08),(-4.36,PEREM-.1),(-4.44,PEREM-.6),(-4.47,PEREM-1.3),(-4.5,PEREM-2.1),(-4.52,PEREM-3.2)]; pp=fillet([(a,b,.2) for a,b in ut],4); n=q(26,10); bm=bmesh.new(); R=[]
    for j,(y,z) in enumerate(pp):
        t=j/(len(pp)-1); h=max(0,t-.45)*1.8; R.append([bm.verts.new((x+w*(i/n-.5)*(1-.1*h)+.04*math.sin(j*.7),y-.02-.16*h*(1+math.sin(i/n*TAU*2.2+.6)),z)) for i in range(n+1)])
    for a,b in zip(R,R[1:]):
        for i in range(n): f=bm.faces.new((a[i],a[i+1],b[i+1],b[i])); f.material_index=int(i/n<.13 or i/n>.87 or .2<i/n<.25 or .75<i/n<.8)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new('konyharuha'); bm.to_mesh(me); bm.free(); finish(me,180); o=add('konyharuha',me,**k); me.materials.append(mat('vaszon','#f6fafc',.9)); me.materials.append(mat('vaszoncsik','#fac3b8',.9))
    m=o.modifiers.new('s','SOLIDIFY'); m.thickness=.07; m.offset=0
def viz(P):
    """A mosogatóvíz teteje. Az origó a vízszint, a játékban lassan hintázik."""
    X=MX; n=q(64,30); k=q(26,12); vs=[];fs=[]; bm=bmesh.new(); R=[]
    for j in range(k+1):
        y=-3.35+7.1*j/k; R.append([bm.verts.new((-X+2*X*i/n,y,.045*math.sin(i/n*TAU*4.3+j*.35)+.03*math.sin(i/n*TAU*9.1-j*.8)+.02*math.sin(j*1.7+i*.4))) for i in range(n+1)])
    for a,b in zip(R,R[1:]):
        for i in range(n): bm.faces.new((a[i],a[i+1],b[i+1],b[i]))
    me=bpy.data.meshes.new('viz'); bm.to_mesh(me); bm.free(); finish(me,180); add('viz',me,m=liquid('mosogatoviz',(.62,.94,1.0),(.16,.62,.88),.72,rough=.05,emit=.2))
def hab(P,pts,seed=1,**k):
    """Habfolt: egymásba érő buborékok."""
    m=mat('hab','#f7fcff',.25,coat=.6,sss=.25); m2=P['G2']; rnd=random.Random(seed)
    with grp('hab',**k):
        for x,y,R,n in pts:
            for i in range(n):
                a=rnd.uniform(0,TAU); d=R*math.sqrt(rnd.random()); r=rnd.uniform(.12,.34)*(1.15-.6*d/R); ball('h',r,m,seg=20,loc=(x+d*math.cos(a)*1.5,y+d*math.sin(a)*.8,GOO+r*.35))
            for i in range(max(2,n//6)):
                a=rnd.uniform(0,TAU); r=rnd.uniform(.16,.34); ball('hb',r,m2,seg=24,loc=(x+R*1.2*math.cos(a),y+R*.6*math.sin(a),GOO+r*.6))
def csap(P):
    """Laborcsap hattyúnyakkal. Két szelep: hideg és hidegebb."""
    with grp('csap',loc=(-11.35,5.3,PEREM-.1)):
        lathe('talp',[(0,0),(.95,0,.06),(.95,.16,.08),(.62,.3,.12),(.55,1.1,.1),(.62,1.16,.04),(.62,1.42,.06),(.36,1.55,.1),(.36,1.9),(0,1.9)],P['ST'],n=64)
        pts=[(0,0,1.7),(0,0,6.9)]+[(1.35*.9*(1-math.cos(t)),-1.35*.62*(1-math.cos(t)),6.9+1.45*math.sin(t)) for t in [math.pi*i/14 for i in range(1,15)]]+[(2.43,-1.674,6.3)]
        tube('nyak',pts,.25,P['ST'],smooth=False); lathe('nyakgyuru',[(.25,2.2),(.36,2.2,.04),(.36,2.44,.04),(.25,2.44)],P['B2'],n=40)
        with grp('csor',loc=(2.43,-1.674,6.3)): lathe('perlator',[(.0,-.62),(.3,-.62,.05),(.36,-.5),(.36,-.2,.05),(.28,-.1),(.28,.1),(0,.1)],P['ST'],n=40); lathe('perlatorgyuru',[(.36,-.42),(.385,-.42,.02),(.385,-.28,.02),(.36,-.28)],P['B2'],n=40)
        for s,c,l in ((-1,'B3','HIDEG'),(1,'W','HIDEGEBB')):
            with grp('szelep',loc=(s*1.5,0,0)):
                with grp('szeleptabla',loc=(0,-.72,.32),rot=(72,0,0)): stack('t',rr(.95 if s<0 else 1.35,.44,.1,q(6,2)),[(0,0),(0,.05,.02),(.02,.05)],P['CER']); text(l,.3,P['INK'],loc=(0,-.01,.055),font='tabla',ex=.003)
                lathe('szeleptest',[(0,0),(.6,0,.06),(.6,.14,.06),(.34,.26,.1),(.3,.95,.05),(.42,1.0,.04),(.42,1.2,.05),(.2,1.28,.04),(.2,1.45),(0,1.45)],P['ST'],n=48)
                for i in range(4): a=math.radians(20*s+90*i); tube('kereszt',[(0,0,1.6),(.66*math.cos(a),.66*math.sin(a),1.6)],.1,P['ST'],smooth=False); ball('gomb',.16,P[c],seg=20,loc=(.7*math.cos(a),.7*math.sin(a),1.6))
                lathe('sapka',[(0,1.44),(.3,1.44,.05),(.3,1.74,.06),(0,1.8)],P[c],n=40)
def kacsa(P):
    """Gumikacsa. Az origó a vízvonal."""
    m=mat('kacsa','#ffe9ae',.25,coat=.5); CS=szin('barack2')
    with grp('kacsatest',rot=(0,0,0)):
        ball('has',1,m,loc=(0,0,.12),scale=(.86,.66,.52)); ball('farok',.3,m,loc=(.78,0,.42),scale=(1,.8,.7),rot=(0,-35,0),seg=28); ball('fej',.47,m,loc=(-.46,0,.92),seg=40)
        lathe('nyakpant',[(.34,-.05),(.41,-.05,.04),(.41,.06,.04),(.34,.06)],P['B3'],n=48,loc=(-.45,0,.56),rot=(0,6,0)); ball('csor',.2,CS,loc=(-.93,0,.85),scale=(1.15,1.0,.42),seg=24)
        for s in (-1,1): ball('szem',.085,P['BLK'],seg=18,loc=(-.75,s*.27,1.06)); ball('szarny',.36,m,loc=(.18,s*.56,.28),scale=(1.15,.32,.62),rot=(0,-14,0),seg=28)
        torus('uszo',.8,.0001,P['B3'],n=12) if False else None
def szappan(P,**k):
    with grp('szappan',**k):
        stack('flakon',rr(1.7,1.25,.45,q(8,3)),[(.12,0),(0,.1,.1),(0,2.5,.5),(.5,2.75)],P['B1']); lathe('nyak',[(0,2.7),(.34,2.7),(.34,2.85),(.42,2.88,.03),(.42,3.15,.05),(0,3.15)],P['W'],n=40)
        tube('pumpa',path3([(0,0,3.1),(0,0,3.75),(-.95,0,3.75),(-1.05,0,3.55)],.16),.11,P['W'],smooth=False); lathe('pumpafej',[(0,3.62),(.3,3.62,.05),(.26,3.88,.06),(0,3.9)],P['W'],n=32)
        slab('cimke',1.35,1.5,.05,.12,.02,P['CER'],loc=(0,-.61,1.35),rot=(90,0,0)); text('SZAPPAN',.3,P['B3'],loc=(0,-.672,1.65),rot=(90,0,0),font='tabla',ex=.004); text('SELEJT',.2,P['INK'],loc=(0,-.672,1.2),rot=(90,0,0),font='tabla',ex=.004) if False else None; text('SZEMNEK IS',.2,P['INK'],loc=(0,-.672,1.15),rot=(90,0,0),font='tabla',ex=.004)
def kefek(P,**k):
    """Kémcsőkefék pohárban."""
    with grp('kefek',**k):
        fozopohar(P,.95,2.0,.12,rod=False)
        for x,y,rx,ry,L in ((-.3,.1,-4,-12,3.6),(.35,.0,-6,13,3.1)):
            with grp('kefe',loc=(x,y,.2),rot=(rx,ry,0)):
                tube('drot',[(0,0,0),(0,0,L)],.05,P['ST'],smooth=False); n=q(150,60); it=[(0,0,L-1.45+1.4*i/n,.9*(1 if i<n*.82 else 1-(i/n-.82)*3.4),.035,.035,i*67) for i in range(n)]; boxes('sorte',it,P['W2']); ball('veg',.09,P['B3'],seg=16,loc=(0,0,L))
def szivacs(P,**k):
    with grp('szivacs',**k):
        slab('test',2.2,1.35,.55,.2,.12,mat('szivacs','#ffecc0',.95)); slab('dorzs',2.2,1.35,.2,.2,.05,mat('dorzs','#a3d6bd',.95),loc=(0,0,.54)); rnd=random.Random(5)
        for i in range(16): ball('lyuk',rnd.uniform(.04,.09),szin('vanilia2'),seg=10,loc=(rnd.uniform(-.95,.95),-.665,rnd.uniform(.12,.45)))
def csepegteto(P,y,x,z,**k):
    """Fali csepegtető: pálcákon száradó lombikok."""
    with grp('csepegteto',loc=(x,y,z),**k):
        G=glass('szaradouveg',tint=(.93,.975,.99),edge=(.34,.66,.86),body=.1,gloss=1.6); slab('tabla',6.6,3.4,.22,.35,.08,P['W'],rot=(90,0,0)); slab('tablabetet',6.1,2.9,.03,.22,.01,P['B1'],loc=(0,-.22,0),rot=(90,0,0))
        for j,zz in enumerate((.85,-.55)):
            for i in range(4):
                xx=-2.4+i*1.6; tube('palca',[(xx,-.2,zz),(xx,-1.35,zz+.42)],.09,P['W'],smooth=False,bres=4); ball('palcaveg',.13,P['B2'],seg=16,loc=(xx,-1.35,zz+.42))
        def rajta(i,j,fn):
            with grp('szarad',loc=(-2.4+i*1.6,-.75,(.85,-.55)[j]+.2),rot=(-20,0,0)): fn()
        def lombik(s):
            with grp('l',scale=s,loc=(0,-.1,.55),rot=(180,0,0)): lathe('fal',[(0,-1.7),(.7,-1.62,.4),(1.05,-.75,.7),(.36,.35,.5),(.36,1.35),(.46,1.42,.04)],G,n=56)
        def kemcso():
            with grp('k',loc=(0,-.1,.9),rot=(180,0,0)): lathe('fal',[(0,-1.0),(.2,-.95,.1),(.3,-.7,.2),(.3,1.2),(.38,1.26,.03)],G,n=36)
        rajta(0,0,lambda: lombik(.85)); rajta(1,1,kemcso); rajta(2,0,lambda: lombik(.7)); rajta(3,1,kemcso); rajta(3,0,kemcso)
def felirattabla(P,sorok,w,h,**k):
    with grp('figyelmezteto',**k):
        slab('lap',w,h,.16,.3,.06,P['W'],rot=(90,0,0)); stack('fejlec',rr(w-.3,.82,.18,q(6,2)),[(0,0),(0,.02)],P['B3'],loc=(0,-.16,h/2-.56),rot=(90,0,0)); n=len(sorok)
        text(sorok[0],.56,P['CER'],loc=(0,-.19,h/2-.57),rot=(90,0,0),font='tabla',ex=.004,space=1.08)
        for i,s in enumerate(sorok[1:]): text(s,.52,P['INK'],loc=(0,-.17,h/2-1.4-i*.62),rot=(90,0,0),font='tabla',ex=.004)
        for a in (-1,1):
            for b in (-1,1): screw(.1,P['ST'],P['INK'],loc=(a*(w/2-.22),-.16,b*(h/2-.2)),rot=(90,0,25*a*b))
def csempe(P,Qs,y,x0=-23,x1=23,z0=-5.8,sor=4,s=4.6,g=.14):
    """Csempefal, mint a mintaképen, de magasabb."""
    rnd=random.Random(3)
    def b(bm):
        for i in range(int((x1-x0)/s)+1):
            for j in range(sor): bmesh.ops.create_cube(bm,size=1,matrix=Matrix.Translation((x0+i*s+s/2,y+rnd.uniform(-.015,.015),z0+j*s+s/2))@Matrix.Rotation(rnd.uniform(-.006,.006),4,'Z')@Matrix.Rotation(rnd.uniform(-.006,.006),4,'X')@Matrix.Diagonal((s-g,.5,s-g,1)))
    o=join_mesh('csempek',b,Qs['FAL']); m=o.modifiers.new('b','BEVEL'); m.width=.12; m.segments=q(4,2); m.harden_normals=True
    boxes('fuga',[((x0+x1)/2,y+.2,z0+sor*s/2,x1-x0,.4,sor*s)],Qs['FUGA'])
def helyszin(P):
    """Mosogatósarok: csempefal, polc a mosogatáshoz való dolgokkal, laborcsap, a pulton ami egy mosogató mellett összegyűlik."""
    import hatter as H
    Qs=palyaszin(); falszin(Qs,'menta'); W=8.3; V=H.tavoli(P,.3)
    csempe(P,Qs,W,x0=-23-6*4.6)
    slab('hatperem',110,.35,.8,.12,.1,P['W'],loc=(0,W-.42,PEREM-.12))
    csap(P)
    # a hátsó pulton
    szivacs(P,loc=(6.0,5.6,PEREM-.1),rot=(0,0,-12))
    with szinben(B3='barack2'): kefek(P,loc=(2.05,6.2,PEREM-.1))
    with szinben(B1='levendula',B3='levendula2'): szappan(P,loc=(11.6,5.4,PEREM-.1),rot=(0,0,8),scale=1.1)
    with grp('petrik',loc=(-3.0,6.1,PEREM-.1)):
        for i in range(4): petri(P,1.0-.03*i,loc=(.05*math.sin(i*2),.03,.66*i),rot=(0,0,30*i))
    # polc
    z=6.95; polc(V,0,W,z-.5,36.5,2.7); y=W-1.35
    with grp('torolkozok',loc=(-12.3,y,z)):
        for i,c in enumerate((V['W'],szin('vanilia',.9,0),szin('korall',.9,0))): slab('t',3.0-.12*i,2.0,.62,.3,.26,c,loc=(.06*(i%2),0,.62*i))
    H.csavaros(V,'VÍZ',loc=(-8.7,y,z),scale=.4)
    with szinben(LQ2='le_barack',B2='barack'): H.csavaros(V,'MÁS VÍZ',loc=(-7.0,y,z),scale=.4,szint=.35)
    H.reagens(V,'HAB',al='100 % LÉG',loc=(-4.4,y,z),scale=.48)
    H.vattauveg(V,loc=(4.6,y,z),scale=.42)
    with szinben(LQ2='le_levendula',B2='levendula'): H.reagens(V,'FOLTÍR',al='A FOLT ÍR',loc=(7.0,y,z),scale=.48,szint=.7)
    with szinben(SZIL='vanilia',B2='vanilia',B1='vanilia'): H.kesztyusdoboz(V,loc=(11.7,y,z),scale=.42,rot=(0,0,-6))
    felirattabla(P,('FIGYELEM!','KÉZ-, LÁB- ÉS','CSÁPMOSÁS','KÖTELEZŐ'),4.0,3.5,loc=(12.75,W-.3,3.1))
    torolkozo(P,8.1)
    # dugó a láncán
    lathe('dugotarto',[(0,0),(.3,0,.04),(.3,.14,.05),(0,.16)],P['ST'],n=32,loc=(7.5,4.3,PEREM)); n=26
    for i in range(n):
        t=i/(n-1); ball('lanc',.055,P['ST'],seg=10,loc=(7.5-.5*t,4.3-1.25*t,PEREM+.12+.35*math.sin(math.pi*min(1,t*1.4))-(.62*t**2)))

# ---------------------------------------------------------------- összeállítás
def jatek(P,tilt=0,y=(0,0),pattant=(0,0),leszakadt=(False,False),suly=None,lepcsok=True,minden=False):
    lean=math.degrees(math.asin(max(-1,min(1,tilt*SWING/SIDE)))); mk=P['INK']
    allvany(P)
    with mozgo('gerenda',loc=(0,0,TOP),rot=(0,lean,0)): gerenda(P)
    for k,(s,nev,id) in enumerate(((-1,'BAL','bal'),(1,'JOBB','jobb'))):
        veg=TOP-s*tilt*SWING; D=(veg-RUD)-(y[k]+YOKE)
        with mozgo('kengyel_'+id,loc=(s*SIDE,0,veg)):
            kengyel(P)
            for i,x in enumerate((-.6,.6,0)):
                if minden or i<pattant[k]:
                    with mozgo(f'szakadt_fent_{id}_{i+1}',loc=(x,0,-RUD)): szakadt(P,mk,True,1 if x>=0 else -1)
        with mozgo('kosar_'+id,loc=(s*SIDE,0,y[k])):
            serpenyo(P,s,nev)
            if lepcsok:
                with mozgo('lepcso_'+id): lepcso(P)
            for i,x in enumerate((-.6,.6,0)):
                if minden or i>=pattant[k]:
                    with mozgo(f'kapocs_{id}_{i+1}',loc=(x,0,YOKE),scale=(1,1,D/D0)): kapocs(P,mk)
                if minden or i<pattant[k]:
                    with mozgo(f'szakadt_lent_{id}_{i+1}',loc=(x,0,YOKE)): szakadt(P,mk,False,1 if x>=0 else -1)
    if minden or suly is not None:
        k=suly or 0; s=1 if k else -1
        with mozgo('suly',loc=(s*(SIDE+2.35),0,y[k]+YOKE+.12)): sulyfej(P)
def vizek(P):
    medence(P)
    with mozgo('viz',loc=(0,0,GOO)): viz(P)
    with mozgo('hab'): hab(P,[(-8.2,2.5,1.0,34),(8.2,2.6,1.1,38),(1.7,2.9,.8,22),(-1.5,1.6,.45,10),(3.6,3.0,.6,12)],3)
    with mozgo('kacsa',loc=(1.7,.9,GOO+.02),rot=(0,0,32)): kacsa(P)
    with mozgo('petri_hajo',loc=(3.75,2.75,GOO-.1),rot=(4,-3,0)): petri(P,.95); eyeball(P,.52,look=(.55,-1,.45),loc=(0,0,.6))
    with mozgo('csepp',loc=(-8.92,3.626,2.9)): lathe('csepp',[(0,-.2),(.1,-.17,.06),(.15,-.04,.1),(.03,.22,.1),(0,.27)],P['LQ'],n=24)
def epit(minden=False,**k):
    S=reset(); lib.S=S; import hatter; P=hatter.hpal(); vizek(P); jatek(P,minden=minden,**k); helyszin(P); return P
def kamera(fstop=None): return jatekkamera(0,2.15,0,20.1,11.2,12,20,fstop=fstop,tavol=1.35,fordul=24)
def hely(i,s,n=6):
    """A játék `home()` függvénye: állandó hely a kosárban."""
    o=i-(n-1)/2; odd=round(o+(n-1)/2)%2; sor=n>4
    return s*SIDE+o*(1.12 if sor else 1.8 if n>3 else 2.1),(.7 if sor and odd else .2),((-1.1 if sor else -.35) if odd else .2)

def jelenet(mit='fo'):
    """fo: a kész kép pillanata (az utolsó kapocs tartja), all: egyensúly négy játékossal, lent: a bal kosár leszakadt."""
    def a(i,s,akcio,f,y,rz=0,n=6,**k):
        x,dy,z=hely(i,s,n); character(i,akcio,f,(x,-z,y+dy),rotz=rz,scale=BIG,**k)
    if mit=='fo':
        # két-két kapocs elpattant, a bal kosár mindjárt a vízben, a lila az utolsó pillanatban árulja el a többieket
        yb,yj=-1.5,.9; epit(tilt=-1,y=(yb,yj),pattant=(2,2),suly=0)
        a(0,-1,'Hit',.4,yb,8); a(1,-1,'Hit',.6,yb,14); a(2,-1,'Idle',.35,yb,16); a(3,-1,'Fall',.4,yb,24)
        a(5,1,'Idle',.3,yj,-14); k=.62; x0=hely(4,-1)[0]; character(4,'Jump',.6,(x0+2*SIDE*k,-(.2+math.sin(math.pi*k)*2.2),yb+.2+(yj-yb)*k+4*k*(1-k)*1.9),rotz=38,scale=BIG,tilt=(0,8))
    elif mit=='all':
        epit(suly=1,lepcsok=False)
        for i in range(4): a(i,-1 if i%2 else 1,'Idle',.2*i,0,0,n=4)
    kamera(.22); laborfeny()

if __name__=='__main__':
    mit=sys.argv[1] if len(sys.argv)>1 else 'proba'
    if mit=='jatek':
        # a víz és a hab a képbe sül, de takar is: ami alámerül, az eltűnik mögötte
        k=dict(sut=('viz','hab','csavaros','csavaros_2','reagens','reagens_2','vattauveg','kesztyusdoboz'),takaro=('mosogato','allvany','viz','hab')); mod=sys.argv[2] if len(sys.argv)>2 else 'mind'
        r=dict(szeles=1000,spp=12) if mod=='proba' else {}
        if mod!='glb': epit(minden=True,suly=0); kamera(.22); laborfeny(); jatekba('kosar',mit=('lap',),**k,**r)
        lib.Q[0]=.4; epit(minden=True,suly=0); kamera(); laborfeny(); jatekba('kosar',mit=('glb',),**k)
    elif mit=='glb': lib.Q[0]=.4; epit(minden=True,suly=0); kiir('kosar')
    else: jelenet(); kep('kosar',kesz=mit=='kesz')
