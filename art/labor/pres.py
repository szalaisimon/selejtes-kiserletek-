"""Prés = mikroszkóp az ablak melletti munkaasztalon. A tárgylemezen állnak, a széles objektív lecsap rájuk, a tárgyasztal elülső kék sávja a biztos hely.

Futtatás a projekt gyökeréből: .venv-blender/bin/python art/labor/pres.py [proba|kesz|glb] [magasság] [játékosszám] | jatek [proba|glb]
Mozgó részek (a játék koordinátáival):
  presfej         y = state.height, a talp alja az origója; az egész mikroszkópfej a sínen jár
  elesseg_b/_j    x körül forog, ahogy a fej ereszkedik (kb. 1 fordulat / 5 egység)
  tukor_feny      a tárgylemez alatti fény, erősödhet a veszéllyel
  felho_1, felho_2, zsinor_b/_j, szemvirag, csepp, buborek_1..3   a háttér apró mozgásai
"""
from lib import *; import lib; from props import *; from szoba import *
import hatter as H; from szinek import *
W,D=18.4,5.0          # a préslap mérete a view.ts-ből
TOP,LOWEST,SAFE=7.2,3.3,5.2
ASZTAL=-6.6           # a labor asztalának magassága, a tárgyasztal teteje a 0
CLR=['#e5231f','#1f62e8','#f0b41c','#1fae4b','#8a35e0','#f0701c']

# ------------------------------------------------------------------ idomok
def par(w,d,n):
    """Egyenletesen osztott pontok egy stadion alakú körvonalon: (egyenes?, hol)"""
    a,r=(w-d)/2,d/2; L=4*a+TAU*r; out=[]
    for i in range(n):
        s=(i+.5)*L/n
        if s<a: out.append(('e',s/a)); continue
        s-=a
        if s<math.pi*r: out.append(('j',s/r)); continue
        s-=math.pi*r
        if s<2*a: out.append(('h',1-s/a)); continue
        s-=2*a
        if s<math.pi*r: out.append(('b',s/r)); continue
        out.append(('e',(s-math.pi*r)/a-1))
    return out
def gyuru(p,w,d,z):
    a,r=(w-d)/2,d/2; out=[]
    for k,t in p:
        if k=='e': out.append((t*a,-r,z))
        elif k=='h': out.append((t*a,r,z))
        elif k=='j': out.append((a+r*math.sin(t),-r*math.cos(t),z))
        else: out.append((-a-r*math.sin(t),r*math.cos(t),z))
    return out
def gomboly(sec,seg=6):
    """(w,d,z[,r]) metszetek lekerekített átmenettel"""
    out=[]
    for i,s in enumerate(sec):
        b=Vector(s[:3]); r=s[3] if len(s)>3 else 0
        if r<=0 or i in (0,len(sec)-1): out.append(tuple(b)); continue
        u=Vector(sec[i-1][:3])-b; v=Vector(sec[i+1][:3])-b; du=min(r,u.length*.49); dv=min(r,v.length*.49); p0=b+u.normalized()*du; p1=b+v.normalized()*dv; k=q(seg,3)
        out+=[tuple(p0*(1-t)**2+b*2*t*(1-t)+p1*t*t) for t in [j/k for j in range(k+1)]]
    return out
def ovalis(name,sec,m,n=160,seg=6,savok=0,ang=38,**k):
    """Stadion metszetű test. `savok`: ennyi tinta-fehér csík a z0-z1 közötti oldalán (savok,z0,z1)."""
    n=savok[0]*(4 if Q[0]>=1 else 2) if savok else q(n,48)
    p=par(W,D,n); rings=[gyuru(p,*s) for s in gomboly(sec,seg)]
    o=loft(name,rings,m,ang=ang,**k)
    if savok:
        L=[tuple(v) for v in gyuru(p,W,D,0)]; me=o.data; me.materials.append(lib.MATS['tinta']); g=n//savok[0]
        kulcs=[math.atan2(y*3,x) for x,y,_ in L]
        for f in me.polygons:
            c=f.center
            if savok[1]<c.z<savok[2] and abs(f.normal.z)<.3:
                j=min(range(n),key=lambda i:(((L[i][0]+L[(i+1)%n][0])/2-c.x)**2+((L[i][1]+L[(i+1)%n][1])/2-c.y)**2)); f.material_index=(j//g)%2
    return o
def savkeret(P,w0,d0,w1,d1,z,db,h=.015):
    """Tinta-fehér csíkos keret a padlón."""
    n=db*(6 if Q[0]>=1 else 3); p=par(w1,d1,n); a=gyuru(p,w0,d0,z); b=gyuru(p,w1,d1,z); g=n//db
    for nev,m,s in (('kf',P['CER'],0),('kt',P['INK'],1)):
        vs=[];fs=[]
        for i in range(n):
            if (i//g)%2!=s: continue
            j=(i+1)%n; k=len(vs); vs+=[a[i],a[j],b[j],b[i]]; fs.append((k,k+3,k+2,k+1))
        me=bpy.data.meshes.new(nev); me.from_pydata(vs,[],fs); add(nev,me,m=m)

# ------------------------------------------------------------------ a mikroszkóp
def targyasztal(P):
    y0,y1=-7.15,4.1; d=y1-y0; c=(y0+y1)/2
    stack('lap',rr(24.6,d,1.7,14),[(.3,-.98),(.12,-.92,.05),(.12,-.72,.04),(.0,-.68,.05),(0,0,.14),(.5,0)],P['W'],loc=(0,c,0))
    stack('lapcsik',rr(24.52,d-.08,1.66,14),[(0,-.91),(0,-.73)],P['B2'],loc=(0,c,0))
    # biztos sáv: matt, világoskék betét, mm-skálával a peremén
    stack('biztos',rr(22.4,3.1,.62,10),[(.0,-.02),(0,.012),(.02,.016)],mat('biztossav','#a3d5f2',.5,coat=.15),loc=(0,-SAFE+.02,0))
    ov=[(x,y) for x,y in rr(22.0,2.72,.46,10)(0)]; tube('biztoskeret',[(x,y-SAFE+.02,.016) for x,y in ov],.03,P['CER'],cyclic=True,smooth=False,bres=2)
    z=.006
    boxes('mm',[(-10.6+i*.2,-6.98+(.17 if i%10==0 else .12 if i%5==0 else .07),z,.028,.34 if i%10==0 else .24 if i%5==0 else .14,.012) for i in range(107)],P['B3'])
    for x in (-11.5,11.5): screw(.2,P['ST'],P['INK'],loc=(x,-6.35,0),rot=(0,0,x*9)); screw(.2,P['ST'],P['INK'],loc=(x,3.3,0),rot=(0,0,x*5))
    # a veszélyes terület: alulról világító ablak, éppen akkora, mint a présfej talpa
    feny=mat('alafeny','#dff5ff',.35,emit=.95,coat=.3)
    savkeret(P,W-.02,D-.02,W+.66,D+.66,.088,44)
    with mozgo('tukor_feny',loc=(0,0,.02)):
        p=par(W,D,q(160,60)); me=bpy.data.meshes.new('ablak'); me.from_pydata(gyuru(p,W,D,0),[],[tuple(range(len(p)))]); add('ablak',me,m=feny)
    # tárgylemez a tetején
    slab('targylemez',23.0,6.0,.05,.18,.02,P['G2'],loc=(0,0,.03)); slab('matt',1.55,5.96,.055,.16,.02,P['W2'],loc=(-10.7,0,.03)); text('13/B',.95,P['INK'],loc=(-10.7,0,.09),rot=(0,0,90),font='tabla',ex=.004)
    for s in (-1,1):
        with grp('leszorito',loc=(s*10.9,3.0,0)):
            lathe('talp',[(0,0),(.62,0,.05),(.62,.14,.06),(.3,.2,.05),(.3,.62,.04),(0,.62)],P['ST'],n=40); stack('fej',knurl(.44,16,.05),[(.05,.62),(0,.66,.03),(0,1.0,.06),(.08,1.06)],P['B2'],ang=50)
            sil('rugo',[([(-.24,.3,.2),(.24,.3,.2),(.17,-2.6,.16),(-.17,-2.6,.16)],False)],.09,.03,P['ST'],loc=(0,0,.42),rot=(7,0,-s*24))
def allvany(P):
    """Talp, megvilágító, kar, fogasléc, élességállító gombok, szemlencsék."""
    # talp az asztalon
    with grp('talp',loc=(0,0,ASZTAL)):
        for x in (-6.4,6.4):
            for y in (-5.6,8.2): lathe('lab',[(0,0),(.95,0,.1),(.8,.45),(0,.45)],P['RUB'],loc=(x,y,0),n=48)
        slab('also',15.6,17.0,.5,3.2,.16,P['B2'],loc=(0,1.3,.35)); stack('felso',rr(16.2,17.6,3.5,16),[(.25,.8),(0,.88,.08),(0,2.2,.6),(.9,2.2)],P['W'],loc=(0,1.3,0))
        lathe('lampahaz',[(0,2.2),(2.7,2.2),(2.7,2.6,.1),(2.3,2.7,.06),(2.3,3.4,.15),(1.9,3.5,.05),(0,3.35)],P['W']); ticks('lamparecez',2.28,2.38,3.05,56,.1,P['B2'],h=.4); lathe('lencse',[(0,3.8),(1.0,3.7),(1.85,3.42)],P['LAMP'])
    lathe('kondenzor',[(0,-2.6),(1.5,-2.6),(2.1,-2.1,.1),(2.1,-1.0,.05),(0,-1.0)],P['ST']); lathe('kondgyuru',[(2.12,-1.9),(2.25,-1.9,.05),(2.25,-1.5,.05),(2.12,-1.5)],P['B2'])
    # kar
    a=4.9
    kar=[(4.55,ASZTAL+1.6),(4.55,16.4,1.4),(7.4,16.4,2.6),(8.8,12.5,6),(9.0,4,6),(8.7,ASZTAL+1.6)]
    sil('kar',[(kar,False)],a,.55,P['W'],rot=(90,0,90))
    bel=[(5.6,-2.6,.6),(5.6,15.3,1.0),(7.0,15.3,1.8),(7.8,12,5),(8.0,4,5),(7.7,-2.6,.6)]
    sil('karbetet',[(bel,False)],a+.12,.05,P['B1'],rot=(90,0,90)); tube('fogantyu',path3([(-1.5,6.2,16.2),(-1.5,6.2,17.8),(1.5,6.2,17.8),(1.5,6.2,16.2)],.7,8),.28,P['ST'],smooth=False)
    boxes('konzol',[(0,4.6,-1.6,4.2,1.6,1.4)],P['W2'],bev=.2)
    # sín, fogasléc, magasságskála a kar homlokán
    boxes('sin',[(0,4.45,7.7,2.3,.36,15.6)],P['ST'],bev=.06); boxes('sinhorony',[(s*.78,4.26,7.7,.16,.06,15.4) for s in (-1,1)],P['ST2'])
    boxes('fogaslec',[(0,4.24,.35+i*.3,.92,.16,.15) for i in range(50)],P['ST2'],bev=.03)
    for i in range(0,31):
        z=i*.25
        if z>7.3: break
        nagy=i%4==0; boxes('osz',[(s*(1.36+(.23 if nagy else .14)),4.53,z,.46 if nagy else .28,.03,.055 if nagy else .035) for s in (-1,1)],P['INK'] if z<LOWEST else P['B3'])
        if nagy and i:
            for s in (-1,1): text(str(i//4),.5,P['INK'] if z<LOWEST else P['B3'],loc=(s*2.02,4.52,z),rot=(90,0,0),font='tabla',ex=.004)
    # élességállító
    for nev,s in (('elesseg_b',-1),('elesseg_j',1)):
        with mozgo(nev,loc=(s*2.45,6.7,2.1)):
            with grp('fekvo',rot=(0,90*s,0)):
                lathe('tarcsa',[(0,-.05),(2.0,-.05),(2.0,.2,.07),(0,.2)],P['ST2'],n=80); knob(P,1.62,1.25,teeth=30,mark=False,loc=(0,0,.2))
                knob(P,.92,1.05,teeth=18,m=P['B2'],cap=P['W'],mark=False,loc=(0,0,1.5)); boxes('jel',[(0,1.1,1.5,.16,.62,.06)],P['INK'],bev=.02)
def presfej(P,h):
    """A teljes mikroszkópfej egy darabban mozog a sínen: széles talp, revolver a pihenő objektívekkel, törzs, két szemlencse."""
    with mozgo('presfej',loc=(0,0,h)):
        ovalis('talp',[(16.9,3.5,.02),(18.0,4.6,.02,.1),(W,D,.22,.12),(W,D,1.02,.12),(18.0,4.6,1.2,.08),(15.4,3.6,1.2)],P['CER'],savok=(44,.25,1.0))
        ovalis('lencse',[(16.4,3.0,-.01),(16.9,3.5,.02)],P['B3'])
        ovalis('kekgyuru',[(16.9,4.0,1.18),(16.95,4.06,1.2,.03),(16.95,4.06,1.38,.05),(16.4,3.6,1.4)],P['B2'])
        ovalis('acelres',[(15.6,3.5,1.38),(15.6,3.5,1.54)],P['ST'])
        # a talp nyaka: a széles ovális simán keskenyedik a kerek revolverig
        ovalis('nyak',[(15.0,3.6,1.5),(15.5,4.1,1.52,.05),(15.5,4.1,1.66,.35),(9.0,4.05,1.98,2.2),(4.5,4.0,2.5,.6),(4.4,4.0,2.86,.12),(4.0,3.6,2.9)],P['W'],seg=12)
        for x in (-8.15,8.15): knob(P,.46,.5,teeth=14,mark=False,loc=(x,0,1.2))
        # revolver
        lathe('gyuru',[(0,2.86),(2.16,2.86),(2.16,3.06,.05),(0,3.06)],P['ST'],n=80)
        lathe('revolver',[(0,3.04),(2.3,3.06,.1),(2.85,3.45,.2),(2.85,4.1,.12),(2.5,4.3,.1),(0,4.3)],P['W'],n=96); lathe('recez0',[(2.86,3.6),(2.94,3.6,.04),(2.94,3.96,.04),(2.86,3.96)],P['B2'],n=96); ticks('recez',2.9,3.0,3.78,72,.07,P['B3'],h=.3)
        for s in (-1,1): objective(P,2.7,.62,[(-.8,'B2' if s<0 else 'B3')],loc=(s*2.5,-.1,3.66),rot=(5,-s*80,0))
        # törzs a névtáblával
        ovalis('torzsgyuru',[(5.6,3.6,4.28),(5.6,3.6,4.44)],P['ST'])
        ovalis('torzs',[(8.0,3.6,4.42),(9.0,4.5,4.44,.1),(9.6,5.0,4.9,.5),(9.6,5.0,5.95,.55),(8.4,3.9,6.5,.45),(6.4,2.4,6.55)],P['W'],seg=10)
        ovalis('torzscsik',[(9.62,5.02,5.74),(9.68,5.08,5.75,.01),(9.68,5.08,5.91,.01),(9.6,5.0,5.92)],P['B2'])
        text('SELEJT',1.12,P['INK'],loc=(-.5,-2.52,5.26),rot=(90,0,0),font='tabla',ex=.02,space=1.06); text('40x',.5,P['B3'],loc=(2.1,-2.505,5.1),rot=(90,0,0),font='tabla',ex=.008)
        for s in (-1,1):
            with grp('oldalgomb',loc=(s*4.72,0,5.3),rot=(0,s*90,0)): lathe('tarcsa',[(0,-.1),(1.1,-.1),(1.1,.12,.05),(0,.12)],P['ST2'],n=64); knob(P,.86,.62,teeth=20,m=P['B2'],cap=P['W'],mark=False,loc=(0,0,.1))
        # kétszemes tubus a néző felé döntve
        ovalis('hid',[(5.6,2.6,6.45),(5.8,2.8,6.5,.05),(5.6,2.6,6.85,.25),(4.2,1.4,6.95)],P['W'],loc=(0,.2,0))
        for s in (-1,1):
            with grp('okular',loc=(s*1.42,.5,6.25),rot=(48,s*4,0),scale=1.08):
                lathe('cso',[(0,0),(.82,0),(.82,.95,.05),(.72,1.0,.04),(.72,1.75,.05),(.86,1.8,.05),(.86,2.1,.05),(0,2.1)],P['W'],n=72); lathe('csogyuru',[(.83,.5),(.87,.5,.02),(.87,.72,.02),(.83,.72)],P['B2'],n=72)
                stack('dioptria',knurl(.9,28,.05,n=168),[(.05,1.98),(0,2.02,.03),(0,2.36,.03),(.05,2.4)],P['ST'],ang=50)
                lathe('gumi',[(.7,2.38),(.98,2.38,.05),(1.16,3.0,.12),(1.02,3.06,.05),(.86,2.9,.05),(.8,2.66),(0,2.66)],P['B2'],n=80); lathe('lencse',[(0,2.84),(.5,2.8),(.8,2.68)],P['LCD'],n=56); ball('csillam',.09,P['LAMP'],seg=14,loc=(.3,.34,2.8))
        # szán a sínen
        slab('szan',4.4,2.4,4.4,.7,.2,P['W'],loc=(0,3.0,3.4)); slab('szancsik',4.46,2.46,.22,.73,.05,P['B2'],loc=(0,3.0,3.9))

# ------------------------------------------------------------------ a hely: munkaasztal az ablak mellett
def laposka(m,ms,P,s=1,**k):
    """Kilapított selejt: fehérre száradt folt, két döglött szemmel."""
    with grp('laposka',scale=s,**k):
        pts=[(0,1.25),(.32,.98),(.62,1.15),(.72,.8),(.55,.5),(.95,.42),(1.35,.62),(1.42,.32),(.95,.05),(.62,-.05),(.6,-.42),(.95,-.95),(.72,-1.2),(.38,-.95),(0,-.72),(-.38,-.98),(-.75,-1.2),(-.95,-.9),(-.58,-.4),(-.62,0),(-1.0,.12),(-1.4,.45),(-1.25,.72),(-.9,.45),(-.55,.52),(-.7,.85),(-.5,1.12),(-.28,.95)]
        sil('folt',[(pts,True)],.08,.03,m,res=6)
        for x,r,y in ((-.24,.2,.5),(.22,.27,.54)):
            lathe('szem',[(0,.1),(r*.8,.09,.02),(r,.04),(r,0)],P['EYE'],loc=(x,y,.03),n=28)
            boxes('x',[(x,y,.14,r*1.1,.05,.02,45),(x,y,.14,r*1.1,.05,.02,-45)],P['INK'])
        boxes('szaj',[(0,.08,.05,.5,.05,.03)],P['INK'])
def preparatumok(P,**k):
    """Állvány a korábbi körök tárgylemezeivel."""
    foltok=[szin('korall',.5,0),szin('menta',.5,0),szin('levendula',.5,0),szin('vanilia',.5,0)]
    with grp('preparatumok',**k):
        slab('talp',11.4,3.6,.9,.6,.18,P['W']); stack('csik',rr(11.45,3.65,.62),[(0,.3),(0,.52)],P['B2'])
        for i,(l,d) in enumerate((('1/A',-3),('4/C',2),('7/B',-2))):
            with grp('lemez',loc=(-3.6+i*3.6,.3-.1*(i%2),.75),rot=(80,0,d*.35)):
                slab('uveg',2.9,8.4,.16,.12,.04,P['G2'],loc=(0,4.2,0)); slab('cimke',2.86,1.7,.19,.12,.04,P['CER'],loc=(0,7.5,0)); text(l,.95,P['INK'],loc=(0,7.52,.2),font='tabla',ex=.005)
                laposka(foltok[i],None,P,s=1.0,loc=(0,3.9,.16),rot=(0,0,d*5))
def szemvirag(P,**k):
    """Cserepes szemvirág a párkányon."""
    zold=mat('level','#a3cfa4',.5); zold2=mat('level2','#c8e4c4',.5)
    with grp('cserep',**k):
        lathe('cserep',[(0,0),(1.5,0,.1),(1.95,2.6,.05),(2.15,2.65,.06),(2.15,3.3,.12),(1.9,3.32,.05),(1.85,2.95),(0,2.95)],szin('barack'),n=80); lathe('csik',[(1.68,1.0),(1.72,1.0),(1.82,1.6),(1.78,1.6)],P['W'],n=80); lathe('fold',[(0,3.05),(1.86,3.0)],P['RUB'],n=48)
        with mozgo('szemvirag',loc=(0,0,3.0)):
            tube('szar',[(0,0,0),(-.3,0,1.1),(.1,-.1,2.1),(.35,-.3,2.9)],.19,zold,radii=[1.3,1,.9,.85])
            for i,(z,a,l) in enumerate(((.35,195,2.3),(.5,-15,2.4),(1.0,100,1.6),(1.2,235,1.5))):
                sil('level',[([(0,0),(l*.35,.42),(l*.75,.36),(l,0),(l*.75,-.36),(l*.35,-.42)],True)],.12,.05,zold if i%2 else zold2,res=6,loc=(0,0,z),rot=(0,-24,a))
            for i in range(10):
                a=TAU*i/10; lathe('szirom',[(0,0),(.36,.35,.2),(.42,.9,.25),(0,1.35)],P['CER'] if i%2 else szin('vanilia'),n=20,loc=(.45+.78*math.cos(a),-.5,3.6+.78*math.sin(a)),rot=(0,90-math.degrees(a),0),scale=(1,.35,1))
            eyeball(P,1.0,look=(.5,-1,-.35),loc=(.45,-.8,3.6))
def bogre(P,sorok,ful=0,**k):
    with grp('bogre',**k):
        lathe('test',[(0,0),(1.6,0,.15),(1.75,.3,.2),(1.75,3.7,.06),(1.6,3.72,.06),(1.58,.5,.3),(0,.35)],P['W'],n=96); lathe('csik',[(1.75,3.1),(1.77,3.1),(1.77,3.35),(1.75,3.35)],P['B2'],n=96); lathe('le',[(0,3.0),(1.6,3.0)],P['INK'],n=48)
        with grp('ful',rot=(0,0,ful)): tube('ful',path3([(1.7,0,3.0),(2.9,0,3.0),(2.9,0,1.0),(1.7,0,1.0)],.9,8),.2,P['W'],smooth=False)
        for i,t in enumerate(sorok): H.ivszoveg(t,.86,P['INK'],1.75,2.2-i*.92,off=.02)
def ablakfal(P,Q_):
    """Csempefal, rajta széles ablak: ég, felhők, redőny, párkány."""
    Y=26; x0,x1=-21.0,5.0; z0,z1=6.0,24
    s=4.6; g=.14; rnd=random.Random(3); it=[]
    for i in range(-8,17):
        for j in range(5):
            x=i*s; z=j*s+s/2-.2
            l,rr_,a,f=x-s/2,x+s/2,z-s/2,z+s/2; X0,X1,Z0=x0-.5,x1+.5,z0-.5
            if rr_<=X0 or l>=X1 or f<=Z0: it.append((x,Y,z,s-g,.5,s-g)); continue
            # az ablaknál méretre vágott csempék
            if l<X0-.4: it.append(((l+X0)/2,Y,z,X0-l-g,.5,s-g))
            if rr_>X1+.4: it.append(((rr_+X1)/2,Y,z,rr_-X1-g,.5,s-g))
            if a<Z0-.4: b0,b1=max(l,X0),min(rr_,X1); it.append(((b0+b1)/2,Y,(a+Z0)/2,b1-b0-g,.5,Z0-a-g))
    boxes('csempek',it,Q_['FAL'],bev=.12); A,B_=x0-.3,x1+.3; boxes('fuga',[((-40+A)/2,Y+.3,12,A+40,.4,30),((76+B_)/2,Y+.3,12,76-B_,.4,30),((A+B_)/2,Y+.3,(z0-3.3)/2,B_-A,.4,z0+2.7)],Q_['FUGA'])
    eg=mat('eg_pres','#74c0f0',.9,emit=.62); eg2=mat('eg2_pres','#9fd4f5',.9,emit=.8); fel=mat('felho','#ffffff',.9,emit=.7); haz=mat('tavolhaz','#a9d3ea',.9,emit=.6); haz2=mat('tavolablak','#e6f4fb',.9,emit=.6)
    cx=(x0+x1)/2; w=x1-x0
    boxes('eg',[(cx,Y+9,20,60,.1,40)],eg); boxes('eg2',[(cx,Y+8.8,2,60,.1,14)],eg2)
    # a szomszéd épület: ott is laborban ülnek
    boxes('hazak',[(-23.5,Y+7,1.6,8,1,11),(-12.6,Y+7.6,-.6,7,1,10),(-1.5,Y+7,1.4,9,1,12)],haz)
    boxes('hazablak',[(-26.4+i*1.9,Y+6.45,6.3-j*2.0,1.0,.1,1.1) for i in range(4) for j in range(3)]+[(-4.6+i*1.7,Y+6.45,6.7-j*2.0,.95,.1,1.1) for i in range(4) for j in range(3)],haz2)
    boxes('kemeny',[(-14.0,Y+7.6,5.4,.9,.9,3)],haz)
    for nev,x,z,r in (('felho_1',-20.5,14.6,1.5),('felho_2',-9.6,12.0,1.1)):
        with mozgo(nev,loc=(x,Y+6,z),scale=r):
            for a,b,c in ((0,0,1.0),(1.25,-.12,.78),(-1.25,-.15,.72),(.55,.62,.72),(-.6,.45,.6),(2.1,-.3,.45),(-2.0,-.32,.42)): ball('f',c,fel,seg=28,loc=(a,0,b),scale=(1,.4,1))
    t=.9
    for a in ((cx,Y,z0,w+t,1.4,t),(x0,Y,(z0+z1)/2,t-.03,1.36,z1-z0),(x1,Y,(z0+z1)/2,t-.03,1.36,z1-z0),(cx,Y,(z0+z1)/2,.6,1.1,z1-z0),(cx,Y,z0+7.9,w,.8,.36),(x0+w/4,Y,(z0+z1)/2,.36,.8,z1-z0),(x1-w/4,Y,(z0+z1)/2,.36,.8,z1-z0)): boxes('keret',[a],P['W'],bev=.15)
    slab('parkany',w+3.0,4.4,.6,.35,.2,P['W'],loc=(cx,Y-1.9,z0-.75))
    for nev,s in (('zsinor_b',-1),('zsinor_j',1)):
        X=cx+s*w/4; ww=w/2-.9; rb=(15.2 if s<0 else 13.4)
        boxes('redony',[(X,Y-.75,rb+i*.62,ww,.7,.07) for i in range(18)],P['W2'],bev=.02); slab('redonyalj',ww,.6,.4,.14,.07,P['W'],loc=(X,Y-.75,rb-.55))
        with mozgo(nev,loc=(X+ww*.42,Y-1.3,rb+5)):
            tube('zsinor',[(0,0,0),(0,0,-9.2)],.05,P['B2'],smooth=False); lathe('gomb',[(0,-.4),(.26,-.35,.1),(.17,.25,.06),(0,.3)],P['W'],loc=(0,0,-9.4),n=24)
    # kilincs
    with grp('kilincs',loc=(cx,Y-.7,z0+4.4)): slab('lap',.5,1.6,.12,.2,.04,P['ST'],rot=(90,0,0)); tube('kar',path3([(0,0,.2),(0,-.55,.2),(1.5,-.6,.1)],.3),.14,P['ST'],smooth=False)
def honapselejtje(P,**k):
    """Bekeretezett dicsőségfal: a hónap selejtje."""
    with grp('keret',**k):
        with grp('allo',rot=(90,0,0)):
            stack('keret',rr(6.6,8.6,.4),[(0,0),(0,.4,.1),(.35,.45,.08),(.5,.25)],P['W']); stack('lap',rr(5.6,7.6,.1),[(0,.1),(0,.27)],P['CER'])
            text('A HÓNAP',.78,P['INK'],loc=(0,3.0,.28),font='tabla',ex=.004); text('SELEJTJE',.98,P['B3'],loc=(0,2.05,.28),font='tabla',ex=.004)
            stack('kep',rr(4.4,3.9,.2),[(0,.26),(0,.29)],szin('vanilia'),loc=(0,-.55,0)); laposka(szin('korall',.5,0),None,P,s=1.25,loc=(0,-.6,.3)); text('(LAPOS LETT)',.46,P['INK'],loc=(0,-3.1,.28),font='tabla',ex=.004)
def buretta(P,**k):
    """Bürettaállvány: lassan csöpög egy pohárba."""
    with grp('buretta',**k):
        slab('talp',5.2,3.6,.5,.5,.15,P['W']); tube('rud',[(-1.7,.6,.4),(-1.7,.6,17)],.18,P['ST'],smooth=False)
        for z in (9.0,13.4): boxes('fogo',[(-.85,.6,z,1.9,.35,.35)],P['ST2'],bev=.08); cyl('szorito',.42,.7,P['B2'],loc=(-1.7,.95,z-.35),n=32,b=.06); lathe('gyuru',[(.5,z-.22),(.72,z-.22,.05),(.72,z+.22,.05),(.5,z+.22)],P['B2'],n=40,loc=(.2,.6,0))
        with grp('cso',loc=(.2,.6,0)):
            lathe('fal',[(.12,6.2),(.14,7.0),(.46,7.6,.2),(.46,16.4)],P['G'],n=48); lathe('le',[(0,7.7),(.36,7.8),(.36,12.4),(0,12.4)],P['LQ'],n=40); boxes('osz',[(0,-.47,8.6+i*.35,.5 if i%5==0 else .28,.02,.05) for i in range(21)],P['INK'])
            cyl('csap',.2,1.6,P['ST'],loc=(-.8,0,7.05),rot=(0,90,0),n=24); boxes('csapkar',[(.95,0,7.05,.16,.2,1.0)],P['B2'],bev=.05)
        with mozgo('csepp',loc=(.2,.6,5.7)): lathe('csepp',[(0,-.24),(.17,-.16,.1),(.2,0,.1),(.05,.3,.1),(0,.36)],P['LQ'],n=24)
        fozopohar(P,1.6,3.4,.55,rod=False,loc=(.2,.6,.5))
        for i,(x,z,r) in enumerate(((-.5,1.2,.16),(.3,1.6,.12),(.8,1.0,.14))):
            with mozgo(f'buborek_{i+1}',loc=(.2+x,.1,.5+z)): ball('b',r,P['W2'],seg=16)
def hely(P):
    Q_=palyaszin(); falszin(Q_,'barack','barack1')
    with grp('hely',loc=(0,0,ASZTAL)):
        stack('pultlap',rr(170,46,1.2),[(.3,-1.6),(0,-1.5,.2),(0,0,.45),(.6,0)],Q_['PAD'],loc=(0,3.2,0)); slab('hatperem',170,1.0,1.1,.2,.2,P['W'],loc=(0,25.2,0))
        ablakfal(P,Q_); alatet(P,0,1,38,30)
        # jobb oldali fal: a hónap selejtje, falióra
        honapselejtje(P,loc=(11.9,25.7,12.7),rot=(0,2,0),scale=.86); H.falora(P,loc=(18.6,25.7,13.7),scale=.6)
        # párkány
        szemvirag(P,loc=(-17.6,23.6,5.85),scale=1.08); eyeball(P,.95,look=(.7,-1,.3),loc=(-9.7,23.5,5.85+2.16+.98))
        for i in range(3): petri(valt(P,B='korall',L='levendula'),1.7,content=(None,'B','L')[i],loc=(-9.8+.12*i,23.5,5.85+i*.72))
        # hátsó sor az asztalon
        with grp('ks',loc=(-19.4,17.4,0),rot=(0,0,12),scale=1.3): 
            with szinben(LQ='le_barack',LQ2='le_levendula'): kemcsotarto(P,n=5,levels=(.6,.85,.35,.7,.45))
        buretta(P,loc=(-10.6,18.6,0),scale=.96)
        spricni(valt(P,B2='menta2'),loc=(8.6,20.6,0),rot=(0,0,10),scale=1.2)
        preparatumok(P,loc=(14.6,15.5,.0),rot=(0,0,-6),scale=.97)
        # középső sor, a tárgyasztal két oldalán
        with grp('doboz',loc=(-16.3,9.4,0),rot=(0,0,9)):
            slab('doboz',5.6,4.6,2.7,.25,.1,szin('zsalya')); slab('dobozfedel',5.8,4.8,.9,.3,.1,P['W'],loc=(0,0,2.3)); text('50 DB TÁRGYLEMEZ',.45,P['INK'],loc=(0,-2.42,2.75),rot=(90,0,0),font='tabla',ex=.004)
            bogre(P,('NEM','KÁVÉ'),ful=118,loc=(.35,-.1,3.2),rot=(0,0,9),scale=1.18)
        # elöl, a kép két szélén
        fozopohar(valt(P,LQ2='le_barack'),1.9,5.4,.5,lq='LQ2',loc=(15.4,1.0,0))

# ------------------------------------------------------------------ játék közbeni pillanat
def figurak(h,n=6):
    sor=lambda i:(i-(n-1)/2)*2.75
    #        ki  hol  mozdulat  fázis  z     y    elfordulás
    allas=[(0,'kint','Win',.45),(1,'alatt','Hit',.3),(2,'ugrik','Jump',.7),(3,'alatt','Hit',.55),(4,'kint','Win',.2),(5,'alatt','Idle',.4)]
    k=(TOP-h)/(TOP-LOWEST)*.16
    for i,hol,ac,f in allas[:n]:
        x=sor(i); m=mat(f'alany_korong{i}',CLR[i],.5); r=lathe('alany_korong',[(0,.0),(1.02,.0),(1.02,.03,.01),(0,.03)],m,loc=(x,-SAFE,.012),n=56)
        if hol=='kint': character(i,ac,f,(x,-SAFE,.04),rotz=-x*1.2)
        elif hol=='ugrik': character(i,ac,f,(x,-2.7,1.25),rotz=4,tilt=(8,4))
        else: character(i,ac,f,(x,0,.08),rotz=x*2,scale=(1+k*.5,1+k*.5,1-k),tilt=(0,(-1)**i*3))
def feny():
    laborfeny(); area((15,6,16),(13,26,7),9,1500,'#fff8f3',spread=110)   # a barackszínű fal ne legyen árnyékban barna
    area((-9,24,16),(1,-2,0),12,2600,'#fff3df',sy=8); area((14,-4,3),(4,14,-1),8,500,'#dff2ff')

def konnyit():
    """A GLB-hez: kevesebb pont a recéken és a lekerekítéseken. Csak ebben a futásban, a közös fájlok érintése nélkül."""
    k0,s0=lib.knurl,lib.stack
    kn=lambda R,teeth,depth,n=None,p=1:k0(R,teeth,depth,teeth*4,p)
    st=lambda name,outline,prof,m,seg=5,**k:s0(name,outline,prof,m,seg=min(seg,3),**k)
    for g in (lib.__dict__,sys.modules['props'].__dict__,sys.modules['szoba'].__dict__,H.__dict__,globals()): g['knurl']=kn; g['stack']=st
def epit(h=3.45):
    S=reset(); lib.S=S; P=H.hpal()
    targyasztal(P); allvany(P); presfej(P,h); hely(P)
    return P
def nezet(fstop=.4): jatekkamera(0,5.0,2,20.3,11.2,17,22,fstop=fstop,tavol=1.45,fordul=-20)   # a view.ts `shot` számai, 6 főre
def jelenet(h=3.45,n=6): epit(h); figurak(h,n); feny(); nezet()
if __name__=='__main__':
    mod=sys.argv[1] if len(sys.argv)>1 else 'proba'; h=float(sys.argv[2]) if len(sys.argv)>2 and mod!='jatek' else 3.45; n=int(sys.argv[3]) if len(sys.argv)>3 else 6
    if mod=='jatek':
        k=dict(sut=('tukor_feny','felho_1','felho_2','zsinor_b','zsinor_j','szemvirag','csepp','buborek_1','buborek_2','buborek_3','falora','kismutato','nagymutato','masodperc')); m=sys.argv[2] if len(sys.argv)>2 else 'mind'
        r=dict(szeles=1000,spp=12) if m=='proba' else {}
        if m!='glb': epit(TOP); feny(); nezet(); jatekba('pres',mit=('lap',),**k,**r)
        lib.Q[0]=.5; konnyit(); epit(0); feny(); nezet(); jatekba('pres',mit=('glb',),**k)
    elif mod=='glb': lib.Q[0]=.5; konnyit(); epit(TOP); kiir('pres')
    else: jelenet(h,n); kep('pres',kesz=mod=='kesz')
