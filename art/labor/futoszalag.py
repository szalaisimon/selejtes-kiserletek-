"""Futószalag (`futoszalag`) = szendvicsbár egy laborasztalon, magasról, sarkosan nézve.

A játék koordinátáiban épül: az asztal teteje z=0, a szalag közepe az origó. Futtatás a projekt gyökeréből:
.venv-blender/bin/python art/labor/futoszalag.py [proba|kesz] | jatek [lap|glb] [kicsi]
A képen az asztal, a sziget (szalag háza, pultja, adagolója) és a körülötte hagyott holmik vannak. Minden, ami a létszámtól függ vagy mozog, külön rész, a view.ts példányosítja:
`t_*` tárgyak (laposak, a talpuk z=0), `kenyer`, `talca`, `szek`, `recept` (a lapja az xy síkban), `fogo`, `kez` (az ujjhegyeknél az origója).
"""
from lib import *; import lib
from props import *
import hatter as H; from szinek import *
FEL_X,SUGAR,SZAL_Y,SZEL=2.7,2.9,.6,1.9      # state.ts
KAMERA=dict(x=0,y=.9,z=.2,szeles=25.5,magas=15.6,dontes=55,latoszog=26,tavol=1,fordul=30)   # a view.ts `shot` számai
KUKA=(7.4,-10.6)                           # a view.ts `KUKA`: a rontott szendvics helye (játék x, z)

def elek(name,items,m,bev=.03,**k): return H.elek(name,items,m,bev,**k)
def stadion(r,n=28):
    """A stadion körvonala r sugárral; inset függvény a `stack`-hez."""
    def f(ins):
        q_=r-ins; out=[]
        for cx,a0 in ((FEL_X,-90),(-FEL_X,90)):
            for i in range(n+1):
                a=math.radians(a0+180*i/n); out.append((cx+q_*math.cos(a),q_*math.sin(a)))
        return out
    return f
def gyuru(name,r0,r1,z0,z1,m,bev=.05,**k):
    """Stadion alakú gyűrű, r0-tól r1-ig."""
    a=stadion(r0); b=stadion(r1); rings=[[(x,y,z0) for x,y in b(0)],[(x,y,z1-bev) for x,y in b(0)],[(x,y,z1) for x,y in b(bev)],[(x,y,z1) for x,y in a(-bev)],[(x,y,z1-bev) for x,y in a(0)],[(x,y,z0) for x,y in a(0)]]
    return loft(name,rings,m,cap=False,**k)

def sziget(P):
    belso,kulso=SUGAR-SZEL/2,SUGAR+SZEL/2
    with grp('sziget'):
        stack('talp',stadion(kulso+1.55),[(.12,0),(0,.05,.03),(0,.3,.06),(.1,.36)],P['B2'])
        # pult a szalag körül: ezen állnak a tálcák
        gyuru('pult',kulso+.02,kulso+1.4,.2,SZAL_Y+.06,P['CER'],.08); gyuru('pultel',kulso+1.3,kulso+1.43,.3,.44,P['B3'],.02)
        gyuru('szalag',belso,kulso,.3,SZAL_Y,mat('szalaglap','#d9ebf5',.6),.02)
        for r in (belso+.05,kulso-.05): gyuru('szel',r-.05,r+.05,.4,SZAL_Y+.035,P['ST2'],.02)
        # középső adagoló: innen pottyannak a tárgyak
        stack('kozep',stadion(belso-.04),[(0,.3),(0,SZAL_Y+.12,.08),(.14,SZAL_Y+.14)],P['W'])
        stack('kozepcsik',stadion(belso-.3),[(0,SZAL_Y+.1),(0,SZAL_Y+.16,.02),(.05,SZAL_Y+.16)],P['B1'])
        lathe('tolcser',[(1.5,SZAL_Y+.1),(1.5,SZAL_Y+.35,.1),(1.28,1.25,.12),(1.05,1.25,.08),(.85,.8),(0,.75)],P['W'],n=72); lathe('tolcsergyuru',[(1.4,.98),(1.5,.98,.03),(1.46,1.16,.03),(1.3,1.16)],P['B3'],n=72)
        lathe('lyuk',[(.0,.82),(.98,.82)],P['RUB'],n=48)
        for s in (-1,1):
            with grp('gomb',loc=(s*2.85,-.0,SZAL_Y+.16)):
                stack('lap',rr(1.5,1.9,.3),[(0,0),(0,.1,.03),(.04,.1)],P['W']); 
                for i in range(3):
                    for j in range(2): cyl('g',.17,.16,P['B2' if (i+j)%2 else 'CER'],b=.04,n=20,loc=(-.32+j*.64,-.55+i*.55,.08))
        n=26
        for i in range(n):
            a=TAU*i/n
        for s in (-1,1):
            for x in (-1.9,0,1.9): screw(.12,P['ST'],P['INK'],loc=(x,s*(kulso+1.18),SZAL_Y+.06))

def asztal(P):
    H.pult(P,120,120,perem=False,loc=(0,60,0))
    # kockás terítő a sziget alatt
    a,b=[],[]; s=1.7; nx,ny=15,11
    for i in range(nx):
        for j in range(ny): (a if (i+j)%2 else b).append(((i-(nx-1)/2)*s,(j-(ny-1)/2)*s,.02,s,s,.02))
    boxes('kockak',a,mat('terito1','#fde0d7',.8)); boxes('kockak2',b,mat('terito2','#fdf6f1',.8)); w,d=nx*s,ny*s
    slab('teritoszel',w+.7,d+.7,.02,.4,.01,mat('terito3','#f7c2b5',.8))

def holmik(P):
    """Az asztal széle: konyhai és labordolgok, a kép sarkaiban."""
    with grp('kuka_allo',loc=(KUKA[0],-KUKA[1],0),scale=.5,rot=(0,0,30)): H.kuka(P,'SELEJT')
    zoldit(); H.reagens(valt(P,LQ2='le_menta',B2='menta2'),'TRUTYI','SZÓSZ',loc=(-9.5,9.0,0),scale=.72,rot=(0,0,20)); H.reagens(valt(P,LQ2='le_vanilia',B2='vanilia'),'SÓ','(HOMOK)',loc=(-6.6,10.6,0),scale=.62,rot=(0,0,30)); H.spriccflaska(valt(P,B2='korall'),'KETCHUP?',loc=(-2.8,11.4,0),scale=.62,rot=(0,0,25))
    H.kaktusz(P,loc=(-.6,13.6,0),scale=.6,rot=(0,0,30)); H.kemcsotarto(valt(P,LQ='le_barack',LQ2='le_vanilia',B2='menta'),6,loc=(4.6,14.2,0),scale=.7,rot=(0,0,20))
    H.papirtorlo(P,loc=(-13.6,6.4,0),scale=.66); H.bogre(valt(P,B2='menta2',B3='korall2'),'SZAKÁCS',loc=(-14.6,1.4,0),scale=.8,rot=(0,0,30))
    with grp('jz',loc=(-12.2,-6.6,.02),rot=(0,0,38),scale=.5): H.jegyzet(valt(P,B2='menta'),'RENDELÉS','SELEJT')
    H.szike(P,7,loc=(-15.0,-2.6,.1),rot=(0,0,60)); H.csipesz(P,7,5,loc=(4.0,-11.0,.1),rot=(0,0,24)); H.szivacs(valt(P,B2='vanilia',B3='menta2'),loc=(8.8,-9.4,0),rot=(0,0,10),scale=.7)
    H.petri(valt(P,VA='le_vanilia'),1.9,tartalom='VA',loc=(-3.4,-11.8,0),scale=.8); H.szamologep(P,'80085',loc=(13.8,-6.8,0),rot=(0,0,46),scale=.7); H.fozopohar(valt(P,LQ='le_menta'),2.0,5,loc=(14.6,2.6,0),scale=.62); H.vattauveg(P,loc=(-7.4,-11.2,0),scale=.6,rot=(0,0,30))
    H.preparatum(P,'szemek',loc=(13.0,7.4,0),scale=.66,rot=(0,0,30))

# ------------------------------------------------------------------ tárgyak: laposak, felülről is felismerhetők, kb. 1,5 szélesek
def targyak(P,o):
    sarga=mat('sajt','#f3cf5e',.45); lyuk=mat('sajtlyuk','#cf9f34',.6); piros=mat('paradicsom','#e4604f',.3,coat=.4); pirosb=mat('paradicsombel','#f3a08f',.35); zold=mat('salata','#8fcb62',.5); zoldv=mat('salataer','#cdeaa6',.6)
    tf=mat('tojasfeher','#fdfdf8',.25,coat=.4); ts=mat('tojassarga','#f6b73a',.2,coat=.6); sz=mat('szalonna','#d9707a',.4); szz=mat('szalonnazsir','#fbe3dc',.45); hal=mat('hal','#7fa9c6',.3,coat=.4); halh=mat('halhas','#dfeaf1',.4); go=mat('gomba','#e9d3b4',.6); gok=mat('gombakalap','#a9764c',.5); fa=mat('egerfa','#d8a868',.6)
    with mozgo('t_sajt',loc=o(0)):
        sil('s',[([(-.78,-.62,.1),(.8,-.5,.1),(.1,.8,.12)],False)],.3,.05,sarga,loc=(0,0,.15),res=4)
        for x,y,r in ((-.3,-.35,.17),(.3,-.28,.12),(.1,.22,.15),(-.02,-.05,.08)): cyl('l',r,.02,lyuk,b=.005,n=16,loc=(x,y,.29))
    with mozgo('t_paradicsom',loc=o(1)):
        cyl('p',.72,.26,piros,b=.08,n=32); 
        for i in range(6):
            a=TAU*i/6; sil('m',[([(.14,.04,.03),(.5,.2,.1),(.56,-.02,.08),(.5,-.2,.1),(.14,-.04,.03)],False)],.03,.005,pirosb,loc=(0,0,.262),rot=(0,0,math.degrees(a)),res=3)
    with mozgo('t_salata',loc=o(2)):
        n=q(54); pts=[]
        for i in range(n): t=TAU*i/n; r=.76+.09*math.sin(9*t); pts.append((r*math.cos(t),r*.86*math.sin(t)))
        bm_r=[[(x*k,y*k,z+.09*math.sin(9*TAU*i/n+k*4)*k) for i,(x,y) in enumerate(pts)] for k,z in ((1,.08),(1,.14),(.6,.2),(.15,.17))]
        loft('s',bm_r,zold,ang=60); boxes('er',[(0,0,.24,1.2,.07,.03)],zoldv)
        for s in (-1,1):
            for x in (-.25,.15): boxes('er2',[(x+.12,s*.2,.235,.45,.045,.03,s*42)],zoldv)
    with mozgo('t_tojas',loc=o(3)):
        sil('f',[([(-.75,-.1),(-.5,-.55),(-.05,-.5),(.35,-.7),(.75,-.25),(.68,.3),(.25,.45),(-.05,.72),(-.5,.5)],True)],.16,.06,tf,loc=(0,0,.08),res=4); ball('s',.33,ts,seg=26,loc=(.02,-.03,.14),scale=(1,1,.7))
    with mozgo('t_szalonna',loc=o(4)):
        def csik(y0,w,m,h):
            N=14; rings=[]
            for i in range(N+1):
                x=-.85+1.7*i/N; z=.1+.07*math.sin(i*1.1); yy=y0+.05*math.sin(i*1.1+1); rings.append([(x,yy-w/2,z),(x,yy+w/2,z),(x,yy+w/2,z+h),(x,yy-w/2,z+h)])
            loft('cs',rings,m,ang=30)
        for y in (-.36,.36):
            csik(y,.62,sz,.1); csik(y+.13,.13,szz,.115); csik(y-.17,.09,szz,.115)
    with mozgo('t_hal',loc=o(5)):
        sil('t',[([(-.9,.42,.05),(-.68,0,.05),(-.9,-.42,.05),(-.45,-.12,.1),(.1,-.4,.4),(.62,-.28,.3),(.88,0,.1),(.62,.28,.3),(.1,.4,.4),(-.45,.12,.1)],False)],.26,.09,hal,loc=(0,0,.13),res=4)
        sil('h',[([(-.35,0),(.05,-.26),(.45,-.2),(.45,.2),(.05,.26)],True)],.04,.01,halh,loc=(0,0,.262),res=4); cyl('sz',.09,.03,P['CER'],b=.005,n=16,loc=(.64,.08,.255)); cyl('sz',.05,.035,P['INK'],b=.005,n=12,loc=(.65,.08,.258))
        for i in range(3): boxes('szalka',[(-.12+i*.2,0,.285,.035,.3-.04*i,.02)],hal)
    with mozgo('t_gomba',loc=o(6)):
        sil('k',[([(-.75,-.02,.2),(-.6,.42,.3),(0,.72,.4),(.6,.42,.3),(.75,-.02,.2),(.2,-.06,.05),(-.2,-.06,.05)],False)],.26,.06,gok,loc=(0,0,.13),res=4); sil('b',[([(-.56,.06,.1),(-.42,.32,.2),(0,.52,.3),(.42,.32,.2),(.56,.06,.1)],False)],.03,.005,go,loc=(0,0,.265),res=4)
        sil('sz',[([(-.24,.05),(.24,.05),(.2,-.45,.05),(.32,-.72,.12),(-.32,-.72,.12),(-.2,-.45,.05)],False)],.24,.05,go,loc=(0,0,.13),res=4)
    with mozgo('t_szem',loc=o(7)):
        ball('g',.56,mat('szemgolyo','#f7f6f1',.15,coat=.8),seg=28,loc=(0,0,.5)); lathe('i',[(0,.02),(.27,-.03,.03),(.3,-.12),(0,-.12)],P['IRIS'],loc=(.08,-.12,1.04),rot=(14,8,0),n=26); lathe('p',[(0,.05),(.14,.035),(.14,-.03),(0,-.03)],P['BLK'],loc=(.08,-.12,1.04),rot=(14,8,0),n=20)
        for a in (30,110,190,300): tube('er',[(.5*math.cos(math.radians(a)),.5*math.sin(math.radians(a)),.76),(.4*math.cos(math.radians(a+12)),.4*math.sin(math.radians(a+12)),.9)],.022,mat('szemer','#e06a6a',.5),smooth=False,bres=1)
    with mozgo('t_eger',loc=o(8)):
        elek('f',[(0,0,.1,1.7,1.05,.2)],fa,.04); tube('rugo',[(-.1,-.42,.27),(-.1,.42,.27)],.09,P['INK'],smooth=False); tube('keret',path3([(-.1,-.4,.27),(.72,-.4,.27),(.72,.4,.27),(-.1,.4,.27)],.12,3),.05,P['INK'],smooth=False,bres=2)
        sil('sajt',[([(-.68,-.22,.04),(-.3,-.16,.04),(-.45,.24,.04)],False)],.2,.03,sarga,loc=(0,0,.3),res=3); tube('pocok',[(-.3,.2,.24),(.68,.3,.3)],.025,P['ST2'],smooth=False,bres=1)
    kerek=mat('kenyerhej','#c98f52',.55); bel=mat('kenyerbel','#f4e1bd',.8)
    with mozgo('kenyer',loc=o(9)):
        k=rr(1.72,1.55,.42,q(10,4)); stack('h',k,[(.05,0),(0,.05,.04),(0,.24,.05),(.06,.27)],kerek); stack('b',k,[(.1,.26),(.1,.285,.01),(.13,.285)],bel)

def kellekek(P,o):
    F=mat('festheto','#ffffff',.4,coat=.3)
    with mozgo('talca',loc=o(10)):
        lathe('t',[(0,0),(.95,0,.05),(1.12,.13,.03),(1.06,.15,.02),(.92,.06),(0,.06)],F,n=44); ring('b',.0,.8,.062,P['CER'],h=.012,n=40)
    with mozgo('szek',loc=o(11)):
        lathe('u',[(0,.26),(.95,.26,.05),(1.05,.34,.05),(1.05,.44,.05),(.95,.5,.05),(0,.5)],F,n=44); lathe('t',[(0,0),(.8,0,.03),(.8,.08,.04),(.3,.16,.05),(.3,.3),(0,.3)],P['ST2'],n=32)
    # recepttábla: az xy síkban fekszik, felfelé néz; két sorban öt hely
    with mozgo('recept',loc=o(12)):
        stack('keret',rr(3.36,2.36,.34,q(8,3)),[(.02,-.16),(0,-.13,.03),(0,0,.04),(.05,.02)],F); stack('lap',rr(3.06,2.06,.24,q(8,3)),[(0,.0),(0,.035,.01),(.02,.035)],P['PAP'])
        for x,y in HELY: ring('h',.0,.46,.037,mat('recepthely','#d5e8f3',.8),h=.006,n=28,loc=(x,y,0))
    with mozgo('pipa',loc=o(15)): sil('p',[([(-.34,.02,.04),(-.2,.17,.04),(-.06,.0,.03),(.24,.34,.04),(.38,.2,.04),(-.06,-.3,.05)],False)],.08,.02,F,loc=(0,0,.04),res=3)
    with mozgo('fogo',loc=o(13)):
        # hosszú csipesz: a feje az origó fölött, a nyele +y felé (a figurához) nyúlik
        lathe('fej',[(0,.62),(.5,.62,.06),(.56,.74,.06),(.42,.92,.08),(0,.95)],F,n=30)
        for i in range(4):
            a=TAU*(i+.5)/4; c,s=math.cos(a),math.sin(a); tube('ujj',[(.42*c,.42*s,.72),(.92*c,.92*s,.5),(.86*c,.86*s,.12),(.62*c,.62*s,.0)],.085,P['INK'],res=4,bres=2)
        tube('nyel',path3([(0,0,.85),(0,0,1.25),(0,2.7,1.45)],.4,4),.12,F,smooth=False,bres=3); lathe('markolat',[(0,0),(.2,0,.05),(.2,.7,.05),(0,.7)],P['INK'],n=18,loc=(0,2.3,1.42),rot=(-86,0,0))
    G=mat('kesztyu','#8fcdf0',.45,coat=.15); G2=mat('kesztyu2','#6fb9e4',.5)
    with mozgo('kez',loc=o(14)):
        # gumikesztyűs kéz, fentről csippent
        with grp('k',rot=(0,-14,0)):
            ball('teny',1.35,G,seg=30,loc=(.5,0,4.0),scale=(1,1.15,1.05)); lathe('csuklo',[(.95,4.6),(.92,5.6),(1.25,5.8,.08),(1.32,6.4,.1),(1.05,6.5)],G,n=36,loc=(.55,0,0)); lathe('kopeny',[(1.05,6.3),(1.5,6.35,.1),(1.8,18),(0,18)],P['W'],n=36,loc=(.55,0,0)); lathe('gyuru',[(1.0,5.75),(1.34,5.8,.05),(1.34,5.98,.05),(1.0,6.0)],G2,n=36,loc=(.55,0,0))
            for i,y in enumerate((-.95,-.32,.32,.95)): tube('ujj',[(1.0,y,3.9),(1.65,y*1.05,2.9),(1.5,y*.9,1.4),(1.05,y*.7,.2)],.36-.02*abs(i-1.5),G,res=5,bres=4); ball('b',.36,G,seg=16,loc=(1.05,y*.7,.2))
            tube('huvelyk',[(-.3,0,3.9),(-1.15,0,3.0),(-1.35,0,1.6),(-1.0,0,.25)],.42,G,res=5,bres=4); ball('hb',.42,G,seg=16,loc=(-1.0,0,.25))
HELY=((-1.0,.5),(0,.5),(1.0,.5),(-.5,-.5),(.5,-.5))   # a view.ts `HELY`

def nezet(): jatekkamera(**KAMERA)
def feny():
    world(.4,top='#f3faff',bot='#d8ebf6')
    area((-16,-20,30),(0,0,0),7,11500,'#fff5e6'); area((26,-10,20),(2,0,0),16,1700,'#cfeaff'); area((-4,20,30),(0,2,0),16,3000,'#eaf7ff')
def epit(q_=1):
    lib.Q[0]=q_; S=reset(); lib.S=S; P=H.hpal(); sziget(P); return P

def pont(s):
    import re
    L=TAU*SUGAR+4*FEL_X; d=s%L; iv=math.pi*SUGAR
    if d<FEL_X: return d,-SUGAR,0,-1
    d-=FEL_X
    if d<iv: a=d/SUGAR; return FEL_X+SUGAR*math.sin(a),-SUGAR*math.cos(a),math.sin(a),-math.cos(a)
    d-=iv
    if d<2*FEL_X: return FEL_X-d,SUGAR,0,1
    d-=2*FEL_X
    if d<iv: a=d/SUGAR; return -FEL_X-SUGAR*math.sin(a),SUGAR*math.cos(a),-math.sin(a),math.cos(a)
    return -FEL_X+d-iv,-SUGAR,0,-1

if __name__=='__main__':
    mit=sys.argv[1] if len(sys.argv)>1 else 'proba'
    if mit=='jatek':
        r=dict(szeles=1000,spp=12) if 'kicsi' in sys.argv else {}
        if 'lap' in sys.argv or 'glb' not in sys.argv:
            P=epit(.8); asztal(P); holmik(P); nezet(); feny(); jatekba('futoszalag',sut={o['mozgo'] for o in lib.S.objects if o.get('mozgo')},mit=('lap',),**r)
        if 'glb' in sys.argv or 'lap' not in sys.argv:
            P=epit(.32); o=lambda i:(i*20,0,60); targyak(P,o); kellekek(P,o); nezet(); jatekba('futoszalag',mit=('glb',))
    else:
        P=epit(.7); asztal(P); holmik(P); L=TAU*SUGAR+4*FEL_X
        def hely(i):
            x,z,_,_=pont((i+.5)*L/12); return (x,-z,SZAL_Y)
        targyak(P,hely); kellekek(P,lambda i:{10:(5,3,3),11:(9,3,3),12:(-9,3,3),13:(-3,-2.9,1.4),14:(1,6,1),15:(-9,0,3)}[i])
        for i in range(6):
            x,z,nx,nz=pont((i+.5)*L/6); character(i,'Idle',.15*i,(x+nx*3.35,-(z+nz*3.35),.5),rotz=math.degrees(math.atan2(-nx,-nz)))
        nezet(); feny(); kep('futoszalag',kesz=mit=='kesz')
