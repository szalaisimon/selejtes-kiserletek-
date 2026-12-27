"""Csempejárat (`csempe`) = csempehíd egy habos kád fölött, szemből nézve: balról a rajt, jobbra a cél. Hátul fürdőszobaszerű, csempés laborsarok.

A modell a játék koordinátáiban épül (state.ts): a csempék teteje z=0, az oszlopok +x felé, a sávok hátulról előre. Futtatás a projekt gyökeréből:
.venv-blender/bin/python art/labor/csempe.py [proba|kesz] | jatek [lap|glb] [kicsi]
Mozgó részek: `csempe` (egy ép csempe, az origója a teteje közepe), `szilank0`-`szilank5` (ugyanez hat darabban: ez a repedt és a leszakadó csempe),
`repedes` és `nyom` (a csempére simuló rajz: repedés, talpnyom), `pirula`, `rajt` (csapóajtó, az origója a bal szélén a zsanér).
"""
from lib import *; import lib
from props import *
from szoba import *
import hatter as H
LAP=2.5; OSZLOP=10; SAV=6; X0=-OSZLOP/2*LAP; Y0=SAV/2*LAP      # state.ts
ZSANER=X0-2.7; LE=-2.1; LADA=(-11.4,11.4,5.6,3.4)             # RAJT_ZSANER, LE_Y, LADA (x, -z, w, d)
ASZTAL=-3.4; FAL=14.0; DONT,LATO=47,18
elek=H.elek
PASZTELL=dict(menta='#9fe0c8',vanilia='#ffe3a1',barack='#ffc3a3',lev='#cdc3f2')
def szinben(P,nev,**k):
    """Ugyanaz a paletta, a kék kiegészítők helyett egy tiszta pasztellel."""
    alap=lin(PASZTELL[nev]); vil=tuple(1-(1-c)*.55 for c in alap); sot=tuple(c*.78 for c in alap); S_=dict(P)
    S_['B1']=mat(nev+'1',vil,.4,coat=.25); S_['B2']=mat(nev+'2',alap,.33,coat=.35); S_['B3']=mat(nev+'3',sot,.33,coat=.35)
    S_['RONGY']=mat(nev+'rongy',alap,.9); S_['SZIL']=mat(nev+'szil',alap,.5,coat=.1); S_['VIZ']=mat(nev+'viz',vil,.08,coat=1); S_['LQ']=liquid(nev+'le',vil,sot,.6); S_['LQ2']=liquid(nev+'le2',vil,alap,.5); S_.update(k); return S_

# ------------------------------------------------------------------ mozgó részek
FEL=1.185   # a csempe fele
def repedesek():
    """Hat repedés: a közepe, a töréspont és a széle. Körbe, a jobb oldaltól."""
    k=(.12,-.08)
    return k,[((.62,.3),(FEL,.22)),((.3,.55),(.42,FEL)),((-.42,.42),(-.7,FEL)),((-.52,-.22),(-FEL,-.12)),((-.2,-.62),(-.62,-FEL)),((.5,-.5),(.58,-FEL))]
def sokszog(pts):
    """Tetszőleges sokszög körvonala, befelé húzva."""
    n=len(pts); ter=sum(pts[i][0]*pts[(i+1)%n][1]-pts[(i+1)%n][0]*pts[i][1] for i in range(n)); sg=1 if ter>0 else -1
    def f(ins):
        out=[]
        for i in range(n):
            a,b,c=(Vector(pts[(i+k)%n]) for k in (-1,0,1)); u=(b-a).normalized(); v=(c-b).normalized(); nu=Vector((-u.y,u.x))*sg; nv=Vector((-v.y,v.x))*sg; m=nu+nv; l=m.length
            out.append(tuple(b+m*(ins/max(.35,l*l/2)))) if l>1e-6 else out.append(tuple(b+nu*ins))
        return out
    return f
CSEMPEPROFIL=[(.12,-.42),(0,-.36,.03),(0,-.09),(.03,-.03,.02),(.1,0,.05),(.2,0,.02),(.26,-.028,.03)]
def csempetest(m): stack('lap',rr(2*FEL,2*FEL,.24,q(8,3)),CSEMPEPROFIL,m,seg=3)
def szilankok(m):
    k,r=repedesek(); sarok={0:(1,1),2:(-1,1),3:(-1,-1),5:(1,-1)}
    for i in range(6):
        (m0,a0),(m1,a1)=r[i],r[(i+1)%6]; p=[k,m0,a0]
        if i in sarok:
            sx,sy=sarok[i]; R=.24; c=Vector((sx*(FEL-R),sy*(FEL-R))); t0={(1,1):0,(-1,1):90,(-1,-1):180,(1,-1):270}[(sx,sy)]
            p+=[tuple(c+Vector((math.cos(math.radians(t0+j*30)),math.sin(math.radians(t0+j*30))))*R) for j in range(4)]
        p+=[a1,m1]; o=(sum(x for x,_ in p)/len(p),sum(y for _,y in p)/len(p))
        with mozgo(f'szilank{i}',loc=(*o,0)): stack('sz',sokszog([(x-o[0],y-o[1]) for x,y in p]),[(.08,-.4),(.02,-.35),(.015,-.06),(.05,-.015),(.1,-.012)],m)
def repedes(m):
    k,r=repedesek(); w=(.085,.075,.03)
    with mozgo('repedes'):
        def b(bm):
            def szal(pts,ws):
                L=[]; 
                for i,p in enumerate(pts):
                    a=Vector(pts[max(0,i-1)]); c=Vector(pts[min(len(pts)-1,i+1)]); u=(c-a).normalized(); n=Vector((-u.y,u.x))*ws[i]/2; L.append((bm.verts.new((*(Vector(p)+n),0)),bm.verts.new((*(Vector(p)-n),0))))
                for a,c in zip(L,L[1:]): bm.faces.new((a[0],a[1],c[1],c[0]))
            for m0,a0 in r: szal([k,m0,(a0[0]*.985,a0[1]*.985)],w)
            for a,c in (((.62,.3),(.82,.78)),((-.42,.42),(-.95,.6)),((-.2,-.62),(.14,-.95)),((-.52,-.22),(-.86,-.62)),((.5,-.5),(.92,-.42))): szal([a,tuple((x+y)/2+.04 for x,y in zip(a,c)),c],(.06,.045,.015))
        o=join_mesh('rep',b,m); 
        for f in o.data.polygons:
            if f.normal.z<0: f.flip()
def lapos(name,polys,m,**k):
    """Vékony rajz a felületen: sík sokszögek, felfelé néznek. Egy ilyen hatvanszor is olcsó."""
    def b(bm):
        for pts in polys: bm.faces.new([bm.verts.new((x,y,0)) for x,y in pts])
    o=join_mesh(name,b,m)
    for f in o.data.polygons:
        if f.normal.z<0: f.flip()
    for a,v in k.items(): setattr(o,{'loc':'location'}[a],v)
    return o
def ivelt(pts,n=4):
    """Zárt, simított görbe a pontokon át (Catmull-Rom)."""
    P_=[Vector(p) for p in pts]; k=len(P_); out=[]
    for i in range(k):
        a,b,c,d=(P_[(i+j)%k] for j in (-1,0,1,2))
        for j in range(n): t=j/n; out.append(tuple(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3)))
    return out
def nyom(m):
    """Két talpnyom, jobbra lépnek: ide lépj."""
    def talp(s): return [ivelt([(x,s*y) for x,y in [(-.62,.0),(-.52,.17),(-.25,.14),(.02,.22),(.24,.27),(.36,.08),(.33,-.16),(.12,-.24),(-.22,-.17),(-.52,-.17)]])]+[circ(x,s*y,r,10) for x,y,r in ((.56,.21,.13),(.6,-.01,.09),(.55,-.17,.08),(.47,-.3,.07))]
    with mozgo('nyom'):
        for x,y,s in ((-.26,.42,-1),(.26,-.42,1)): lapos('talp',talp(s),m,loc=(x,y,.006))
def pirula(P):
    b=mat('piruszin','#ffb48c',.16,coat=.9); w=mat('pirufeher','#fffaf2',.16,coat=.9); r,h=.4,.46
    ko=[(r*math.sin(t*math.pi/12),r*math.cos(t*math.pi/12)) for t in range(7)]
    with mozgo('pirula'):
        lathe('a',[(x,h+z) for x,z in ko]+[(r,.02),(r-.04,0),(0,0)],b,n=40); lathe('b',[(x*.955,-h-z*.955) for x,z in ko]+[(r*.955,0),(0,0)],w,n=40)
        ring('gy',r-.02,r+.018,.0,b,h=.05,n=40)
def rajt(P):
    """Csapóajtó a bal szélen: minden sávban egy nyíl mutat a pályára."""
    w=2.6; Q_=szinben(P,'menta')
    with mozgo('rajt',loc=(ZSANER,0,0)):
        stack('rajtlap',rr(w,SAV*LAP,.3,q(8,3)),[(.06,-.4),(0,-.34,.05),(0,-.06,.05),(.06,0)],P['W'],loc=(w/2,0,0))
        for i in range(SAV):
            y=Y0-(i+.5)*LAP; lap_=stack('sav',rr(1.9,2.0,.3,q(6,3)),[(0,0),(0,.012)],Q_['B1'],loc=(w/2,y,0))
            lapos('nyil',[fillet([(-.62,-.24,.06),(.02,-.24,.03),(.02,-.62,.08),(.72,0,.1),(.02,.62,.08),(.02,.24,.03),(-.62,.24,.06)],3,closed=True)],P['INK'],loc=(w/2-.02,y,.02))
        for y in (-5,0,5): cyl('zsaner',.2,1.6,P['ST2'],b=.04,n=20,loc=(-.02,y+.8,-.2),rot=(90,0,0))
def reszek(P):
    m=mat('maz','#ffffff',.14,coat=.8)
    with mozgo('csempe'): csempetest(m)
    szilankok(m); repedes(mat('repedes','#24414f',.6)); nyom(mat('nyom','#2f8d80',.45)); pirula(P); rajt(P)

# ------------------------------------------------------------------ álló rész
def kad(P):
    """A kád, benne a habos folyadék, fölötte a csempéket tartó sínek, jobbra a cél."""
    M=szinben(P,'menta'); w,d=32.6,17.2; rnd=random.Random(5)
    with grp('kad'):
        stack('kadtest',rr(w,d,1.5,12),[(.45,ASZTAL),(.12,ASZTAL+.3,.18),(0,-.75,.14),(.02,-.55,.14),(.62,-.55,.14),(.74,-2.7,.4),(1.3,-3.1)],P['W'],loc=(0,0,0))
        stack('kadcsik',rr(w+.05,d+.05,1.52,12),[(.05,-1.75),(.02,-1.3)],M['B2'])
        stack('lefelszin',rr(w-1.3,d-1.3,.9,12),[(0,LE-.1),(0,LE)],mat('kadviz','#4fa9a2',.05,coat=1))
        hab=mat('hab','#fbffff',.5,coat=.3,sss=.2)
        for i in range(170):   # hab a kád szélén körben, meg pár magányos buborék
            t=rnd.random(); r=rnd.uniform(.14,.42); W,D=w/2-.95,d/2-.95; k=rnd.uniform(0,.5)
            x,y=[(rnd.uniform(-W,W),D-k),(rnd.uniform(-W,W),-D+k),(W-k,rnd.uniform(-D,D)),(-W+k,rnd.uniform(-D,D))][0 if t<.36 else 1 if t<.72 else 2 if t<.86 else 3]
            ball('h',r,hab,seg=18,loc=(x,y,LE+.02),scale=(1,1,.7))
        for i in range(70):
            x,y,r=rnd.uniform(-14,14),rnd.uniform(-7,7),rnd.uniform(.08,.3); torus('b',r,.022,M['B1'],n=24,k2=6,loc=(x,y,LE+.01))
        for j in range(SAV+1): elek('hossz',[(0,(j-SAV/2)*LAP,-.56,2*-X0+.3,.14,.16)],P['ST'],.03)
        for i in range(OSZLOP+1): elek('kereszt',[(X0+i*LAP,0,-.6,.12,SAV*LAP+1.9,.14)],P['ST'],.03)
        for x in range(0,OSZLOP+1,2):
            for y in (-Y0,-LAP,LAP,Y0): cyl('lab',.11,2.6,P['ST'],loc=(X0+x*LAP,y,-3.15),n=16)
    with grp('cel'):
        V=szinben(P,'vanilia'); cx=-X0+1.5; b=2.9
        stack('cellap',rr(b,SAV*LAP,.3,8),[(.05,-.55),(0,-.47,.06),(0,-.08,.06),(.08,0)],P['W'],loc=(cx+.02,0,0))
        n=25; e=SAV*LAP*.985/n; it=[[],[]]
        for i in range(n):
            for j in range(2): it[(i+j)%2].append((-X0+.36+e*(j-.0),-e*n/2+e*(i+.5),.004,e,e,.012))
        boxes('kocka',it[0],P['INK']); boxes('kocka2',it[1],P['CER'])
        for i in range(SAV):
            y=Y0-(i+.5)*LAP; cyl('hely',.92,.014,V['B1'],b=.004,n=56,loc=(-X0+LAP/2+.35,y,0)); ring('helyk',.84,.92,.012,V['B3'],h=.008,n=56,loc=(-X0+LAP/2+.35,y,0))
        # célkapu hátul, a kád szélén: két rúd, köztük a tábla
        with grp('celtabla',loc=(cx-.1,Y0+.75,0)):
            for x in (-1.2,1.2): cyl('rud',.1,3.6,P['ST'],loc=(x,0,-.9),n=20); ball('gomb',.19,V['B2'],seg=20,loc=(x,0,2.75))
            with grp('t',loc=(0,-.16,1.85),rot=(78,0,0)): stack('tab',rr(3.3,1.45,.3,8),[(0,-.12),(0,.08,.05),(.06,.12)],V['B2']); text('CÉL',1.3,P['INK'],loc=(0,-.02,.13),font='tabla',ex=.006,space=1.1)

def lada(P):
    """Szennyesláda: innen másznak vissza, akik beszakadtak."""
    x,y,w,d=LADA; L=szinben(P,'lev'); v=mat('vaszon',PASZTELL['lev'],.85)
    with grp('szennyes',loc=(x,y,.7)):
        elek('zsamoly',[(sx*(w/2-.6),0,ASZTAL-.35,.5,d-.6,.75) for sx in (-1,1)],P['W'],.08)
        stack('ladatest',rr(w,d,.55,10),[(.3,ASZTAL+.05,.2),(.22,ASZTAL+.25,.15),(.04,-.62,.1),(0,-.5,.06),(.16,-.42,.05),(.3,-.6,.05),(.55,-2.6)],v)
        stack('ladaperem',rr(w+.16,d+.16,.62,10),[(.0,-.72),(.0,-.42,.06),(.2,-.42,.06),(.2,-.72)],P['W'],cap=False)
        tube('keret',[(px,py,-.44) for px,py in rr(w+.02,d+.02,.55,8)(.1)],.1,P['ST'],cyclic=True,smooth=False)
        with grp('cimke',loc=(0,-d/2-.02,-1.35),rot=(84,0,0)):
            stack('cl',rr(3.6,1.0,.16,6),[(0,-.14),(0,.02,.02),(.03,.02)],P['CER']); text('SZENNYES',.72,P['INK'],loc=(0,0,.025),font='tabla',ex=.004,space=1.04)
    H.rongy(szinben(P,'barack'),w=4.6,d=2.6,seed=3,loc=(x,y,-1.35))

def torolkozo(P,nev,loc,rot=0,r=.62,h=3.4):
    """Feltekert törölköző, fekve."""
    m=szinben(P,nev)['RONGY']; m2=szinben(P,nev)['B1']
    with grp('torolkozo',loc=loc,rot=(0,0,rot)):
        lathe('tek',[(0,0),(r-.1,0,.08),(r,.12,.1),(r,h-.12,.1),(r-.1,h,.08),(0,h)],m,n=48,loc=(-h/2,0,r),rot=(0,90,0))
        pts=[((.1+.42*t/40)*r*1.45*math.cos(t*.42),(.1+.42*t/40)*r*1.45*math.sin(t*.42),0) for t in range(46)]
        for x in (-h/2-.005,h/2+.005): tube('csiga',pts,.035,m2,smooth=False,loc=(x,0,r),rot=(0,90,0))
        lathe('csik',[(r+.004,h*.72),(r+.012,h*.72),(r+.012,h*.84),(r+.004,h*.84)],m2,n=48,loc=(-h/2,0,r),rot=(0,90,0))
def kacsa(P,loc,rot=0,scale=1):
    """Gumikacsa."""
    s=mat('kacsa','#ffe9ad',.25,coat=.6); c=mat('csor',PASZTELL['barack'],.3,coat=.5)
    with grp('kacsa',loc=loc,rot=(0,0,rot),scale=scale):
        ball('test',1,s,loc=(0,0,.8),scale=(1.25,1,.85)); ball('fej',.72,s,loc=(.62,0,2.0)); ball('farok',.45,s,loc=(-1.15,0,1.25),scale=(1,.7,.8),rot=(0,35,0))
        for y in (-1,1): ball('szarny',.55,s,loc=(-.1,y*.88,.95),scale=(1.15,.4,.7),rot=(0,-14,0)); ball('szem',.13,P['BLK'],seg=20,loc=(1.12,y*.38,2.18))
        ball('csor',.34,c,loc=(1.32,0,1.92),scale=(1.1,.95,.42))
def fogkefek(P,loc):
    with grp('fogkefek',loc=loc):
        cs=szinben(P,'vanilia'); lathe('pohar',[(0,0),(1.05,0,.15),(1.2,.3,.1),(1.25,2.5,.05),(1.1,2.5,.05),(1.02,.4),(0,.3)],cs['B1'],n=56); lathe('csik',[(1.235,1.5),(1.255,1.5),(1.262,1.9),(1.245,1.9)],cs['B3'],n=56)
        for i,(n,a,b) in enumerate((('menta',-15,8),('lev',12,-6),('barack',3,16))):
            m=szinben(P,n)
            with grp('kefe',loc=(-.25+.28*i,.1*i,.5),rot=(b,a,40*i-30)): lap_=stack('ny',rr(.32,.2,.09,4),[(.03,0),(0,.1),(0,3.6),(.02,4.7,.05),(.06,4.75)],m['B2']); elek('sorte',[(0,-.24,4.25,.3,.32,.75)],P['CER'],.05)
def csempesfal(P,w=64,h=9.6,s=2.4,loc=(0,0,0)):
    """Világos csempefal, elszórt pasztell csempékkel."""
    rnd=random.Random(11); g=.09; nx=round(w/s); nz=round(h/s); cs_={}
    sz=[('alap','#d9ecf6')]*15+[('alap2','#eaf4f9')]*7+[(n,PASZTELL[n]) for n in ('menta','menta','vanilia','barack','lev','lev')]
    with grp('fal',loc=loc):
        for i in range(nx):
            for j in range(nz): cs_.setdefault(rnd.choice(sz),[]).append((-w/2+i*s+s/2,.2+rnd.uniform(-.012,.012),j*s+s/2,s-g,.4,s-g))
        for (n,c),it in cs_.items(): o=elek('f'+n,it,mat('fal'+n,c,.16,coat=.7),.09)
        boxes('fuga',[(0,.25,h/2,w,.34,h)],mat('fugaf','#f6fafb',.8)); slab('hatperem',w,.8,.9,.2,.18,P['W'],loc=(0,-.3,0))
def pultfa(P):
    """Meleg, világos fapult, deszkánként kicsit más árnyalattal."""
    rnd=random.Random(2); cs_={}
    for j in range(14):
        x=-34+rnd.uniform(0,6)
        while x<34: L=rnd.uniform(9,15); cs_.setdefault(rnd.choice(('#ebcfa8','#e6c79c','#eed6b3')),[]).append((x+L/2,FAL-1.6-j*3.2,ASZTAL-.3,L-.05,3.15,.6)); x+=L
    for c,it in cs_.items(): elek('deszka',it,mat('deszka'+c,c,.42,coat=.25),.04)
def hely(P):
    T_=lambda n:szinben(P,n); z=ASZTAL
    with grp('sarok'):
        pultfa(P); csempesfal(P,loc=(0,FAL,z))
        with grp('cs',loc=(1.2,FAL-.05,-.35)): H.figyelmezteto(P,'NE LÉPJ RÁ!','CSAK AMELYIKRE',w=6.6)
        torolkozo(P,'menta',(-5.6,11.3,z),4); torolkozo(P,'barack',(-5.5,12.6,z),-3); torolkozo(P,'vanilia',(-5.6,11.95,z+1.08),2)
        H.szappan(T_('barack'),loc=(-2.9,11.4,z),rot=(0,0,10),scale=.72)
        kacsa(P,(.9,8.28,-.6),-28,.62)
        H.kaktusz(dict(P,LEVEL=mat('mentalevel','#a5dcc4',.45,coat=.2)),loc=(5.6,11.7,z),rot=(0,0,-10),scale=.6)
        H.vodor(T_('menta'),r=1.45,h=2.4,loc=(8.3,11.3,z),rot=(0,0,20)); fogkefek(P,(10.9,11.5,z))
        H.spriccflaska(T_('lev'),loc=(13.0,11.9,z),rot=(0,0,20),scale=.7); H.bogre(T_('barack'),loc=(15.8,11.2,z),rot=(0,0,-12),scale=.62)
        H.szivacs(T_('vanilia'),loc=(18.2,8.6,z),rot=(0,0,70),scale=.55); H.szappan(T_('lev'),loc=(-16.6,11.6,z),rot=(0,0,-15),scale=.66)
        torolkozo(P,'lev',(18.3,3.5,z),84); torolkozo(P,'barack',(-18.4,1.5,z),93); kacsa(P,(-18.4,-4.6,z),-60,.7); H.szivacs(T_('menta'),loc=(18.4,-4.4,z),rot=(0,0,100),scale=.55)
    # törölköző a kád elején átvetve
    with grp('atvetett',loc=(9.2,-8.62,0)):
        m=T_('barack'); n=30; vs=[]; fs=[]
        prof=[(-.95,-1.2),(-.85,-.5),(-.62,-.32),(-.1,-.3),(.12,-.42),(.16,-1.2),(.2,-2.2),(.24,-3.0)]
        for i in range(n+1):
            u=i/n; 
            for y,zz in prof: vs.append((-1.8+3.6*u,-(y+.05*math.sin(u*17)*max(0,-zz-.4)),zz))
        k=len(prof)
        for i in range(n):
            for j in range(k-1): a=i*k+j; fs.append((a,a+1,a+k+1,a+k))
        me=bpy.data.meshes.new('kendo'); me.from_pydata(vs,[],fs); finish(me,80); o=add('kendo',me,m=m['RONGY']); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.12; s.offset=0; b=o.modifiers.new('sub','SUBSURF'); b.levels=b.render_levels=2
        elek('kcsik',[(0,-.36,-2.55,3.5,.03,.3)],m['B1'],.01)

def epit():
    S=reset(); lib.S=S; P=H.hpal(); kad(P); lada(P); hely(P); reszek(P); return P
def nezet(): jatekkamera(0,.35,.2,31,16.4,DONT,LATO,tavol=1.06)   # a view.ts `shot` számai
def feny(): laborfeny()
MOZOG={'csempe','repedes','nyom','pirula','rajt',*(f'szilank{i}' for i in range(6))}
def allo(): return {o['mozgo'] for o in lib.S.objects if o.get('mozgo')}-MOZOG

if __name__=='__main__':
    mit=sys.argv[1] if len(sys.argv)>1 else 'proba'
    if mit=='jatek':
        r=dict(szeles=1000,spp=12) if 'kicsi' in sys.argv else {}
        for nev in ('lap','glb'):
            if nev in sys.argv or not {'lap','glb'}&set(sys.argv):
                lib.Q[0]=1 if nev=='lap' else .4; P=epit(); nezet(); feny(); jatekba('csempe',sut=allo(),takaro=('ladatest','lefelszin'),mit=(nev,),**r)
    else:
        P=epit(); S=lib.S; rnd=random.Random(1); jel=''.join(rnd.choice('o##..x#.r0123') for _ in range(OSZLOP*SAV)); sz=['#ff4d4d','#3d9bff','#3ddc5b','#ffb02e']
        def masol(nev,loc,m=None,dy=0,szet=0):
            for o in list(S.objects):
                if o.parent and o.parent.name==nev and o.type=='MESH':
                    c=o.copy(); c.data=o.data.copy(); S.collection.objects.link(c); c.parent=None; b=o.parent.location; c.location=(loc[0]+b.x+o.location.x,loc[1]+b.y+o.location.y,loc[2]+b.z+o.location.z); 
                    if m: c.data.materials.clear(); c.data.materials.append(m)
        jo=mat('jo','#fffaf0',.14,coat=.8); rossz=mat('rossz','#6d9fba',.14,coat=.8); alap=mat('alapcs','#e3f0f7',.14,coat=.8)
        for i,j in enumerate(jel):
            c,s=divmod(i,SAV); l=(X0+(c+.5)*LAP,Y0-(s+.5)*LAP,0)
            if j=='x': continue
            if j in '0123':
                m=mat('p'+j,sz[int(j)],.2,coat=.7)
                if s%2: [masol(f'szilank{k}',l,m) for k in range(6)]; masol('repedes',(l[0],l[1],.0))
                else: masol('csempe',l,m)
            elif j in 'o#': masol('csempe',(l[0],l[1],.3),jo); masol('nyom',(l[0],l[1],.28))
            elif j=='r': masol('pirula',(l[0],l[1],1.0)); masol('csempe',l,alap)
            else: masol('csempe',(l[0],l[1],-.1 if c<6 else 0),rossz if c<6 else alap)
        for o in S.objects:
            if o.parent and o.parent.get('mozgo') in MOZOG-{'rajt'}: o.hide_render=True
        for i,(c,s) in enumerate(((-1,1),(3,0),(3,1),(6,3),(10,2),(8,5))): character(i,'Idle',.1*i,(X0+(c+.5)*LAP,Y0-(s+.5)*LAP,0),rotz=40)
        nezet(); feny(); kep('csempe',kesz=mit=='kesz')
