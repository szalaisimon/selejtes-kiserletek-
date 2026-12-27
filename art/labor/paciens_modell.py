"""A Páciens kész modellje: négyzethálós újrahálózás, UV, PBR-térképek sütése, csontváz, LOD-ok, export.
Lépések (mindegyik elmenti a munkafájlt): .venv-blender/bin/python art/labor/paciens_modell.py halo|sut|csont|export|ellenor
Előtte: PACIENS_PYLIB=<mappa> .venv-blender/bin/python art/labor/paciens_test.py .15   (a távolságmezőből kész nagy felbontású test)
Mérték: a formák egysége 3 cm; a kész modell méterben van, kb. 2,5 m magas, az origója a test közepe alatt, az asztal lapján."""
import sys,os,math,random,time; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import bpy,bmesh,numpy as np
from mathutils import Vector,Matrix
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree
import paciens_test as fr
KI=os.path.join(fr.ITT,'ki','paciens'); os.makedirs(KI,exist_ok=True); MUNKA=os.path.join(KI,'_munka.blend'); FINOM=float(os.environ.get('PACIENS_FINOM','.15')); TEX=int(os.environ.get('PACIENS_TEX','4096')); M_=.03
hc=lambda h:tuple(fr.hc(h))
def betolt(): bpy.ops.wm.open_mainfile(filepath=MUNKA)
def ment(): bpy.ops.wm.save_as_mainfile(filepath=MUNKA,compress=True)
def egyedul(o):
    bpy.ops.object.select_all(action='DESELECT'); o.hide_set(False); o.select_set(True); bpy.context.view_layer.objects.active=o
def ujobj(nev,Vv,Ff,szin=None,E=None,Mt=None,tartomany='POINT'):
    me=bpy.data.meshes.new(nev); me.from_pydata([tuple(map(float,v)) for v in Vv],[],[tuple(map(int,f)) for f in Ff]); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); o=bpy.data.objects.new(nev,me); bpy.context.scene.collection.objects.link(o)
    if szin is not None:
        n=len(me.vertices) if tartomany=='POINT' else len(me.loops)
        for a,v in (('szin',szin),('orm',np.stack([np.ones(n),np.broadcast_to(E,n),np.broadcast_to(0 if Mt is None else Mt,n)],1))): t=me.color_attributes.new(a,'FLOAT_COLOR',tartomany); t.data.foreach_set('color',np.c_[np.broadcast_to(v,(n,3)),np.ones(n)].astype(np.float32).ravel())
    return o
# ---------------------------------------------------------------- 1. nagy és kis felbontású háló
def quadri(o,db,v):
    # a voxeles újrahálózás biztosan zárt, egyirányba néző felületet ad: a QuadriFlow csak ilyenen fut le
    egyedul(o); m=o.modifiers.new('v','REMESH'); m.mode='VOXEL'; m.voxel_size=v; bpy.ops.object.modifier_apply(modifier='v'); d=o.modifiers.new('d','SMOOTH'); d.iterations=2; d.factor=.4; bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.object.quadriflow_remesh(mode='FACES',target_faces=db,use_mesh_symmetry=False,use_preserve_sharp=False,seed=1)
def ravet(o,cel,oszt):
    if not oszt: w=o.modifiers.new('w','SHRINKWRAP'); w.target=cel; egyedul(o); bpy.ops.object.modifier_apply(modifier='w'); return
    m=o.modifiers.new('s','SUBSURF'); m.levels=m.render_levels=oszt; m.subdivision_type='CATMULL_CLARK'; w=o.modifiers.new('w','SHRINKWRAP'); w.target=cel; w.wrap_method='NEAREST_SURFACEPOINT'
    egyedul(o); [bpy.ops.object.modifier_apply(modifier=x) for x in ('s','w')]
def zart(o):
    bm=bmesh.new(); bm.from_mesh(o.data); r=dict(nyitott_el=sum(not e.is_manifold for e in bm.edges),negyszog=round(100*sum(len(f.verts)==4 for f in bm.faces)/len(bm.faces),1),lap=len(bm.faces),haromszog=sum(len(f.verts)-2 for f in bm.faces),terfogat=round(bm.calc_volume(signed=True),1)); bm.free(); return r
def legnagyobb(V,F):
    """a sütéshez és az újrahálózáshoz egyetlen zárt felület kell: az apró levált szigetek mennek"""
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
    n=len(V); e=np.r_[F[:,[0,1]],F[:,[1,2]]]; _,c=connected_components(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(n,n)),False); b=np.bincount(c); jo=np.isin(c,np.where(b>=max(400,b.max()*.02))[0]); m=np.full(n,-1); m[jo]=np.arange(jo.sum()); return V[jo],m[F[jo[F[:,0]]]],jo
def halo(csak=''):
    bpy.ops.wm.read_factory_settings(use_empty=True); D=fr.epit(FINOM); D2=fr.epit(.2); t=time.time()
    reszek=[('test','W','F',6500,1),('nadrag','W_nadrag','F_nadrag',5200,0),('melleny','W_melleny','F_melleny',3000,0),('kotes','W_kotes','F_kotes',2200,0),('szij','W_szij','F_szij',2000,0),('bak','W_bak','F_bak',1900,0),('talp','W_talp','F_talp',1100,0),('sziv','W_sziv','F_sziv',900,0),('agy','W_agy','F_agy',2600,0)]
    FEST=dict(nadrag=('#3b5f94',.85),melleny=('#53307a',.88),kotes=('#e6dcc4',.92),szij=('#7d4524',.42),bak=('#5a3524',.34),talp=('#1b1c21',.7),sziv=('#d8142c',.16),agy=('#ec9aa6',.22))
    for nev,w,f,db,osz in reszek:
        if csak and nev not in csak.split(','): continue
        Vn,Fn,jo=legnagyobb(D[w],D[f]); 
        if nev=='test': C,E=D['C'][jo],D['E'][jo]
        else:
            c,e=FEST[nev]; z=fr.zaj(Vn,.45,3,3); z2=fr.zaj(Vn,2.2,4,2); C=A(hc(c))*(1+.35*z+.18*z2)[:,None]; E=np.clip(e+.08*z2,.12,.98)
            if nev=='agy': C=C*(1-.5*D['A_agy'][jo])[:,None]+A(hc('#8c3a44'))*(.5*D['A_agy'][jo])[:,None]
            if nev=='kotes': k=fr.ss(.25,.8,fr.zaj(Vn,.6,9,2))[:,None]; C=C*(1-k)+A(hc('#9b4a3c'))*k
        na=ujobj('n_'+nev,Vn,Fn,np.clip(C,0,1),E,D['ER'][jo] if nev=='test' else None)   # a bőrnek nincs fémes része: a harmadik csatorna az ereké, a játékban ez lüktet
        Vk,Fk,_=legnagyobb(D2[w],D2[f]); 
        for proba in range(6): # ha a négyszögesítés nyitott élt hagyna, kicsit más sűrűséggel újra
            k=ujobj('k_'+nev,Vk,Fk); quadri(k,db+proba*137,.28 if nev=='test' else .17 if nev in('agy','sziv','bak','talp') else .2)
            if zart(k)['nyitott_el']==0 or proba==5: break
            bpy.data.objects.remove(k)
        ravet(k,na,osz) if nev!='test' else None
        if nev=='test': ravet(k,na,1)
        for p in k.data.polygons: p.use_smooth=True
        print(nev,zart(k),round(time.time()-t,1),flush=True)
    ment()
# ---------------------------------------------------------------- 2. részletek: zárt, négyzethálós csövek és gömbök, saját UV-csíkkal
class Resz:
    """Egy hálóba gyűjti a részleteket. Mindegyik darab zárt; a csont neve darabonként megy (merev kötés), a '' a testről veszi át a súlyt."""
    def __init__(s): s.V=[]; s.F=[]; s.C=[]; s.O=[]; s.UV=[]; s.cs=[]
    def gyuruk(s,G,szin,erd,fem=0,csont='',lapszin=None):
        """G: gyűrűk (n x k x 3); a két végét négyzetrács zárja"""
        G=A(G,float); n,k,_=G.shape; b=len(s.V); s.V+=G.reshape(-1,3).tolist(); s.cs+=[csont]*(n*k); c=A(hc(szin)) if isinstance(szin,str) else A(szin)
        hossz=np.r_[0,np.cumsum(np.linalg.norm(np.diff(G.mean(1),axis=0),axis=1)+np.abs(np.diff(np.linalg.norm(G-G.mean(1,keepdims=True),axis=2).mean(1))))]; ker=np.linalg.norm(G-np.roll(G,1,1),axis=2).sum(1).max()
        def lap(f,uv,c_): s.F.append(f); s.UV+=uv; s.C+=[tuple(c_)]*4; s.O+=[(1,erd,fem)]*4
        for i in range(n-1):
            ci=c if lapszin is None else A(lapszin[i]) if not isinstance(lapszin[i],str) else A(hc(lapszin[i]))
            for j in range(k): j2=(j+1)%k; lap((b+i*k+j,b+i*k+j2,b+(i+1)*k+j2,b+(i+1)*k+j),[(ker*j/k,hossz[i]),(ker*(j+1)/k,hossz[i]),(ker*(j+1)/k,hossz[i+1]),(ker*j/k,hossz[i+1])],ci)
        for veg,(o,ir) in enumerate(((0,-1),(n-1,1))):   # zárás: a k-szög négyszögekre bontva
            q=G[o]; m=q.mean(0); u=q[0]-m; u=u/max(1e-9,np.linalg.norm(u)); w=q[k//4]-m; w=w-u*(w@u); w=w/max(1e-9,np.linalg.norm(w)); p2=[((x-m)@u,(x-m)@w) for x in q]
            for j in range(k//2-1):
                f=[j,j+1,k-2-j,k-1-j]; f=f if ir>0 else f[::-1]; ci=c if lapszin is None else A(hc(lapszin[0 if ir<0 else -1])) if isinstance(lapszin[0],str) else A(lapszin[0 if ir<0 else -1]); lap(tuple(b+o*k+x for x in f),[(p2[x][0]+1000+500*veg,p2[x][1]) for x in f],ci)
    def cso(s,pts,r,szin,erd,k=8,fem=0,csont='',lapit=1,sima=0,lapszin=None):
        P=[Vector(map(float,p)) for p in pts]
        for _ in range(sima): # Chaikin: sima ív a megadott pontokból
            q=[P[0]]
            for a,b in zip(P,P[1:]): q+=[a.lerp(b,.25),a.lerp(b,.75)]
            P=q+[P[-1]]
        n=len(P); rr=np.interp(np.linspace(0,1,n),np.linspace(0,1,len(r)),r) if hasattr(r,'__len__') else [r]*n; G=[]; elozo=None
        for i,p in enumerate(P):
            t=(P[min(n-1,i+1)]-P[max(0,i-1)]).normalized(); u=elozo or (Vector((0,0,1)) if abs(t.z)<.9 else Vector((1,0,0))); u=(u-t*u.dot(t)).normalized(); elozo=u; w=t.cross(u)
            G.append([tuple(p+(u*math.cos(2*math.pi*(j+.5)/k)*lapit+w*math.sin(2*math.pi*(j+.5)/k))*rr[i]) for j in range(k)])
        G=[G[0]]+G+[G[-1]]; m0,m1=A(G[0]).mean(0),A(G[-1]).mean(0); t0=A(P[0]-P[1]); t1=A(P[-1]-P[-2]); t0/=np.linalg.norm(t0); t1/=np.linalg.norm(t1); G=A(G); G[0]=m0+(G[0]-m0)*.6+t0*rr[0]*.45; G[-1]=m1+(G[-1]-m1)*.6+t1*rr[-1]*.45  # lekerekített vég
        s.gyuruk(G,szin,erd,fem,csont,([lapszin[0]]+list(lapszin)+[lapszin[-1]]) if lapszin else None)
    def forgas(s,o,M,prof,szin,erd,k=24,fem=0,csont='',lapszin=None,sk=(1,1)):
        """prof: (sugár, magasság) alulról fel; M oszlopai a helyi tengelyek"""
        o=Vector(o); s.gyuruk([[tuple(o+M@Vector((r*sk[0]*math.cos(2*math.pi*(j+.5)/k),r*sk[1]*math.sin(2*math.pi*(j+.5)/k),z))) for j in range(k)] for r,z in prof],szin,erd,fem,csont,lapszin)
    def tabla(s,Kv,Bv,szin,erd,csont=''):
        """két rács (külső, belső) közti zárt héj: szemhéj"""
        Kv,Bv=A(Kv),A(Bv); n,m,_=Kv.shape; b=len(s.V); s.V+=Kv.reshape(-1,3).tolist()+Bv.reshape(-1,3).tolist(); s.cs+=[csont]*(2*n*m); c=hc(szin); nm=n*m; ix=lambda i,j,o=0:b+o*nm+i*m+j; d=np.linalg.norm(Kv[0,1]-Kv[0,0])+.12; e=np.linalg.norm(Kv[1,m//2]-Kv[0,m//2])
        def lap(f,uv): s.F.append(f); s.UV+=uv; s.C+=[c]*4; s.O+=[(1,erd,0)]*4
        for i in range(n-1):
            for j in range(m-1):
                r=[(j*d,i*e),(j*d+d,i*e),(j*d+d,i*e+e),(j*d,i*e+e)]; lap((ix(i,j),ix(i,j+1),ix(i+1,j+1),ix(i+1,j)),r); lap((ix(i+1,j,1),ix(i+1,j+1,1),ix(i,j+1,1),ix(i,j,1)),[(x+1000,y) for x,y in r[::-1]])
        for (x0,L) in ((2000,[(0,j) for j in range(m)]),(3000,[(i,m-1) for i in range(n)]),(4000,[(n-1,j) for j in range(m-1,-1,-1)]),(5000,[(i,0) for i in range(n-1,-1,-1)])):
            for q,(a,b_) in enumerate(zip(L,L[1:])): lap((ix(*b_),ix(*a),ix(*a,1),ix(*b_,1)),[(x0+q*d+d,0),(x0+q*d,0),(x0+q*d,.25),(x0+q*d+d,.25)])
    def kesz(s,nev):
        # a szemközti pontokat nem olvasztja össze: a darabok külön-külön zártak
        o=ujobj(nev,s.V,s.F); me=o.data; n=len(me.loops)
        for a,v in (('szin',s.C),('orm',s.O)): t=me.color_attributes.new(a,'FLOAT_COLOR','CORNER'); t.data.foreach_set('color',np.c_[A(v,float),np.ones(n)].astype(np.float32).ravel())
        u=me.uv_layers.new(name='UV'); u.data.foreach_set('uv',A(s.UV,float).ravel()); 
        for c in sorted(set(s.cs)):
            if c: g=o.vertex_groups.new(name=c); g.add([i for i,x in enumerate(s.cs) if x==c],1,'REPLACE')
        bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]); bm.to_mesh(me); bm.free(); return o
def fa(*nevek): return [BVHTree.FromPolygons([v.co for v in bpy.data.objects[n].data.vertices],[p.vertices for p in bpy.data.objects[n].data.polygons]) for n in nevek]
def tengely(n,t): n=n.normalized(); t=(t-n*t.dot(n)).normalized(); return Matrix((t,n.cross(t),n)).transposed()
def reszletek():
    betolt(); [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name=='k_reszlet']
    bor,=fa('k_test'); bak,=fa('k_bak'); rnd=random.Random(5); R_=Resz(); RM=Matrix(fr.R.tolist()); ex,ey,ez=[Vector(fr.R[:,i]) for i in range(3)]; H=lambda x,y,z=0:Vector(fr.H(x,y,z))
    CERNA,VAS,ROZS=('#1d161a',.7,0),('#a9b0b5',.36,1),('#7a675a',.62,.85); K=lambda m:dict(szin=m[0],erd=m[1],fem=m[2])
    def HP(x,y): q=bor.ray_cast(H(x,y,20),-ez); return (q[0],q[1]) if q[0] else (H(x,y,6),ez)
    def fel(x,y): q=bor.ray_cast(Vector((x,y,40)),Vector((0,0,-1))); return q[0],q[1]
    # --- varratok
    def varrat(pts,sur=.95,hossz=.75,m=CERNA,vast=.12,csont='',zar=False):
        p=[a+n*.03 for a,n in pts]; R_.cso([tuple(q) for q in p[::2]]+([] if len(p)%2 else [tuple(p[-1])]),vast,k=6,csont=csont,**K(CERNA)); L=[0]
        for a,b in zip(p,p[1:]): L.append(L[-1]+(b-a).length)
        s=sur*.5; j=0
        while s<L[-1]:
            while L[j+1]<s: j+=1
            u=(s-L[j])/max(1e-6,L[j+1]-L[j]); c=p[j].lerp(p[j+1],u); n=pts[j][1].lerp(pts[j+1][1],u).normalized(); t=(p[j+1]-p[j]).normalized(); o=n.cross(t).normalized(); o=(o+t*rnd.uniform(-.28,.28)).normalized(); l=hossz*rnd.uniform(.85,1.2)
            R_.cso([tuple(c-o*l-n*.2),tuple(c-o*l*.85+n*.11),tuple(c+n*.23),tuple(c+o*l*.85+n*.11),tuple(c+o*l-n*.2)],.14 if m is VAS else .11,k=6,csont=csont,**K(m)); s+=sur*rnd.uniform(.85,1.15)
    def gyuru(a,b,t,n=44):
        a,b=Vector(a),Vector(b); u=(b-a).normalized(); c=a+u*t; s=Vector((0,0,1)).cross(u).normalized(); w=u.cross(s); ki=[]
        for i in range(n+1):
            f=2*math.pi*i/n; d=s*math.cos(f)+w*math.sin(f); q=bor.ray_cast(c+u*math.sin(f*3)*.35,d)   # belülről kifelé
            if q[0] and (q[0]-c).length<7: ki.append((q[0],q[1]))
        return ki
    def vonal(pts,n=5,fej=False):
        ki=[]
        for a,b in zip(pts,pts[1:]):
            for i in range(n): x,y=a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n; ki.append(HP(x,y) if fej else fel(x,y))
        ki.append(HP(*pts[-1]) if fej else fel(*pts[-1])); return ki
    varrat(gyuru(fr.VALL_K,fr.KONY_K,1.2),hossz=.95); varrat(gyuru(fr.VALL_T,fr.KONY_T,1.2),hossz=.95,m=VAS); varrat(gyuru(fr.KONY_T,fr.CSUK_T,8.4)); varrat(gyuru(fr.TERD_K,fr.BOKA_K,2.6),hossz=.8)
    varrat(vonal([(-6.9,-2.7),(-4.6,-2.75),(-2.55,-2.8),(-2.2,-1.0),(-2.5,1.2),(-1.9,3.4),(-2.6,5.2),(-2.9,6.4)],4,True),hossz=.6,sur=.85,csont='fej')
    varrat(vonal([(2.6,3.2),(3.6,4.6),(4.0,6.2)],5,True),hossz=.5,sur=.7,csont='fej')
    hat=[]
    for i in range(18): q=bor.ray_cast(Vector((-7+i*1.0,2.6+.5*math.sin(i*.7),-20)),Vector((0,0,1))); hat.append((q[0],q[1])) if q[0] else None
    varrat(hat,hossz=.9,sur=1.1)
    # --- mellkas: bordák, erek
    for i in range(4):
        x=3.0+i*2.15; w=[4.1,4.9,4.9,3.9][i]
        for s in (-1,1):
            L=.45 if i==1 and s==1 else .80; R_.cso([(x+.25*math.sin(L*k/6*2),.2+s*w*(1-L*k/6*.98)*1.02,6.9+1.35*math.sin(min(1,L*k/6*1.25)*math.pi/2)) for k in range(7)],[.46,.42,.4,.39,.4,.46,.56],'#e2d4b4',.5,k=10,csont='mellkas',sima=1)
    f=math.radians(-50); sM=Matrix(((math.cos(f),-math.sin(f),0),(math.sin(f),math.cos(f),0),(0,0,1))); so=Vector((6.5,.3,6.1))
    for szin,pts in (('#3a5488',[(-.6,1.2,.2),(-.7,3,.9),(-1.6,4.8,-.4)]),('#a5303a',[(.7,1.2,.2),(.8,3.1,1.0),(1.4,4.9,-.4)]),('#a5303a',[(1.5,.4,.2),(2.5,.1,.5),(3.0,-1.1,-1.0)])): R_.cso([tuple(so+sM@Vector(p)) for p in pts],[.55,.5,.46],szin,.25,k=12,csont='sziv',sima=2)
    # --- szemek: a lapok gyűrűi pontosan az írisz és a pupilla szélén futnak
    def szem(x,nyit,nez,r=1.95):
        c=H(x,.15,5.35); g=(RM@Vector((nez[0],nez[1],1))).normalized(); M=tengely(g,ey); csont='szem_'+('j' if x>0 else 'b'); fok=[176,160,140,120,100,82,66,52,40,31,28.5,22,15,11,6,1.5]; szn=['#efe3a6']*9+['#2a1408','#e87a12','#ffb52a','#e0620e','#090607','#090607']
        R_.forgas(c,M,[(r*math.sin(math.radians(a)),r*math.cos(math.radians(a))) for a in fok],'#e4d9a0',.1,k=32,csont=csont,lapszin=szn)
        for k in range(8):
            a=rnd.uniform(0,6.28); q=[]
            for j in range(4): t=.72+.22*j; b=a+rnd.uniform(-.2,.2); q.append(tuple(c+M@Vector((math.sin(t)*math.cos(b),math.sin(t)*math.sin(b),math.cos(t)))*r*1.0))
            R_.cso(q,[.018,.04,.055,.06],'#a8262b',.2,k=4,csont=csont)
        for fo in (1,-1):
            t0=math.radians(nyit if fo==1 else 128)
            if fo==-1 and nyit>100: continue
            f0,f1=(math.radians(4),t0) if fo==1 else (t0,math.radians(178)); cb='szemhej_'+('j' if x>0 else 'b') if fo==1 else 'fej'
            rac=lambda rr:[[tuple(c+RM@Vector((rr*math.sin(u),rr*math.cos(u)*math.cos(a),rr*math.cos(u)*math.sin(a)))) for u in [-1.42+2.84*j/18 for j in range(19)]] for a in [f0+(f1-f0)*i/10 for i in range(11)]]
            R_.tabla(rac(2.27),rac(2.02),'#5f6b52' if x>0 else '#756478',.5,csont=cb); el=[tuple(c+RM@Vector((2.2*math.sin(u),2.2*math.cos(u)*math.cos(t0),2.2*math.cos(u)*math.sin(t0)))) for u in [-1.42+2.84*j/16 for j in range(17)]]; R_.cso(el,.13,'#221a20',.6,k=6,csont=cb)
            if fo==1 and nyit>100:
                for u in (-.75,0,.75):
                    q=Vector((2.36*math.sin(u),2.36*math.cos(u)*math.cos(t0),2.36*math.cos(u)*math.sin(t0)))
                    for d in (-1,1): R_.cso([tuple(c+RM@(q+Vector((-.42*d,.55,-.12)))),tuple(c+RM@(q*1.04)),tuple(c+RM@(q+Vector((.42*d,-.55,-.12))))],.1,k=6,csont='fej',**K(CERNA))
    szem(-3.2,122,(0,0)); szem(3.2,86,(.32,-.5))
    # --- fogak, nyelv
    for x,y,w_,l,al in ((-3.5,-4.45,.75,1.0,0),(-2.4,-4.7,.85,1.25,0),(-1.2,-4.85,.9,1.0,0),(.9,-4.7,1.0,1.35,0),(2.2,-4.35,.8,.95,0),(3.3,-3.9,.75,1.15,0),(-3.1,-5.85,1.0,2.1,1),(-1.6,-6.2,.7,.9,1),(-.4,-6.25,.8,.9,1),(.7,-6.2,.8,1.0,1),(2.9,-5.45,1.0,2.0,1)):
        M=RM@Matrix.Rotation(math.radians(rnd.uniform(-9,9)),3,'Z')@Matrix.Rotation(math.radians(-90 if al else 90),3,'X'); R_.forgas(H(x,y,6.5),M,[(w_*.40,-.75),(w_*.52,-.5),(w_*.54,0),(w_*.48,l*.45),(w_*(.24 if l>1.8 else .42),l*.8),(w_*(.07 if l>1.8 else .26),l*.93)],'#d9c98e',.32,k=12,csont='all' if al else 'fej',sk=(1,.8),lapszin=['#a8925a','#c4b178','#d6c68c','#dfd29f','#e2d7a8'])
    R_.cso([tuple(H(-2.4,-5.6,5.2)),tuple(H(-1,-5.7,5.9)),tuple(H(.6,-5.65,6.0)),tuple(H(2.2,-5.2,5.3))],[.6,.85,.85,.6],'#a83a46',.22,k=12,csont='all',sima=1)
    # --- csavar a nyakban
    for s in (-1,1):
        a=Vector((16.2,2.4,4.4)); d=(Vector((ex.x,ex.y,0))*s).normalized(); q=bor.ray_cast(a+d*14,-d); p=q[0]-d*.45; M=tengely(d,Vector((0,0,1))); R_.forgas(p,M,[(1.6,0),(1.8,.1),(1.8,.6),(1.6,.75),(1.0,.8)],k=24,csont='nyak',**K(ROZS)); pr=[(.72,.5)]
        for i in range(5): pr+=[(.72,.8+i*.26),(.85,.93+i*.26)]
        R_.forgas(p,M,pr+[(.72,2.15)],k=16,csont='nyak',**K(VAS)); R_.forgas(p,M,[(1.45,1.95),(1.6,2.05),(1.6,2.9),(1.45,3.02)],k=6,csont='nyak',**K(VAS))
    # --- fejtető pereme, szegecsek, haj
    rim=[HP(-6.6+13.2*i/24,6.95 if abs(-6.6+13.2*i/24)<6 else 6.7) for i in range(25)]; R_.cso([tuple(p+n*.05) for p,n in rim],.32,k=8,csont='fej',**K(VAS))
    for i in range(1,25,3): p,n=rim[i]; R_.forgas(p+n*.2,tengely(n,ex),[(.3,0),(.3,.1),(.22,.25),(.08,.32)],k=8,csont='fej',**K(ROZS))
    for i in range(64):
        sz=i%2; x=rnd.uniform(5.2,7.1)*rnd.choice((-1,1)) if sz else rnd.uniform(-5.6,5.6); y=6.6+rnd.uniform(-.2,.2); p,n=HP(max(-6.8,min(6.8,x)),y); l=rnd.uniform(2.0,3.6) if sz else rnd.uniform(.7,1.25); ir=(-ey+ex*(x*.05+rnd.uniform(-.3,.3))).normalized()
        def ra(v): q=bor.ray_cast(v+ez*6,-ez); return (q[0]+ez*.2) if q[0] else v
        R_.cso([tuple(p-ir*.2+n*.1),tuple(ra(p+ir*l*.35)+ez*.2),tuple(ra(p+ir*l*.7)+ez*.15),tuple(ra(p+ir*l))],[.4,.4,.26,.04],'#17151d',.38,k=6,csont='fej',lapit=.6)
    # --- karmok
    D=fr.epit(.2); cs=['ujjak_k']*4+['huvelyk_k']+['ujjak_t']*4+['huvelyk_t']+['labujj_k']*5
    for (x,y,z,a,b,c,r),bn in zip(D['ujj'],cs):
        v=Vector((a,b,c)).normalized(); u=Vector((0,0,1)) if bn[:3]!='lab' else Vector((.75,.1,.65)).normalized(); M=tengely((v-u*.25 if r<1 else v).normalized(),u); pos=Vector((x,y,z))+u*r*(.42 if bn[:3]!='lab' else .86)-v*r*.2; R_.forgas(pos,M,[(r*.5,-r*.3),(r*.66,0),(r*.62,r*.6),(r*.42,r*(1.5 if bn[0]!='l' else .9)),(r*.1,r*(2.1 if bn[0]!='l' else 1.15))],'#4a4036',.35,k=10,csont=bn,sk=(.5,1))
    # --- cipőfűző, csat
    bo,bt,bw,bs=[Vector(v) for v in D['bak']]
    def bakp(a,b): q=bak.ray_cast(bo+bt*a+bw*b-bs*9,bs); return (q[0]-bs*.1) if q[0] else bo+bt*a+bw*b-bs*2.6
    for i in range(4):
        a=1.0+i*1.2
        for d in (-1,1): R_.cso([tuple(bakp(a,-1.35*d)+bs*.1),tuple(bakp(a+.3,-.7*d)-bs*.05),tuple(bakp(a+.6,0)-bs*(.1 if d>0 else .3)),tuple(bakp(a+.9,.7*d)-bs*.05),tuple(bakp(a+1.2,1.35*d)+bs*.1)],.14,'#d8cdb2',.85,k=6,csont='labfej_t'); R_.forgas(bakp(a,1.5*d)+bs*.1,tengely(-bs,bw),[(.3,0),(.3,.14),(.18,.2)],k=8,csont='labfej_t',**K(VAS))
    sz,=fa('k_szij'); q=sz.ray_cast(Vector((-14.6,1.6,40)),Vector((0,0,-1))); c,n=q[0]+q[1]*.1,q[1]; n=n if n.z>0 else -n; M=tengely(n,Vector((0,1,0)))
    for a,b in (((-1.1,-1.1),(1.1,-1.1)),((1.1,-1.1),(1.1,1.1)),((1.1,1.1),(-1.1,1.1)),((-1.1,1.1),(-1.1,-1.1)),((0,-1.1),(0,1.1))): R_.cso([tuple(c+M@Vector((*a,.1))),tuple(c+M@Vector((*b,.1)))],.17,k=8,csont='medence',**K(VAS))
    o=R_.kesz('k_reszlet'); print('reszlet',zart(o)); ment()
# ---------------------------------------------------------------- 3. UV: varrások a testtájak határán és a test oldalvonalán
RUHA=('nadrag','melleny','kotes','szij','bak','talp','sziv','agy')
def egyesit(nevek,uj):
    bpy.ops.object.select_all(action='DESELECT'); L=[bpy.data.objects[n] for n in nevek]; [o.select_set(True) for o in L]; bpy.context.view_layer.objects.active=L[0]; bpy.ops.object.join(); o=bpy.context.view_layer.objects.active; o.name=uj; o.data.name=uj; return o
def cimkek(o):
    D=fr.epit(.2); me=o.data; c=A([p.center for p in me.polygons]); n=A([p.normal for p in me.polygons]); kd=KDTree(len(D['W'][::3])); [kd.insert(v,i) for i,v in enumerate(D['W'][::3])]; kd.balance(); T=D['T'][::3]; t=A([T[kd.find(p)[1]] for p in c]); t[t==6]=0
    Lh=(c-fr.FK)@fr.R; l=t*2+(n[:,2]<-.05); f=(t==1)|(t==2); nh=n@fr.R; l[f]=2+(nh[f,2]<-.12)   # az arc egyben marad
    l[np.linalg.norm((c-A([6.3,.2,7.6]))/A([4.8,4.7,4.2]),axis=1)<1]=20; l[(Lh[:,1]>7.0)&(np.abs(Lh[:,0])<6.3)&(Lh[:,2]<5.6)&(Lh[:,2]>-4.4)&(c[:,0]>14)&(c[:,1]>4)&(nh[:,1]>.2)]=21
    for s in (-1,1): l[(np.linalg.norm((Lh-A([s*3.2,.1,6.2]))/A([2.0,1.7,1.9]),axis=1)<1)]=22+(s>0)
    me.calc_loop_triangles(); el={}
    for p in me.polygons:
        for k in p.edge_keys: el.setdefault(k,[]).append(p.index)
    sz=[[] for _ in me.polygons]; [(sz[a].append(b),sz[b].append(a)) for a,b in (v for v in el.values() if len(v)==2)]
    for _ in range(8): l=A([np.bincount([l[q] for q in sz[i]]+[l[i]]).argmax() for i in range(len(l))]) # szélek simítása
    for kor in range(4): # apró szigetek beolvasztása
        lat=np.full(len(l),-1); szig=[]
        for i in range(len(l)):
            if lat[i]>=0: continue
            v=[i]; lat[i]=len(szig); j=0
            while j<len(v):
                for q in sz[v[j]]:
                    if lat[q]<0 and l[q]==l[i]: lat[q]=len(szig); v.append(q)
                j+=1
            szig.append(v)
        for v in szig:
            if len(v)<90:
                k=[l[q] for i in v for q in sz[i] if lat[q]!=lat[i]]
                if k: l[v]=np.bincount(k).argmax()
    return l,el
def fedes(o,m=1536):
    """UV-ellenőrzés: hány képpontra jut egynél több lap, és mennyi a kihasznált terület"""
    from skimage.draw import polygon
    me=o.data; u=np.empty(len(me.loops)*2); me.uv_layers.active.data.foreach_get('uv',u); u=u.reshape(-1,2)*m; k=np.zeros((m,m),np.uint16)
    for p in me.polygons:
        q=u[list(p.loop_indices)]; q=q.mean(0)+(q-q.mean(0))*.93; r,c=polygon(q[:,1]-.5,q[:,0]-.5,(m,m)); k[r,c]+=1
    return dict(atfedes_szazalek=round(100*(k>1).sum()/max(1,(k>0).sum()),3),kihasznalt=round(100*(k>0).mean(),1),kilog=int(((u<-.5)|(u>m+.5)).sum()))
def uv():
    betolt(); o=bpy.data.objects['k_test']; o.name='Bor'; me=o.data; l,el=cimkek(o); me.uv_layers.new(name='UV')
    for e in me.edges: v=el[e.key]; e.use_seam=bool(len(v)==2 and l[v[0]]!=l[v[1]])
    egyedul(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.unwrap(method='ANGLE_BASED',margin=.002); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    u=np.empty(len(me.loops)*2); me.uv_layers.active.data.foreach_get('uv',u); u=u.reshape(-1,2)
    for i,p in enumerate(me.polygons): # az arc sűrűbb textúrát kap, mert azt látjuk legközelebbről
        if l[i]==2: u[list(p.loop_indices)]*=1.45
        elif l[i]<20 and l[i]%2: u[list(p.loop_indices)]*=.26   # a hát sosem látszik: a helye a látható oldalé
    me.uv_layers.active.data.foreach_set('uv',u.ravel())
    def pakol(o_,mar):
        egyedul(o_); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(rotate=True,scale=True,margin_method='FRACTION',margin=mar,shape_method='CONCAVE' if o_.name!='Reszlet' else 'AABB'); bpy.ops.object.mode_set(mode='OBJECT')
    pakol(o,.003); print('Bor',zart(o),fedes(o),'sziget',len(set(l.tolist())),flush=True)
    r=egyesit(['k_'+n for n in RUHA],'Ruha'); r.data.uv_layers.new(name='UV') if not r.data.uv_layers else None; egyedul(r); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(70),island_margin=.003,area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT'); pakol(r,.003); print('Ruha',zart(r),fedes(r),flush=True)
    d=bpy.data.objects['k_reszlet']; d.name='Reszlet'; pakol(d,.0015); print('Reszlet',zart(d),fedes(d)); bpy.data.objects['Bor'].data['cimke']=l.tolist(); ment()
# ---------------------------------------------------------------- 4. PBR-térképek sütése a nagy felbontású hálóról
def sutoanyag(nev,szov=0,por=0):
    """emissziós ág a színekhez, Principled ág finom domborzattal a normálhoz"""
    m=bpy.data.materials.new(nev); m.use_nodes=True; nt=m.node_tree; N=nt.nodes; N.clear(); out=N.new('ShaderNodeOutputMaterial'); em=N.new('ShaderNodeEmission'); a=N.new('ShaderNodeVertexColor'); a.name='attr'; b=N.new('ShaderNodeBsdfPrincipled'); b.name='pbr'; em.name='em'; nt.links.new(a.outputs['Color'],em.inputs['Color'])
    tc=N.new('ShaderNodeTexCoord'); bp=N.new('ShaderNodeBump'); bp.inputs['Distance'].default_value=.1
    if por:
        v=N.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value=2.4; n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=4; n.inputs['Detail'].default_value=6; ad=N.new('ShaderNodeMath'); ad.operation='ADD'
        for q in (v,n): nt.links.new(tc.outputs['Object'],q.inputs['Vector'])
        nt.links.new(v.outputs['Distance'],ad.inputs[0]); nt.links.new(n.outputs[0],ad.inputs[1]); nt.links.new(ad.outputs[0],bp.inputs['Height']); bp.inputs['Strength'].default_value=por
    if szov:
        ad=N.new('ShaderNodeMath'); ad.operation='MAXIMUM'
        for k,ax in enumerate('XY'): w=N.new('ShaderNodeTexWave'); w.bands_direction=ax; w.inputs['Scale'].default_value=szov; nt.links.new(tc.outputs['Object'],w.inputs['Vector']); nt.links.new(w.outputs[1] if len(w.outputs)>1 else w.outputs[0],ad.inputs[k])
        nt.links.new(ad.outputs[0],bp.inputs['Height']); bp.inputs['Strength'].default_value=.45
    if szov or por: nt.links.new(bp.outputs['Normal'],b.inputs['Normal'])
    return m
def ag(m,mi):
    nt=m.node_tree; o=nt.nodes['Material Output']
    if mi=='normal': nt.links.new(nt.nodes['pbr'].outputs[0],o.inputs['Surface'])
    else: nt.nodes['attr'].layer_name=mi; nt.links.new(nt.nodes['em'].outputs[0],o.inputs['Surface'])
def sut(melyik,meret=None):
    from skimage.io import imsave
    betolt(); T=int(meret or TEX); S=bpy.context.scene; S.render.engine='CYCLES'; S.cycles.device='CPU'; S.cycles.samples=1; S.cycles.use_denoising=False; S.render.bake.margin=10; S.render.bake.margin_type='EXTEND'; t=time.time()
    FAJ=dict(nadrag=dict(szov=5),melleny=dict(szov=6),kotes=dict(szov=8),szij=dict(por=.25),bak=dict(por=.2),talp=dict(por=.15),sziv=dict(por=.12),agy=dict(por=.1),test=dict(por=.4))
    for o in bpy.data.objects:
        if o.name.startswith('n_'): o.data.materials.clear(); o.data.materials.append(sutoanyag('s_'+o.name,**FAJ[o.name[2:]]))
    cel=bpy.data.objects[melyik]; forras=[bpy.data.objects['n_test']] if melyik=='Bor' else [bpy.data.objects['n_'+n] for n in RUHA] if melyik=='Ruha' else []
    mc=sutoanyag('cel_'+melyik); cel.data.materials.clear(); cel.data.materials.append(mc); kn=mc.node_tree.nodes.new('ShaderNodeTexImage'); mc.node_tree.nodes.active=kn
    for o in bpy.data.objects: o.hide_render=not (o.name.startswith('n_') or o.name in(melyik,'Reszlet'))
    bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in forras]; cel.select_set(True); bpy.context.view_layer.objects.active=cel; ki={}
    for mi in ('szin','orm','normal','ao'):
        im=bpy.data.images.new(f'{melyik}_{mi}',T,T,float_buffer=True); im.colorspace_settings.name='Non-Color'; kn.image=im; mats=[o.data.materials[0] for o in forras]+[mc]
        kw=dict(use_selected_to_active=bool(forras),cage_extrusion=.14 if melyik=='Ruha' else .3,max_ray_distance=.5 if melyik=='Ruha' else .9) if forras else {}
        if mi in ('szin','orm'): [ag(m,mi) for m in mats]; bpy.ops.object.bake(type='EMIT',**kw)
        elif mi=='normal': [ag(m,mi) for m in mats]; bpy.ops.object.bake(type='NORMAL',**kw)
        else:
            if S.world is None: S.world=bpy.data.worlds.new('w')
            S.world.light_settings.distance=5; S.cycles.samples=20; bpy.ops.object.bake(type='AO',**kw)
        a=np.empty(T*T*4,np.float32); im.pixels.foreach_get(a); ki[mi]=a.reshape(T,T,4)[::-1,:,:3].copy(); bpy.data.images.remove(im); print(melyik,mi,round(time.time()-t,1),flush=True)
    srgb=lambda c:np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-9)**(1/2.4)-.055); b8=lambda c:(np.clip(c,0,1)*255+.5).astype(np.uint8)
    from scipy.ndimage import gaussian_filter
    orm=ki['orm'].copy(); orm[...,0]=np.clip(gaussian_filter(ki['ao'][...,0],1.2)*1.08,0,1)
    for n,v in (('szin',srgb(ki['szin'])),('orm',orm),('normal',ki['normal'])): imsave(os.path.join(KI,f'paciens_{melyik.lower()}_{n}.png'),b8(v),check_contrast=False)
    L=srgb(ki['szin']).mean(2); m=ki['ao'][...,0]>.02; print('szín és AO kapcsolata (de-lit: 0 körül)',round(float(np.corrcoef(L[m],ki['ao'][...,0][m])[0,1]),3))
# ---------------------------------------------------------------- 5. csontváz és súlyok
def csontok():
    H=lambda x,y,z=0:tuple(fr.H(x,y,z)); v=lambda a:tuple(map(float,a)); kk=fr.CSUK_K+(fr.CSUK_K-fr.KONY_K)/np.linalg.norm(fr.CSUK_K-fr.KONY_K)*6; ut=(fr.CSUK_T-fr.KONY_T); kt=fr.CSUK_T+ut/np.linalg.norm(ut)*6; uk=(kk-fr.CSUK_K)/6; ut=ut/np.linalg.norm(ut); o=lambda u,s:A([-u[1],u[0],0])*s
    return [('gyoker',(-10,0,0),(-10,0,3),None,0),('medence',(-13,0,2.6),(-8,0,2.8),'gyoker',1),('has',(-8,0,2.8),(-1,0,3.2),'medence',1),('mellkas',(-1,0,3.2),(11.5,.2,4.2),'has',1),('nyak',(11.5,.2,4.4),H(0,-6.5,-1.5),'mellkas',1),('fej',H(0,-6.5,-1.5),H(0,8,-.5),'nyak',1),('all',H(0,-2.6,-.5),H(0,-8.6,3.8),'fej',1),
     ('szem_b',H(-3.2,.15,5.35),H(-3.2,.15,7.4),'fej',0),('szem_j',H(3.2,.15,5.35),H(3.2,.15,7.4),'fej',0),('szemhej_b',H(-3.2,.15,5.35),H(-3.2,2.3,5.35),'fej',0),('szemhej_j',H(3.2,.15,5.35),H(3.2,2.3,5.35),'fej',0),('sziv',(6.5,.3,5.0),(6.5,.3,7.6),'mellkas',0),
     ('felkar_k',v(fr.VALL_K),v(fr.KONY_K),'mellkas',1),('alkar_k',v(fr.KONY_K),v(fr.CSUK_K),'felkar_k',1),('kez_k',v(fr.CSUK_K),v(kk),'alkar_k',1),('ujjak_k',v(kk),v(kk+uk*5.6),'kez_k',1),('huvelyk_k',v(fr.CSUK_K+uk*3+o(uk,2.6)),v(fr.CSUK_K+uk*6+o(uk,6)),'kez_k',1),
     ('felkar_t',v(fr.VALL_T),v(fr.KONY_T),'mellkas',1),('alkar_t',v(fr.KONY_T),v(fr.CSUK_T),'felkar_t',1),('kez_t',v(fr.CSUK_T),v(kt),'alkar_t',1),('ujjak_t',v(kt),v(kt+ut*5.6),'kez_t',1),('huvelyk_t',v(fr.CSUK_T+ut*3+o(ut,2.6)),v(fr.CSUK_T+ut*6+o(ut,6)),'kez_t',1),
     ('comb_k',v(fr.CSIP_K),v(fr.TERD_K),'medence',1),('labszar_k',v(fr.TERD_K),v(fr.BOKA_K),'comb_k',1),('labfej_k',v(fr.BOKA_K),v(fr.BOKA_K+A([-5,-4,4.4])),'labszar_k',1),('labujj_k',v(fr.BOKA_K+A([-5,-4,4.4])),v(fr.BOKA_K+A([-7,-6,5.6])),'labfej_k',1),
     ('comb_t',v(fr.CSIP_T),v(fr.TERD_T),'medence',1),('labszar_t',v(fr.TERD_T),v(fr.BOKA_T),'comb_t',1),('labfej_t',v(fr.BOKA_T),v(fr.BOKA_T+A([-4.5,3,7])),'labszar_t',1)]
def csont():
    betolt(); CS=csontok(); ad=bpy.data.armatures.new('Csontvaz'); ar=bpy.data.objects.new('Paciens',ad); bpy.context.scene.collection.objects.link(ar); egyedul(ar); bpy.ops.object.mode_set(mode='EDIT')
    for n,a,b,sz,df in CS: e=ad.edit_bones.new(n); e.head=a; e.tail=b; e.use_deform=bool(df); e.parent=ad.edit_bones.get(sz) if sz else None
    bpy.ops.object.mode_set(mode='OBJECT'); o=bpy.data.objects['Bor']; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); ar.select_set(True); bpy.context.view_layer.objects.active=ar; r=bpy.ops.object.parent_set(type='ARMATURE_AUTO'); me=o.data
    for b in ad.bones: b.use_deform=b.name!='gyoker'   # a hősúlyozásból a szem, a szemhéj és a szív kimaradt, de mozgatni ezeknek is kell
    nev=[n for n,*_,d in CS if d]; W=np.zeros((len(me.vertices),len(nev)))
    ix={g.index:nev.index(g.name) for g in o.vertex_groups if g.name in nev}
    for v in me.vertices:
        for g in v.groups:
            if g.group in ix: W[v.index,ix[g.group]]=g.weight
    print('hősúlyozás',r,'súly nélküli pont',int((W.sum(1)<.01).sum()))
    P_=A([v.co for v in me.vertices]); el=A([e.vertices for e in me.edges]); Lh=(P_-fr.FK)@fr.R
    # a fej kemény, az állkapocs a szájvonal alatt mozdul; a mellkas nem veheti át a karok bőrét
    fj=(fr.ss(-9.6,-6.6,Lh[:,1]))*(P_[:,0]>13)*(Lh[:,0]**2+((Lh[:,1]-1)*.8)**2<140); al=(1-fr.ss(-6.4,-4.6,Lh[:,1]+.0*Lh[:,2]))*fr.ss(-1.5,2.0,Lh[:,2])*(np.abs(Lh[:,0])<7.6)*(P_[:,0]>13)*(Lh[:,1]>-11)
    W[:,nev.index('fej')]=np.maximum(W[:,nev.index('fej')],0); W=W*(1-fj)[:,None]; W[:,nev.index('fej')]+=fj; W=W*(1-al)[:,None]; W[:,nev.index('all')]+=al
    def sima(W,kor):
        f=np.bincount(el.ravel(),minlength=len(W))[:,None]
        for _ in range(kor):
            s=np.zeros_like(W); np.add.at(s,el[:,0],W[el[:,1]]); np.add.at(s,el[:,1],W[el[:,0]]); W=.5*W+.5*s/np.maximum(f,1)
        return W
    W=sima(W,5); r_=np.sort(W,1)[:,-4][:,None]; W=np.where(W>=r_,W,0); W/=np.maximum(W.sum(1,keepdims=True),1e-9); W[W<.01]=0; W/=np.maximum(W.sum(1,keepdims=True),1e-9)
    def ir(ob,W):
        for n in nev:
            g=ob.vertex_groups.get(n)
            if g: ob.vertex_groups.remove(g)
        for j,n in enumerate(nev):
            g=ob.vertex_groups.new(name=n)
            for i in np.nonzero(W[:,j]>0)[0]: g.add([int(i)],float(W[i,j]),'REPLACE')
    [o.vertex_groups.remove(g) for g in list(o.vertex_groups)]; ir(o,W)
    # ruha és részletek: a legközelebbi bőrpontok súlya, hogy együtt mozogjanak
    kd=KDTree(len(P_)); [kd.insert(p,i) for i,p in enumerate(P_)]; kd.balance()
    def atvesz(Q):
        X=np.zeros((len(Q),len(nev)))
        for i,q in enumerate(Q):
            for _,j,d in kd.find_n(q,4): X[i]+=W[j]/(d+.05)
        return X/X.sum(1,keepdims=True)
    import collections
    ru=bpy.data.objects['Ruha']; Q=A([v.co for v in ru.data.vertices]); X=atvesz(Q); d1=np.linalg.norm((Q-A([6.5,.3,6.1]))/A([3.6,3.6,2.6]),axis=1)<1; e_ag=np.linalg.norm(Q-A(fr.H(0,8.9,1.5)),axis=1)<6.6; X[e_ag]=0; X[e_ag,nev.index('fej')]=1; ir(ru,X)
    b_=lambda n:A([v.co for v in bpy.data.objects[n].data.vertices]); kb=KDTree(1) # a bakancs a lábfejjel együtt, a szára a lábszárral
    fb=(Q[:,0]<-31)&(Q[:,1]>3.5); t=((Q-fr.BOKA_T)@((fr.TERD_T-fr.BOKA_T)/np.linalg.norm(fr.TERD_T-fr.BOKA_T))); m=fr.ss(.5,4.0,t)
    for g in ru.vertex_groups: g.remove([int(i) for i in np.nonzero(fb)[0]]) if fb.any() else None
    for i in np.nonzero(fb)[0]: ru.vertex_groups['labfej_t'].add([int(i)],float(1-m[i]) or 1e-4,'REPLACE'); ru.vertex_groups['labszar_t'].add([int(i)],float(m[i]),'REPLACE') if m[i]>0 else None
    if d1.any():
        g=ru.vertex_groups.new(name='sziv'); ii=[int(i) for i in np.nonzero(d1)[0]]; [q.remove(ii) for q in ru.vertex_groups if q.name!='sziv']; g.add(ii,1,'REPLACE')
    re_=bpy.data.objects['Reszlet']; csop={g.index:g.name for g in re_.vertex_groups}; szabad=[v.index for v in re_.data.vertices if not v.groups]; Q=A([re_.data.vertices[i].co for i in szabad]); X=atvesz(Q)
    for j,n in enumerate(nev):
        k=np.nonzero(X[:,j]>.01)[0]
        if len(k): g=re_.vertex_groups.get(n) or re_.vertex_groups.new(name=n); [g.add([szabad[i]],float(X[i,j]),'REPLACE') for i in k]
    for ob in (o,ru,re_):
        ob.parent=ar; [ob.modifiers.remove(m) for m in list(ob.modifiers)]; m=ob.modifiers.new('Csontvaz','ARMATURE'); m.object=ar; egyedul(ob); bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL',limit=4); bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL',lock_active=False)
        n=A([len(v.groups) for v in ob.data.vertices]); s=A([sum(g.weight for g in v.groups) for v in ob.data.vertices]); print(ob.name,'legtöbb hatás',int(n.max()),'súly nélkül',int((n==0).sum()),'összeg',round(float(s.min()),3),round(float(s.max()),3))
    bpy.ops.wm.save_as_mainfile(filepath=MUNKA.replace('_munka','_csontos'),compress=True)
# ---------------------------------------------------------------- 6. anyag, mozgás, részletességi szintek, export
def pbranyag(nev,tex=None,mappa=KI):
    m=bpy.data.materials.new('paciens_'+nev.lower()); m.use_nodes=True; nt=m.node_tree; b=nt.nodes['Principled BSDF']; L=nt.links
    def kep(mi,szines):
        f=os.path.join(mappa,f'paciens_{nev.lower()}_{mi}.png'); im=bpy.data.images.load(f); im.name=f'paciens_{nev.lower()}_{mi}'; im.colorspace_settings.name='sRGB' if szines else 'Non-Color'
        if tex and im.size[0]>tex: im.scale(tex,tex); im.pack()
        n=nt.nodes.new('ShaderNodeTexImage'); n.image=im; return n
    c=kep('szin',True); L.new(c.outputs[0],b.inputs['Base Color']); o=kep('orm',False); sp=nt.nodes.new('ShaderNodeSeparateColor'); L.new(o.outputs[0],sp.inputs[0]); L.new(sp.outputs[1],b.inputs['Roughness']); L.new(sp.outputs[2],b.inputs['Metallic']) if nev!='Bor' else None
    n=kep('normal',False); nm=nt.nodes.new('ShaderNodeNormalMap'); L.new(n.outputs[0],nm.inputs['Color']); L.new(nm.outputs[0],b.inputs['Normal'])
    g=bpy.data.node_groups.get('glTF Material Output') or bpy.data.node_groups.new('glTF Material Output','ShaderNodeTree')
    if not g.interface.items_tree: g.interface.new_socket('Occlusion',in_out='INPUT',socket_type='NodeSocketFloat')
    q=nt.nodes.new('ShaderNodeGroup'); q.node_tree=g; L.new(sp.outputs[0],q.inputs['Occlusion']); return m
FPS=30
def mozgasok(ar):
    """alvás (ismétlődő), térdreflex, tüsszentés, ébredés; a csontok helyi tengelyei helyett a világ tengelyei körül forgatunk"""
    egyedul(ar); ar.animation_data_create(); PB=ar.pose.bones
    def fordit(b,tengely,fok): q=PB[b]; r=q.bone.matrix_local.to_3x3(); t=r.inverted()@Vector(tengely); return Matrix.Rotation(math.radians(fok),3,t.normalized()).to_quaternion()
    def felvesz(nev,kocka,f,lep=2):
        a=bpy.data.actions.new(nev); ar.animation_data.action=a
        for k in range(0,kocka+1,lep):
            for q in PB: q.rotation_mode='QUATERNION'; q.rotation_quaternion=(1,0,0,0); q.location=(0,0,0); q.scale=(1,1,1)
            hat=f(k/FPS,k/kocka)
            for b,(forg,sk) in hat.items():
                q=PB[b]
                for t,d in forg: q.rotation_quaternion=fordit(b,t,d)@q.rotation_quaternion
                if sk is not None: q.scale=sk
            for q in PB: q.keyframe_insert('rotation_quaternion',frame=k); q.keyframe_insert('scale',frame=k)
        tr=ar.animation_data.nla_tracks.new(); tr.name=nev; tr.strips.new(nev,0,a); tr.mute=True; ar.animation_data.action=None; return a
    X,Y,Z=(1,0,0),(0,1,0),(0,0,1); s=math.sin; tp=2*math.pi; ex=tuple(fr.R[:,0]); ez=tuple(fr.R[:,2])
    ugras=lambda x,a,b,c:float(fr.ss(a,b,x)*(1-fr.ss(b,c,x)))
    def ver(t): u=(t*1.0)%1; return 1+.13*math.exp(-((u-.12)/.05)**2)+.08*math.exp(-((u-.34)/.06)**2)
    def lel(t,sebes=1): l=.5-.5*math.cos(tp*t/4*sebes); return l
    def alvas(t,p):
        l=lel(t); v=ver(t); return dict(has=([],(1+.035*l,1,1+.05*l)),mellkas=([(Y,-1.6*l)],(1,1,1)),fej=([(ez,1.2*s(tp*t/4))],None),all=([(ex,3+5*l)],None),sziv=([],(v,v,v)),felkar_k=([(Z,-.8*l)],None),ujjak_t=([(Y,-4*ugras(p,.55,.6,.7))],None),szemhej_j=([(ex,2.5*s(tp*t/4))],None))
    def rugas(t,p):
        a=alvas(t,0); k=ugras(p,.12,.3,.8); r=.25*ugras(p,.3,.42,.95); a.update(comb_k=([(Y,16*k)],None),labszar_k=([(Y,34*k-20*r)],None),labfej_k=([(Y,-14*k)],None),fej=([(ez,4*k)],None),szemhej_j=([(ex,-22*k)],None)); return a
    def tussz(t,p):
        a=alvas(t,0); be=ugras(p,.05,.45,.56); ki_=ugras(p,.52,.6,.92); a.update(fej=([(ex,-12*be+17*ki_)],None),all=([(ex,14*be+22*ki_)],None),mellkas=([(Y,-4*be+5*ki_)],None),has=([],(1+.05*be,1,1+.08*be-.03*ki_)),szemhej_j=([(ex,26*max(be,ki_))],None),ujjak_k=([(Y,14*ki_)],None),ujjak_t=([(Y,-14*ki_)],None)); return a
    def ebred(t,p):
        e=float(fr.ss(.1,.75,p)); a=alvas(t*1.6,0); a.update(szemhej_j=([(ex,-48*float(fr.ss(.0,.14,p)))],None),szem_j=([(ex,14*s(tp*p*2)*(1-e)),(tuple(fr.R[:,1]),16*s(tp*p*1.5))],None),nyak=([(Y,-9*e)],None),fej=([(ex,16*e)],None),mellkas=([(Y,-13*e)],None),has=([(Y,-12*e)],None),all=([(ex,18*e)],None),alkar_k=([(Z,-14*e)],None),felkar_t=([(Z,-10*e)],None),ujjak_k=([(Y,24*e)],None),ujjak_t=([(Y,-24*e)],None)); return a
    felvesz('alvas',120,alvas); felvesz('terdreflex',36,rugas); felvesz('tusszentes',54,tussz); felvesz('ebredes',75,ebred)
    for q in PB: q.rotation_quaternion=(1,0,0,0); q.scale=(1,1,1)
def keszit(tex=None):
    bpy.ops.wm.open_mainfile(filepath=MUNKA.replace('_munka','_csontos')); [bpy.data.objects.remove(o) for o in list(bpy.data.objects) if o.name.startswith('n_')]; bpy.context.scene.render.fps=FPS
    ar=bpy.data.objects['Paciens']; ob=[bpy.data.objects[n] for n in ('Bor','Ruha','Reszlet')]
    for o in ob:
        o.data.materials.clear(); o.data.materials.append(pbranyag(o.name,tex)); [o.data.color_attributes.remove(a) for a in list(o.data.color_attributes)]
        for p in o.data.polygons: p.use_smooth=True
    mozgasok(ar); return ar,ob
def meretez(ar,ob):
    """méterre váltás, az origó a test közepe alá, az asztal lapjára; minden objektum alaphelyzetben (0 hely, 1 méret)"""
    P_=np.concatenate([A([v.co for v in o.data.vertices]) for o in ob]); a,b=P_.min(0),P_.max(0); k=Vector(((a[0]+b[0])/2,(a[1]+b[1])/2,a[2])); T=Matrix.Scale(M_,4)@Matrix.Translation(-k)
    for o in ob: o.data.transform(T)
    ar.data.transform(T); print('méret (m)',np.round((b-a)*M_,3),'eltolás',tuple(round(x,3) for x in k)); return k
def lodok(ob):
    ki=[]
    for i,(bo,ru,re_) in enumerate(((1,1,1),(.36,.42,.42),(.10,.14,.12))):
        for o,ar_ in zip(ob,(bo,ru,re_)):
            q=o if i==0 else o.copy()
            if i: 
                q.data=o.data.copy(); bpy.context.scene.collection.objects.link(q); d=q.modifiers.new('d','DECIMATE'); d.ratio=ar_; q.modifiers.move(len(q.modifiers)-1,0); egyedul(q); bpy.ops.object.modifier_apply(modifier='d'); q.data.validate()
            ki.append((i,q))
    for i,q in ki: q.name=q.data.name=f'{q.name.split(".")[0].split("_LOD")[0]}_LOD{i}'
    return ki
def export():
    ar,ob=keszit(); meretez(ar,ob); L=lodok(ob); 
    for i in range(3): print(f'LOD{i} háromszög',sum(sum(len(p.vertices)-2 for p in q.data.polygons) for j,q in L if j==i))
    def valaszt(szint): bpy.ops.object.select_all(action='DESELECT'); ar.select_set(True); [q.select_set(True) for j,q in L if j in szint]; bpy.context.view_layer.objects.active=ar
    f=lambda n:os.path.join(KI,n)
    for t in ar.animation_data.nla_tracks: t.mute=False
    # játékhoz: külön GLB szintenként, kisebb textúrával, WebP-ben; mesterfájlok 4K-val
    valaszt((0,1,2)); bpy.ops.export_scene.fbx(filepath=f('paciens.fbx'),use_selection=True,add_leaf_bones=False,bake_anim=True,bake_anim_use_nla_strips=True,bake_anim_use_all_actions=False,path_mode='COPY',embed_textures=True,mesh_smooth_type='FACE',apply_scale_options='FBX_SCALE_ALL')
    valaszt((0,)); bpy.ops.wm.usd_export(filepath=f('paciens.usdc'),selected_objects_only=True,export_animation=False,export_armatures=True,export_materials=True,export_textures_mode='NEW',overwrite_textures=True)
    for t in ar.animation_data.nla_tracks: t.mute=True
    valaszt((0,)); bpy.ops.wm.obj_export(filepath=f('paciens.obj'),export_selected_objects=True,export_materials=True,path_mode='COPY',export_pbr_extensions=True)
    for t in ar.animation_data.nla_tracks: t.mute=False
    valaszt((0,)); bpy.ops.export_scene.gltf(filepath=f('paciens_lod0_4k.glb'),use_selection=True,export_format='GLB',export_animation_mode='NLA_TRACKS',export_image_format='WEBP',export_image_quality=88,export_tangents=False,export_influence_nb=4)
def exportj(tex='2048'):
    """a játékba szánt GLB-k: LOD0-LOD2, kisebb textúrával"""
    ar,ob=keszit(int(tex)); meretez(ar,ob); L=lodok(ob); [setattr(t,'mute',False) for t in ar.animation_data.nla_tracks]
    for i in range(3): bpy.ops.object.select_all(action='DESELECT'); ar.select_set(True); [q.select_set(True) for j,q in L if j==i]; bpy.context.view_layer.objects.active=ar; bpy.ops.export_scene.gltf(filepath=os.path.join(KI,f'paciens_lod{i}.glb'),use_selection=True,export_format='GLB',export_animation_mode='NLA_TRACKS',export_image_format='WEBP',export_image_quality=86,export_influence_nb=4)
def atszin():
    """csak a bőr színtérképe újra (a forma, az UV és a többi térkép marad)"""
    from skimage.io import imsave
    betolt(); T=TEX; S=bpy.context.scene; S.render.engine='CYCLES'; S.cycles.samples=1; S.render.bake.margin=10; n=bpy.data.objects['n_test']; D=fr.epit(FINOM); _,_,jo=legnagyobb(D['W'],D['F']); C=np.clip(D['C'][jo],0,1); n.data.color_attributes['szin'].data.foreach_set('color',np.c_[C,np.ones(len(C))].astype(np.float32).ravel()); m=sutoanyag('s'); n.data.materials.clear(); n.data.materials.append(m); c=bpy.data.objects['Bor']; mc=sutoanyag('c'); c.data.materials.clear(); c.data.materials.append(mc); kn=mc.node_tree.nodes.new('ShaderNodeTexImage'); mc.node_tree.nodes.active=kn; im=bpy.data.images.new('x',T,T,float_buffer=True); im.colorspace_settings.name='Non-Color'; kn.image=im; [ag(q,'szin') for q in (m,mc)]
    bpy.ops.object.select_all(action='DESELECT'); n.select_set(True); c.select_set(True); bpy.context.view_layer.objects.active=c; bpy.ops.object.bake(type='EMIT',use_selected_to_active=True,cage_extrusion=.3,max_ray_distance=.9); a=np.empty(T*T*4,np.float32); im.pixels.foreach_get(a); v=a.reshape(T,T,4)[::-1,:,:3]; imsave(os.path.join(KI,'paciens_bor_szin.png'),(np.clip(np.where(v<=.0031308,v*12.92,1.055*np.maximum(v,1e-9)**(1/2.4)-.055),0,1)*255+.5).astype(np.uint8),check_contrast=False)
def nezet(*mik):
    """ellenőrző képek a kész, sütött modellről: nezet fent|hat|elol|hatul|kozeli|far|arc|<mozgás>:<kocka>"""
    ar,ob=keszit(2048 if 'arc' not in mik else 4096); S=bpy.context.scene; S.render.engine='CYCLES'; S.cycles.samples=14; S.cycles.use_denoising=True; S.view_settings.view_transform='AgX' if 0 else 'Khronos PBR Neutral'; S.world=bpy.data.worlds.new('w'); S.world.use_nodes=True; S.world.node_tree.nodes['Background'].inputs[0].default_value=(.72,.82,.9,1); S.world.node_tree.nodes['Background'].inputs[1].default_value=.55
    K=dict(fent=((-3,0,90),(-3,0,0),90),hat=((-3,0,-90),(-3,0,0),90),elol=((-3,-90,14),(-3,0,4),90),hatul=((-3,90,14),(-3,0,4),90),arc=((19,-30,52),(20.5,6,6),30),kez=((20,-50,34),(24,-19,2),26),lab=((-52,-18,38),(-34,1,4),32))
    lam=bpy.data.lights.new('l','SUN'); lam.energy=3.2; lam.angle=.12; lo=bpy.data.objects.new('l',lam); S.collection.objects.link(lo)
    for mi in mik:
        nz,_,mo=mi.partition('@'); c,t,w=K[nz]; c,t=Vector(c),Vector(t); cd=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cd); S.collection.objects.link(co); co.location=c; d=(t-c).normalized(); up=Vector((0,1,0)) if abs(d.z)>.95 else Vector((0,0,1)); r=d.cross(up).normalized(); co.rotation_euler=Matrix((r,r.cross(d),-d)).transposed().to_euler(); cd.type='ORTHO'; cd.ortho_scale=w; cd.clip_end=400; S.camera=co
        lo.rotation_euler=(-d+r*.55+r.cross(d)*.8).to_track_quat('Z','Y').to_euler()
        for tr in ar.animation_data.nla_tracks: tr.mute=not mo or tr.name!=mo.split(':')[0]
        S.frame_set(int(mo.split(':')[1]) if mo else 0); S.render.resolution_x,S.render.resolution_y=960,540; S.render.filepath=os.path.join(KI,'nezet_'+mi.replace('@','_').replace(':','_')+'.png'); bpy.ops.render.render(write_still=True)
def ellenor():
    """az exportált fájlok visszatöltve: tényleg az van-e bennük, aminek lennie kell"""
    for f,be in (('paciens_lod0.glb','gltf'),('paciens_lod1.glb','gltf'),('paciens_lod2.glb','gltf'),('paciens.fbx','fbx'),('paciens.usdc','usd'),('paciens.obj','obj')):
        u=os.path.join(KI,f); bpy.ops.wm.read_factory_settings(use_empty=True); [bpy.ops.preferences.addon_enable(module=a) for a in ('io_scene_fbx','io_scene_gltf2')]
        dict(gltf=lambda:bpy.ops.import_scene.gltf(filepath=u),fbx=lambda:bpy.ops.import_scene.fbx(filepath=u),usd=lambda:bpy.ops.wm.usd_import(filepath=u),obj=lambda:bpy.ops.wm.obj_import(filepath=u))[be]()
        bpy.context.view_layer.update(); ms=[o for o in bpy.data.objects if o.type=='MESH' and not o.name.startswith('Icosphere')]; mz=[o for o in ms if '_LOD1' not in o.name and '_LOD2' not in o.name] if f.endswith('fbx') else ms; B=A([o.matrix_world@Vector(c) for o in mz for c in o.bound_box]); d=B.max(0)-B.min(0); ar=[o for o in bpy.data.objects if o.type=='ARMATURE']
        print('ELL',f,'%.1f MB'%(os.path.getsize(u)/1e6),'háromszög',sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in mz),'méret m',np.round(d,2),'alja',round(float(B.min(0)[2]),3),'csont',sum(len(a.data.bones) for a in ar),'mozgás',sorted(a.name for a in bpy.data.actions)[:6],'kép',len([i for i in bpy.data.images if i.size[0]]),'UV',all(o.data.uv_layers for o in ms),flush=True)
A=np.array
if __name__=='__main__': globals()[sys.argv[1]](*sys.argv[2:])
