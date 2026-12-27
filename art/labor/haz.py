"""Dől a ház = asztali fénypult (átvilágító), a ház a lecsapódó maszkfedele. Helyszín: íróasztal.

A fénypult lapja az aréna (y = 0), a maszk a z = -4,4 vonalon lévő tengely körül csapódik rá. Ahová ablak esik, ott világít a lap.
Futtatás: .venv-blender/bin/python art/labor/haz.py [proba|kesz|glb|jatek]
"""
from lib import *; import lib
from props import *; from szoba import *; from szinek import *

# ---- a játék állandói (src/minigames/haz/state.ts)
HINGE,SZEL,FAL,TETO,VAST=4.4,17,7.3,8.8,.5
# (x, h): az ablak közepe, h a távolság a tengelytől. Minden ablak egyforma, egy alany fér bele. 4, 3, 2, majd 1 ablakos lapok.
AW,AT=2.6,2.5
HAZAK=[[(x,h,AW,AT) for x,h in lap] for lap in (
 ((-6.1,2.3),(-2.1,5.2),(2.1,2.2),(6.1,5.1)),((-6.1,3.7),(-2.1,2),(2.1,5.4),(6.1,3.7)),((-4.6,1.9),(-4.6,5.5),(4.6,1.9),(4.6,5.5)),
 ((-5.6,5.3),(.2,2.3),(5.8,4.8)),((-6.1,2.4),(-.4,5.4),(6,2.2)),((-4.2,2.2),(1.2,4.8),(6.1,3)),((-3.4,2.1),(0,5.4),(3.4,2.1)),
 ((-5.6,3.2),(4.2,5)),((-1.8,5.3),(5.8,2.4)),((-6.1,5.2),(1.8,2.2)),((-2.6,3.7),(2.6,3.7)),
 ((0,3.9),),((-4.6,4.6),),((3.6,2.4),),((-1.9,5.4),))]
ASZTAL=-1.75   # az íróasztal lapja
ALJ=.26        # a maszk alsó éle: alatta fut a tengely

# ---------------------------------------------------------------- segédidomok
def lemez(name,polys,thick,bev,m,seg=8,bres=3,**k):
    """Mint a `sil`, de a részletesség itt is követi a Q-t, és letörés nélkül is megy."""
    seg=q(seg,2); bres=q(bres,1)
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='2D'; cu.fill_mode='BOTH'; cu.extrude=thick/2-bev; cu.bevel_depth=bev; cu.bevel_resolution=bres; cu.offset=-bev
    for pts in polys:
        pp=fillet(pts,seg,closed=True); sp=cu.splines.new('POLY'); sp.points.add(len(pp)-1)
        for a,p in zip(sp.points,pp): a.co=(*p,0,1)
        sp.use_cyclic_u=True
    tmp=bpy.data.objects.new('tmp',cu); lib.S.collection.objects.link(tmp); dg=bpy.context.evaluated_depsgraph_get(); dg.update()
    me=bpy.data.meshes.new_from_object(tmp.evaluated_get(dg)); bpy.data.objects.remove(tmp); bpy.data.curves.remove(cu)
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4); bm.to_mesh(me); bm.free()
    finish(me,38); me.name=name
    return wn(add(name,me,m=m,**k))
def szegely(name,pts,sec,mats,blokk=None,closed=False,**k):
    """Profil végighúzva egy síkbeli vonalon. sec: (befelé, z) pontok zárt köre. Két anyagnál `blokk` hosszú mezők váltják egymást."""
    P2=[Vector(p[:2]) for p in pts]
    if closed: P2=P2+[P2[0]]
    s=[0]
    for a,b in zip(P2,P2[1:]): s.append(s[-1]+(b-a).length)
    L=s[-1]; nb=1
    if blokk:
        nb=max(3,int(round(L/blokk))); nb+= (nb%2==0) if not closed else (nb%2)
        for i in range(1,nb):
            t=L*i/nb; j=next(j for j in range(1,len(s)) if s[j]>=t)
            if min(s[j]-t,t-s[j-1])<1e-3: continue
            f=(t-s[j-1])/(s[j]-s[j-1]); P2.insert(j,P2[j-1].lerp(P2[j],f)); s.insert(j,t)
    n=len(P2); bm=bmesh.new(); R=[]; cnt=n-1 if closed else n
    for i in range(cnt):
        a=P2[i-1] if i else (P2[n-2] if closed else None); b=P2[i]; c=P2[i+1] if i<n-1 else None
        d=[]
        if a is not None: d.append((b-a).normalized())
        if c is not None: d.append((c-b).normalized())
        t=sum(d,Vector((0,0))).normalized(); nrm=Vector((-t.y,t.x)); w=1/max(.4,nrm.dot(Vector((-d[0].y,d[0].x))))
        R.append([bm.verts.new((b.x+nrm.x*u*w,b.y+nrm.y*u*w,z)) for u,z in sec])
    m=len(sec); fs=[]
    for i in range(cnt if closed else cnt-1):
        j=(i+1)%cnt; mid=(s[i]+s[i+1])/2; mi=int(mid/(L/nb))%2 if blokk else 0
        for e in range(m):
            f=(e+1)%m; fc=bm.faces.new((R[i][e],R[i][f],R[j][f],R[j][e])); fc.material_index=mi
    if not closed: bm.faces.new(R[0]); bm.faces.new(list(reversed(R[-1])))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); finish(me,42)
    o=wn(add(name,me,**k))
    for x in (mats if isinstance(mats,(list,tuple)) else [mats]): me.materials.append(x)
    return o
def prof(w,z0,z1,r=.1,seg=3):
    """lekerekített téglalap keresztmetszet a `szegely`-hez: befelé 0..w, z0..z1. A maszkon a +z előre, a néző felé mutat."""
    return fillet([(0,z0,r),(w,z0,r),(w,z1,r),(0,z1,r)],q(seg,1),closed=True)
def ablakpont(o,grow=0,r=.34):
    x,h,w,t=o; lo=max(ALJ+.02,h-t/2)-(grow if h-t/2>.3 else 0); hi=h+t/2+grow; a=x-w/2-grow; b=x+w/2+grow; r=r+grow
    return [(a,lo,r),(b,lo,r),(b,hi,r),(a,hi,r)]
def lapok(name,quads,m,y=0,nr=-1,**k):
    """Sík nyomat az xz síkban: (x0,z0,x1,z1) téglalapok, `nr` irányba nézve."""
    vs=[];fs=[]
    for x0,z0,x1,z1 in quads:
        b=len(vs); vs+=[(x0,y,z0),(x1,y,z0),(x1,y,z1),(x0,y,z1)]; fs.append((b,b+1,b+2,b+3) if nr<0 else (b+3,b+2,b+1,b))
    me=bpy.data.meshes.new(name); me.from_pydata(vs,[],fs); return add(name,me,m=m,**k)
def fekvolap(name,pts,z,m,**k):
    """Vízszintes, vékony sík idom."""
    bm=bmesh.new(); bm.faces.new([bm.verts.new((x,y,z)) for x,y in pts]); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    if bm.faces[:][0].normal.z<0: bmesh.ops.reverse_faces(bm,faces=bm.faces)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); return add(name,me,m=m,**k)

# ---------------------------------------------------------------- a maszkfedél (ez dől)
def tetoforma(v):
    """Három oromzat, hogy látszódjon: ez már a következő ház. Bal alul indul, jobb alul ér véget."""
    j={0:[(8.5,FAL,.55),(5.3,FAL,.45),(4.75,TETO,.55)],
       1:[(8.5,FAL,.55),(6.6,FAL,.5)]+[(15.3*math.sin(a),TETO-15.3+15.3*math.cos(a)) for a in [math.radians(22*i/8) for i in range(7,0,-1)]],
       2:[(8.5,6.95,.55),(2.7,TETO,.7)]}[v]
    return [(-SZEL/2,ALJ)]+[(-p[0],*p[1:]) for p in j]+([(0,TETO)] if v==1 else [])+list(reversed(j))+[(SZEL/2,ALJ)]
def oromperem(P,v):
    """Gumi élvédő tinta-fehér mezőkkel: ami ezen belül van, az üt."""
    pts=list(reversed(fillet(tetoforma(v),q(8,3)))); szegely('elvedo',pts,[(u-.03,z) for u,z in prof(.43,-VAST-.1,.05,.13)],[P['INK'],P['CER']],blokk=.86,rot=(90,0,0))
def maszk(P,i):
    """Egy ház lapja: kivágások világoskék tömítéssel, mindkét oldalán a fénypult centiméterhálójával."""
    vege=False; ab=[] if i is None else HAZAK[i]; test,kul=(P['B2'],P['B3']) if vege else (P['W'],P['B2']); tom=P['CER'] if vege else P['B2']; tomk=P['CER']; vonal=P['W'] if vege else P['B1']; vonalk=mat('vonalk','#b9e0f7',.5)
    kl=lemez('lap',[[(x,h,*(r or ())) for x,h,*r in tetoforma(0)]]+[ablakpont(o) for o in ab],VAST,0,test,rot=(90,0,0),loc=(0,VAST/2,0))
    kl=kl.data; kl.materials.append(kul)
    for f in kl.polygons: f.material_index=int(f.normal.z<-.7)   # kívül kék: lecsapva elválik a fehér pulttól
    for o in ab:
        t=szegely('tomites',fillet(ablakpont(o),q(8,2),closed=True),[(.03-u,z) for u,z in prof(.3,-VAST-.09,.04,.11)],[tom,tomk],closed=True,rot=(90,0,0))
        for f in t.data.polygons: f.material_index=int(f.center.z<-VAST+.02)
    # háló: a lapon mért magasság ugyanaz, mint a pulton a távolság
    qs=[]
    def szel(a,b,ki):
        out=[(a,b)]
        for u,v in ki: out=[t for x,y in out for t in ((x,min(y,u)),(max(x,v),y)) if t[1]-t[0]>.08]
        return out
    for n in range(1,8):
        ki=[(x-w/2-.27,x+w/2+.27) for x,h,w,t in ab if h-t/2-.27<n<h+t/2+.27]; qs+=[(a,n-.018,b,n+.018) for a,b in szel(-7.75,7.75,ki)]
    for n in range(-7,8):
        ki=[(h-t/2-.27,h+t/2+.27) for x,h,w,t in ab if x-w/2-.27<n<x+w/2+.27]; qs+=[(n-.018,a,n+.018,b) for a,b in szel(1,7,ki)]
    lapok('halo_be',qs,vonal,y=-.004); lapok('halo_ki',qs,vonalk,y=VAST+.004,nr=1)
def fedelkozos(P,felirat='KERÜLD A HÁZAT'):
    """Ami minden háznál ugyanaz: csuklópántok, fogantyú, vonalzó, feliratok."""
    for x in (-7.93,0,7.93):
        w=.92 if x==0 else .84
        with grp('pant',loc=(x,0,0)):
            lemez('kampo',[[(-.36,-.02,.12),(-.36,.3,.34),(-.3,.78,.12),(VAST+.12,.78,.12),(VAST+.12,.3,.2),(.36,-.02,.12)]],w,.05,P['W2'],rot=(90,0,90))
            for s in (-1,1): screw(.09,P['ST'],P['INK'],loc=(s*.26,-.31,.6),rot=(90,0,40*s))
            lathe('persely',[(.2,-w/2-.05),(.37,-w/2-.05,.05),(.37,w/2+.05,.05),(.2,w/2+.05)],P['B2'],n=48,rot=(0,90,0))
    # fogantyú a felső élen
    for s in (-1,1): lathe('fogantyutalp',[(0,TETO-.03),(.24,TETO-.03),(.24,TETO+.09,.05),(.13,TETO+.12),(0,TETO+.12)],P['ST'],n=32,loc=(s*1.7,VAST/2,0))
    tube('fogantyu',path3([(-1.7,VAST/2,TETO),(-1.7,VAST/2,TETO+.42),(1.7,VAST/2,TETO+.42),(1.7,VAST/2,TETO)],.26,6),.095,P['ST'],smooth=False)
    tube('fogantyumarkolat',[(-1.15,VAST/2,TETO+.42),(1.15,VAST/2,TETO+.42)],.135,P['B2'],smooth=False)
    F=mat('hazfelirat','#17323d',.32,coat=.3)
    text(felirat,.98,F,loc=(0,-.012,7.66),rot=(90,0,0),font='tabla',ex=.006,space=1.05)
    text('TÖRÉKENY',1.12,P['CER'],loc=(0,VAST+.012,7.72),rot=(-90,0,0),font='tabla',ex=.006,space=1.06)
    for s in (-1,1):
        x=s*8.0; lapok('vonalzo',[(x-(.1 if i%5==0 else .055),i*.2-.014,x+(.1 if i%5==0 else .055),i*.2+.014) for i in range(5,35)],P['B3'],y=-.006)

# ---------------------------------------------------------------- a fénypult
def fenypult(P):
    B=9.55; y0,y1=-4.72,6.35; d=y1-y0; cy=(y0+y1)/2; H=ASZTAL
    opal=mat('opal','#e6f4fb',.35,coat=.3,emit=.22)
    with grp('fenypult'):
        for x in (-8.3,8.3):
            for y in (y0+1.2,y1-1.2): lathe('lab',[(0,H),(.75,H,.08),(.62,H+.32),(0,H+.32)],P['RUB'],loc=(x,y,0))
        stack('talp',rr(2*B-.5,d-.5,1.25,q(12,4)),[(.12,H+.25),(0,H+.32,.06),(0,H+.75)],P['B2'],loc=(0,cy,0))
        stack('haz',rr(2*B,d,1.45,q(14,4)),[(.3,H+.55),(.02,H+.6,.06),(0,H+.75),(0,H+1.0),(.06,H+1.03),(.06,H+1.1),(0,H+1.13),(0,-.03,.42),(1.2,-.03)],P['W'],loc=(0,cy,0))
        # világító lap: kerete, opálüvege, hálója
        px,far0,far1=8.05,.55,7.02; py0,py1=HINGE-far1,HINGE-far0; pc=(py0+py1)/2; pd=py1-py0
        stack('lapkeret',rr(2*px+.36,pd+.36,.5,q(8,3)),[(0,-.1),(0,.0,.03),(.14,.0)],P['B2'],loc=(0,pc,0)); stack('opallap',rr(2*px,pd,.34,q(8,3)),[(0,-.05),(0,.004,.01),(.02,.004)],opal,loc=(0,pc,0))
        hv=mat('halovonal','#a9d5ee',.6); it=[]
        for n in range(1,8): it.append((0,HINGE-n,.006,2*px-.3,.036,.004))
        for n in range(-7,8): it.append((n,pc,.006,.036,pd-.2,.004))
        boxes('halo',it,hv)
        # vonalzó a két sínen: ugyanaz a beosztás, mint a maszkon
        for s in (-1,1):
            x=s*8.62; boxes('beosztas',[(x-s*(.0 if i%5 else -.05),HINGE-i*.2,-.026,.22 if i%5 else .36,.034,.008) for i in range(5,35)],P['B3'])
            for n in range(1,7): text(str(n),.36,P['B3'],loc=(s*9.06,HINGE-n,-.026),font='tabla',ex=.004)
        # tengely vájata, tengely, két bak
        boxes('vajat',[(0,HINGE,-.024,17.7,.86,.02)],P['ST2']); tube('tengely',[(-8.95,HINGE,0),(8.95,HINGE,0)],.17,P['ST'],smooth=False)
        for s in (-1,1):
            with grp('bak',loc=(s*8.98,HINGE,0),rot=(0,0,0 if s<0 else 180)):
                lemez('baktest',[[(-1.0,-.1),(-.78,.62,.5),(-.36,.86,.4),(.36,.86,.4),(.78,.62,.5),(1.0,-.1)]],.62,.09,P['W'],rot=(90,0,90))
                lathe('csapagy',[(0,.28),(.52,.28),(.52,.42,.05),(.34,.47,.04),(0,.47)],P['ST'],n=48,rot=(0,-90,0),loc=(0,0,.22)); lathe('csapagykozep',[(0,.46),(.2,.46),(.18,.55,.05),(0,.56)],P['INK'],n=32,rot=(0,-90,0),loc=(0,0,.22))
        for x in (-8.3,8.3): lathe('utkozo',[(0,-.05),(.2,-.05),(.18,.02,.03),(0,.02)],P['RUB'],n=32,loc=(x,HINGE-7.66,0))
        # hátsó ház: kapcsoló, szellőző, felirat. Állva a maszk eltakarja, lecsapva ez néz szembe.
        with grp('hatsohaz',loc=(0,5.62,-.05)):
            stack('doboz',rr(15.6,1.15,.42,q(8,3)),[(0,0),(0,1.12,.26),(.5,1.12)],P['W']); boxes('racs',[(-6.6+i*.3,.0,1.09,.12,.62,.06) for i in range(12)]+[(3.3+i*.3,.0,1.09,.12,.62,.06) for i in range(12)],P['RUB'],bev=.02)
            text('SK-17',.72,P['B3'],loc=(-1.75,-.59,.54),rot=(90,0,0),font='tabla',ex=.006); text('FÉNYPULT',.72,P['INK'],loc=(.95,-.59,.54),rot=(90,0,0),font='tabla',ex=.006)
        # kezelők az első sarkokban, ahol a fedél már nem ér le
        with grp('kezelo',loc=(7.15,-4.02,-.03)):
            stack('kijkeret',rr(2.7,.86,.24,q(8,3)),[(0,-.02),(0,.05,.03),(.06,.05)],P['B1']); stack('kij',rr(2.44,.62,.15,q(6,2)),[(0,.02),(0,.075,.02),(.02,.075)],P['LCD'])
            text('FÉNY',.34,P['GLOW'],loc=(-.62,-.01,.082),font='tabla',ex=.003); boxes('szint',[(.12+i*.16,-.12+(.05+.032*i)/1,.082,.09,.14+.064*i,.006) for i in range(6)],P['GLOW'])
        with grp('kapcsolok',loc=(-7.15,-4.02,-.03)):
            for i in range(3): stack('billentyu',rr(.62,.5,.14,q(6,2)),[(0,-.02),(0,.1,.05),(.06,.1)],P['B2'] if i==0 else P['W'],loc=(-.85+i*.78,0,0)); cyl('led',.055,.03,P['GLOW'] if i<2 else P['RUB'],b=.01,n=16,loc=(-.85+i*.78,.38,-.005))
            boxes('jel',[(-.85,0,.1,.06,.24,.01)],P['INK'])
        for x in (-9.02,9.02):
            for y in (-3.05,5.55): screw(.17,P['ST'],P['INK'],loc=(x,y,-.03),rot=(0,0,x*13+y*7))
def arnyek(P):
    """Az egész lap elsötétül, csak ott világít, ahová ablak érkezik. A játékban az átlátszósága változik."""
    m=mat('arnyek','#2f7fb8',.45,alpha=.8); pc=HINGE-(.55+7.02)/2; fekvolap('arnyeklap',[(x,y+pc) for x,y in rr(16.06,6.43,.32,q(8,3))(0)],.011,m)
# ---------------------------------------------------------------- az íróasztal tárgyai
def iratrendezo(P,cim,w=3.2,h=11.5,d=9.0,szin='B2',lapos=False,**k):
    """Álló iratrendező, a gerince a néző felé (-y). Az origó a gerinc alja középen."""
    with grp('iratrendezo',**k):
        c=P[szin]; t=.2
        lemez('boritas',[[(-w/2,0,.5),(w/2,0,.5),(w/2,d,.04),(w/2-t,d,.04),(w/2-t,t,.34),(-w/2+t,t,.34),(-w/2+t,d,.04),(-w/2,d,.04)]],h,.045,c,loc=(0,0,h/2))
        boxes('papir',[(0,d/2+.1,h/2,w-2*t-.24,d-.9,h-.7)],mat('papir','#fbfdfe',.75),bev=.05); boxes('papirreteg',[(-w/2+t+.28+i*(w-2*t-.56)/8,d/2+.09,h/2,.025,d-.88,h-.68) for i in range(9)],P['B1'])
        # sínek, gerinccímke, húzókarika
        boxes('elvedo',[(s*(w/2-.0),d/2+.1,.09,.07,d-.5,.2) for s in (-1,1)],P['ST'],bev=.02)
        with grp('gerinc',loc=(0,0,0),rot=(90,0,0)):
            lathe('karika',[(.36,-.02),(.62,-.02),(.62,.05,.05),(.4,.09,.05),(.36,-.02)],P['ST'],n=48,loc=(0,2.2,0)); lathe('karikalyuk',[(0,.012),(.42,.012)],P['INK'],n=40,loc=(0,2.2,0))
            H=h-4.6; stack('cimke',rr(w*.72,H,.16,q(6,2)),[(0,-.03),(0,.035,.015),(.02,.035)],P['CER'],loc=(0,3.6+H/2,0)); stack('cimkesav',rr(w*.72,.5,.14,q(6,2)),[(0,.03),(0,.041)],P['B3'] if szin!='B3' else P['B1'],loc=(0,3.6+H-.27,0))
            text(cim,min(1.05,H*.9/max(4,len(cim))*1.95),P['INK'],loc=(0,3.6+(H-.5)/2,.045),rot=(0,0,90),font='tabla',ex=.004)
def irattalca(P,cimek=('BE','KI','SELEJT'),w=9,d=11.5,**k):
    """Egymásra rakható irattálcák, az elejükön papírfülek."""
    pap=mat('papir','#fbfdfe',.75); rnd=random.Random(8)
    with grp('irattalca',**k):
        for n,c in enumerate(cimek):
            with grp('talca',loc=(0,0,n*2.25)):
                U=[(-w/2,d,.5),(-w/2,0,.9),(-w/2+2.6,0,.5),(-w/2+3.1,.8,.4),(w/2-3.1,.8,.4),(w/2-2.6,0,.5),(w/2,0,.9),(w/2,d,.5)]
                lemez('fenek',[U],.16,.05,P['W'] if n%2 else P['B1'],loc=(0,0,.12)); 
                szegely('fal',fillet(U,q(8,3)),prof(.16,.12,1.15,.06),P['W'] if n%2 else P['B1'])
                for s in (-1,1):
                    for y in (1.4,d-1.0): cyl('oszlop',.13,2.25,P['ST'],loc=(s*(w/2-.12),y,.1),n=24)
                for i in range((3,5,7)[n%3]): slab('papir',w-1.0,d-1.0,.05,.08,.01,pap,loc=(rnd.uniform(-.12,.12),d/2+rnd.uniform(-.35,.2),.22+i*.065),rot=(0,0,rnd.uniform(-1.6,1.6)))
                with grp('ful',loc=(-w/2+1.35,-.02,.66),rot=(90,0,0)): stack('fulkartya',rr(1.9 if len(c)<4 else 2.3,.72,.14,q(6,2)),[(0,-.04),(0,.05,.03),(.03,.05)],P['CER'],loc=(.2 if len(c)>3 else 0,0,0)); text(c,.46,P['INK'],loc=(.2 if len(c)>3 else 0,-.01,.055),font='tabla',ex=.004)
def lampa(P,**k):
    """Rugós asztali lámpa. Az origó a talp közepe, +x felé hajol."""
    with grp('lampa',**k):
        lathe('talp',[(0,0),(2.1,0,.1),(2.1,.3,.12),(1.9,.42,.1),(.6,.62,.2),(.45,1.1,.1),(0,1.1)],P['W'],n=96); lathe('talpcsik',[(2.09,.12),(2.13,.12,.02),(2.13,.24,.02),(2.09,.24)],P['B2'],n=96)
        cyl('kapcs',.3,.16,P['B2'],loc=(0,-1.35,.42),b=.05,n=32)
        A=Vector((0,0,1.5)); B=Vector((-2.4,0,7.4)); C=Vector((1.35,0,10.6))
        def kar(p,r,name):
            u=(r-p); L=u.length; ang=math.degrees(math.atan2(u.x,u.z))
            with grp(name,loc=tuple(p),rot=(0,ang,0)):
                for s in (-1,1): tube('rud',[(0,s*.3,0),(0,s*.3,L)],.1,P['W'],smooth=False)
                n=26; tube('rugo',[(.02+.15*math.cos(TAU*i/6),.15*math.sin(TAU*i/6),L*.14+L*.42*i/(n*6)) for i in range(n*6+1)],.03,P['ST'],smooth=False,bres=2); tube('rugoszar',[(.02,0,L*.05),(.02,0,L*.14)],.04,P['ST'],smooth=False); tube('rugoszar',[(.02,0,L*.56),(.02,0,L*.94)],.04,P['ST'],smooth=False)
        kar(A,B,'also'); kar(B,C,'felso')
        for p in (A,B,C):
            lathe('csuklo',[(0,-.48),(.42,-.48,.06),(.42,.48,.06),(0,.48)],P['B2'],n=48,rot=(90,0,0),loc=tuple(p)); lathe('csuklocsavar',[(0,.47),(.2,.47),(.18,.58,.05),(0,.6)],P['ST'],n=32,rot=(90,0,0),loc=tuple(p))
        with grp('bura',loc=tuple(C+Vector((.25,0,-.3))),rot=(18,-38,0)):
            lathe('kulso',[(.45,.75),(.62,.7,.08),(.7,-.15,.3),(1.95,-2.0,.35),(2.0,-2.55,.05),(1.92,-2.55,.03),(1.86,-2.05,.3),(.62,-.25,.3),(0,-.2)],P['B2'],n=96); lathe('buragomb',[(0,1.05),(.3,1.0,.08),(.46,.72,.05),(0,.7)],P['W'],n=48)
            lathe('burabelso',[(1.9,-2.5),(1.83,-2.05,.3),(.6,-.3,.3),(0,-.25)],P['CER'],n=96)
            with mozgo('korte',loc=(0,0,-1.35)): ball('korte_gomb',.78,P['LAMP'])   # külön, hogy pislákolhasson
            for i in range(5): boxes('szellozo',[(.68*math.cos(t),.68*math.sin(t),.3,.1,.07,.42,math.degrees(t)) for t in [TAU*(i+j/2)/5 for j in range(2)]],P['INK'],bev=.02)
def bogre(P,felirat='A HÓNAP SELEJTJE',**k):
    with grp('bogre',**k):
        lathe('alatet',[(0,0),(2.2,0,.05),(2.2,.14,.05),(0,.14)],P['B2'],n=72)
        lathe('test',[(0,.14),(1.6,.14,.2),(1.75,.4,.2),(1.75,4.3,.08),(1.6,4.3,.08),(1.58,.6,.3),(0,.5)],P['CER'],n=96); lathe('kave',[(0,3.55),(1.6,3.55)],mat('kave','#33261f',.12,coat=.6),n=72)
        lathe('csik',[(1.75,3.75),(1.765,3.75),(1.765,3.95),(1.75,3.95)],P['B3'],n=96)
        tube('ful',path3([(1.68,0,3.5),(2.95,0,3.5),(2.95,0,1.15),(1.62,0,1.15)],.8,8),.2,P['CER'],smooth=False)
        a_,b_=felirat.rsplit(' ',1)
        for sor,z,sz in ((a_,2.75,.68),(b_,1.95,.78)):
            m=len(sor); w=sz*.5/1.77
            for i,c in enumerate(sor): 
                a=(i-(m-1)/2)*w; text(c,sz,P['B3'],loc=(1.765*math.sin(a),-1.765*math.cos(a),z),rot=(90,0,math.degrees(a)),font='tabla',ex=.008)
def tolltarto(P,**k):
    """Főzőpohár mint tolltartó."""
    with grp('tolltarto',**k):
        fozopohar(P,1.7,4.4,.02,rod=False)
        for i,(x,y,tx,ty,L) in enumerate(((-.7,.2,6,-9,5.6),(.5,.6,-9,8,5.0),(.1,-.6,8,3,6.2))): ceruza(P,L=L,loc=(x*1.3,y*1.3,6.8+L*.2),rot=(tx+180,ty,30*i),scale=.9) if False else None
        for x,y,rx,ry,L,c in ((-.75,.3,-5,-11,6.4,'B3'),(.65,.5,-8,10,5.6,'W'),(.1,-.7,7,3,7.1,'B2')):
            with grp('ceruza',loc=(x,y,.3),rot=(rx,ry,17)):
                o=stack('test',lambda ins: [((.3-ins)*math.cos(TAU*i/6),(.3-ins)*math.sin(TAU*i/6)) for i in range(6)],[(0,0),(0,L)],P[c]); lathe('fa',[(0,L),(.285,L),(.1,L+.78),(0,L+.78)],mat('fa','#f1dfc2',.6),n=32); lathe('hegy',[(0,L+.76),(.1,L+.76),(.02,L+1.02,.02),(0,L+1.03)],P['INK'],n=24)
        with grp('szike',loc=(.3,.7,.3),rot=(-14,-2,30)): boxes('nyel',[(0,0,3.0,.34,.1,6.0)],P['ST'],bev=.04); lemez('penge',[[(-.17,0),(.17,0),(.17,.9),(-.17,1.7)]],.04,.01,P['ST2'],rot=(90,0,0),loc=(0,0,6.0))
def belyegzo(P,**k):
    """SELEJT pecsét a párnájával."""
    with grp('belyegzo',**k):
        slab('parna',3.6,2.6,.5,.3,.1,P['W']); slab('parnabetet',3.1,2.1,.1,.2,.04,mat('pecset','#3f93cf',.6),loc=(0,0,.46))
        with grp('pecset',loc=(3.9,-.2,0),rot=(0,0,-14)):
            slab('gumi',2.7,1.2,.2,.1,.03,P['B3']); slab('talp',2.9,1.4,.5,.2,.1,P['W'],loc=(0,0,.2)); lathe('nyel',[(0,.68),(.42,.68),(.3,1.25,.4),(.36,2.0,.4),(.72,2.7,.6),(.3,3.35,.4),(0,3.38)],P['B2'],n=56)
def tuzogep(P,**k):
    with grp('tuzogep',**k):
        lemez('talp',[[(-3.1,0,.1),(3.0,0,.1),(3.0,.3,.15),(-2.5,.42,.15),(-3.1,.42,.1)]],1.15,.06,P['ST'],rot=(90,0,0)); boxes('talpgumi',[(0,0,.02,5.6,1.05,.06)],P['RUB'])
        with grp('kar',loc=(2.7,0,.55),rot=(0,7,0)):
            lemez('sin',[[(-5.7,.1,.05),(.1,.1,.05),(.1,.42,.05),(-5.7,.42,.05)]],.9,.04,P['ST'],rot=(90,0,0)); lemez('fedel',[[(-5.9,.42,.12),(.5,.42,.3),(.5,1.25,.5),(-1.2,1.55,1.2),(-5.4,1.1,.4),(-5.9,.8,.2)]],1.2,.2,P['B2'],rot=(90,0,0)); lathe('csap',[(0,-.66),(.22,-.66,.04),(.22,.66,.04),(0,.66)],P['ST'],rot=(90,0,0),loc=(-.1,0,.75),n=32)
def galacsin(P,r=1.1,seed=1,**k):
    """Összegyűrt papír."""
    bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=3 if Q[0]>=1 else 2,radius=r); rnd=random.Random(seed); pl=[(Vector((rnd.gauss(0,1),rnd.gauss(0,1),rnd.gauss(0,1))).normalized(),rnd.uniform(.72,.98)) for _ in range(34)]
    for v in bm.verts:
        d=v.co.normalized(); v.co=d*r*min([1.02]+[c/max(.05,n.dot(d)) for n,c in pl if n.dot(d)>.05])*(1+.05*math.sin(d.x*17+seed)*math.sin(d.y*19)*math.sin(d.z*15))
    me=bpy.data.meshes.new('galacsin'); bm.to_mesh(me); bm.free(); return add('galacsin',me,m=mat('papir','#fbfdfe',.75),**k)
def cetli(P,sorok,w=2.6,m=None,ex=0,**k):
    """Öntapadó cetli, a teteje ragad, az alja felpöndörödik. Az xy síkban, +z felé néz."""
    m=m or szin('vanilia',.8,0)
    with grp('cetli',**k):
        N=10; vs=[];fs=[]
        for i in range(N+1):
            v=1-i/N; z=.02+.34*(i/N)**3
            vs+=[(-w/2,w*(v-.5),z),(w/2,w*(v-.5),z)]
            if i<N: b=2*i; fs.append((b,b+2,b+3,b+1))
        me=bpy.data.meshes.new('cetli'); me.from_pydata(vs,[],fs); [setattr(p,'use_smooth',True) for p in me.polygons]; o=add('cetlilap',me,m=m); sd=o.modifiers.new('s','SOLIDIFY'); sd.thickness=.03
        for i,s in enumerate(sorok):
            u=.24+.3*i; text(s,w*(.25 if len(s)<7 else .2),P['INK'],loc=(0,w*(.5-u),.02+.34*u**3+.035),rot=(-math.degrees(math.atan(1.02*u*u/w)),0,2),font='tabla',ex=.002)
def naptar(P,**k):
    """Lapozós asztali naptár: péntek 13."""
    pap=mat('papir','#fbfdfe',.75)
    with grp('naptar',**k):
        lemez('allvany',[[(-1.7,0,.1),(1.7,0,.1),(.18,3.9,.15),(-.18,3.9,.15)],[(-1.2,.3,.1),(1.2,.3,.1),(.0,3.3,.1)]],4.9,.05,P['B2'],rot=(90,0,90))
        a=math.degrees(math.atan2(1.52,3.9))
        with grp('lap',loc=(0,-1.72,0),rot=(90-a,0,0)):
            slab('papir',4.5,3.7,.09,.12,.03,pap,loc=(0,2.05,.03)); slab('fejlec',4.5,.95,.02,.1,.005,P['B3'],loc=(0,3.42,.12)); text('PÉNTEK',.72,P['CER'],loc=(0,3.4,.145),font='tabla',ex=.003,space=1.1); text('13',2.5,P['INK'],loc=(0,1.6,.125),font='tabla',ex=.004)
            for i in range(9): torus('gyuru',.2,.035,P['ST'],loc=(-1.9+i*.475,3.95,-.05),rot=(0,90,0),n=20)
def kepkeret(P,**k):
    """A hónap selejtje: a díjazott a fotózás előtt megszökött."""
    with grp('kepkeret',**k):
        with grp('d',rot=(76,0,0)):
            szegely('keret',fillet([(-2.1,0,.25),(2.1,0,.25),(2.1,5.2,.25),(-2.1,5.2,.25)],q(8,2),closed=True),prof(.42,0,.36,.1),P['W'],closed=True); boxes('hatlap',[(0,2.6,.08,3.9,5.0,.1)],P['CER'])
            boxes('kephatter',[(0,3.05,.14,2.9,3.1,.02)],P['B1']); lapok('x',[(0,0,.001,.001)],P['B1'])
            with grp('vonal',loc=(0,1.5,.16)): boxes('mero',[(0,.35+i*.42,0,2.9,.03,.008) for i in range(7)],P['B2'])
            text('?',2.3,P['B3'],loc=(0,3.0,.17),font='tabla',ex=.004); text('A HÓNAP SELEJTJE',.4,P['INK'],loc=(0,.95,.14),font='tabla',ex=.004)
        lemez('tamasz',[[(-.4,0,.1),(.4,0,.1),(.25,3.6,.1),(-.25,3.6,.1)]],.1,.03,P['ST2'],rot=(112,0,0),loc=(0,2.6,0))
def kavefolt(P,r=2.2,**k): 
    m=mat('kavefolt','#c9b7a4',.6,alpha=.5)
    lathe('kavefolt',[(r-.13,.004),(r-.1,.008),(r+.06,.008),(r+.09,.004)],m,n=96,**k)
def radir(P,**k):
    with grp('radir',**k): slab('radirtest',2.4,1.1,.7,.16,.12,P['W2']); stack('radirtok',rr(1.5,1.16,.14),[(0,.02),(0,.74)],P['B2'],loc=(.42,0,-.01)); text('HIBA',.5,P['CER'],loc=(.42,0,.735),font='tabla',ex=.003)

def konnektor(P,**k):
    with grp('konnektor',**k):
        stack('lap',rr(2.0,2.0,.35,q(8,3)),[(0,0),(0,.16,.08),(.08,.16)],P['CER'],rot=(90,0,0)); lathe('aljzat',[(.62,-.16),(.74,-.16,.03),(.74,-.22,.04),(.62,-.22,.03)],P['B1'],n=48,rot=(-90,0,0),loc=(0,-.0,0)) if False else None
        with grp('dugo',loc=(0,-.16,0),rot=(90,0,0)): lathe('dugotest',[(0,0),(.6,0,.08),(.55,.5,.12),(.3,.95,.12),(.2,1.25,.05),(0,1.25)],P['W'],n=40)
def iroasztal(P):
    """A helyszín: íróasztal a labor sarkában. Elöl jegyzetek, középen a fénypult, hátul a papírmunka."""
    import hatter as H
    Qs=palyaszin(); z=ASZTAL
    with grp('szoba',loc=(0,0,z)):
        # asztallap, írómappa, fal
        lapm=mat('asztallap','#f8ebd8',.38,coat=.25); slab('asztallap',160,48,.9,.6,.25,lapm,loc=(0,2.0,-.9))
        with grp('mappa',loc=(0,-.9,0),rot=(0,0,-1.0)):
            slab('irom',23.4,16.4,.1,.6,.04,mat('mappa','#c6e3d0',.7))
            for a,b in ((-1,-1),(1,-1),(1,1),(-1,1)): lemez('mappasarok',[[(0,0),(2.4,0),(0,2.4)]],.14,.03,P['W'],loc=(a*11.75,b*8.25,.1),rot=(0,0,{(-1,-1):0,(1,-1):90,(1,1):180,(-1,1):270}[(a,b)]))
        FY=17.6
        boxes('fal',[(0,FY+.3,14,170,.6,30)],mat('irodafal','#e3eef3',.7)); slab('falszegely',170,.5,1.5,.1,.1,P['W'],loc=(0,FY-.2,0))
        # iratrendezők sora a falnál: az utolsó már dől, mint a ház
        y=10.2; x=-10.1
        PI=valt(P,ME='menta',VA='vanilia',KO='korall',LE='levendula')
        for cim,sz,w,dy in (('SELEJT A-K','ME',3.2,0),('SELEJT L-ZS','ME',3.2,.25),('HIBÁK','W',2.7,-.1),('NAGY HIBÁK','VA',3.5,.35),('ELVESZETT LÁBAK','B2',3.0,0),('VÉLETLENEK','KO',2.9,.2)):
            iratrendezo(PI,cim,w=w,szin=sz,h=9.0,d=6.9,loc=(x+w/2,y+dy,0)); x+=w+.06
        iratrendezo(PI,'BOCSÁNATKÉRÉS',w=3.1,szin='LE',h=9.0,d=6.9,loc=(x+1.55+2.27,y+.1,.0),rot=(0,-14,0))
        cetli(P,('LÁSD:','TÜKÖR'),w=1.9,loc=(.55,y+.25,2.1),rot=(90,0,-5))
        # bal oldal: irattálca, lámpa, tűzőgép, jegyzőkönyv
        irattalca(valt(P,B1='barack1'),loc=(-14.75,10.2,0),rot=(0,0,5),scale=.84)
        lampa(valt(P,B2='menta2'),loc=(-13.9,5.6,0),rot=(0,0,-20),scale=.9)
        with grp('jegyzokonyv',loc=(-12.95,-2.9,.0),rot=(0,0,9),scale=.52): jegyzet(valt(P,B2='levendula'))
        tuzogep(valt(P,B2='korall'),loc=(-12.0,2.6,0),rot=(0,0,24),scale=.72)
        # jobb oldal: bögre, naptár, tolltartó, telefon, pecsét
        with mozgo('goz',loc=(11.9,-.5,3.55)):
            gm=mat('goz','#ffffff',.9,sss=.3,emit=.25)
            for x_,z_,r_ in ((0,.0,.3),(.24,.3,.4),(-.1,.52,.36),(.22,.86,.46),(.6,.98,.34),(.4,1.34,.36),(.72,1.56,.24),(.86,1.86,.14)): ball('g',r_,gm,seg=28,loc=(x_,0,z_))
        bogre(valt(P,B2='vanilia'),loc=(11.9,-.5,0),rot=(0,0,-20),scale=.82); naptar(valt(P,B3='korall2',B2='korall'),loc=(12.9,7.6,0),rot=(0,0,-13),scale=.95); tolltarto(valt(P,B3='vanilia2',B2='korall'),loc=(16.0,4.0,0),rot=(0,0,10),scale=.8)
        H.telefon(valt(P,B2='menta'),loc=(16.3,12.6,0),rot=(0,0,-16),scale=.8)
        belyegzo(valt(P,B2='fa2'),loc=(11.5,-4.6,.0),rot=(0,0,-14),scale=.68); cetli(P,('EBÉD:','NEM TE'),w=2.1,loc=(15.0,-2.2,.04),rot=(0,0,-14))
        # elszórva
        ceruza(valt(P,B3='vanilia2'),L=8,loc=(-8.6,-6.4,.42),rot=(0,90,6),scale=.76); radir(valt(P,B2='korall'),loc=(.9,-6.2,.12),rot=(0,0,-14),scale=.6)
        gemkapocs(P,loc=(5.6,-6.1,.17),rot=(0,0,65),scale=.72); gemkapocs(P,P['B3'],loc=(7.6,-6.4,.17),rot=(0,0,20),scale=.72)
        galacsin(P,1.1,3,loc=(-10.9,7.4,.9)); galacsin(P,.8,8,loc=(-16.4,2.4,.64)); kavefolt(P,1.45,loc=(14.9,.9,.02))
        # a fénypult zsinórja a falig
        tube('kabel',[(6.5,6.2,.75),(6.9,7.3,.45),(8.6,8.6,.18),(10.9,8.9,.17),(12.0,10.6,.17),(11.5,14.2,.17),(11.35,16.3,.6),(11.3,16.6,2.4)],.16,P['RUB']); konnektor(P,loc=(11.3,FY,2.6))

# ---------------------------------------------------------------- összeállítás
def jatek(P,haz=0,szog=0,minden=False,arny=True):
    """haz: melyik lap (None: zárt ablakok). A fénylő foltokat a játék rajzolja (view.ts), mert a gazdájuk színét veszik fel."""
    fenypult(P)
    if arny: arnyek(P)   # csak a bemutatóképen, a játékban a view.ts sötétít
    with mozgo('fedel',loc=(0,HINGE,0),rot=(szog,0,0)):
        fedelkozos(P); oromperem(P,0)
        for i in [None,*range(len(HAZAK))]:
            if minden or i==haz:
                with mozgo('haz_ures' if i is None else f'haz_{i:02d}'): maszk(P,i)
def lampafeny():
    area((-11.4,5.2,4.6),(-4,-1,0),1.4,300,'#fff3dc',spread=120)
def epit(haz=0,szog=0,minden=False,arny=True):
    S=reset(); lib.S=S; import hatter; P=hatter.hpal(); jatek(P,haz,szog,minden,arny); iroasztal(P); return P
def kamera(fstop=None): return jatekkamera(0,4.0,.55,18.5,13.9,33,22,fstop=fstop,tavol=1.3,fordul=32)
def jelenet(mit='fo'):
    """fo: a kész kép pillanata (dől), all: leereszkedett, lent: lecsapott, vege: az utolsó ház."""
    hz,szog={'fo':(3,33),'all':(None,0),'lent':(3,90),'vege':(12,60)}[mit]; epit(hz,szog,arny=0<szog<90)
    def a(i,akcio,f,x,h,rz=0,**k): character(i,akcio,f,(x,HINGE-h,k.pop('y',0)),rotz=rz,**k)
    if mit in ('fo','all'):
        a(0,'Win',.45,-5.55,5.35,-6); a(1,'Run',.3,-2.6,4.3,-62); a(2,'Idle',.3,.2,2.25,4)
        a(4,'Win',.7,6.15,4.35,-8); a(5,'Dash',.4,3.9,4.75,72); a(3,'Run',.55,1.5,5.85,52)
    elif mit=='lent':
        a(0,'Win',.45,-5.55,5.35,-6); a(2,'Idle',.3,.2,2.25,4); a(4,'Win',.7,5.9,4.6,-8)
    kamera(.16); laborfeny(); lampafeny()

if __name__=='__main__':
    mit=sys.argv[1] if len(sys.argv)>1 else 'proba'
    if mit=='glb': lib.Q[0]=.4; epit(minden=True); kiir('haz')
    elif mit=='jatek':
        # jatek [lap|glb|mind] [szélesség] [spp]
        mi=sys.argv[2] if len(sys.argv)>2 else 'mind'; k=dict(sut=('korte','goz','telefon','kagylo'))
        if len(sys.argv)>4: k.update(szeles=int(sys.argv[3]),spp=int(sys.argv[4]))
        if mi!='glb': epit(None,arny=False); kamera(); laborfeny(); lampafeny(); jatekba('haz',mit=('lap',),**k)
        if mi!='lap': lib.Q[0]=.4; epit(minden=True,arny=False); kamera(); laborfeny(); jatekba('haz',mit=('glb',),**k)
    else: jelenet(); kep('haz',kesz=mit=='kesz')
