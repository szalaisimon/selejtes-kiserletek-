"""Szemdekázás = csőposta a "SZEMÉSZET" feliratú magas polcon, preparátumok között.

Méretek a játékból (szem/state.ts, view.ts): a figurák talpa y=0, a cső szája (0, 5.75, -1.9), a szem sugara .95, a sor 2-6 fős.
Itt a polclap teteje z=-.34, és mindenki a saját üvegének a fedelén áll, a fedő teteje z=0.

Mozgó részek:
  szem > szem_golyo, szem_felso, szem_also    a játékszer; a golyó és a két szemhéj ugyanúgy forog, mint a mostani view.ts-ben
  hasiszem > hasiszem_golyo, _felso, _also    egyszerűbb példány: ezt klónozza a játék a hasakra (1 egység sugarú; a héj anyaga a `hej_hasi`)
  szaj                                        a cső gumiajka: kilöttyenéskor x-ben és y-ban tágul
  szemsor                                     a csőben várakozó szemek: minden új szemnél egy hellyel (2.02) lejjebb csúszik
  fedo1..6                                    a helyek; a színes gyűrű anyaga `jel1..6`, a célponté világít
  tabla, cedula                               lengő látásvizsgáló tábla és cédula (a forgáspont a felfüggesztés)
  uborka > uborka_hej                         a "nem uborka" lebeg és pislog; csap: szintén lebegő polipkar; buborek1..3: felszálló buborékok
  lampa1..2                                   lengő mennyezeti lámpák a távolban
Futtatás a projekt gyökeréből: .venv-blender/bin/python art/labor/szem.py proba|kesz|glb [játékosok]
"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *; import lib; from props import *; from szoba import *
from szinek import *
from mathutils import noise
from mathutils.bvhtree import BVHTree
CLR=['#e5231f','#1f62e8','#f0b41c','#1fae4b','#8a35e0','#f0701c']
TOPS=[2.15,2.25,2.5,2.15,2.35,2.25]; RAD=.95; CSO=(0,1.9,5.75); LAP=-.34
def lec(): return .5 if lib.Q[0]<1 else 1
def rrq(w,d,R,n=10): return rr(w,d,R,max(3,int(n*lec())))
def anyagok(P):
    P['FORM']=liquid('formalin',(.95,.99,1),(.60,.85,.96),.16,emit=.12)
    P['HEJ']=mat('hej','#57aee2',.4,coat=.2); P['IRV']=mat('irisz_belso','#8fd6f5',.2,coat=.8); P['IRS']=mat('irisz_szal','#2f94cc',.25,coat=.5)
    P['HUS']=mat('sapadthus','#f3d3cf',.45); P['AGY']=mat('agy','#f6bdb8',.4,coat=.3); P['UBO']=mat('uborka','#bfdcb0',.35,coat=.4); P['UBO2']=mat('uborka_szemolcs','#a5cb98',.4,coat=.3)
    P['PAP']=mat('papir','#fbfdfe',.75); P['CSIP']=P['ST']; P['SZAL']=mat('zsineg','#f4f7f8',.8)
    P['T1']=mat('tavol_fal','#dcf3ec',.8); P['T2']=mat('tavol_feher','#eef6f4',.8); P['T3']=mat('tavol_kek','#fdebe3',.8); P['T4']=mat('tavol_jel','#3f93c8',.8); P['T5']=mat('tavol_lampa','#ffffff',.5,emit=1.3)
    return P

# ------------------------------------------------------------------ szem
def golyo(P,r,iris='IRIS',erek=True,resz=1):
    """Előre (-y) néző szemgolyó."""
    with grp('g',rot=(90,0,0)):
        ball('feher',r,P['EYE'],seg=int(56*resz)); a=.62; n=int(56*resz)
        lathe('irisz',[(r*.30,r*1.035),(r*.44,r*.985),(r*math.sin(a),r*math.cos(a)+.012*r)],P[iris],n=n)
        lathe('irisz_belso',[(r*.29,r*1.042),(r*.40,r*1.004)],P['IRV'],n=n)
        lathe('perem',[(r*math.sin(a+.06),r*math.cos(a+.06)),(r*math.sin(a)*1.035,r*math.cos(a)*1.035,r*.02),(r*math.sin(a-.07)*1.035,r*math.cos(a-.07)*1.035)],P['INK'],n=n)
        lathe('pupilla',[(0,r*1.06),(r*.2,r*1.055),(r*.31,r*1.0)],P['BLK'],n=n)
        if resz>=1:
            it=[]
            for i in range(28):
                b=TAU*i/28; ra,rb=r*.44,r*(.535 if i%2 else .505); it.append(((ra+rb)/2*math.cos(b),(ra+rb)/2*math.sin(b),r*.923,rb-ra,r*.014,r*.05,math.degrees(b)))
            with grp('szalak'): boxes('szal',it,P['IRS'])
        ball('csillam',r*.115,P['LAMP'],seg=18,loc=(-r*.15,r*.17,r*1.015)); ball('csillam2',r*.05,P['LAMP'],seg=12,loc=(r*.12,-r*.13,r*1.035))
        if erek:
            rnd=random.Random(7)
            for i in range(8):
                b=TAU*i/8+rnd.uniform(-.2,.2); pts=[]; m=rnd.uniform(.17,.25)
                for j in range(6): t=2.3-j*m; bb=b+rnd.uniform(-.11,.11); pts.append((r*1.002*math.sin(t)*math.cos(bb),r*1.002*math.sin(t)*math.sin(bb),r*1.002*math.cos(t)))
                tube('er',pts,r*.017,P['VEIN'],radii=[1.7,1.4,1.1,.8,.5,.25],bres=3)
                k=pts[3]; v=Vector(k); s=Vector((-math.sin(b),math.cos(b),0))*(.16 if i%2 else -.16)*r; w=(v+s*1.0+Vector((0,0,.13*r))).normalized()*r*1.002; w2=(v+s*1.7+Vector((0,0,.17*r))).normalized()*r*1.002
                tube('er2',[k,tuple(w),tuple(w2)],r*.011,P['VEIN'],radii=[1,.7,.2],bres=3)
def hej(name,r,m,felso,seg=56):
    """Fél gömbhéj lekerekített peremmel, a nyitott éle a z=0 síkban."""
    s=1 if felso else -1; v=r*.055; N=14 if lib.Q[0]>=1 else 8; p=[]
    for i in range(N+1): t=math.pi/2*i/N; p.append(((r+v)*math.sin(t),s*((r+v)*math.cos(t))))
    p+= [(r+v*.7,-s*v*.42),(r+v*.25,-s*v*.42)]
    for i in range(N+1): t=math.pi/2*(1-i/N); p.append((r*1.004*math.sin(t),s*r*1.004*math.cos(t)))
    return lathe(name,p,m,n=seg,ang=60)
def szemgolyo(P,nev,r,nyit=1,gx=0,gy=0,hejm=None,iris='IRIS',mz=True,resz=1,**k):
    """`nyit`, `gx`, `gy`: pontosan a view.ts `gaze()` paraméterei."""
    mk=mozgo if mz else grp; d=math.degrees
    with mk(nev,**k):
        with mk(nev+'_golyo',rot=(d(-gy*.5),0,0)):
            with grp('fordul',rot=(0,0,d(gx*.55))): golyo(P,r,iris,erek=resz>=1,resz=resz)
        with mk(nev+'_felso',rot=(d(.25-.95*nyit),0,0)): hej('felso',r*1.05,hejm or P['HEJ'],True,int(56*resz))
        with mk(nev+'_also',rot=(d(.25+.5*nyit),0,0)): hej('also',r*1.045,hejm or P['HEJ'],False,int(56*resz))

# ------------------------------------------------------------------ cső
def csoposta(P):
    """A cső a felső polc éléhez fogatva. A szája a játékbeli helyén."""
    R=1.16
    with grp('csoposta',loc=CSO):
        # üvegcső, benne a várakozó szemek
        lathe('cso',[(R+.05,1.15),(R+.05,17)],P['G'],n=96); lathe('csobelso',[(R-.03,1.15),(R-.03,17)],P['G2'],n=96)
        with mozgo('szemsor'):
            for i,(gx,gy,ir) in enumerate(((.5,-.9,'IRIS2'),(-.8,-.3,'IRIS'),(.2,-1,'IRIS'),(.9,.4,'IRIS2'),(-.3,-.6,'IRIS'))):
                szemgolyo(P,f'var{i}',.95,nyit=(1.0,.55,1.2,.9,1)[i],gx=gx,gy=gy,iris=ir,mz=False,loc=(.06*(-1)**i,0,2.25+i*2.02),rot=(0,(-1)**i*9,0))
        # szájszerelvény: gallér, csíkos gyűrű, gumiajak
        lathe('foglalat',[(R-.04,.98),(R+.3,.98,.06),(R+.3,1.2,.06),(R+.13,1.3,.05),(R+.13,1.46,.05),(R-.0,1.46)],P['B2'],n=96)
        for i in range(8):
            a=math.radians(22.5+45*i); screw(.085,P['ST'],P['INK'],loc=((R+.3)*math.cos(a),(R+.3)*math.sin(a),1.09),rot=(90,0,math.degrees(a)+90))
        o=lathe('gyuru',[(R-.02,.30),(R+.34,.30,.07)]+[(R+.42,.38,.03),(R+.42,.90,.03)]+[(R+.34,.98,.07),(R-.02,.98)],P['CER'],n=128 if lib.Q[0]>=1 else 160)
        multimat(o,[P['CER'],P['INK']],lambda c: 1 if (math.hypot(c.x,c.y)>R+.395 and int((math.degrees(math.atan2(c.y,c.x))+360+11.25)//22.5)%2==0) else 0)
        with mozgo('szaj'):
            lathe('ajak',[(R-.05,.34),(R+.2,.34),(R+.2,.24,.05),(R+.10,.14,.08),(R+.17,.0,.09),(R+.02,-.10,.09),(R-.13,-.02,.06),(R-.10,.2,.1),(R-.05,.34)],P['B2'],n=96)
        # karmantyú és konzol a polcélhez
        z=2.55
        lathe('karmantyu',[(R+.03,z),(R+.3,z,.07),(R+.3,z+.62,.07),(R+.03,z+.62)],P['W'],n=96); lathe('karmbetet',[(R+.29,z+.2),(R+.33,z+.2,.03),(R+.33,z+.42,.03),(R+.29,z+.42)],P['B2'],n=96)
        for s in (-1,1):
            slab('ful',.34,.5,.62,.1,.05,P['W'],loc=(s*(R+.42),0,z)); stack('szoritas',knurl(.27,14,.035),[(.04,0),(0,.04,.03),(0,.26,.04),(.05,.3)],P['B2'],ang=50,loc=(s*(R+.42),-.25,z+.31),rot=(90,0,0))
        slab('konzol',1.15,1.5,.46,.12,.06,P['ST'],loc=(0,1.75,z+.08))
        slab('fogo',2.3,.42,1.5,.16,.09,P['W'],loc=(0,1.62,z-.36))
        for s in (-1,1): screw(.15,P['ST'],P['INK'],loc=(s*.86,1.40,z+.05),rot=(90,0,0)); screw(.15,P['ST'],P['INK'],loc=(s*.86,1.40,z+.78),rot=(90,0,0))
def fedo(P,n,x,vil=0):
    """Hely: a játékos saját üvegének fedele."""
    szin=mat(f'jel{n}',CLR[n-1],.4,coat=.2,emit=vil)
    with mozgo(f'fedo{n}',loc=(x,0,0)):
        h=-LAP; f=knurl(1.16,44,.05,n=44*(8 if lib.Q[0]>=1 else 5))
        stack('test',f,[(.09,-h),(0,-h+.05,.04),(0,-.07,.06),(.07,0)],P['W'],ang=50)
        lathe('jelgyuru',[(.80,-.02),(.80,.004),(.86,.012),(.99,.012),(1.03,.0),(1.03,-.02)],szin,n=96)
        lathe('betet',[(.72,-.02),(.72,.006),(0,.006)],P['B1'],n=80)

# ------------------------------------------------------------------ preparátumok
def ivelt_szoveg(s,size,m,R,z,a0=0,font='tabla',space=1):
    """Hengerpalástra hajlított felirat, a -y oldalon."""
    o=text(s,size,m,font=font,ex=.004,space=space); dg=bpy.context.evaluated_depsgraph_get(); dg.update(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    for v in me.vertices:
        a=v.co.x/R+a0; y=v.co.y; k=R+v.co.z; v.co=(k*math.sin(a),-k*math.cos(a),z+y)
    return add('felirat',me,m=m)
def cimke(P,R,w,h,z,sorok,a0=0,sav='B2'):
    def lap(name,w,h,off,z,m):
        N=20; vs=[]; fs=[]; a=w/R; me=bpy.data.meshes.new(name)
        for i in range(N+1):
            t=a0-a/2+a*i/N
            for v in (-h/2,h/2): vs.append(((R+off)*math.sin(t),-(R+off)*math.cos(t),z+v))
            if i<N: b=2*i; fs.append((b,b+2,b+3,b+1))
        me.from_pydata(vs,[],fs); [setattr(p,'use_smooth',True) for p in me.polygons]; add(name,me,m=m)
    lap('cimke',w,h,.03,z,P['PAP']); lap('cimkekeret',w-.12,.05,.037,z+h/2-.12,P[sav]); lap('cimkekeret',w-.12,.05,.037,z-h/2+.12,P[sav])
    for s,sz,dz in sorok: ivelt_szoveg(s,sz,P['INK'],R+.042,z+dz,a0)
def uveg(P,r,h,szint=.86,teto='dugo',tart='FORM',**k):
    """Preparátumos üveg: vastag talp, egyenes fal, csiszolt dugó vagy csavaros fedő. A belső tér alja z=.35, a folyadék teteje z=.35+szint*(h-1.2)."""
    with grp('uveg',**k):
        lathe('fal',[(0,.05),(r-.2,.05,.2),(r,.3,.22),(r,h-.75,.42),(r*.86,h-.25,.25),(r*.86,h)],P['G'],n=96)
        lathe('talp',[(0,.02),(r-.22,.02,.1),(r-.05,.24,.1),(r-.2,.34),(0,.26)],P['G2'],n=96)
        zl=.35+szint*(h-1.2)
        if tart: lathe('le',[(0,.3),(r-.25,.3,.18),(r-.09,.5,.18),(r-.09,zl-.06),(r-.12,zl-.01),(r-.2,zl-.05),(0,zl-.05)],P[tart],n=80)
        lathe('ajak',[(r*.86-.06,h-.12),(r*.86+.13,h-.12,.05),(r*.86+.13,h+.1,.06),(r*.86-.06,h+.1)],P['G2'],n=80)
        if teto=='dugo':
            lathe('tomites',[(r*.8,h+.08),(r*.96,h+.08,.05),(r*.96,h+.2,.05),(r*.8,h+.2)],P['B2'],n=80)
            lathe('fedo',[(0,h+.18),(r*1.0,h+.18,.05),(r*1.0,h+.38,.1),(r*.5,h+.52,.3),(r*.17,h+.66,.12),(r*.15,h+.8,.08),(r*.3,h+1.02,.16),(r*.24,h+1.3,.16),(0,h+1.36)],P['CER'],n=80)
        elif teto=='csavar':
            stack('teto',knurl(r*.97,40,.05,n=40*(8 if lib.Q[0]>=1 else 5)),[(.08,h+.08),(0,h+.14,.04),(0,h+.85,.14),(.24,h+.95)],P['W'],ang=50); lathe('fedobetet',[(0,h+.94),(r*.62,h+.94),(r*.6,h+1.02,.04),(0,h+1.02)],P['B2'],n=64)
        return zl
def agy(P,s,**k):
    """Tekervényes agy, két féltekével."""
    with grp('agy',scale=s,**k):
        for f in (-1,1):
            bm=bmesh.new(); u=96 if lib.Q[0]>=1 else 56; bmesh.ops.create_uvsphere(bm,u_segments=u,v_segments=u*5//8,radius=1)
            for v in bm.verts:
                p=v.co.copy(); q=Vector((p.x+3*f,p.y,p.z)); w=Vector((noise.noise(q*1.3),noise.noise(q*1.3+Vector((5,1,2))),noise.noise(q*1.3+Vector((1,7,3)))))
                n=noise.noise(q*1.75+w*1.1); gy=min(1,abs(n)*5.5)**.6
                d=.86+.16*gy; p*=d; p.x*=.60; p.y*=1.0; p.z*=.80; 
                if p.z<-.35: p.z=-.35+(p.z+.35)*.45
                p.x=f*max(.012,f*p.x+.50); v.co=p
            bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new('felteke'); bm.to_mesh(me); bm.free()
            for p in me.polygons: p.use_smooth=True
            add('felteke',me,m=P['AGY'])
        ball('kisagy',.42,P['AGY'],seg=32,loc=(0,.62,-.42),scale=(1.3,.8,.7)); tube('torzs',[(0,.35,-.35),(0,.42,-.75),(0,.36,-1.15)],.2,P['AGY'],radii=[1.2,1,.7])
def csap(P):
    """Polipkar, felkunkorodó véggel. A tapadókorongok a belső ívén ülnek."""
    pts=[]; rs=[]
    N=30
    for i in range(N+1):
        t=i/N
        if t<.5: x=.55-.9*math.sin(t*math.pi*.9)*.55; z=.45+t*4.2; 
        else:
            a=(t-.5)/.5*TAU*1.25; rr0=.62*(1-(t-.5)*1.5)+.05; x0=.55-.9*math.sin(.5*math.pi*.9)*.55; z0=.45+2.1; x=x0+.62-rr0*math.cos(a); z=z0+rr0*math.sin(a)*1.0
        pts.append((x,0,z)); rs.append(1-.86*t)
    tube('kar',pts,.44,P['HUS'],radii=rs,bres=8)
    for i in range(2,N-3):
        p=Vector(pts[i]); d=(Vector(pts[i+1])-Vector(pts[i-1])).normalized(); n=Vector((d.z,0,-d.x)); r=.44*rs[i]
        for s in (-1,1):
            q=p+n*r*.80+Vector((0,s*r*.42,0)); e=(n*.8+Vector((0,s*.55,0))).normalized().to_track_quat('Z','Y').to_euler()
            lathe('tapado',[(0,.0),(r*.34,.0),(r*.36,r*.18,r*.08),(r*.2,r*.16,r*.05),(0,r*.02)],P['CER'],n=20,loc=tuple(q),rot=[math.degrees(a) for a in e])
def uborkak(P,r):
    rnd=random.Random(5)
    def ub(L,R,pislog=False,**k):
        with (mozgo('uborka',**k) if pislog else grp('ub',**k)):
            p=[(0,-L)]+[(R*math.sin(t*math.pi/2/8)**.8,-L+R*1.25*(1-math.cos(t*math.pi/2/8))) for t in range(1,9)]; p=p+[(R*1.06,0,.8)]+[(a,-b) for a,b in reversed(p)]
            lathe('test',p,P['UBO'],n=40)
            for i in range(26):
                z=rnd.uniform(-L*.75,L*.75); a=rnd.uniform(0,TAU)
                if pislog and abs(z-.35)<.55 and math.sin(a)<0: continue
                ball('dudor',rnd.uniform(.05,.085),P['UBO2'],seg=12,loc=(R*1.0*math.cos(a),R*1.0*math.sin(a),z))
            lathe('szar',[(0,L-.03),(.09,L-.03),(.07,L+.16,.03),(0,L+.17)],P['UBO2'],n=16)
            if pislog:
                with grp('uszem',loc=(0,-R*.62,.38)):
                    with grp('ug',rot=(-8,0,16)): golyo(P,.40,'IRIS2',erek=False,resz=.7)
                    with mozgo('uborka_hej',rot=(-10,0,0)): hej('uhej',.425,P['UBO2'],True,40)
                    with grp('uhej2',rot=(34,0,0)): hej('uhej',.42,P['UBO2'],False,40)
    ub(1.75,.56,loc=(-.92,.35,2.15),rot=(0,7,0)); ub(1.7,.55,loc=(.98,.45,2.1),rot=(0,-8,20)); ub(1.6,.52,loc=(.1,1.0,2.3),rot=(3,3,0)); ub(1.72,.66,True,loc=(.06,-.75,2.35),rot=(4,-5,0))
def buborek(P,n,pts,**k):
    with mozgo(f'buborek{n}',**k):
        for x,y,z,r in pts: ball('bub',r,P['W2'],seg=16,loc=(x,y,z))
def lathatotabla(P,**k):
    """Látásvizsgáló tábla: SELEJT, egyre apróbban."""
    with mozgo('tabla',**k):
        for s in (-1,1): tube('zsinor',[(0,0,.0),(s*1.05,0,-.95)],.03,P['SZAL'],smooth=False)
        torus('karika',.1,.03,P['ST'],loc=(0,0,.02),rot=(90,0,0),n=24)
        slab('lec',3.0,.16,.2,.07,.05,P['B2'],loc=(0,0,-1.08)); slab('lap',2.85,.05,4.0,.02,.01,P['PAP'],loc=(0,0,-5.0)); slab('lec2',3.0,.16,.2,.07,.05,P['B2'],loc=(0,0,-5.16))
        z=-1.62
        for s,sz in (('S',1.05),('E L',.78),('E J T',.56),('S E L E J T',.33),('NEM LÁTOD, UGYE?',.17)):
            z-=sz*.36; text(s,sz,P['T4'] if sz>.2 else P['B3'],loc=(0,-.032,z),rot=(90,0,0),font='tabla',ex=.004); z-=sz*.36+.17
def szemuveg(P,**k):
    """Kerek szemüveg, összecsukott szárral."""
    with grp('szemuveg',**k):
        for s in (-1,1):
            torus('keret',1.0,.11,P['B3'],loc=(s*1.2,0,1.08),rot=(82,0,0),n=64); lathe('lencse',[(0,.03),(.98,0),(0,-.03)],P['G2'],n=48,loc=(s*1.2,0,1.08),rot=(82,0,0)); lathe('zsaner',[(0,-.09),(.12,-.09,.03),(.12,.09,.03),(0,.09)],P['ST'],n=20,loc=(s*2.25,.04,1.3))
            tube('szar',[(s*2.25,.1,1.3),(s*2.0,.25,1.2),(-s*.9,.42+.12*s,.72),(-s*1.9,.5+.12*s,.2)],.075,P['B3'])
        tube('orrnyereg',[(-.24,0,1.25),(0,-.05,1.42),(.24,0,1.25)],.09,P['B3'])
def szemcsepp(P,**k):
    """Cseppentős üveg."""
    with grp('szemcsepp',**k):
        lathe('test',[(0,0),(1.0,0,.12),(1.05,.3,.1),(1.05,1.9,.35),(.45,2.3,.15),(.45,2.55),(0,2.55)],P['G'],n=72); lathe('le',[(0,.1),(.93,.1,.1),(.96,.3,.1),(.96,1.35),(0,1.33)],P['FORM'],n=64)
        stack('kupak',knurl(.56,22,.03),[(.04,2.42),(0,2.46,.03),(0,2.95,.06),(.1,3.0)],P['W'],ang=50); lathe('gumi',[(0,2.98),(.36,2.98),(.34,3.15,.05),(.42,3.4,.2),(.40,4.0,.3),(0,4.2)],P['B2'],n=48); tube('pipetta',[(0,0,2.5),(0,0,.45)],.09,P['G2'],smooth=False)
        cimke(P,1.05,1.5,.95,1.0,[('SZEM',.34,.18),('CSEPP',.34,-.19)])
def doboz(P,w,d,h,m,felirat=None,**k):
    with grp('doboz',**k):
        slab('test',w,d,h*.72,.1,.05,P[m]); slab('teto',w+.08,d+.08,h*.3,.12,.05,P['W'],loc=(0,0,h*.7))
        if felirat: boxes('cimke',[(0,-d/2-.012,h*.36,w*.62,.02,h*.36)],P['PAP']); text(felirat,h*.22,P['INK'],loc=(0,-d/2-.026,h*.36),rot=(90,0,0),font='tabla',ex=.004)

def polcok(P):
    """Fehér zománcos, perforált sarokvasas polc: a lap, amin játszunk, és a fölötte lévő."""
    def lap(z,y0,y1,csik=True):
        d=y1-y0; cy=(y0+y1)/2
        stack('polclap',rrq(24.0,d,.35),[(.1,-.78),(0,-.70,.07),(0,-.07,.07),(.08,0)],P['W'],loc=(0,cy,z))
        stack('polcel',rrq(24.05,d+.05,.37),[(0,-.52),(0,-.26)],P['B2'],loc=(0,cy,z))
    lap(LAP,-2.6,8.6); lap(8.85,3.72,8.6)
    # cédulatartó sín és felirat a felső polc élén
    with grp('sin',loc=(0,3.68,8.46)):
        for x,s,w in ((-6.6,'SZEMÉSZET',4.2),(6.9,'LEJÁRT: IGEN',4.2)):
            slab('tarto',w,.1,.58,.05,.03,P['ST'],loc=(x,0,-.29)); slab('lap',w-.24,.06,.44,.03,.01,P['PAP'],loc=(x,-.05,-.22)); text(s,.34,P['INK'],loc=(x,-.085,-.0),rot=(90,0,0),font='tabla',ex=.004,space=1.08)
    with grp('elsosin',loc=(0,-2.63,LAP-.03)):
        for x,s,w in ((-5.2,'13. POLC',3.4),(5.2,'KÉZZEL NEM ÉR',4.4)): slab('tarto',w,.1,.60,.05,.03,P['ST'],loc=(x,0,-.66)); slab('lap',w-.24,.06,.46,.03,.01,P['PAP'],loc=(x,-.05,-.59)); text(s,.36,P['INK'],loc=(x,-.085,-.365),rot=(90,0,0),font='tabla',ex=.004,space=1.06)
    # perforált sarokvasak
    for x in (-11.45,11.45):
        for y in (3.45,8.3):
            sil('sarokvas',[([(-.55,-30,.05),(.55,-30,.05),(.55,24,.05),(-.55,24,.05)],False)]+[(([(-.14,-1+i*1.1,.13),(.14,-1+i*1.1,.13),(.14,-.45+i*1.1,.13),(-.14,-.45+i*1.1,.13)]),False) for i in range(16)],.14,.03,P['W2'],res=4,loc=(x,y,0),rot=(90,0,0))
def preparatumok(P):
    y=5.9; LE=1.12
    with grp('lepcso',loc=(0,0,LAP)):
        slab('teto',22.2,5.2,.26,.3,.07,P['W'],loc=(0,5.95,LE+.34-.26)); stack('tetocsik',rrq(22.25,5.25,.32),[(0,LE+.34-.18),(0,LE+.34-.08)],P['B2'],loc=(0,5.95,0))
        slab('elo',21.8,.16,LE+.1,.05,.03,P['B1'],loc=(0,3.75,0))
        for i in range(-1,2): slab('lab',.24,.5,LE+.1,.06,.03,P['W'],loc=(i*10.4,3.62,0))
    with grp('uvegB',loc=(-4.9,y,LE)):
        uveg(valt(P,B2='zsalya2'),2.05,4.75,.9,'csavar'); uborkak(P,2.05); cimke(P,2.05,2.7,.92,.92,[('NEM UBORKA',.42,0)]); buborek(P,1,[(1.3,-1.1,1.6,.07),(1.2,-1.25,2.3,.1),(1.36,-1.0,3.0,.06)])
    with grp('uvegC',loc=(4.9,y,LE)):
        uveg(valt(P,B2='korall2',CER='korall1'),2.15,4.55,.88,'dugo'); agy(P,1.42,loc=(0,0,2.75),rot=(0,0,32)); cimke(P,2.15,2.9,1.1,.95,[('AGY',.46,.2),('alig használt',.27,-.27)]); buborek(P,2,[(-1.5,-1.0,1.2,.08),(-1.42,-1.1,3.6,.11)])
    with grp('uvegA',loc=(9.15,y+.4,LE)):
        uveg(valt(P,B2='levendula2',CER='levendula1'),1.85,5.3,.9,'dugo')
        with mozgo('csap',loc=(0,0,.5)): 
            with grp('cs',loc=(.05,0,0),scale=1.18): csap(P)
        cimke(P,1.85,2.5,1.1,.95,[('POLIP',.44,.2),('részlet',.28,-.27)],a0=-.22)
    with grp('uvegD',loc=(-9.05,y+.3,LE)):
        uveg(P,1.95,5.2,.0,None,tart=None); cimke(P,1.95,2.7,1.5,1.9,[('7.',.8,.24),('MEGSZÖKÖTT',.36,-.46)],a0=.2)
        lathe('tocsa',[(0,.3),(1.7,.3,.05),(1.72,.38,.04),(0,.4)],szin('le_vanilia'),n=64)
        # a szökés eszköze: gemkapocslánc a peremen át, a fedő félretolva
        with grp('lanc',rot=(0,0,68)):
            for i,(p,rt) in enumerate((((-1.62,0,5.25),(0,62,0)),((-2.03,0,4.45),(90,4,75)),((-2.06,.02,3.55),(90,0,-6)),((-2.05,0,2.65),(90,-5,80)),((-2.06,.02,1.75),(90,6,4)))): gemkapocs(P,P['ST'] if i%2 else P['B3'],loc=p,rot=rt,scale=.44)
        with grp('fedo',loc=(.75,.25,5.42),rot=(0,17,0)):
            stack('teto',knurl(1.0*1.8,40,.05,n=40*(8 if lib.Q[0]>=1 else 5)),[(.08,0),(0,.06,.04),(0,.75,.15),(.25,.85)],P['W'],ang=50); lathe('fedobetet',[(0,.84),(1.1,.84),(1.05,.92,.04),(0,.92)],P['B2'],n=64)
    # kisebb holmi a sorok között
    szemcsepp(valt(P,B2='korall'),loc=(7.15,4.25,LE),scale=.58)
    with grp('petrik',loc=(-7.05,4.3,LE),scale=.68):
        for i in range(3): petri(valt(P,LQ2='le_barack'),1.0,content='LQ2' if i!=1 else None,loc=(.05*(-1)**i,0,i*.46),scale=1)
        with grp('p',loc=(0,0,1.34)): lathe('fedel',[(0,0),(1.05,0,.05),(1.05,.3,.05),(0,.3)],P['G2'],n=64)
    # a felső polcon
    F=8.85
    doboz(valt(P,B1='vanilia'),3.0,2.4,1.25,'B1','TÁRGYLEMEZ',loc=(-8.7,5.6,F),rot=(0,0,3))
    with grp('konyvek',loc=(-4.6,5.6,F)):
        for i,(w,h,m,c,rz) in enumerate(((3.7,.52,'B2','SELEJTEZÉS I.',-3),(3.5,.46,'W','SZEMÉSZET KEZDŐKNEK',4),(3.2,.40,'B3','BOCSÁNATKÉRÉS',-2))):
            with grp('konyv',loc=(0,0,(0,.53,1.0)[i]),rot=(0,0,rz)): PK=valt(P,B2='korall',B3='menta2'); slab('borito',w,2.5,h,.07,.05,PK[m]); boxes('lapok',[(0,.08,h/2,w+.012,2.36,h*.62)],P['PAP']); boxes('gerinc',[(0,-1.2,h/2,w+.02,.14,h*.98)],PK[m],bev=.04); text(c,h*.52,P['CER' if m!='W' else 'INK'],loc=(0,-1.275,h/2),rot=(90,0,0),font='tabla',ex=.004)
        szemuveg(P,loc=(.1,-.55,1.42),rot=(0,0,-12),scale=.62)
    with grp('fogsor',loc=(4.7,5.2,F)):
        lathe('pohar',[(0,0),(.95,0,.1),(1.05,1.75,.03),(1.0,1.78),(.98,1.7),(.9,.15,.1),(0,.12)],P['G'],n=72); lathe('viz',[(0,.15),(.88,.15,.08),(.95,1.25),(0,1.23)],P['FORM'],n=64)
        for z,f in ((.42,1),(.98,-1)):
            for i in range(10): a=-1.35+i*.3; stack('fog',rrq(.17,.2,.05),[(.03,0),(0,.04,.02),(0,.24,.06),(.05,.26)],P['TOOTH'],loc=(.56*math.sin(a),-.56*math.cos(a)+.12,z),rot=(0 if f>0 else 180,0,math.degrees(a)),seg=2)
            tube('iny',[(.56*math.sin(a),-.56*math.cos(a)+.12,z-.05*f) for a in [(-1.5+i*.3) for i in range(11)]],.15,P['AGY'],bres=4)
        cimke(P,1.03,1.5,.42,1.36,[('A FŐNÖKÉ',.25,0)])
    doboz(valt(P,B2='levendula'),3.2,2.5,1.5,'B2','ÉRZÉKENY',loc=(8.6,5.6,F),rot=(0,0,-4))
    lathatotabla(P,loc=(-6.75,3.62,7.95),scale=.74,rot=(0,0,0))
    with mozgo('cedula',loc=(2.95,3.6,8.05),rot=(0,6,0)):
        tube('zsineg',[(0,0,0),(.02,0,-.7)],.02,P['SZAL'],smooth=False)
        sil('cedula',[([(-.8,-1.75,.08),(.8,-1.75,.08),(.8,-.95,.08),(.42,-.6,.08),(-.42,-.6,.08),(-.8,-.95,.08)],False),(circ(0,-.78,.075,16),False)],.05,.01,P['PAP'],rot=(90,0,0)); text('FEJJEL!',.36,P['INK'],loc=(0,-.04,-1.24),rot=(90,0,0),font='tabla',ex=.004); boxes('alahuzas',[(0,-.03,-1.5,1.0,.012,.035)],P['B3'])
def tavolter(P):
    """A labor túlsó vége, ahogy a polc tetejéről látszik: világos, puha formák."""
    Y=66
    boxes('fal',[(0,Y+1,10,190,1,120)],P['T1'])
    boxes('csempefuga',[(x,Y+.45,-20,.22,.1,38) for x in range(-92,93,8)]+[(0,Y+.45,z,190,.1,.22) for z in range(-37,0,8)],P['T2']); boxes('parkany',[(0,Y+.2,-.6,190,1.2,1.0)],P['T2'],bev=.2)
    # ablaksor redőnnyel
    for x in (-23,):
        with grp('ablak',loc=(x,Y,4)):
            boxes('eg',[(0,.3,11,20,.2,24)],mat('tavol_eg','#dff2fc',.9,emit=.7))
            for a in ((0,-.1,-1,22,1,1.4),(-10.4,-.1,11,1.2,1,24),(10.4,-.1,11,1.2,1,24),(0,-.1,11,.9,.8,24)): boxes('keret',[a],P['T2'],bev=.15)
            boxes('redony',[(s*5.1,-.5,6.6+i*1.25,8.8,.8,.16) for s in (-1,1) for i in range(14)],P['T2']); boxes('parkany',[(0,-1.2,-2,24,3.4,.9)],P['T2'],bev=.2)
    # ajtó: arra van a kijárat
    with grp('ajto',loc=(3.0,Y,-8.6),scale=.92):
        for a in ((-6.6,0,-14,1.4,1.4,34),(6.6,0,-14,1.4,1.4,34),(0,0,3.3,14.6,1.4,1.4)): boxes('tok',[a],P['T2'],bev=.2)
        boxes('lap',[(0,.3,-14,11.8,.6,33)],P['T3']); slab('ablakkor',5.6,.4,6.4,.19,.1,P['T5'],loc=(0,-.1,-6.0)) if False else boxes('ablakkor',[(0,-.05,-3.6,6.4,.3,6.6)],P['T2'],bev=.3)
        slab('tabla',9.4,.8,3.0,.38,.2,P['T4'],loc=(0,-.6,5.2)); text('KIJÁRAT',2.0,P['T2'],loc=(-.1,-1.05,6.65),rot=(90,0,0),font='tabla',ex=.02)
    # falióra
    with grp('ora',loc=(-6.0,Y-.2,1.0),rot=(90,0,0)): lathe('keret',[(0,0),(3.3,0,.1),(3.3,.8,.2),(2.9,.8,.1),(2.9,.5),(0,.5)],P['T3'],n=64); lathe('lap',[(0,.52),(2.9,.52)],P['T2'],n=64); ticks('o',2.2,2.65,.55,12,.16,P['T4']); boxes('mut',[(0,.7,.6,.22,1.9,.06),(.6,0,.6,1.5,.26,.06)],P['T4'])
    # szekrénysor teteje, rajta a szokásos por fogja
    with grp('szekreny',loc=(-15.5,50,-3.2)):
        slab('teto',26,7,1.0,.4,.2,P['T2'],loc=(0,0,-1)); boxes('test',[(0,.3,-9,25,6,16)],P['T3'],bev=.2)
        lathe('lombik',[(0,0),(2.0,0,.4),(2.1,.5,.3),(.7,3.9,.8),(.7,5.2),(.95,5.3),(0,5.3)],P['T2'],n=40,loc=(-9.4,0,0)); lathe('lombik2',[(0,0),(1.3,0,.4),(1.4,.4,.3),(.5,2.5,.6),(.5,3.4),(0,3.4)],P['T3'],n=40,loc=(-6.6,-.8,0))
        with grp('foldgomb',loc=(7.4,0,0)):
            lathe('talp',[(0,0),(1.6,0,.1),(1.5,.4,.15),(.3,.7,.3),(.25,1.4),(0,1.4)],P['T2'],n=40); ball('golyo',1.9,P['T3'],seg=32,loc=(0,0,3.4)); torus('iv',2.2,.14,P['T2'],loc=(0,0,3.4),rot=(90,0,0),n=48)
        for i,(w,h) in enumerate(((.9,3.6),(1.1,3.2),(.8,3.9))): slab('konyv',w,2.6,h,.1,.06,P['T2' if i%2 else 'T3'],loc=(2.6+i*1.1,0,0),rot=(0,0 if i<2 else 7,0))
    # lámpák
    for i,(x,y,z) in enumerate(((-15.2,34,5.6),(14.6,34,5.6))):
        with mozgo(f'lampa{i+1}',loc=(x,y,40)):
            with grp('l',loc=(0,0,z-40)):
                tube('zsinor',[(0,0,1.8),(0,0,31)],.09,P['T2'],smooth=False); lathe('ernyo',[(3.0,0),(3.1,.05,.04),(2.6,.95,.6),(.7,1.55,.3),(.5,2.2,.1),(0,2.25)],P['T2'],n=64); lathe('izzo',[(0,.1),(2.8,.12)],P['T5'],n=48)

# ------------------------------------------------------------------ figurák a képhez
def alany(P,i,clip,fr,x,y=0,rotz=0,tilt=(0,0),lat=0,nyelt=0,nez=None,nyit=1):
    """Figura a képre, `nyelt` szemmel a hasán, ahogy a játék is felfújja és kirakja."""
    before=set(bpy.data.objects); ba=set(bpy.data.actions); bpy.ops.import_scene.gltf(filepath=CH+f'alany-{i}.glb')
    new=[o for o in bpy.data.objects if o not in before]; rig=[o for o in new if o.type=='ARMATURE'][0]; body=[o for o in new if o.type=='MESH' and o.name.startswith('Alany')][0]
    acts={a.name.split('.')[0]:a for a in bpy.data.actions if a not in ba}; ad=rig.animation_data
    for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
    ad.action=acts[clip]
    if ad.action.slots: ad.action_slot=ad.action.slots[0]
    f0,f1=ad.action.frame_range; f=f0+(f1-f0)*fr; S.frame_set(int(f),subframe=f-int(f)); ad.action=None
    s=1+.07*nyelt; b,h=rig.pose.bones['body'],rig.pose.bones['head']; b.scale=[a*s for a in b.scale]; h.scale=[a/s for a in h.scale]
    dg=bpy.context.evaluated_depsgraph_get(); dg.update(); ev=body.evaluated_get(dg); me=bpy.data.meshes.new_from_object(ev,preserve_all_data_layers=True,depsgraph=dg); me.transform(ev.matrix_world)
    kp=rig.matrix_world@b.head
    for o in new: bpy.data.objects.remove(o)
    for a in list(bpy.data.actions):
        if a not in ba: bpy.data.actions.remove(a)
    with grp(f'alany_{i}',loc=(x,0,y),rot=(tilt[0],tilt[1],rotz)):
        add(f'alany{i}',me)
        if nyelt:
            LAY={1:(.4,[(0,.12)]),2:(.36,[(-.37,.12),(.37,.12)]),3:(.33,[(-.38,.27),(.38,.27),(0,-.07)]),4:(.3,[(-.34,.33),(.34,.33),(-.33,-.1),(.33,-.1)])}
            r,hely=LAY[nyelt]; bm=bmesh.new(); bm.from_mesh(me); t=BVHTree.FromBMesh(bm); m=mat(f'hej_alany{i}',[c*.72 for c in lin(CLR[i])],.45,coat=.2)
            for j,(hx,hz) in enumerate(hely):
                p=kp+Vector((hx,0,hz)); hit=t.ray_cast(Vector((p.x,-4,p.z)),Vector((0,1,0)))[0]; yy=hit.y if hit else -.6
                n=nez or (0,.5); szemgolyo(P,'h',r,nyit=nyit if j%2==0 else nyit*.8,gx=n[0],gy=n[1],hejm=m,iris='IRIS2' if j%2 else 'IRIS',mz=False,resz=.8,loc=(p.x,yy+r*.25,p.z),rot=(0,0,hx*28))
            bm.free()

def sor(n):
    gap=2.6 if n>5 else 2.8 if n>4 else 3.05
    return [(i-(n-1)/2)*gap for i in range(n)]
def jelenet(n=6,kep_=True):
    global S
    S=reset(); lib.S=S; FONTS.clear(); P=anyagok(palette()); polcok(P); preparatumok(P); csoposta(P); tavolter(P)
    xs=sor(n); ki,cel=(3,1) if n==6 else (min(3,n-1),0)
    for i in range(6 if not kep_ else n): fedo(P,i+1,sor(6)[i] if not kep_ else xs[i],vil=.8 if kep_ and i==cel else 0)
    if not kep_:
        szemgolyo(P,'szem',RAD,loc=(CSO[0],CSO[1],CSO[2]),gy=-.6)
        szemgolyo(P,'hasiszem',1,hejm=mat('hej_hasi','#8ccbf0',.45),resz=.7,loc=(0,0,1),scale=.4)
        return S
    # a pillanat: `ki` fejelt, a szem ívben tart `cel` felé
    k=.70; ln=.8; x0,x1=xs[ki],xs[cel]; y0,y1=TOPS[ki]+RAD,TOPS[cel]+RAD; rise=.6+1.6*(ln/1.05)**1.5
    ut=lambda k:(x0+(x1-x0)*k,y0+(y1-y0)*k+4*rise*k*(1-k)); ex,ez=ut(k)
    szemgolyo(P,'szem',RAD,nyit=1.2,gx=-.95,gy=-.75,loc=(ex,-.15,ez),rot=(0,7,0))
    kp=mat('kepi_iv','#ffffff',.5,emit=.8)
    for j in range(9): 
        q=k-.10-.052*j; 
        if q>0: a=ut(q); ball('kepi_pont',.125*(1-.085*j),kp,seg=20,loc=(a[0],-.1,a[1]))
    nyelt=[2,0,3,0,0,1]; clip=[('Idle',.3),('Carry',.4),('Idle',.7),('Idle',.55),('Idle',.35),('Idle',.1)]
    for i in range(n):
        nz=(max(-1,min(1,(ex-xs[i])*.3)),.75); a=max(-.6,min(.6,(ex-xs[i])*.11)); y=0
        if i==ki: a=1.05*(-1 if x1<x0 else 1)*.55; y=.32
        alany(P,i,*(clip[i] if i not in (ki,cel) else ('Jump',.75) if i==ki else ('Carry',.4)),xs[i],y,math.degrees(a),tilt=((9,0) if i==cel else (0,0)),nyelt=nyelt[i],nez=nz)
    return S
def nezet(n):
    # a kép alja mindig a polc elülső éle: így 2-6 fővel is látszik, hol állunk
    w=16.2 if n>5 else 14.4 if n>4 else 12.6; tav=1.35; far=w*tav*9/16/(2*math.tan(math.radians(10)))
    jatekkamera(0,-1.85+.18158*far,0,w,w*.54,7,20,fstop=.42,tavol=tav)
    laborfeny(); area((0,20,46),(0,60,4),30,17000,'#f3faff'); area((3,-10,14),(0,4,4),8,350,'#ffffff')
def jateknezet():
    # a beépített játék EGY rögzített állása, létszámtól függetlenül: ugyanez a `shot` a src/minigames/szem/view.ts-ben
    jatekkamera(0,3.6,0,16.2,8.5,7,20,fstop=.42,tavol=1.2)
    laborfeny(); area((0,20,46),(0,60,4),30,30000,'#fbfdff'); area((3,-10,14),(0,4,4),8,350,'#ffffff')
if __name__=='__main__':
    mod=sys.argv[1]; n=int(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2].isdigit() else 6
    if mod=='jatek':
        # jatek [glb|proba]: a cső gyűrűje és foglalata takarja a kibújó szemet
        mit=sys.argv[2] if len(sys.argv)>2 else 'mind'; k=dict(sut=('szemsor','uborka','uborka_hej','csap','buborek1','buborek2','lampa1','lampa2'),takaro=('gyuru','foglalat'))
        if mit!='glb': jelenet(6,False); jateknezet(); jatekba('szem',mit=('lap',),**k,**(dict(szeles=1000,spp=12) if mit=='proba' else {}))
        lib.Q[0]=.4; jelenet(6,False); jateknezet(); jatekba('szem',mit=('glb',),**k)
    elif mod=='resz':
        # python szem.py resz <játékosok> x0,y0,x1,y1 <szélesség>: kinagyított részlet próbához
        import fcntl; b=[float(v) for v in sys.argv[3].split(',')]; w=int(sys.argv[4]); jelenet(n); nezet(n); R=S.render; R.use_border=R.use_crop_to_border=True; R.border_min_x,R.border_min_y,R.border_max_x,R.border_max_y=b
        with open('/tmp/selejtes/labor/zar','w') as f: fcntl.flock(f,fcntl.LOCK_EX); render('/tmp/selejtes/labor/szem-resz.png',w,w*9//16,24,adaptive=.06)
    elif mod=='glb': lib.Q[0]=.4; jelenet(6,False); kiir('szem',('alany','kepi'))
    else: jelenet(n); nezet(n); kep('szem' if n==6 else f'szem-{n}',kesz=mod=='kesz')
