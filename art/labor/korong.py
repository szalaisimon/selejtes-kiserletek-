"""Utolsó talpon (`korong`) = óriás pezsgőtabletta, ami a vizes pulton, egy kristályosító csészében oldódik.

A játék koordinátáiban épül: a tabletta teteje z=0, a közepe az origó, a folyadék szintje -0,95 (LEVEL). A `csesze` 6 játékosra készült, kevesebbnél x-ben és
z-ben `full/6.2`-vel méretezi a játék. A `tabletta` x-ben és z-ben `r/6.2`, a `hab` minden irányban `r/6.2`; a `felirat` addig marad, amíg elfér rajta.
Futtatás: .venv-blender/bin/python art/labor/korong.py [proba|kesz|glb|jatek] [játékosszám]
"""
from lib import *; import lib
from props import *
from szoba import *
import hatter as H; from szinek import *
R=6.2; SZINT=-.95; PULT=-3.35; FENEK=-2.75; BELSO=9.0
SZUKUL=(9,24)      # ennyi mp-től, illetve ekkorra fogy el (rules.ts, SHRINK)
def teljes(n): return 3.8+.4*n
def gyongyok(name,it,m,seg=10):
    """Sok gömb egy hálóban. it: (x,y,z,sugár)"""
    n=max(3,seg//2); vs=[(0,0,1)]+[(math.sin(math.pi*j/n)*math.cos(TAU*i/seg),math.sin(math.pi*j/n)*math.sin(TAU*i/seg),math.cos(math.pi*j/n)) for j in range(1,n) for i in range(seg)]+[(0,0,-1)]; e=len(vs)-1; fs=[]
    for i in range(seg):
        k=(i+1)%seg; fs.append((0,1+i,1+k)); fs.append((e,e-seg+k,e-seg+i)); fs+=[(1+j*seg+i,1+(j+1)*seg+i,1+(j+1)*seg+k,1+j*seg+k) for j in range(n-2)]
    V=[]; F=[]
    for x,y,z,d in it: b=len(V); V+=[(x+d*u,y+d*v,z+d*w) for u,v,w in vs]; F+=[tuple(b+q_ for q_ in f) for f in fs]
    me=bpy.data.meshes.new(name); me.from_pydata(V,[],F)
    for p in me.polygons: p.use_smooth=True
    return add(name,me,m=m)
def szelet(name,r0,r1,z0,z1,n,m,a0=0,a1=360,**k):
    """Pontos osztású gyűrű vagy ív, a `Q` nem szól bele. r1: szám vagy függvény (0-1)."""
    f=r1 if callable(r1) else (lambda t:r1); vs=[]; fs=[]
    for i in range(n+1):
        t=i/n; a=math.radians(a0+(a1-a0)*t); vs+=[(r0*math.cos(a),r0*math.sin(a),z0),(f(t)*math.cos(a),f(t)*math.sin(a),z1)]
        if i<n: fs.append((2*i,2*i+1,2*i+3,2*i+2))
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); finish(me); return add(name,me,m=m,**k)

# ------------------------------------------------------------------ műszer
def szaggatott(P,n=48):
    """Eddig ért a tabletta: szaggatott tintakör a fenéken."""
    for i in range(n): szelet('kezdet',R-.02,R+.16,FENEK+.016,FENEK+.016,4,P['INK'],a0=360*i/n,a1=360*(i+.56)/n)
def csesze(P,s=1,t=0):
    vizszin=liquid('furdo',(.60,.93,1.0),(.12,.60,.88),body=.26,rough=.05,emit=.3)
    with mozgo('csesze',scale=(s,s,1)):
        # zománcozott foglalat, a tetején az idő körskálája
        lathe('talp',[(8.6,PULT),(9.75,PULT,.05),(9.85,PULT+.3,.05),(8.6,PULT+.3)],P['B2'],n=200)
        lathe('foglalat',[(9.0,PULT+.26),(10.0,PULT+.26,.1),(10.32,PULT+.75,.35),(10.2,-1.38,.28),(9.3,-1.38,.06),(9.3,-2.3)],P['W'],n=200); lathe('ov',[(10.27,-2.12),(10.32,-2.12,.03),(10.28,-1.86,.03),(10.22,-1.86)],P['B2'],n=200)
        lathe('tomites',[(9.08,-1.6),(9.36,-1.6),(9.32,-1.22,.12),(9.08,-1.22)],P['B2'],n=200)
        H.ivszoveg('OLDÓDÁSVIZSGÁLÓ',.62,P['B3'],10.31,-2.52,off=.01,space=1.1)
        zt=-1.372
        ticks('perc',9.42,9.66,zt,25,.055,P['INK'],a0=225,a1=-45,h=.012); ticks('felperc',9.54,9.65,zt,97,.03,P['B3'],a0=225,a1=-45,h=.01,skip=lambda i:i%4==0)
        a=lambda mp:225-270*mp/24
        szelet('varakozas',9.76,9.84,zt+.006,zt+.006,60,P['B3'],a0=a(0),a1=a(SZUKUL[0]))
        szelet('fogyoek',9.74,lambda t:9.76+.27*(1-t),zt+.006,zt+.006,90,P['INK'],a0=a(SZUKUL[0]),a1=a(SZUKUL[1]))
        with mozgo('jelolo',rot=(0,0,135-270*t/24)):
            with grp('csuszka',loc=(0,9.75,zt)): 
                stack('test',rr(.8,.8,.2),[(.03,-.01),(0,.03,.02),(0,.2,.07),(.09,.2)],P['B3']); boxes('vonal',[(0,0,.205,.1,.56,.012)],P['CER'])
        # üveg, belül a veszélysáv a vízszint fölött
        lathe('uvegfal',[(8.7,FENEK-.2),(9.08,FENEK,.25),(9.08,-.2)],P['G'],n=200)
        lathe('uvegperem',[(9.04,-.24),(9.24,-.2,.06),(9.24,-.04,.07),(9.04,-.04,.07),(9.03,-.22)],glass('perem',tint=(.86,.95,.985),edge=(.36,.7,.9),body=.25),n=200)
        n=72
        for i in range(n): szelet('sav',BELSO,BELSO,SZINT+.14,SZINT+.5,3,P['INK'] if i%2 else P['CER'],a0=360*i/n,a1=360*(i+1)/n)
        # fenék: körskála, amit az oldódó tabletta lassan szabaddá tesz
        lathe('fenek',[(0,FENEK),(BELSO+.05,FENEK)],mat('fenek','#e6f3fa',.4),n=160)
        for r in range(1,7): ring('kor',r-.045,r+.045,FENEK,P['B3'],h=.012,n=160)
        szaggatott(P)
        for k in range(8): boxes('sugar',[((R+.12+8.7)/2*math.cos(TAU*k/8),(R+.12+8.7)/2*math.sin(TAU*k/8),FENEK+.004,8.7-R-.12,.05,.012,45*k)],P['B3'])
        # folyadék: csak a felszíne
        lathe('viz',[(0,SZINT),(BELSO-.22,SZINT),(BELSO-.02,SZINT+.09,.1)],vizszin,n=160)
        # hőmérő csipesszel a peremen
        with grp('homero',loc=(9.14*math.cos(math.radians(144)),9.14*math.sin(math.radians(144)),0),rot=(0,0,144)):
            stack('csipesz',rr(.62,.56,.14),[(.03,-.62),(0,-.58,.03),(0,.1,.06),(.06,.1)],P['B2']); cyl('csavar',.13,.5,P['ST'],loc=(.3,0,-.3),rot=(0,90,0),n=24,b=.03); stack('fej',knurl(.24,14,.03),[(.03,.0),(0,.04,.03),(0,.2,.03),(.03,.24)],P['W'],loc=(.72,0,-.3),rot=(0,90,0),ang=50)
            with grp('cso',loc=(-.22,0,-.2),rot=(0,14,0)):
                tube('uveg',[(0,0,-2.1),(0,0,3.5)],.17,P['G2'],smooth=False); ball('gomb',.2,P['INK'],loc=(0,0,-2.05),seg=20); tube('szal',[(0,0,-2.0),(0,0,1.9)],.065,P['INK'],smooth=False)
                boxes('osz',[(.0,-.17,.3+i*.2,.2 if i%5 else .3,.012,.035) for i in range(15)],P['INK']); lathe('vege',[(0,3.42),(.2,3.42,.03),(.2,3.7,.1),(0,3.75)],P['B2'],n=32)

def felkor(jel,g=.07):
    """Fél korong körvonala, a felezővonal felől g réssel."""
    def f(ins):
        r=R-ins; h=g+ins; a0=math.asin(h/r); n=q(96,40); return [(r*math.cos(a0+(math.pi-2*a0)*i/n),jel*r*math.sin(a0+(math.pi-2*a0)*i/n)) for i in range(n+1)]
    return f
def tabletta(P,r):
    kreta=mat('kreta','#f6f9fa',.8); nedves=mat('nedveskreta','#dcecf4',.45,coat=.4); k=r/R; rnd=random.Random(11)
    with mozgo('tabletta',scale=(k,k,1)):
        lathe('horony',[(0,-.17),(R-.12,-.17)],P['B2'],n=96); lathe('test',[(0,-.24),(R,-.24),(R,SZINT+.2)],kreta,n=192); lathe('nedves',[(R,SZINT+.2),(R+.0,SZINT+.02),(R-.1,FENEK),(0,FENEK)],nedves,n=192)
        for j in (-1,1): stack('fel',felkor(j),[(0,-.25),(0,-.15,.05),(.13,0,.06),(.5,0)],kreta,ang=30)
        ring('perem',R-.52,R-.42,-.012,P['B2'],h=.018,n=192)
        dots=[]
        for i in range(110):
            a=rnd.uniform(0,TAU); d=(R-.75)*math.sqrt(rnd.random()); x,y=d*math.cos(a),d*math.sin(a)
            if abs(y)>.35: dots.append((x,y,rnd.uniform(.022,.05)))
        def b(bm):
            for x,y,d in dots: bmesh.ops.create_circle(bm,cap_ends=True,segments=10,radius=d,matrix=Matrix.Translation((x,y,.004)))
        join_mesh('szemcse',b,P['B2'])
    with mozgo('felirat',scale=(min(1,r/3.3),)*2+(1,)):
        pr=mat('preselt','#a9d4ec',.6); text('SELEJT',1.75,pr,loc=(0,1.32,.0),font='tabla',ex=.02,space=1.05); text('500 mg',1.35,pr,loc=(0,-1.22,.0),font='tabla',ex=.02,space=1.05)

def hab(P,r):
    """Pezsgő perem. Az origója a vízszinten van, így egyenletesen kicsinyítve is a felszínen marad."""
    k=r/R; rnd=random.Random(5); feh=mat('habfeher','#fbfeff',.25,coat=.6,sss=.15); it=[]
    szel=lambda a:.5+.22*math.sin(a*5+.6)+.16*math.sin(a*11+2)+.1*math.sin(a*17)   # mennyire folyik szét a hab ott
    for i in range(900):
        a=rnd.uniform(0,TAU); u=rnd.random(); d=R-.06+u*szel(a)*1.15; it.append((d*math.cos(a),d*math.sin(a),(1-u)*rnd.uniform(0,.26)-.03,rnd.uniform(.05,.15)+(.09 if rnd.random()<.16 else 0)*(1-u*.5)))
    for i in range(46):
        a=rnd.uniform(0,TAU); d=R+szel(a)*1.2+rnd.uniform(.05,.4); it.append((d*math.cos(a),d*math.sin(a),0,rnd.uniform(.03,.07)))
    seg=q(16,6)
    with mozgo('hab',loc=(0,0,SZINT),scale=k):
        gyongyok('gyongy',it,feh,seg)
        hullam=attetszo('hullam','#ffffff',.5)
        for r_,w,a0,a1 in ((R+.95,.06,200,335),(R+1.0,.06,20,150),(R+1.45,.045,240,310),(R+1.5,.045,60,115)): szelet('hullam',r_,r_+w,.012,.012,60,hullam,a0=a0,a1=a1)
    for g in range(3):
        with mozgo(f'buborek-{g+1}',loc=(0,0,FENEK+.4+g*.45),scale=(k,k,1)):
            bu=[]
            for i in range(30): a=rnd.uniform(0,TAU); d=R+rnd.uniform(.05,.55); bu.append((d*math.cos(a),d*math.sin(a),rnd.uniform(-.2,.2),rnd.uniform(.04,.1)))
            gyongyok('bubi',bu,P['CER'],8)
def attetszo(nev,szin,alfa):
    """Áttetsző matt festék."""
    if nev in MATS: return MATS[nev]
    m=bpy.data.materials.new(nev); m.use_nodes=True; t=m.node_tree; n=t.nodes; n.clear(); L=t.links.new
    o=n.new('ShaderNodeOutputMaterial'); mx=n.new('ShaderNodeMixShader'); d=n.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value=(*lin(szin),1); mx.inputs[0].default_value=alfa
    L(n.new('ShaderNodeBsdfTransparent').outputs[0],mx.inputs[1]); L(d.outputs[0],mx.inputs[2]); L(mx.outputs[0],o.inputs[0])
    m['ki']='festek'; m['ki_szin']=lin(szin); m['ki_alfa']=alfa; MATS[nev]=m; return m

# ------------------------------------------------------------------ helyszín: vizes pult
MX,MY,MW,MD=16.9,8.75,12.8,6.4          # a mosogatómedence közepe és mérete
def csap(P,ki=(0,-3),**k):
    """Álló laborcsap a pulton, hattyúnyakkal a csésze pereme fölött. ki: a kifolyó helye a tövéhez képest."""
    x,y=ki; d=math.hypot(x,y); e=lambda t,z:(x*t,y*t,z)
    with grp('csap',**k):
        lathe('talp',[(0,0),(1.0,0,.04),(1.0,.14,.07),(.62,.34,.12),(.52,.5),(.52,1.7,.12),(.36,1.86,.06),(.3,2.0),(0,2.0)],P['ST'],n=72); lathe('ov',[(.51,.72),(.55,.72,.03),(.55,1.0,.03),(.51,1.0)],P['B2'],n=56)
        tube('cso',path3([e(0,1.8),e(0,4.05),e(1,4.05),e(1,3.2)],.62,12),.24,P['ST'],smooth=False,bres=8)
        lathe('kifolyo',[(.2,.2),(.33,.2,.04),(.33,-.22,.05),(.22,-.22),(.22,0),(0,0)],P['B2'],loc=e(1,3.2),n=40)
        with grp('fogantyu',loc=(.45,0,1.32),rot=(0,90,0)):
            lathe('szar',[(.22,0),(.22,.42),(.14,.46),(.14,.7)],P['ST'],n=32)
            with grp('kereszt',loc=(0,0,.66),rot=(0,0,30)):
                for a in range(0,360,90): lathe('kar',[(0,0),(.11,0),(.09,.5,.05),(.17,.7,.1),(0,.84)],P['W'],loc=(0,0,.1),rot=(90,0,a),n=28)
                lathe('agy',[(0,-.08),(.27,-.08,.05),(.27,.25,.08),(0,.28)],P['W'],n=40); lathe('jel',[(0,.275),(.17,.275),(.15,.31,.02),(0,.31)],P['B3'],n=32)
def tasak(P,**k):
    """A tabletta feltépett tasakja."""
    W,H=6.6,8.2; n=22; rnd=random.Random(2); fel=[(-W/2+W*i/n,H/2-.5+(.28 if i%2 else -.1)+rnd.uniform(-.1,.1)+.9*(i/n)) for i in range(n+1)]
    with grp('tasak',**k):
        al=[(-W/2+W*i/40,-H/2+(.1 if i%2 else 0)) for i in range(41)]
        sil('folia',[(al+[(x,y) for x,y in reversed(fel)],False)],.24,.08,P['ST2'],loc=(0,0,.12)); 
        sil('nyomat',[([(-W/2+.3,-H/2+.9,.2),(W/2-.3,-H/2+.9,.2),(W/2-.3,H/2-.55,.2),(-W/2+.3,H/2-1.2,.2)],False)],.02,.004,P['CER'],loc=(0,0,.25))
        sil('sav',[([(-W/2+.3,-H/2+.9,.2),(W/2-.3,-H/2+.9,.2),(W/2-.3,-H/2+2.5,.05),(-W/2+.3,-H/2+2.5,.05)],False)],.02,.004,P['B2'],loc=(0,0,.256))
        boxes('hegesztes',[(0,-H/2+.18+i*.16,.243,W-.5,.05,.02) for i in range(4)],P['ST'])
        text('PEZSGŐ-',1.15,P['INK'],loc=(-2.65,1.95,.262),font='tabla',align='LEFT',ex=.003); text('TABLETTA',1.15,P['INK'],loc=(-2.65,.75,.262),font='tabla',align='LEFT',ex=.003)
        text('Hat alanynak elég.',.44,P['B3'],loc=(-2.6,-.45,.262),align='LEFT',ex=.003); text('Egynek marad.',.44,P['B3'],loc=(-2.6,-1.02,.262),align='LEFT',ex=.003); text('1 DB',.9,P['CER'],loc=(-2.6,-2.45,.27),font='tabla',align='LEFT',ex=.003)
def tabla(P,**k):
    with grp('tilos',**k):
        slab('lap',6.6,2.0,.18,.3,.07,P['W'],rot=(90,0,0)); stack('keret',rr(6.3,1.7,.2),[(0,.17),(0,.195)],P['INK'],rot=(90,0,0)); stack('belso',rr(6.14,1.54,.14),[(0,.18),(0,.205)],P['CER'],rot=(90,0,0))
        text('FÜRDENI TILOS',.86,P['INK'],loc=(0,-.21,-.02),rot=(90,0,0),font='tabla',ex=.004)
        for x in (-3.0,3.0): screw(.09,P['ST'],P['INK'],loc=(x,-.19,.0),rot=(90,0,0))
def kacsa(P,**k):
    """Halványkék gumikacsa védőszemüvegben."""
    with grp('kacsatest',**k):
        t=ball('test',1,P['B1'],scale=(.95,1.25,.72)); ball('farok',.42,P['B1'],loc=(0,1.12,.32),scale=(.8,1,.7),rot=(-35,0,0)); 
        for s in (-1,1): ball('szarny',.55,P['B1'],loc=(s*.82,.2,.12),scale=(.36,1.05,.62),rot=(-12,0,s*-10))
        ball('fej',.66,P['B1'],loc=(0,-.62,1.0)); lathe('csor',[(0,0),(.3,0,.1),(.22,.3,.1),(0,.36)],P['B3'],loc=(0,-1.2,.88),rot=(90,0,0),scale=(1.25,.55,1),n=32)
        torus('pant',.67,.055,P['INK'],loc=(0,-.6,1.14),rot=(8,0,0),n=48,k2=8)
        for s in (-1,1):
            with grp('lencse',loc=(s*.28,-1.16,1.17),rot=(82,0,s*18)): lathe('keret',[(.2,-.1),(.29,-.1,.03),(.29,.1,.04),(.2,.1)],P['W'],n=40); lathe('uveg',[(0,.06),(.22,.04)],P['B3'],n=32); ball('csillam',.05,P['CER'],loc=(.08,.09,.06),seg=10)
def szivacs(P,**k):
    rnd=random.Random(6)
    with grp('szivacs',**k):
        slab('test',2.7,1.8,.72,.26,.14,P['B2']); slab('dorzs',2.7,1.8,.2,.26,.08,P['B3'],loc=(0,0,.7)); 
        for i in range(26): 
            x=rnd.uniform(-1.15,1.15); lathe('lyuk',[(0,0),(rnd.uniform(.04,.1),0)],P['B3'],loc=(x,-.902,rnd.uniform(.14,.6)),rot=(90,0,0),n=14)
def tocsa(P,x,y,r,seed):
    """Vízcsepp a pulton."""
    rnd=random.Random(seed); m=attetszo('tocsa','#a8dcf5',.45); 
    pts=[(r*(1+.22*math.sin(3*t+seed)+.12*math.sin(5*t+seed*2))*math.cos(t),r*(.72+.16*math.sin(2*t+seed))*math.sin(t)) for t in [TAU*i/14 for i in range(14)]]
    sil('tocsa',[(pts,True)],.1,.045,m,res=5,loc=(x,y,PULT+.03))

def csempe(P,y,x0,x1,z0,sorok,w=4.4,h=2.2,g=.12):
    """Fektetett, eltolt soros világos csempe: másik fal, mint a nagy asztalé."""
    m=mat('metro','#ffe9e0',.16,coat=.6); rnd=random.Random(1)
    def b(bm):
        for j in range(sorok):
            x=x0-(w/2 if j%2 else 0)
            while x<x1:
                bmesh.ops.create_cube(bm,size=1,matrix=Matrix.Translation((x+w/2,y+rnd.uniform(-.012,.012),z0+j*h+h/2))@Matrix.Rotation(rnd.uniform(-.005,.005),4,'X')@Matrix.Diagonal((w-g,.4,h-g,1))); x+=w
    o=join_mesh('metro',b,m); q_=o.modifiers.new('b','BEVEL'); q_.width=.1; q_.segments=3; q_.harden_normals=True
    boxes('metrofuga',[((x0+x1)/2,y+.14,z0+sorok*h/2,x1-x0+w,.3,sorok*h)],mat('metrofuga','#fffaf7',.8))
def hatter(P,csepp=.5):
    keramia=mat('vizespult','#cfe6f1',.2,coat=.55); FAL=12.9
    with grp('hatter'):
        # pult kivágással a medencének, csepegtető bordákkal
        L,F,B=62,-17,FAL-.2
        rect=[(-L,F),(L,F),(L,B),(-L,B)]; hole=[(MX-MW/2,MY-MD/2,1.2),(MX+MW/2,MY-MD/2,1.2),(MX+MW/2,MY+MD/2,1.2),(MX-MW/2,MY+MD/2,1.2)]
        sil('pult',[(rect,False),(hole,False)],1.2,.14,keramia,loc=(0,0,PULT-.6))
        lathe('hajlat',[(0,0)],keramia) if False else None
        slab('hatperem',2*L,.7,.8,.15,.15,P['W'],loc=(0,B-.3,PULT))
        for y in [2.2+.95*i for i in range(9)]:
            x1=min(-math.sqrt(max(0,10.9**2-y*y))-.35,-5.6)
            tube('borda',[(-29,y,PULT+.02),(x1,y,PULT+.02)],.16,P['W'],smooth=False,bres=5); [ball('bordaveg',.16,P['W'],loc=(x,y,PULT+.02),seg=16) for x in (x1,)]
        # medence, benne víz és a kacsa
        with grp('medence',loc=(MX,MY,PULT)):
            stack('peremk',rr(MW+.7,MD+.7,1.4),[(0,-.02),(0,.12,.07),(.3,.12,.1),(.42,-.1)],P['ST'],cap=False)
            stack('tekno',rr(MW-.0,MD-.0,1.2,12),[(0,.05),(.05,-2.6),(.25,-3.6,.6),(1.5,-3.8)],P['ST2'],cap=False); boxes('alj',[(0,0,-3.8,MW-2,MD-2,.02)],P['ST2'])
            sil('viz',[([(-MW/2+.02,-MD/2+.02,1.2),(MW/2-.02,-MD/2+.02,1.2),(MW/2-.02,MD/2-.02,1.2),(-MW/2+.02,MD/2-.02,1.2)],False)],.02,.004,P['LQ'],loc=(0,0,-.75))
            with mozgo('kacsa',loc=(-3.6,-.3,-.45),rot=(0,4,-24)): kacsa(valt(P,B1='vanilia',B3='barack2'),scale=1.4)
            hm=attetszo('hullam','#ffffff',.5)
            for r_ in (1.95,2.45): szelet('hullam',r_,r_+.05,-.725,-.725,60,hm,loc=(-3.6,-.3,0))
        csempe(P,FAL+.2,-32-4.4*8,32,PULT+.75,6)
        tabla(P,loc=(-2.4,FAL-.08,PULT+2.08),scale=1.05)
        # csap és a cseppje
        CX,CY=4.7,7.25; csap(P,ki=(CX-7.7,CY-10.2),loc=(7.7,10.2,PULT))
        with mozgo('csepp',loc=(CX,CY,SZINT+csepp)): lathe('csepptest',[(0,-.17),(.1,-.15,.03),(.15,-.03,.08),(.05,.2,.05),(0,.3)],P['LQ'],n=24)
        with grp('gyuruk',loc=(CX,CY,SZINT)):
            for r_,w in ((.35,.06),(.75,.045)): szelet('hullam',r_,r_+w,.012,.012,40,attetszo('hullam','#ffffff',.5))
        # apróságok
        tasak(valt(P,B2='menta2'),loc=(-13.0,7.3,PULT+.17),rot=(0,0,17)); szivacs(valt(P,B2='vanilia',B3='menta2'),loc=(13.0,-6.3,PULT),rot=(0,0,28),scale=1.25)
        # hátul balra száradó üvegek a bordákon, a csap mellett szappan
        H.fozopohar(P,1.5,3.6,szint=0,loc=(-8.6,10.9,PULT+3.85),rot=(0,180,40),scale=.98); H.fozopohar(P,1.1,2.6,szint=0,loc=(-17.6,11.2,PULT+2.9),rot=(0,180,-20)); H.erlenmeyer(P,szint=0,dugo=False,loc=(-5.6,11.6,PULT+3.3),rot=(0,180,0),scale=.56) if False else None
        with szinben(LQ='le_levendula',LQ2='le_levendula',B2='levendula',B1='levendula',SZIL='levendula'): H.szappan(P,loc=(4.9,11.7,PULT),rot=(0,0,-20),scale=.58)
        # oldalt: két üveg víz (az egyik biztosan), elöl törlőkendő
        H.reagens(P,'H2O','víz',loc=(13.0,1.7,PULT),rot=(0,0,-10),scale=.8); H.reagens(valt(P,LQ2='le_levendula',B2='levendula'),'H2O?','talán víz',loc=(14.6,-1.5,PULT),rot=(0,0,-22),scale=.8); H.gumidugo(valt(P,B2='korall'),loc=(11.9,3.7,PULT),scale=.9)
        H.rongy(valt(P,RONGY=szin('vanilia',.9,0)),7.5,6,seed=1,loc=(-13.3,-6.6,PULT),rot=(0,0,24))
        # vizes lábnyomok: valaki már kimászott
        m=attetszo('tocsa','#5fb2df',.6); nyom=[(-11.0,-1.2),(-11.9,-.35),(-12.4,.75),(-13.4,1.1),(-14.2,1.95),(-15.2,2.0)] 
        for i,(x,y) in enumerate(nyom):
            with grp('nyom',loc=(x,y,PULT+.012),rot=(0,0,62+8*(i%2)),scale=.8*(1-.06*i)):
                sil('talp',[([(-.2,-.42),(.2,-.42),(.3,.1),(0,.3),(-.3,.1)],True)],.02,.005,m,res=6); [sil('ujj',[(circ(a,b_,.11,14),False)],.02,.005,m) for a,b_ in ((-.27,.42),(0,.55),(.27,.42))]
        for i,(x,y,r_) in enumerate(((10.9,3.3,.4),(9.9,6.9,.25),(-10.4,-5.0,.45),(11.6,-3.9,.5),(15.4,-4.4,.25),(-10.9,-3.4,.2),(6.0,10.6,.22))): tocsa(P,x,y,r_,i)

def epit(n=6,arany=1,t=0):
    S=reset(); lib.S=S; P=H.hpal(); full=teljes(n)
    csesze(P,full/R,t); tabletta(P,full*arany); hab(P,full*arany); hatter(P)
    return S,P,full

def J(th,r): t=math.radians(th); return (r*math.sin(t),-r*math.cos(t))
def alanyok(P,full,r):
    def a(i,akcio,f,th,d,z,nez,tilt=(0,0)): character(i,akcio,f,(*J(th,d),z),rotz=nez,tilt=tilt)
    a(1,'Run',.75,50,.66*r,0,40); a(3,'Hit',.5,53,r+1.1,.7,-12,(4,20)); a(2,'Run',.3,-37,.72*r,0,38); a(0,'Win',.4,-104,.78*r,0,26)
    # kiesettek a folyadékban: csak a fejük van kint
    m=attetszo('alanyhullam','#ffffff',.6)
    for i,th in ((4,-68),(5,128)):
        x,y=J(th,full+1.9); character(i,'Idle',.5,(x,y,-2.05),rotz=math.degrees(math.atan2(-x,9+y)))
        for r_,w in ((1.2,.09),(1.62,.05)): szelet('alanygyuru',r_,r_+w,SZINT+.014,SZINT+.014,48,m,loc=(x,y,0))

MOZOG={'tabletta','felirat','hab','jelolo','kacsa','csepp','buborek-1','buborek-2','buborek-3'}   # a játékban csak ezek mozognak, a többi a képbe sül
def allo(): return {o['mozgo'] for o in lib.S.objects if o.get('mozgo')}-MOZOG

if __name__=='__main__':
    mit=sys.argv[1] if len(sys.argv)>1 else 'proba'; n=int(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2].isdigit() else 6
    if mit=='jatek':
        probal=dict(szeles=1000,spp=12) if 'kicsi' in sys.argv else {}
        for nev in ('lap','glb'):
            if nev in sys.argv or not {'lap','glb'}&set(sys.argv):
                lib.Q[0]=1 if nev=='lap' else .4; epit(6); jatekkamera(0,.3,1.35,2*R+8,1.5*R+4,34,24,tavol=1.3,fordul=28); laborfeny(); jatekba('korong',sut=allo(),mit=(nev,),**probal)
    elif mit=='glb': lib.Q[0]=.45; epit(6); kiir('korong')
    else:
        ar=.74; S,P,full=epit(n,ar,SZUKUL[0]+15*(1-ar)); alanyok(P,full,full*ar); jatekkamera(0,.3,1.35,2*full+8,1.5*full+4,34,24,tavol=1.3,fordul=28); laborfeny(); kep('korong' if n==6 else f'korong-{n}',kesz=mit=='kesz')
