"""Túltöltött reaktor = vicsorgó lombik a fűtőkosárban, az elszívófülkében. A sor előtt laborpedálok.

Méretek a játékból (reaktor/state.ts, view.ts): a reaktor helye (0, 0, -3.6), a pedálsor z=3.4, köze 3.1, a figurák talpa y=0.
Itt a munkalap teteje z=-.4, a felengedett pedál lapja z=0, lenyomva -.1.

A játék számai a műszeren látszanak: a nyomásmérő 1-8-ig számozott (annyi pont, ahány mp), a vészsáv 2-től vastagodik (onnantól robbanhat),
a kijelző pedig a most elvihető pontot mutatja.

Mozgó részek:
  lombik                          feltöltődéskor duzzad, remeg, robbanás után összerogy (forgáspont: a fészek alja)
    szem_bal, szem_jobb           a szemgolyók (a `_golyo` részük forog); szemoldok_bal, szemoldok_jobb
    szaj > szaj_also              a száj méretezhető, az alsó fogsor lefelé nyílik
    izzadsag, hab, buborek1..3    izzadságcsepp, hab a folyadék tetején, felszálló buborékok
    tu                            a nyomásmérő tűje: 0 mp-nél áll 0-n, mp-enként -33.75 fok a saját z tengelye körül
    dugo > higany                 a dugó felemelkedik és zörög, a higany z-ben nő; rugo_bal, rugo_jobb: z-ben nyúlnak vele
  kijelzo                         a számlap közepe: ide kerül a pontszám; gomb: a hőfokszabályzó; led
  pedal1..6 > pedal1..6_lap       a pedál a zsinórjával együtt csúszik x-ben, a lap lenyomáskor .1-et süllyed; a lámpa anyaga `jel1..6`
  kesztyu                         a gumikesztyű a másik lombikon: a nyomással együtt fújódik fel; lang, csepp, nap: láng, csöpögő csap, a baleseti tábla száma
Futtatás a projekt gyökeréből: .venv-blender/bin/python art/labor/reaktor.py proba|kesz|glb|resz [játékosok] [x0,y0,x1,y1 szélesség]
"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *; import lib; from props import *; from szoba import *
CLR=['#e5231f','#1f62e8','#f0b41c','#1fae4b','#8a35e0','#f0701c']
T=-.4; SORY=-3.4; FW=10.5; KOZ=3.1; RY=3.6; K=.68; C=7.15; R=3.8
def finom(): return lib.Q[0]>=1
def rrq(w,d,r,n=10): return rr(w,d,r,n if finom() else max(3,n//2))
def csikos(n=128): return n if finom() else 160   # a csíkozott gyűrűk szeletszáma mindig a csíkokra essen
def anyagok(P):
    P['FULKE']=mat('fulke','#a3d2ec',.45,coat=.15); P['FULKE2']=mat('fulke_lap','#b7ddf1',.4,coat=.2); P['RES']=mat('res','#4d88a9',.7); P['PADL']=mat('munkalap','#edf4f8',.25,coat=.35)
    P['KOROM']=mat('korom','#6c9cb8',.9); P['KOROM2']=mat('korom2','#86b5d0',.9); P['NITRIL']=mat('nitril','#6dbdec',.38,coat=.25,sss=.1); P['LANG']=mat('lang','#a9e6ff',.4,emit=2.4); P['LANG2']=mat('lang2','#ffffff',.4,emit=3)
    P['PAP']=mat('papir','#fbfdfe',.75); P['VERIT']=mat('verejtek','#d8f3ff',.05,coat=1)
    return P

def szem(P,nev,r,look,iris='IRIS',**k):
    q=(-Vector(look).normalized()).to_track_quat('Y','Z').to_euler()
    with mozgo(nev,**k):
        with mozgo(nev+'_golyo',rot=[math.degrees(a) for a in q]):
            with grp('g',rot=(90,0,0)):
                ball('feher',r,P['EYE'],seg=64); a=.56
                lathe('irisz',[(r*.27,r*1.035),(r*.42,r*.985),(r*math.sin(a),r*math.cos(a)+.012*r)],P[iris],n=56); lathe('irisz_belso',[(r*.26,r*1.042),(r*.37,r*1.006)],mat('irisz_belso','#8fd6f5',.2,coat=.8),n=56)
                lathe('perem',[(r*math.sin(a+.06),r*math.cos(a+.06)),(r*math.sin(a)*1.035,r*math.cos(a)*1.035,r*.02),(r*math.sin(a-.07)*1.035,r*math.cos(a-.07)*1.035)],P['INK'],n=56)
                lathe('pupilla',[(0,r*1.06),(r*.18,r*1.055),(r*.28,r*1.0)],P['BLK'],n=48); ball('csillam',r*.11,P['LAMP'],seg=18,loc=(-r*.14,r*.16,r*1.015)); ball('csillam2',r*.045,P['LAMP'],seg=12,loc=(r*.11,-r*.12,r*1.035))
                rnd=random.Random(int(r*90))
                for i in range(9):
                    b=TAU*i/9+rnd.uniform(-.2,.2); m=rnd.uniform(.16,.24); pts=[]
                    for j in range(6): t=2.1-j*m; bb=b+rnd.uniform(-.12,.12); pts.append((r*1.002*math.sin(t)*math.cos(bb),r*1.002*math.sin(t)*math.sin(bb),r*1.002*math.cos(t)))
                    tube('er',pts,r*.016,P['VEIN'],radii=[1.7,1.4,1.1,.8,.5,.25],bres=3)
def gomb_y(x,z,r): return -math.sqrt(max(.01,r*r-x*x-z*z))

# ------------------------------------------------------------------ reaktor
def futokosar(P,szam=None):
    """A fűtőkosár: talp, ház, kijelző, a peremén vészcsík."""
    for i in range(4):
        a=math.radians(45+90*i); lathe('lab',[(0,0),(.62,0,.08),(.52,.4),(0,.4)],P['RUB'],loc=(3.1*math.cos(a),3.1*math.sin(a),0),n=48)
    lathe('talp',[(0,.32),(4.0,.32,.1),(4.0,.78,.1),(0,.78)],P['B2'],n=128)
    lathe('haz',[(0,.72),(4.1,.72,.1),(4.22,1.05,.2),(4.22,1.55,.04),(4.17,1.58),(4.17,1.66),(4.22,1.69,.04),(4.16,4.3,.5),(3.95,4.86),(3.3,4.9),(3.2,4.7,.3),(1,3.25),(0,3.25)],P['W'],n=144)
    o=lathe('veszperem',[(3.22,4.72),(3.32,5.22,.13),(3.86,5.22,.13)]+[(4.06,4.96,.04),(4.10,4.52,.05)]+[(3.98,4.5)],P['CER'],n=csikos(),seg=6)
    multimat(o,[P['CER'],P['INK']],lambda c: 1 if int((math.degrees(math.atan2(c.y,c.x))+360+c.z*0+5.625)//11.25)%2==0 else 0)
    lathe('ov',[(4.13,4.18),(4.2,4.18,.03),(4.16,4.4,.03),(4.08,4.4)],P['B2'],n=128)
    boxes('szellozo',[(4.2*math.cos(a),4.2*math.sin(a),2.6,.12,.17,1.1,math.degrees(a)) for a in [math.radians(s*(18+i*6.5)-90+s*38) for s in (-1,1) for i in range(5)]],P['RUB'],bev=.04)
    with grp('kezelo',loc=(0,-4.32,2.92),rot=(86.5,0,0)):
        stack('lap',rrq(6.1,2.3,.5),[(0,-1.7),(0,.12,.08),(.09,.12)],P['B1'])
        for x in (-2.8,2.8):
            for y in (-.9,.9): screw(.085,P['ST'],P['INK'],loc=(x,y,.12),rot=(0,0,x*20+y*30))
        stack('kijkeret',rrq(3.0,1.98,.3),[(0,.06),(0,.2,.05),(.07,.2)],P['W']); stack('kij',rrq(2.72,1.7,.2),[(0,.1),(0,.23,.03),(.04,.23)],P['LCD'])
        with mozgo('kijelzo',loc=(-.5,-.02,.24)):
            if szam: 
                with grp('kepi_szam'): text(str(szam),1.75,P['GLOW'],loc=(0,-.02,0),font='tabla',ex=.004)
        text('pont',.42,P['GLOW'],loc=(.66,-.38,.24),font='tabla',ex=.004)
        with grp('skala',loc=(-2.22,.0,0)):
            ticks('osz',.64,.76,.125,11,.04,P['INK'],a0=-50,a1=230); text('HŐFOK',.2,P['INK'],loc=(0,-.93,.125),font='tabla',ex=.003)
            with mozgo('gomb',loc=(0,0,.12),rot=(0,0,-95)): knob(P,.46,.46,teeth=14)
        for i,(y,t) in enumerate(((.62,'FŰT'),(.14,'FORR'),(-.34,'BAJ'))):
            cyl('ledfoglalat',.15,.18,P['ST'],b=.03,n=28,loc=(1.92,y,0)); text(t,.24,P['INK'],loc=(2.2,y,.125),font='tabla',ex=.003,align='LEFT')
            if i<2: ball('ledfeny',.105,P['GLOW'],seg=18,loc=(1.92,y,.18),scale=(1,1,.6))
            else:
                with mozgo('led',loc=(1.92,y,.18)): ball('led',.105,P['INK'],seg=18,scale=(1,1,.6))
def nyomasmero(P,t):
    """A számlap 1-8: ennyi pontot ér, ha most engeded el. A vészsáv 2-től vastagodik."""
    r=1.62; sz=lambda v: math.radians(225-33.75*v)
    cyl('szar',.24,.5,P['ST'],loc=(0,0,-.35),n=32)
    lathe('haz',[(0,.0),(r-.1,.0,.1),(r+.06,.2,.06),(r+.06,.5,.12),(r-.16,.58,.05),(r-.2,.44),(0,.44)],P['B2'],n=96); lathe('szamlap',[(0,.46),(r-.17,.46)],P['CER'],n=80)
    n=34; ro=r-.24; vs=[2+6*i/n for i in range(n+1)]; w=lambda v:.05+.36*((v-2)/6)**1.15
    pts=[(ro*math.cos(sz(v)),ro*math.sin(sz(v))) for v in vs]+[((ro-w(v))*math.cos(sz(v)),(ro-w(v))*math.sin(sz(v))) for v in reversed(vs)]
    sil('veszsav',[(pts,False)],.03,.004,P['INK'],loc=(0,0,.475),res=2)
    boxes('osztas',[((ro-.08)*math.cos(sz(v)),(ro-.08)*math.sin(sz(v)),.50,.2 if v%1==0 else .11,.045 if v%1==0 else .028,.02,math.degrees(sz(v))) for v in [i*.5 for i in range(17)]],P['ST2'])
    for v in range(1,9):
        k=ro-.36-(w(v)*.55 if v>2 else 0); text(str(v),.44 if v<8 else .5,P['INK'],loc=(k*math.cos(sz(v)),k*math.sin(sz(v)),.47),font='tabla',ex=.004)
    text('PONT',.17,P['INK'],loc=(0,-.62,.47),font='tabla',ex=.003)
    with mozgo('tu',loc=(0,0,.54),rot=(0,0,225-33.75*t)):
        sil('tu',[([(-.42,-.075,.03),(-.42,.075,.03),(1.12,.018),(1.12,-.018)],False)],.05,.015,P['INK'],loc=(0,0,.04)); lathe('agy',[(0,0),(.17,0),(.17,.1,.04),(0,.12)],P['B3'],n=32)
def lombik(P,t=0):
    """A lombik és az arca. `t`: ennyi mp-nél tart a töltődés."""
    h=min(1,t/8); s0=1+.12*h
    def sph(r,z0,z1,n=26):
        n=n if finom() else n//2; a0=math.acos(max(-1,min(1,(z0-C)/r))); a1=math.acos(max(-1,min(1,(z1-C)/r))); return [(r*math.sin(a0+(a1-a0)*i/n),C+r*math.cos(a0+(a1-a0)*i/n)-(C-R)) for i in range(n+1)]
    c=R; nk=.95; ny=12.55-(C-R)  # a csoporton belül a gömb közepe c, a nyak teteje ny
    with mozgo('lombik',loc=(0,0,C-R),scale=s0):
        zt=c+math.sqrt(R*R-(nk+.35)**2)
        lathe('uveg',sph(R,C-R,zt+C-R,40)+[(nk+.06,zt+.35),(nk,zt+.7),(nk,ny-.5),(nk+.05,ny-.33),(nk+.24,ny-.28,.08),(nk+.24,ny,.08),(nk-.05,ny+.02)],P['G'],n=144)
        zl=c+1.15; p=sph(R-.13,C-R+.13,zl+C-R,34); re=p[-1][0]
        lathe('le',p+[(re-.12,zl+.03,.04),(re*.75,zl),(re*.4,zl+.1),(0,zl+.14)],P['LQ'],n=112)
        rnd=random.Random(4)
        with mozgo('hab',loc=(0,0,zl+.05)):
            for i in range(34):
                a=rnd.uniform(0,TAU); q_=rnd.uniform(.3,3.1); rb=rnd.uniform(.1,.34)*(1.15-.2*q_/3.1); ball('hab',rb,P['LQ2'],seg=20,loc=(q_*math.cos(a),q_*math.sin(a),.06+rb*.35))
        for g in range(3):
            with mozgo(f'buborek{g+1}'):
                for i in range(8):
                    a=rnd.uniform(-2.75,-.4); z=rnd.uniform(-1.7,.75); k=math.sqrt((R-.3)**2-z*z); ball('bub',rnd.uniform(.06,.16),P['W2'],seg=16,loc=(k*math.cos(a),k*math.sin(a),c+z))
        # arc: aggódó szemek, összeszorított fogsor
        for s,r,z,look,nev,al in ((-1,1.18,.34,(.16,-1,-.42),'bal',24),(1,.97,.50,(-.12,-1,-.46),'jobb',20)):
            x=s*1.27; y=gomb_y(x,z,R-.25); szem(P,'szem_'+nev,r,look,loc=(x,y,c+z))
            with mozgo('szemoldok_'+nev,loc=(x*1.04,y-.60*r,c+z+r*1.02),rot=(74,s*(8+16*h),s*14)):
                sil('szemoldok',[([(-1.14,-.14,.15),(-1.0,.26,.21),(1.02,.34,.21),(1.16,-.11,.15)],False)],.42,.15,P['INK'],rot=(0,0,0),res=6)
        mz=-1.42; my=gomb_y(0,mz,R)
        with mozgo('szaj',loc=(0,my-.20,c+mz),rot=(93,0,0)):
            # a száj a gömb ívét követi
            def ivre(o,g=.0):
                for v in o.data.vertices: v.co.z-=(v.co.x**2)*.15
            M=1.0+.22*h
            o=stack('ajak',rrq(3.4,1.2*M,.46,14),[(0,-.5),(0,.1,.12),(.15,.13)],P['INK']); 
            bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.subdivide_edges(bm,edges=[e for e in bm.edges if abs(e.verts[0].co.x-e.verts[1].co.x)>.8],cuts=9,use_grid_fill=True); bm.to_mesh(o.data); bm.free(); ivre(o); finish(o.data,40)
            def sorfog(y0,jj):
                for i in range(7):
                    w=.43; dx=-1.305+i*.435; a=2*.15*dx; stack('fog',rrq(w-.02,.45+(.035 if (i+jj)%3==0 else 0),.1,6),[(0,-.1),(0,.27,.09),(.08,.27)],P['TOOTH'],loc=(dx,y0,-.15*dx*dx),rot=(0,math.degrees(math.atan(a)),random.Random(i*7+jj).uniform(-4,4)))
            sorfog(.24*M,0)
            with mozgo('szaj_also'): sorfog(-.24*M,1)
        with mozgo('izzadsag',loc=(-2.35,gomb_y(-2.35,1.75,R+.03),c+1.75),rot=(-20,0,-40)):
            lathe('verejtek',[(0,.42),(.05,.30),(.13,.12,.05),(.17,-.04,.08),(.11,-.17,.08),(0,-.2)],P['VERIT'],n=32)
        # nyomásmérő a nyakon
        with grp('nyomasmero',loc=(0,-1.3,ny-1.75),rot=(80,0,0)): nyomasmero(P,t)
        lathe('bilincs',[(nk-.02,ny-1.98),(nk+.17,ny-1.98,.05),(nk+.17,ny-1.5,.05),(nk-.02,ny-1.5)],P['ST'],n=64)
        # dugó, hőmérő, szelep; két rugó tartja
        with mozgo('dugo',loc=(0,0,ny+.45*h)):
            lathe('test',[(0,-.55),(.84,-.55,.05),(1.02,.42,.1),(0,.42)],P['B2'],n=72); lathe('lap',[(0,.40),(1.14,.40,.06),(1.14,.62,.06),(0,.62)],P['W'],n=72)
            tube('homero',[(-.42,0,-2.6),(-.42,0,2.75)],.17,P['G2'],smooth=False); ball('gomb',.17,P['INK'],seg=20,loc=(-.42,0,-2.6))
            with mozgo('higany',loc=(-.42,0,-2.6),scale=(1,1,.55+.4*h)): tube('higany',[(0,0,0),(0,0,5.0)],.075,P['INK'],smooth=False)
            boxes('homosz',[(-.42,-.172,.95+i*.15,.2 if i%4 else .3,.012,.028) for i in range(12)],P['INK'])
            with grp('szelep',loc=(.45,0,.6)):
                lathe('test',[(0,0),(.2,0),(.2,.3),(.36,.36,.06),(.36,.78,.06),(.25,.9,.05),(0,.94)],P['ST'],n=48); tube('kiomlo',path3([(0,0,.57),(1.05,0,.57),(1.3,0,1.15)],.3),.16,P['ST'],smooth=False); lathe('szajperem',[(.15,0),(.22,.02,.02),(.22,.1,.02),(.15,.1)],P['B2'],n=32,loc=(1.28,0,1.08),rot=(0,23,0))
            for s in (-1,1): lathe('fulszar',[(0,0),(.07,0),(.07,.2),(0,.2)],P['ST'],n=16,loc=(s*1.10,-.35,.51),rot=(0,s*90,0))
        for s,nev in ((-1,'bal'),(1,'jobb')):
            L=1.42; n=9; m=n*(14 if finom() else 9); pts=[(.13*math.cos(TAU*n*i/m),.13*math.sin(TAU*n*i/m),.1+(L-.2)*i/m) for i in range(m+1)]
            with mozgo('rugo_'+nev,loc=(s*1.27,-.35,ny-.95),scale=(1,1,1+.32*h)): tube('rugo',pts,.035,P['ST'],smooth=False,bres=2); tube('kampo',[(0,0,-.05),(.0,0,.12)],.035,P['ST'],smooth=False)
            tube('fulecske',path3([(s*.9,-.2,ny-1.0),(s*1.27,-.35,ny-1.0),(s*1.27,-.35,ny-.9)],.1),.05,P['ST'],smooth=False)
        lathe('nyakgyuru',[(nk,ny-1.12),(nk+.1,ny-1.12,.03),(nk+.1,ny-.9,.03),(nk,ny-.9)],P['ST'],n=64)
def pedal(P,n,x,le=False,ki=False):
    """Laborpedál zsinórral. A zsinór egyenesen hátra, az elosztósínbe megy, ezért bármelyik helyre csúsztatható."""
    szin=mat(f'jel{n}',[c*(.30 if ki else 1) for c in lin(CLR[n-1])],.35,coat=.4,emit=.45 if le else 0)
    with mozgo(f'pedal{n}',loc=(x,SORY,0)):
        f=rrq(2.62,2.7,.62,12)
        stack('talp',f,[(.12,T),(.05,T+.02,.02),(.05,T+.1)],P['B2']); stack('haz',f,[(.04,T+.09),(0,T+.12,.03),(0,-.06,.07),(.13,-.02,.03),(.15,-.12)],P['W'])
        stack('lampa',f,[(.13,-.16),(.13,-.015,.03),(.32,-.015,.03),(.34,-.16)],szin); stack('melyedes',f,[(.33,-.2),(.33,-.13),(.35,-.13)],P['LCD'])
        with mozgo(f'pedal{n}_lap',loc=(0,0,-.1 if le else 0)):
            stack('lap',f,[(.40,-.22),(.38,-.18),(.38,0,.05),(.46,0)],P['B2']); boxes('borda',[(0,-.72+i*.24,.0,1.35-.0*i,.09,.05) for i in range(7)],P['B1'],bev=.02)
        # zsinór és csúszó csatlakozó
        slab('kivezetes',.5,.3,.22,.08,.04,P['RUB'],loc=(0,1.42,T+.06)); tube('zsinor',[(0,1.5,T+.17),(.05,1.85,T+.10),(.26,2.2,T+.09),(-.1,2.55,T+.09),(0,2.85,T+.2)],.075,P['RUB'])
        slab('csatlakozo',.62,.5,.42,.1,.05,P['B2'],loc=(0,3.02,T+.06)); boxes('jel',[(0,2.765,T+.27,.3,.02,.16)],szin)

# ------------------------------------------------------------------ az elszívófülke
def fulke(P,H=14):
    W=FW; Yh=10.6; Ye=-6.6
    d=Yh-Ye; cy=(Yh+Ye)/2
    # munkalap megemelt peremmel, elöl légterelő küszöb
    stack('munkalap',rrq(2*W+.6,d+.6,.3),[(0,T-1.4),(0,T,.08),(.1,T)],P['PADL'],loc=(0,cy,0))
    lathe('kuszob',[(0,-W),(.26,-W),(.26,W),(0,W)],P['ST'],loc=(0,Ye-.1,T+.30),rot=(0,90,0),n=40); boxes('kuszobtalp',[(x,Ye-.1,T,.4,.3,.5) for x in (-7.5,-2.5,2.5,7.5)],P['W'],bev=.05)
    # hátfal: légterelő lapok, alul, középen és felül réssel
    boxes('hatfal',[(0,Yh+.3,H/2-2,2*W+1,.4,H+4)],P['RES']); pw=2*W/3
    for z0,z1 in ((.55,4.35),(4.75,9.9),(10.35,H)):
        for i in (-1,0,1): slab('terelo',pw-.06,z1-z0,.3,.16,.08,P['FULKE2'] if 4<z0<9 else P['FULKE'],loc=(i*pw,Yh-.05,(z0+z1)/2),rot=(90,0,0))
        for i in (-1,0,1):
            for s in (-1,1):
                for zz in (z0+.35,z1-.35): screw(.10,P['ST'],P['INK'],loc=(i*pw+s*(pw/2-.38),Yh-.35,zz),rot=(90,0,i*31+s*17))
    slab('hatperem',2*W,.7,.75,.14,.1,P['W'],loc=(0,Yh-.4,T))
    # oldalfalak: bélés, bal oldalt csövek és szelepek, jobb oldalt konnektor
    for s in (-1,1):
        boxes('oldalfal',[(s*(W+.6),cy+.3,H/2-2,1.2,d-.2,H+4)],P['W'],bev=.1)
        for y0,y1 in ((-4.9,2.1),(2.4,10.1)):
            with grp('belap',loc=(s*(W-.0),(y0+y1)/2,0),rot=(0,0,-90*s)):
                slab('belap',y1-y0,H-1.9,.12,.25,.05,P['FULKE'],loc=(0,0,(H-1.9)/2+.7),rot=(90,0,0))
                for a in (-1,1):
                    for z in (1.1,5.5,10.2): screw(.10,P['ST'],P['INK'],loc=(a*((y1-y0)/2-.35),-.12,z),rot=(90,0,z*30))
        slab('oldalperem',.5,d-1.2,.75,.12,.09,P['W'],loc=(s*(W-.2),cy+.3,T))
    for i,(y,m) in enumerate(((3.6,'W'),(4.7,'B2'),(5.8,'W'))):
        x=-W+.42; tube('cso',[(x,y,T+.6),(x,y,H)],.17,P[m],smooth=False)
        for z in (1.2,5.0,8.8): lathe('bilincs',[(.16,-.12),(.25,-.12,.04),(.25,.12,.04),(.16,.12)],P['ST'],n=32,loc=(x,y,z+i*.25)); boxes('bilincstalp',[(x-.25,y,z+i*.25,.35,.16,.18)],P['ST'])
        zz=(6.7,3.3,7.4)[i]
        with grp('szelep',loc=(x,y,zz)): lathe('haz',[(.17,-.42),(.27,-.42,.05),(.27,-.25,.05),(.33,-.15,.08),(.33,.15,.08),(.27,.25,.05),(.27,.42,.05),(.17,.42)],P['ST'],n=40); cyl('szar',.08,.7,P['ST'],rot=(0,90,0),n=20,b=.02); [(torus('kerek',.42,.075,P['B2' if m=='W' else 'W'],loc=(.68,0,0),rot=(0,90,0),n=48),boxes('kullok',[(.68,0,0,.07,.8,.08),(.68,0,0,.07,.08,.8)],P['B2' if m=='W' else 'W']))]
    for y in (1.0,-1.1):
        with grp('konnektor',loc=(W-.12,y,4.2),rot=(0,0,-90)):
            slab('lap',1.75,1.75,.16,.25,.06,P['W'],rot=(90,0,0)); lathe('fészek',[(0,.10),(.55,.10),(.55,.2,.03),(.66,.22,.03),(.68,.14),(0,.05)],P['B1'],n=48,rot=(90,0,0)); [cyl('lyuk',.08,.02,P['INK'],loc=(a,-.10,0),rot=(90,0,0),n=20,b=.002) for a in (-.24,.24)]
    with grp('dugasz',loc=(W-.3,1.0,4.2)):
        lathe('dugasz',[(0,0),(.5,0,.06),(.5,.35,.08),(.26,.75,.1),(0,.78)],P['RUB'],rot=(0,-90,0),n=40)
    tube('kabel',path3([(W-1.0,1.0,4.2),(W-1.7,1.0,4.1),(W-1.8,1.3,T+.14),(W-2.6,2.9,T+.14),(4.6,2.7,T+.14),(2.6,3.4,T+.3)],.8,10),.12,P['RUB'],smooth=False)
    # előlap: oszlopok, tolóablak felhúzva, küszöb alatti homlok
    for s in (-1,1):
        boxes('oszlop',[(s*(W+1.3),Ye+.05,H/2-2,2.6,1.2,H+4)],P['W'],bev=.14); slab('oszlopsav',.2,.06,H,.03,.02,P['B2'],loc=(s*(W+.36),Ye-.575,-.2))
        boxes('sin',[(s*(W-.03),Ye+.75,H/2,.24,.18,H)],P['B2'],bev=.04)
    with grp('kapcsolo',loc=(W+1.02,Ye-.56,6.4),rot=(90,0,0)):
        stack('lap',rrq(.95,2.5,.16),[(0,-.02),(0,.10,.04),(.04,.10)],P['B1']); lathe('lampa',[(0,.08),(.17,.08),(.17,.16,.03),(0,.2)],P['GLOW'],n=28,loc=(0,.85,0)); stack('billento',rrq(.5,.8,.08),[(0,.08),(0,.2,.04),(.04,.2)],P['W'],loc=(0,.05,0),rot=(6,0,0)); text('SZÍVÁS',.22,P['INK'],loc=(0,-.72,.105),font='tabla',ex=.003)
    boxes('homlok',[(0,Ye-.3,T-2.2,2*W+5.4,.6,3.4)],P['W'],bev=.1); boxes('homloksav',[(0,Ye-.61,T-.88,2*W+5.4,.04,.16)],P['B2'])
    with grp('tolo',loc=(0,Ye+.75,10.72)):
        slab('also',2*W-.3,.42,.85,.14,.09,P['W']); slab('sav',2*W-.28,.45,.16,.1,.03,P['B2'],loc=(0,0,.12)); lathe('fogo',[(0,-2.6),(.12,-2.6,.05),(.12,2.6,.05),(0,2.6)],P['ST'],loc=(0,-.6,.52),rot=(0,90,0),n=24)
        for x in (-2.3,2.3): cyl('fogolab',.09,.5,P['ST'],loc=(x,-.1,.52),rot=(90,0,0),n=20,b=.02)
        boxes('uveg',[(0,0,.8+(H-10.72)/2,2*W-.5,.1,H-10.72)],P['G2'])
        for x,t in ((-6.6,'ROBBANÁSKOR LEHÚZNI'),(6.6,'BENT TARTÓZKODNI TILOS')): slab('matrica',6.0,.03,.5,.014,.01,P['PAP'],loc=(x,-.215,.32)); text(t,.40,P['INK'],loc=(x,-.24,.575),rot=(90,0,0),font='tabla',ex=.004)
        # papírcsík az ablak alján: ha szív a fülke, befelé lobog
        with mozgo('szalag',loc=(-8.7,.0,.02)):
            me=bpy.data.meshes.new('szalag'); vs=[]; fs=[]; n=16
            for i in range(n+1): t=i/n; vs+=[(-.17,1.1*t**1.6+.10*math.sin(t*7),-1.35*t+.32*t*t),(.17,1.1*t**1.6+.10*math.sin(t*7+.5),-1.35*t+.32*t*t)]
            for i in range(n): b=2*i; fs.append((b,b+1,b+3,b+2))
            me.from_pydata(vs,[],fs); [setattr(p,'use_smooth',True) for p in me.polygons]; add('szalag',me,m=P['PAP'])
def vedoszemuveg(P,fordul=0,**k):
    """Védőszemüveg a pántjánál fogva felakasztva. Senki sem viseli."""
    with grp('vedoszemuveg',**k):
        lathe('kampo',[(0,0),(.22,0,.04),(.22,.08,.03),(.07,.1),(.07,.5),(.14,.56,.04),(0,.62)],P['ST'],rot=(90,0,0),n=32)
        with grp('fordul',loc=(0,-.34,0),rot=(0,0,fordul)), grp('f2',loc=(0,.34,0)):
            sil('keret',[([(-1.35,-.62,.5),(-1.35,.62,.45),(1.35,.62,.45),(1.35,-.62,.5),(.42,-.66,.25),(0,-.22,.2),(-.42,-.66,.25)],False),([(-1.13,-.42,.34),(-1.13,.42,.3),(1.13,.42,.3),(1.13,-.42,.34),(.5,-.46,.2),(0,.0,.2),(-.5,-.46,.2)],False)],.75,.10,P['B2'],loc=(0,-.45,-2.3),rot=(90,0,0),res=6)
            sil('lencse',[([(-1.15,-.44,.34),(-1.15,.44,.3),(1.15,.44,.3),(1.15,-.44,.34),(.5,-.48,.2),(0,-.02,.2),(-.5,-.48,.2)],False)],.06,.01,P['G2'],loc=(0,-.72,-2.3),rot=(90,0,0),res=6)
            tube('pant',[(-1.35,-.35,-2.25),(-1.0,-.25,-1.1),(-.12,-.34,.09),(.12,-.34,.09),(1.0,-.25,-1.1),(1.35,-.35,-2.25)],.075,P['W2'])
def baleseti_tabla(P,**k):
    """BALESET NÉLKÜL: 0 NAP."""
    with grp('tabla',**k):
        with grp('b',rot=(90,0,0)):
            stack('lap',rrq(6.0,3.0,.34),[(0,0),(0,.18,.06),(.06,.18)],P['CER']); stack('keret',rrq(5.72,2.72,.24),[(0,.17),(0,.192)],P['B2']); stack('lap2',rrq(5.54,2.54,.18),[(0,.18),(0,.202)],P['CER'])
            for x in (-2.6,2.6):
                for y in (-1.1,1.1): screw(.09,P['ST'],P['INK'],loc=(x,y,.2),rot=(0,0,x*40+y*25))
            text('BALESET NÉLKÜL',.62,P['INK'],loc=(0,.78,.205),font='tabla',ex=.004); text('NAP',.86,P['INK'],loc=(1.25,-.42,.205),font='tabla',ex=.004)
            stack('szamhaz',rrq(1.5,1.62,.18),[(0,.19),(0,.34,.05),(.06,.34)],P['LCD'],loc=(-.72,-.38,0)); boxes('felezo',[(-.72,-.38,.345,1.44,.035,.02)],P['RES'])
            with mozgo('nap',loc=(-.72,-.40,.345)): text('0',1.5,P['CER'],font='tabla',ex=.006)
            for x in (-1.12,-.32): torus('karika',.13,.03,P['ST'],loc=(x,.43,.27),rot=(0,90,0),n=20)
def koromfolt(P,**k):
    """Egy korábbi kísérlet nyoma a falon: a korom közepén tiszta, kapálózó körvonal."""
    rnd=random.Random(11)
    def csillag(r0,r1,n,mag):
        pts=[]
        for i in range(n):
            a=TAU*i/n; k=(r1 if i%2 else r0)*rnd.uniform(1-mag,1+mag); pts.append((k*math.cos(a)*1.08,k*math.sin(a)))
        return pts
    with grp('korom',rot=(90,0,0),**k):
        sil('k1',[(csillag(2.0,2.75,22,.09),True)],.02,.004,P['KOROM2'],res=6); sil('k2',[(csillag(1.55,2.1,18,.08),True)],.02,.004,P['KOROM'],loc=(0,0,.012),res=6)
        test=[(-.30,-1.25),(-.62,-1.2),(-.60,-.85),(-.55,-.35),(-.82,.02),(-1.28,.50),(-1.42,.92),(-1.12,.98),(-.98,.62),(-.56,.38),(-.50,.85),(-.62,1.38),(-.36,1.48),(-.20,1.14),(.20,1.14),(.36,1.48),(.62,1.38),(.50,.85),(.56,.38),(.98,.62),(1.12,.98),(1.42,.92),(1.28,.50),(.82,.02),(.55,-.35),(.60,-.85),(.62,-1.2),(.30,-1.25),(.18,-.92),(-.18,-.92)]
        sil('alak',[(test,True)],.02,.004,P['FULKE2'],loc=(0,.05,.024),res=6)
        for x in (-.22,.24): lathe('szem',[(0,.05),(.17,.05)],P['KOROM'],loc=(x,.62,-.008),n=24)
def kesztyus_lombik(P,fel=1,**k):
    """Erlenmeyer, a száján gumikesztyű: ahogy gázosodik, integetve felfújódik."""
    with grp('kesztyus',**k):
        erlenmeyer(P,1.0,'LQ2',stop=False)
        lathe('talpgyuru',[(1.9,.0),(2.2,.0,.04),(2.2,.1,.04),(1.9,.1)],P['G2'],n=64)
        with mozgo('kesztyu',loc=(0,0,5.35)):
            bm=bmesh.new()
            def kapszula(a,b,r0,r1,n=7):
                a,b=Vector(a),Vector(b)
                for i in range(n+1):
                    t=i/n; bmesh.ops.create_uvsphere(bm,u_segments=20,v_segments=12,radius=r0+(r1-r0)*t,matrix=Matrix.Translation(a.lerp(b,t)))
            kapszula((0,0,.1),(0,0,.55),.82,.72,4); kapszula((0,0,.6),(0,0,2.0),.80,1.12)
            for x,ln,r in ((-.86,1.25,.33),(-.31,1.62,.36),(.28,1.55,.36),(.82,1.12,.32)): kapszula((x*.82,0,2.35),(x*1.42,0,2.55+ln),r,r*.90)
            kapszula((.72,-.08,1.35),(1.85,-.12,2.15),.40,.35)
            me=bpy.data.meshes.new('kesztyu'); bm.to_mesh(me); bm.free(); o=add('kesztyu',me,m=P['NITRIL'])
            m=o.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=.075 if finom() else .12; m.use_smooth_shade=True; m=o.modifiers.new('s','SMOOTH'); m.factor=.6; m.iterations=9
            torus('perem',.84,.09,P['NITRIL'],loc=(0,0,-.05),n=48)
def leves(P,**k):
    """Vasháromláb, Bunsen-égő, rajta ebéd."""
    with grp('leves',**k):
        torus('karika',1.55,.10,P['ST'],loc=(0,0,3.1),n=64)
        for i in range(3):
            a=math.radians(90+120*i); tube('lab',[(1.55*math.cos(a),1.55*math.sin(a),3.1),(1.9*math.cos(a),1.9*math.sin(a),0)],.09,P['ST'],smooth=False); lathe('talp',[(0,0),(.16,0,.03),(.14,.16,.03),(0,.16)],P['RUB'],n=20,loc=(1.9*math.cos(a),1.9*math.sin(a),0))
        boxes('drot',[(0,-1.3+i*.26,3.14,2.9,.03,.03) for i in range(11)]+[(-1.3+i*.26,0,3.17,.03,2.9,.03) for i in range(11)],P['ST2'])
        lathe('ego',[(0,0),(.95,0,.08),(.95,.2,.08),(.4,.42,.2),(.24,.6,.05),(.24,1.62),(.17,1.62),(.17,1.4),(0,1.4)],P['W'],n=56); lathe('legszab',[(.23,.72),(.33,.72,.03),(.33,1.08,.03),(.23,1.08)],P['B2'],n=40); tube('csonk',[(.2,0,.5),(.85,0,.5)],.1,P['ST'],smooth=False)
        tube('cso',path3([(.8,0,.5),(2.2,.4,.45),(2.8,2.2,.14),(2.6,4.0,.14)],.7),.13,P['B2'],smooth=False)
        with mozgo('lang',loc=(0,0,1.62)): lathe('lang',[(0,0),(.16,.02),(.30,.38,.2),(.16,.95,.3),(0,1.32)],P['LANG'],n=32); lathe('lang2',[(0,.03),(.10,.05),(.13,.25,.1),(0,.6)],P['LANG2'],n=24)
        fozopohar(P,1.42,3.0,.62,lq='LQ2',rod=False,loc=(0,0,3.2))
        with grp('cimke',loc=(0,-1.43,4.75),rot=(90,0,0)): stack('c',rrq(1.7,.86,.1),[(0,-.14),(0,.012)],P['PAP']); text('LEVES',.5,P['INK'],loc=(0,-.02,.016),font='tabla',ex=.003)
        rnd=random.Random(3)
        for i in range(7): a=rnd.uniform(0,TAU); q_=rnd.uniform(0,.9); ball('gomboc',rnd.uniform(.14,.24),P['TOOTH'],seg=18,loc=(q_*math.cos(a),q_*math.sin(a),4.86))
def csapok(P,**k):
    """Falicsapok és csészekifolyó, az egyik csöpög."""
    with grp('csapok',**k):
        stack('lap',rrq(5.4,1.7,.3),[(0,0),(0,.16,.06),(.06,.16)],P['W'],rot=(90,0,0))
        for i,t in enumerate(('GÁZ','VÍZ','SÓHAJ')):
            x=-1.75+i*1.75
            with grp('csap',loc=(x,-.16,.12)):
                lathe('rozsa',[(0,0),(.34,0,.04),(.34,.1,.04),(0,.1)],P['ST'],rot=(90,0,0),n=36); tube('szar',path3([(0,0,0),(0,-.95,0),(0,-1.05,-.55)],.25),.11,P['ST'],smooth=False); lathe('bordas',[(0,0),(.13,0,.02),(.09,.1),(.13,.12,.02),(.09,.22),(.13,.24,.02),(.08,.36),(0,.36)],P['ST'],n=24,loc=(0,-1.05,-.52),rot=(180,0,0))
                with grp('fogantyu',loc=(0,-.62,.10),rot=(0,0,(25,-20,65)[i])): cyl('tengely',.08,.24,P['ST'],n=20,b=.02); boxes('kar',[(0,0,.28,.78,.2,.13)],P['B2'],bev=.05)
            text(t,.27,P['INK'],loc=(x,-.165,-.55),rot=(90,0,0),font='tabla',ex=.003)
        with mozgo('csepp',loc=(0,-1.21,-1.05)): lathe('csepp',[(0,.16),(.03,.08),(.075,-.02,.04),(.05,-.09,.03),(0,-.1)],P['LQ'],n=20)

def veszgomb(P,**k):
    """Vészleállító. Lenne."""
    with grp('veszgomb',**k):
        with grp('b',rot=(90,0,0)):
            stack('haz',rrq(1.9,1.9,.3),[(0,0),(0,.42,.1),(.1,.42)],P['W']); lathe('gallér',[(0,.4),(.68,.4),(.68,.5,.04),(.5,.52),(.42,.62),(0,.62)],P['B2'],n=56); lathe('gomba',[(0,.55),(.36,.55),(.36,.78,.05),(.62,.84,.06),(.60,1.06,.12),(.3,1.16,.2),(0,1.18)],P['INK'],n=56)
            with grp('cetli',loc=(.02,-1.62,.06),rot=(0,0,-5)): slab('papir',2.3,1.15,.02,.05,.006,P['PAP']); text('NEM',.42,P['INK'],loc=(0,.24,.024),font='tabla',ex=.003); text('MŰKÖDIK',.42,P['INK'],loc=(0,-.24,.024),font='tabla',ex=.003); slab('ragaszto',.7,.26,.02,.03,.004,P['B2'],loc=(0,.60,.012),rot=(0,0,4))
# ------------------------------------------------------------------ jelenet
def sor(n): return [(i-(n-1)/2)*KOZ for i in range(n)]
def goz(P,seed,n,r,ut):
    m=mat('kepi_goz','#ffffff',.9,sss=.3,emit=.22); rnd=random.Random(seed)
    for i in range(n):
        t=i/(n-1); f=t*(len(ut)-1); a=int(min(f,len(ut)-2)); p=Vector(ut[a]).lerp(Vector(ut[a+1]),f-a); k=r*(.45+.75*math.sin(math.pi*(.12+.70*t)))
        for j in range(3): ball('kepi_goz',k*rnd.uniform(.55,.95),m,seg=28,loc=(p.x+rnd.uniform(-.5,.5)*k,p.y+rnd.uniform(-.3,.3)*k,p.z+rnd.uniform(-.45,.45)*k))
def jelenet(n=6,kep_=True):
    global S
    S=reset(); lib.S=S; FONTS.clear(); P=anyagok(palette()); t=5.3 if kep_ else 0; fulke(P,14 if kep_ else 22)
    with grp('reaktor',loc=(0,RY,T),scale=K): futokosar(P,5 if kep_ else None); lombik(P,t)
    # elosztósín: ide futnak a pedálok zsinórjai
    slab('elosztosin',19.6,.62,.46,.16,.07,P['W'],loc=(0,-.02,T)); slab('sinres',18.9,.2,.02,.08,.005,P['LCD'],loc=(0,-.22,T+.45)) ; stack('sincsik',rrq(19.65,.67,.17),[(0,T+.06),(0,T+.14)],P['B2'],loc=(0,-.02,0))
    tube('fokabel',[(1.2,.3,T+.25),(1.3,.75,T+.14),(1.15,1.3,T+.16)],.14,P['RUB'])
    # a fülke lakói
    kesztyus_lombik(P,loc=(-5.55,6.3,T),scale=.76); leves(P,loc=(5.75,6.2,T),scale=.90)
    baleseti_tabla(P,loc=(-6.15,10.18,7.75),scale=.98); koromfolt(P,loc=(5.6,10.22,7.25),scale=.96); csapok(P,loc=(-8.0,10.2,3.0),scale=.80); veszgomb(P,loc=(9.15,10.2,7.7)); vedoszemuveg(P,fordul=0,loc=(FW-.12,2.9,8.5),rot=(0,0,-90),scale=.95)
    spricni(P,loc=(-8.35,5.2,T),scale=.66,rot=(0,0,12)); kemcsotarto(P,n=3,levels=(.7,.35,.8),loc=(8.6,6.9,T),rot=(0,0,-14),scale=.62)
    xs=sor(n) if kep_ else sor(6)
    allapot=['tart','elengedte','tart','tart','elengedte','tart']
    for i in range(len(xs)): pedal(P,i+1,xs[i],le=kep_ and allapot[i]=='tart',ki=kep_ and allapot[i]!='tart')
    if kep_:
        goz(P,2,10,.45,[(1.4,RY,9.45),(1.95,RY+.8,9.95),(2.8,RY+2.6,10.0),(4.2,RY+5.6,9.85)])
        poz=[('Carry',.35,8),('Win',.45,12),('Idle',.35,6),('Carry',.7,-6),('Jump',.8,-12),('Idle',.8,-10)]
        for i in range(n): a,f,rz=poz[i]; character(i,a,f,(xs[i],SORY,-.1 if allapot[i]=='tart' else .0 if a!='Jump' else .1),rotz=rz)
    return S
def nezet():
    jatekkamera(0,4.5,0,21,12.2,11,24,fstop=.3,tavol=1.30); laborfeny()
    area((0,-1,17),(0,6,2),14,1500,'#f2fbff')
if __name__=='__main__':
    mod=sys.argv[1]; n=int(sys.argv[2]) if len(sys.argv)>2 else 6
    if mod=='jatek':
        k=dict(takaro=('also','fogo'),sut=('kijelzo','gomb','kesztyu','lang','csepp','nap','szalag'))
        if n!=0: jelenet(6,False); nezet(); jatekba('reaktor',mit=('lap',),**k)
        lib.Q[0]=.45; jelenet(6,False); nezet(); jatekba('reaktor',mit=('glb',),**k)
    elif mod=='glb': lib.Q[0]=.4; jelenet(6,False); kiir('reaktor',('alany','kepi'))
    elif mod=='resz':
        b=[float(v) for v in sys.argv[3].split(',')]; w=int(sys.argv[4]); jelenet(n); nezet(); r=S.render; r.use_border=r.use_crop_to_border=True; r.border_min_x,r.border_min_y,r.border_max_x,r.border_max_y=b
        with open('/tmp/selejtes/labor/zar','w') as f: fcntl.flock(f,fcntl.LOCK_EX); render('/tmp/selejtes/labor/reaktor-resz.png',w,w*9//16,24,adaptive=.06)
    else: jelenet(n); nezet(); kep('reaktor' if n==6 else f'reaktor-{n}',kesz=mod=='kesz')
