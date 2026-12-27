"""A Páciens a játékban: a pálya mezőinek helye, a sütött test és a műtőasztal. A test a paciens_modell.py kész, négyzethálós modellje.
Futtatás (előtte a paciens_modell.py lépései): .venv-blender/bin/python art/labor/paciens_palya.py terkep | test [méret] [minta] [Bor|Ruha|Reszlet] | asztal [méret] [minta] [agy|terem|kellek|ossze] | kep egesz|fej|agy|has|lab|kar [nagy]
terkep: src/display/palyaadat.ts. test: a fény a testre sütve (ki/paciens/jatek_*.npy, nyers fény). asztal: a díszlet sütött modellje. A kettőből a paciens_osszerak.py rakja össze a játék modelljeit.
"""
import sys,math,random,json,os; sys.path.insert(0,__file__.rsplit('/',1)[0])
import bpy
mod=sys.argv[1]; nagy='nagy' in sys.argv; arg=lambda i,d: int(sys.argv[i]) if len(sys.argv)>i else d
import paciens_modell as pm, paciens_test as fr
# a modell elkészítése és elmentése, majd beemelés a díszletbe
F=os.path.join(pm.KI,'_kesz.blend')
if not os.path.exists(F): pm.keszit(); bpy.ops.wm.save_as_mainfile(filepath=F)
from lib import *; import lib; import hatter as h; from hatter import *; import tabla as T_; from props import eyeball
import numpy as np
from mathutils.bvhtree import BVHTree
S=reset(); lib.S=S; P=hpal(); W=P['CER']; ink=P['INK']; rnd=random.Random(5)
with bpy.data.libraries.load(F) as (a,b): b.objects=['Paciens','Bor','Ruha','Reszlet']
for o in b.objects: S.collection.objects.link(o)
ar=bpy.data.objects['Paciens']; mz=next((x.split('=')[1] for x in sys.argv if x.startswith('mozg=')),'alvas:30'); 
for t in ar.animation_data.nla_tracks: t.mute=t.name!=mz.split(':')[0]
S.frame_set(int(mz.split(':')[1])); bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get()
def bv(n): o=bpy.data.objects[n].evaluated_get(dg); m=o.to_mesh(); r=BVHTree.FromPolygons([v.co.copy() for v in m.vertices],[tuple(p.vertices) for p in m.polygons]); o.to_mesh_clear(); return r
borfa=bv('Bor'); fak=[borfa,bv('Ruha')]
CERNA=mat('f_cerna','#1d161a',.7); GOMB=mat('f_gomb','#f4efe2',.32,coat=.5); GOMBK=mat('f_gombk','#2f8fd8',.25,coat=.6); SOT=mat('f_sotetgomb','#1d2a33',.35,coat=.5); VAS=mat('f_vas','#a9b0b5',.36,1); CSONT=mat('f_csont','#ece2c8',.5)
def fel(x,y,csakbor=False):
    best=None
    for f in ([borfa] if csakbor else fak):
        q=f.ray_cast(Vector((x,y,40)),Vector((0,0,-1)))
        if q[0] is not None and (best is None or q[0].z>best[0].z): best=q
    return (best[0],best[1]) if best else (Vector((x,y,-1.8)),Vector((0,0,1)))
def H(x,y,z=0): return Vector(fr.H(x,y,z))
ez=Vector(fr.R[:,2]); ey=Vector(fr.R[:,1]); ex=Vector(fr.R[:,0])
def HP(x,y): q=borfa.ray_cast(H(x,y,20),-ez); return (q[0],q[1]) if q[0] is not None else (H(x,y,6),ez)
def tengely(n,t): n=n.normalized(); t=(t-n*t.dot(n)).normalized(); return Matrix((t,n.cross(t),n)).transposed()
def fok(M): return tuple(math.degrees(a) for a in M.to_euler())
def szovet(name,c1,c2,sc=5.5): return mat(name,c1,.85)
# ------------------------------------------------------------------ a mezők helye
def men(pts,d=2.3,kezd=0):
    out=[]; r=kezd
    for a,b in zip(pts,pts[1:]):
        a,b=np.array(a[:2],float),np.array(b[:2],float); L=np.linalg.norm(b-a)
        while r<=L+1e-6: out.append(tuple(a+(b-a)*r/L)); r+=d
        r-=L
    return out
def sav(va,ko,cs,o,tul):
    """két sáv a karon: o = a tengelytől mért távolság; vissza: kifelé és befelé vezető pontok"""
    va,ko,cs=[np.array(v[:2]) for v in (va,ko,cs)]; u1=(ko-va)/np.linalg.norm(ko-va); u2=(cs-ko)/np.linalg.norm(cs-ko); n1,n2=[np.array([-u[1],u[0]]) for u in (u1,u2)]; nm=(n1+n2)/(1+n1@n2)
    f=lambda s:[va+u1*1.4+n1*s,ko+nm*s,cs+u2*tul+n2*s]; return f(o),f(-o),cs+u2*(tul+2.2)
L_=men([(-37.2,-7.6),fr.BOKA_K+(.6,-.2,0),fr.TERD_K,(-14.0,-5.8)])
A=list(L_); YY=[-5.75+i*2.3 for i in range(6)]
for k in range(4):
    x=-11.5+k*2.95; A+=[(x,y) for y in (YY if k%2==0 else YY[::-1])]
    if k<3: A.append((x+1.47,7.75 if k%2==0 else -7.75))
A+=[(-.55,-7.3),(1.75,-7.5),(4.05,-7.6)]
K1=[(6.4,-7.5),(8.7,-7.2),(11.0,-6.3)]
b,k,v=sav(fr.VALL_K,fr.KONY_K,fr.CSUK_K,1.6,1.4); KAR1=men(k)+[tuple(v)]+men(b)[::-1]
B=[(12.7,-4.4),(12.3,-2.1),(11.9,.2),(11.5,2.5),(10.5,4.6),(8.9,6.4)]
K2=[(10.9,7.6)]
b,k,v=sav(fr.VALL_T,fr.KONY_T,fr.CSUK_T,1.6,1.4); KAR2=men(b)+[tuple(v)]+men(k)[::-1]
FEJ=[(-6.3,-4.4),(-6.5,-2.1),(-6.3,.3),(-5.9,2.6),(-4.4,4.9),(-2.2,5.3),(0,5.4),(2.2,5.3),(4.3,5.1)]
SZ=dict(A=A,K1=K1,R1=KAR1,B=B,K2=K2,R2=KAR2,C=FEJ)
nL=len(L_)
def hely(k,i): x,y=SZ[k][i][:2]; return HP(x,y) if k=='C' else fel(x,y)
def lapos(k,i): # kicsit a néző felé simított normális
    p,n=hely(k,i); q=[]; 
    for dx,dy in ((.8,0),(-.8,0),(0,.8),(0,-.8)):
        a=HP(SZ[k][i][0]+dx,SZ[k][i][1]+dy) if k=='C' else fel(SZ[k][i][0]+dx,SZ[k][i][1]+dy); q.append(a[0])
    m=(q[0]-q[1]).cross(q[2]-q[3]); m=m if m.z>0 else -m; m=(m.normalized()+Vector((0,-.15,.55))).normalized(); z=max(a.dot(m) for a in q+[p]); return p+m*max(0,(z-p.dot(m))*.75),m
M_=json.load(open(os.path.join(pm.KI,'mezok.json')))   # a src/shared/palya.ts mezői, `npx tsx art/labor/paciens_mezok.ts` írja
SOR=[(k,i) for k in SZ for i in range(len(SZ[k]))]
def gomb(m):
    """a gomb és a fonal a játékban élő tárgy: itt csak a helye alá vet lágy árnyékot"""
    p,n=lapos(*SOR[m['hely']]); r=1.45 if 'palm' in m else 1
    with grp('gomb',loc=p+n*.02,rot=fok(tengely(n,Vector((1,0,0)))),scale=(.78,.78,1)): lathe('g',[(0,-.35),(1.08*r,-.35,.05),(1.12*r,.12,.12),(1.02*r,.30,.10),(0,.24)],GOMBK if 'part' in m or 'palm' in m else GOMB,n=40)
for m in M_['mezok']: gomb(m)
def fonal(i,j):
    a,b=[lapos(*SOR[M_['mezok'][q]['hely']]) for q in (i,j)]; L=(b[0]-a[0]).length; tube('ut',[tuple(a[0]),tuple((a[0]+b[0])/2+a[1]*(.16+.03*L)),tuple(b[0])],.16,GOMB,smooth=False,bres=2)
for i,j in M_['ut']: fonal(i,j)
# ------------------------------------------------------------------ díszlet: éjféli műtét
# A meleg műtőlámpa csak az asztalt éri el. A terem sötét, zöld lé, gyertya, tök és a viharos ablak világítja, így a test és rajta a pálya a legfényesebb.
Z,ZF,ZP=-1.95,-36,-10.5   # a matrac teteje, a padló és a munkapult a fal előtt
BO=mat('f_bor','#6b1220',.33,coat=.45); BO2=mat('f_borgomb','#8a1a2a',.28,coat=.5); AC=mat('f_acel','#9fb0ba',.3,1); ACS=mat('f_acelsotet','#33434d',.42,.9); REZ=mat('f_rez','#d08a48',.26,1); VOR=mat('f_vorosrez','#c4602f',.28,1); FA=mat('f_fa','#6b3f22',.45,coat=.2); FAS=mat('f_fasotet','#2b1a16',.4,coat=.3)
CS1=mat('f_csempe1','#125058',.12,coat=.6); CS2=mat('f_csempe2','#0a2a33',.14,coat=.6); CS3=mat('f_csempe3','#0e3f47',.14,coat=.6); FUG=mat('f_fuga','#04100f',.9); VAK=mat('f_vakolat','#16282e',.85); PORC=mat('f_porcelan','#e8e2d2',.18,coat=.6); GUM=mat('f_gumi','#c23b34',.5); FEK=mat('f_fekete','#121519',.35,coat=.4)
GYERTYA=mat('f_gyertya','#f0dfb8',.45,sss=.35); LANG=mat('f_lang','#ffb347',.5,emit=14); TOK=mat('f_tok','#e0661a',.35,coat=.35); SZAR=mat('f_szar','#5f6b2f',.7); TOKF=mat('f_tokfeny','#ffb62e',.5,emit=9); LE=mat('f_le','#5dff2e',.3,emit=5); KKL=mat('f_kek','#58c8ff',.3,emit=6); PIR=mat('f_piros','#ff3b2e',.3,emit=6); SAR=mat('f_sarga','#ffd23a',.3,emit=5); PAP=mat('f_papir','#e9dcbb',.8); CSO=mat('f_csont2','#e8dbb8',.4,coat=.2); HUSOS=mat('f_agyhus','#e88f9c',.25,coat=.5)
P['G']=glass('f_uveg',tint=(.95,1,.97),edge=(.45,.85,.75)); P['CER']=PORC
UJ={}   # név -> tárgyak: ezek külön, névvel kerülnek a játékba, mert mozognak vagy világítanak
def elo(nev,*o): UJ.setdefault(nev,[]).extend(o); return o[0]
def pont(loc,szin,ero,r=1.2): l=bpy.data.lights.new('p','POINT'); l.energy=ero; l.color=lin(szin); l.shadow_soft_size=r; o=bpy.data.objects.new('p',l); S.collection.objects.link(o); o.location=loc; return o
# --- ágy: steppelt bőr, acélkeret, rézsarkok
def rrtav(x,y,w,d,R):
    """távolság a lekerekített téglalap szélétől, befelé pozitív"""
    qx,qy=np.abs(x)-(w/2-R),np.abs(y)-(d/2-R); return R-(np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0))
AW,AD,AR=94,56,6; LANCSZEM=[(-3.0,30.6),(-29.5,-30.6)]   # itt fogják a bilincsek láncai az ágyat
def matrac(nx,ny,reszlet,nev):
    x,y=np.meshgrid(np.linspace(-AW/2,AW/2,nx),np.linspace(-AD/2,AD/2,ny)); e=rrtav(x,y,AW,AD,AR); z=-2.2*(1-np.sqrt(np.clip(1-(1-np.clip(e,0,2.2)/2.2)**2,0,1)))
    if reszlet:
        s=8.0; u,v=x/s+y/s,x/s-y/s; du,dv=np.abs(u-np.round(u)),np.abs(v-np.round(v)); szel=np.clip((e-1.5)/3,0,1)
        z=z+szel*(.55-.62*np.exp(-(np.minimum(du,dv)/.055)**2)-.75*np.exp(-((du**2+dv**2)/.018))+.25*np.sqrt(np.clip(du*dv,0,1))) -.35*np.exp(-((e-1.9)/.22)**2)
    me=bpy.data.meshes.new(nev); f=[(j*nx+i,j*nx+i+1,(j+1)*nx+i+1,(j+1)*nx+i) for j in range(ny-1) for i in range(nx-1) if max(e[j,i],e[j,i+1],e[j+1,i],e[j+1,i+1])>-.05]
    me.from_pydata(np.c_[x.ravel()-3,y.ravel(),z.ravel()+Z].tolist(),[],f); [setattr(q,'use_smooth',True) for q in me.polygons]; return add(nev,me,m=BO)
with grp('agy_'):
    matrac(560,340,True,'matrac'); s_=8.0
    for i in range(-14,15):
        for j in range(-14,15):
            x,y=(i+j)*s_/2,(i-j)*s_/2
            if rrtav(x,y,AW,AD,AR)>3.5: ball('bgomb',.62,BO2,seg=16,loc=(x-3,y,Z-.25),scale=(1,1,.55))
    stack('keret',rr(AW+7,AD+7,AR+3.5,16),[(6,-6),(0,-6,.6),(0,-2.0,.9),(1.6,-2.0,.4),(2.4,-3.1,.3),(6,-3.1)],AC,loc=(-3,0,Z)); stack('szegely',rr(AW+7.4,AD+7.4,AR+3.7,16),[(1,-4.9),(0,-4.8,.1),(0,-3.6,.1),(1,-3.5)],REZ,loc=(-3,0,Z))
    for sx in (-1,1):
        for sy in (-1,1): cs('szegecs',[(0,-1.95),(1.0,-1.95),(.85,-1.6,.2),(0,-1.45)],REZ,n=24,loc=(-3+sx*(AW/2+.6),sy*(AD/2+.6),Z))
    for i in range(11):
        for sy in (-1,1): cs('szeg',[(0,-1.98),(.5,-1.95,.1),(.35,-1.7,.1),(0,-1.65)],REZ,n=14,loc=(-43+i*8,sy*(AD/2+1.0),Z))
    for x,y in LANCSZEM: torus('szem',1.1,.3,REZ,n=28,k2=8,loc=(x,y,Z-1.0))
with grp('allvany_'): cyl('oszlop',9,26,ACS,b=.6,n=40,loc=(-3,0,ZF)); slab('lab',60,34,3,5,.8,ACS,loc=(-3,0,ZF)); slab('alj',84,46,2,5,.5,ACS,loc=(-3,0,Z-8.4))
# --- terem: padló, falak, munkapult
def csempek(nev,o,u,v,n,du,dv,fug,mats,suly,mag=.35,seed=1):
    """csempézett sík: o a sarka, u és v az élei"""
    r=random.Random(seed); u,v,n_=Vector(u),Vector(v),Vector(n); nu,nv=round(u.length/du),round(v.length/dv); eu,ev=u/nu,v/nv; bm=[bmesh.new() for _ in mats]
    for i in range(nu):
        for j in range(nv):
            k=suly(i,j,r); c=Vector(o)+eu*(i+.5)+ev*(j+.5); M=Matrix((eu.normalized(),ev.normalized(),n_)).transposed().to_4x4(); M.translation=c+n_*(-mag/2+r.uniform(-.03,.03)); bmesh.ops.create_cube(bm[k],size=1,matrix=M@Matrix.Rotation(r.uniform(-.012,.012),4,'X')@Matrix.Rotation(r.uniform(-.012,.012),4,'Y')@Matrix.Diagonal((eu.length-fug,ev.length-fug,mag,1)))
    for b,m in zip(bm,mats): me=bpy.data.meshes.new(nev); b.to_mesh(me); b.free(); q=add(nev,me,m=m); w=q.modifiers.new('b','BEVEL'); w.width=.16; w.segments=2; w.harden_normals=True
    a=[Vector(o),Vector(o)+u,Vector(o)+u+v,Vector(o)+v]; me=bpy.data.meshes.new('fuga'); me.from_pydata([tuple(q-n_*.18) for q in a],[],[(0,1,2,3)]); add('fuga',me,m=FUG)
FX0,FX1,FY0,FY1=-116,96,-84,62; HX=(30,84); HZ=(-4,38)   # a padló széle, az ablak helye a hátsó falon
with grp('terem_'):
    csempek('padlo',(FX0,FY0,ZF),(FX1-FX0,0,0),(0,FY1-FY0,0),(0,0,1),10,10,.35,[CS1,CS2],lambda i,j,r:(i+j)%2)
    csempek('hatfal',(FX0,FY1,ZF),(FX1-FX0,0,0),(0,0,54),(0,-1,0),7,3.6,.3,[CS1,CS3,CS2],lambda i,j,r:2 if j in(12,13) else (0 if r.random()<.55 else 1),seed=2)
    csempek('jobbfal',(FX1,FY1,ZF),(0,FY0-FY1,0),(0,0,54),(-1,0,0),7,3.6,.3,[CS1,CS3,CS2],lambda i,j,r:2 if j in(12,13) else (0 if r.random()<.55 else 1),seed=3)
    boxes('vakolat',[((FX0+FX1)/2,FY1+.3,34,FX1-FX0,.6,32),(FX1+.3,(FY0+FY1)/2,34,.6,FY1-FY0,32)],VAK); boxes('lec',[((FX0+FX1)/2,FY1-.5,18.4,FX1-FX0,1.2,1.3),(FX1-.5,(FY0+FY1)/2,18.4,1.2,FY1-FY0,1.3)],FAS,bev=.3)
    slab('pultlap',150,25,1.6,1.2,.35,FAS,loc=(-38,49,ZP-1.6)); boxes('pultlec',[(-38,36.4,ZP-.8,150,.3,.5)],REZ); boxes('pulttest',[(-38,51,(ZF+ZP)/2-1,146,20,ZP-ZF-2)],FAS)
    for i in range(9): boxes('fiok',[(-103+i*16.2,40.9,ZP-7,14.6,.6,8.4),(-103+i*16.2,40.9,ZP-17.4,14.6,.6,10.6)],FA,bev=.35); ball('fgomb',.8,REZ,seg=14,loc=(-103+i*16.2,40.2,ZP-7)); ball('fgomb',.8,REZ,seg=14,loc=(-103+i*16.2,40.2,ZP-14.5))
# --- kellékek
def tok(x,y,z,s_,r=0,don=-20):
    """vigyorgó töklámpás; a fénye a szeme és a szája mögül jön"""
    with grp('tok',loc=(x,y,z+.35*s_),rot=(don,0,r),scale=s_):
        n,m=72,28; ru=lambda a:1-.13*(1-abs(math.sin(a*5)))**2.2; sug=lambda a,b:(3*math.cos(b)*ru(a),2.35*math.sin(b))
        loft('tok',[[(sug(6.283*i/n,b)[0]*math.cos(6.283*i/n),sug(6.283*i/n,b)[0]*math.sin(6.283*i/n),2.3+sug(6.283*i/n,b)[1]-.35*math.exp(-((1.57-abs(b))/.3)**2)*(1 if b>0 else -1)) for i in range(n)] for b in [-1.5+3.0*j/m for j in range(m+1)]],TOK); tube('szar',[(0,0,4.3),(.1,.05,5.0),(.5,.2,5.6)],.42,SZAR,radii=[1.2,.9,.8])
        def folt(poly): # az arc darabjai a tök felszínére simulnak
            bm=bmesh.new(); c=(sum(p[0] for p in poly)/len(poly),sum(p[1] for p in poly)/len(poly)); N_=8; ringek=[]; pts=[]
            for a,b in zip(poly,poly[1:]+poly[:1]): pts+=[(a[0]+(b[0]-a[0])*k/6,a[1]+(b[1]-a[1])*k/6) for k in range(6)]
            for j in range(N_+1): ringek.append([bm.verts.new((lambda a,b:(sug(a,b)[0]*1.012*math.cos(a),sug(a,b)[0]*1.012*math.sin(a),2.3+sug(a,b)[1]*1.012))(-math.pi/2+(c[0]+(p[0]-c[0])*j/N_),(c[1]+(p[1]-c[1])*j/N_))) for p in pts])
            for a,b in zip(ringek[1:],ringek[2:]): [bm.faces.new((a[i],a[(i+1)%len(a)],b[(i+1)%len(a)],b[i])) for i in range(len(a))]
            bm.faces.new(ringek[1]); bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]); me=bpy.data.meshes.new('f'); bm.to_mesh(me); bm.free(); add('f',me,m=TOKF)
        folt([(-.55,.18),(-.18,.22),(-.32,.62)]); folt([(.18,.22),(.55,.18),(.32,.62)]); folt([(-.09,.02),(.09,.02),(0,.2)]); folt([(-.7,-.08),(-.42,-.2),(-.32,-.08),(-.2,-.22),(.02,-.24),(.1,-.1),(.22,-.22),(.42,-.2),(.7,-.08),(.45,-.42),(.2,-.52),(.08,-.38),(-.06,-.53),(-.4,-.44)])
        a=math.radians(r); pont((x+math.sin(a)*5*s_,y-math.cos(a)*5*s_,z+2.4*s_),'#ff9a2e',900*s_*s_,1.6*s_)
def gyertya(x,y,z,m,r=.9):
    """a láng a játékban élő: helyét a kellékek közt a LANGOK lista adja tovább"""
    with grp('gy',loc=(x,y,z-.05)):
        cs('gy',[(0,0),(r*1.7,0,.1),(r*1.5,.25,.1),(r*1.05,.45,.1),(r,m,.18),(r*.75,m-.1),(0,m-.2)],GYERTYA,n=32); u=random.Random(int(x*7+y))
        for i in range(5): a=i*1.4+x; l=u.uniform(.3,.7)*m; tube('cs',[(r*1.0*math.cos(a),r*1.0*math.sin(a),m-.1),(r*1.04*math.cos(a),r*1.04*math.sin(a),m-l*.5),(r*1.04*math.cos(a),r*1.04*math.sin(a),m-l)],.17,GYERTYA,radii=[.8,.9,1.3])
        tube('kanoc',[(0,0,m-.3),(.05,0,m+.35)],.06,ink)
    LANGOK.append((x,y,z+m+.75)); pont((x,y,z+m+1.4),'#ffab4a',620,.5)
LANGOK=[]
def tekercs(x,y,z,m,s_=1):
    """Tesla-torony"""
    with grp('tek',loc=(x,y,z),scale=s_):
        cs('talp',[(0,0),(3.6,0,.15),(3.6,1,.2),(2.4,1.5,.2),(0,1.5)],FAS,n=48); cs('talpp',[(3.4,.35),(3.72,.35,.05),(3.72,.7,.05),(3.4,.7)],REZ,n=48); cs('osz',[(1.25,1.4),(1.25,m),(0,m)],PORC,n=32); N_=int((m-2.2)*5); tube('spir',[(1.42*math.cos(a*.5),1.42*math.sin(a*.5),1.8+(m-2.6)*a/(N_*12.57)) for a in range(int(N_*12.57)+1)],.13,VOR,smooth=False,bres=1); cs('gallr',[(1.2,m-.5),(2.0,m-.4,.1),(2.0,m-.1,.1),(1.2,m)],REZ,n=32); torus('gyuru',2.7,1.0,AC,n=56,loc=(0,0,m+.7)); ball('g',1.25,AC,loc=(0,0,m+1.8),seg=32); cs('csucs',[(.4,m+2.8),(.1,m+4.2,.05),(0,m+4.3)],REZ,n=16)
    return (x,y,z+(m+3.6)*s_)
def uvegkad(nev,x,y,z,r,h,szint,le=LE,talp=True):
    """rézabroncsos üveghenger világító lével; a lé külön darab, mert a játékban hullámzik és bugyog"""
    with grp('kad',loc=(x,y,z)):
        cs('talp',[(0,0),(r+.9,0,.2),(r+.9,.9,.3),(r+.2,1.5,.2),(0,1.5)],FAS,n=56); cs('abr',[(r-.1,1.4),(r+.35,1.4,.1),(r+.35,2.2,.1),(r-.1,2.2)],REZ,n=56); cs('fal',[(r-.25,1.5),(r,1.5),(r,h),(r-.25,h)],P['G'],n=48); cs('abr2',[(r-.3,h-.4),(r+.35,h-.4,.1),(r+.35,h+.5,.1),(r-.3,h+.5)],REZ,n=56)
        for i in range(8): a=6.283*i/8; ball('szeg',.26,REZ,seg=10,loc=((r+.35)*math.cos(a),(r+.35)*math.sin(a),1.8))
        elo('le_'+nev,cs('lev',[(0,1.6),(r-.3,1.6,.3),(r-.3,szint,.05),(0,szint)],le,n=40))
with grp('kellek_'):
    KH=[tekercs(37,45,ZP,17,1.05),tekercs(55,41.5,ZP,14,1.05)]
    # agy a zöld lében: innen megy a cső a távoli karba
    uvegkad('agy',-13,43.5,ZP,5.2,15,12.6)
    with grp('agyh',loc=(-13,43.5,ZP+7.2),rot=(0,0,-20)):
        for s_ in (-1,1):
            q=ball('agyf',2.6,HUSOS,seg=48,loc=(s_*1.35,0,0),scale=(.86,1.25,.95))
            for v in q.data.vertices: c=v.co*.75; v.co*=1+.09*math.sin(c.x*4+2.5*math.sin(c.y*3.1)+1.7*math.sin(c.z*3.7))
        tube('torzs',[(0,.4,-1.6),(.1,.8,-3.2),(-.2,.6,-4.8)],.6,HUSOS,radii=[1.3,.9,.4])
    cs('fedel',[(0,0),(5.5,0,.2),(5.4,.9,.4),(2.2,1.6,.4),(1.4,2.6,.2),(0,2.7)],REZ,n=56,loc=(-13,43.5,ZP+15.4))
    for i in range(3): preparatum(P,('szemek','fogsor','hal')[i],loc=(-34+i*6.2,46+.8*i,ZP),scale=1.45,le='LQ')
    kemcsotarto(P,n=5,loc=(1.5,41.6,ZP),scale=1.25); gomblombik(P,3.2,3.4,loc=(12,46.5,ZP),scale=1.2); erlenmeyer(P,1.25,loc=(20.5,42.4,ZP),dugo=False); reagens(P,'TRUTYI','NE RÁZD',loc=(26.5,49,ZP),scale=1.5)
    for i,(h_,w_,sz) in enumerate(((10,1.8,'#7a1f2b'),(11.5,2.3,'#1f4f5a'),(9.4,1.6,'#6b4a1f'),(10.6,2.6,'#4a2a63'),(11,1.7,'#23431f'))): boxes('konyv',[(-73+i*2.7,48,ZP+h_/2,w_,7.4,h_)],mat('f_kv%d'%i,sz,.5),bev=.2); boxes('kcs',[(-73+i*2.7,44.25,ZP+h_*q_,w_*.96,.12,.35) for q_ in (.18,.82)],REZ)
    # vezérlőpult: műszerek, kapcsolókar, lámpák
    with grp('pultgep',loc=(-55,46,ZP)):
        slab('doboz',21,9,11,1.2,.5,ACS); boxes('elol',[(0,-4.55,6,19,.3,9)],FEK,bev=.12)
        for i in range(3):
            x=-6.2+i*4.4
            with grp('m',loc=(x,-4.75,7.6),rot=(90,0,0)):
                cs('per',[(1.75,0),(2.0,.1,.1),(1.9,.6,.1),(1.6,.55)],REZ,n=40); cs('lap',[(0,.15),(1.7,.15)],PORC,n=36); [boxes('o',[(1.25*math.cos(math.radians(a)),1.25*math.sin(math.radians(a)),.2,.5,.1,.04,a)],FEK) for a in range(-30,211,30)]; boxes('mut',[(.45*math.cos(1.0+i*.8),.45*math.sin(1.0+i*.8),.26,1.3,.14,.05,math.degrees(1.0+i*.8))],PIR); cs('kp',[(0,.2),(.24,.35,.05),(0,.4)],REZ,n=16)
        for i in range(6): elo('jelzo',ball('lampa',.42,(PIR,SAR,LE)[i%3],seg=14,loc=(-8+i*2.1,-4.9,4.2)))
        for i in range(5): boxes('kapcs',[(-8+i*2.1,-4.85,2.4,.5,.4,1.2)],AC,bev=.1)
        tube('kar',[(7.4,-5,2.5),(7.4,-7.6,5.4)],.35,AC,smooth=False); ball('karg',.95,GUM,loc=(7.4,-7.9,5.8),seg=24)
    for x,y,m,r in ((-88,44,7,1.1),(-85,41,4.6,1.0),(-81.6,43.6,3.2,1.0),(31,40.6,4.4,1.0),(17,40.2,2.6,.9)): gyertya(x,y,ZP,m,r)
    # koponya gyertyával
    with grp('kop',loc=(-97,43,ZP),rot=(0,0,24),scale=1.3):
        q=ball('kop',2.7,CSO,seg=48,loc=(0,.3,3.7),scale=(.86,1.05,.92)); ball('arc',1.7,CSO,seg=32,loc=(0,-1.3,2.4),scale=(1,.9,.95)); [ball('ur',.78,FEK,seg=20,loc=(s_*.92,-2.5,3.3),scale=(1,.55,1.05)) for s_ in (-1,1)]; ball('orr',.42,FEK,seg=12,loc=(0,-2.9,2.3),scale=(.7,.5,1)); boxes('fogak',[(-.9+i*.36,-2.7,1.15,.3,.4,.8) for i in range(6)],CSO,bev=.08)
    tok(72,42,ZP,1.7,-10,-6)
    # az ágyon: műszertálca, kalapács, fecskendő, tökök, gyertyák, cédula a lábujjon
    with grp('tal',loc=(-8.5,-20.6,Z),rot=(0,0,3)):
        slab('talca',17,8.6,.7,1.3,.3,AC); slab('talcab',15.6,7.2,.2,1.0,.05,ACS,loc=(0,0,.62)); szike(P,L=9,loc=(-1.5,1.6,1.0),rot=(0,0,8)); csipesz(P,L=8,loc=(1.5,-1.5,1.0),rot=(0,0,-6)); tube('tu',[(-6.4,-2,.95),(-5.2,-.3,.95),(-5.9,1.8,.95)],.14,AC); ollo(P,L=9,loc=(4.6,.6,1.0),rot=(0,0,64))
    with grp('kal',loc=(-23.5,-19.5,Z+.7),rot=(0,0,-162)):
        with grp('ny',rot=(0,90,0)): cs('nyel',[(0,0),(.5,0,.2),(.36,3,1),(.4,9,.3),(0,9)],FA,n=24)
        with grp('f',loc=(9,0,0),rot=(90,0,0)): lathe('fej',[(0,-2.1),(1.15,-2.1,.3),(.85,0),(1.15,2.1,.3),(0,2.1)],GUM,n=48); cs('gy',[(1.0,-.5),(1.12,-.4,.05),(1.12,.4,.05),(1.0,.5)],REZ,n=32)
    fecskendo(P,loc=(37.5,-13,Z+.2),rot=(0,0,-34),scale=1.35)
    tok(-43.2,-20.6,Z,1.25,-20); tok(-35.6,-22.8,Z,.85,16); gyertya(-29.6,-23.2,Z,3.0,.85); gyertya(-44.6,21.5,Z,4.6,1); gyertya(-41.4,24,Z,2.8,.9); gyertya(38.6,23.4,Z,3.6,1); gyertya(41.5,20.4,Z,5.2,1)
    lab=Vector(fr.epit(.2)['ujj'][10][:3])   # az öregujj
    with grp('ced',loc=(-43.4,-10.2,Z+.35),rot=(4,-6,72)):
        slab('ced',7.2,4.2,.16,.5,.05,PAP); torus('lyuk',.42,.12,REZ,n=24,k2=6,loc=(2.8,0,.18)); text('SELEJT 7',1.25,FEK,loc=(-.6,.7,.18),font='tabla',ex=.01); text('MÉG MOZOG?',.62,GUM,loc=(-.6,-.75,.18),font='tabla',ex=.01)
    tube('madz',[(-42.6,-7.4,Z+.6),(-41.6,-6.2,Z+2.4),tuple(lab+Vector((-.6,-1.0,.6))),tuple(lab+Vector((-.2,.9,1.3))),tuple(lab+Vector((.7,.2,1.4)))],.12,PAP)
    # defibrillátor a mellkas mellett, tekert zsinórral
    for x,y,r in ((8.4,-22.6,14),(14.2,-23.6,-12)):
        with grp('lap',loc=(x,y,Z),rot=(0,0,r)): slab('l',4.2,3.6,.7,.7,.2,PORC); slab('m',3.4,1.3,1.8,.55,.35,GUM,loc=(0,0,.6)); elo('jelzo',ball('lampa',.3,SAR,seg=12,loc=(1.5,-1.3,.75)))
    tube('zsin',[(8.4+t*.13,-24.9-.02*t+.5*math.sin(t*1.9),Z+.45+.35*math.cos(t*1.9)) for t in range(0,46)],.2,FEK,smooth=False)
    # a padlón: bugyogó mérges kád, hordók, gázpalackok, kábelek
    cs('kadf',[(8.4,0),(10.4,0,.4),(10.9,6,1),(11.3,25,.5),(11.9,26,.5),(10.6,26.6,.4),(10.1,25.6),(9.6,2),(0,2)],ACS,n=72,loc=(68,2,ZF)); [cs('abr',[(10.6,z),(11.5,z,.15),(11.5,z+1.4,.15),(10.6,z+1.4)],REZ,n=72,loc=(68,2,ZF)) for z in (5,20)]; elo('le_kad',cs('kadle',[(0,24.2),(9.9,24.2)],LE,n=48,loc=(68,2,ZF)))
    for x,y,sz in ((-68,20,'#c79a1c'),(-79,12,'#c79a1c'),(-70,-2,'#2f6f3a')):
        with grp('hordo',loc=(x,y,ZF),rot=(0,0,x*7)): cs('h',[(0,0),(5.4,0,.4),(5.6,5,.3),(5.4,5.4),(5.6,5.8,.3),(5.6,11,.3),(5.4,11.4),(5.6,11.8,.3),(5.4,17,.4),(5.0,17),(5.0,16.5),(0,16.5)],mat('f_h'+sz,sz,.4,coat=.3),n=48); cs('kupak',[(0,16.4),(1.0,16.4),(.9,17.1,.1),(0,17.1)],ACS,n=20,loc=(2.6,0,0)); [boxes('csik',[(5.62*math.cos(a),5.62*math.sin(a),8.4,.12,1.5,3.6,math.degrees(a))],FEK) for a in [i*.52 for i in range(12)]]
    for x,y,sz in ((-64,-20,'#2b6fb0'),(-70.5,-16.5,'#a8332c')): cs('pal',[(0,0),(3.0,0,.4),(3.0,21,2.4),(1.1,24,.4),(1.1,26),(0,26)],mat('f_p'+sz,sz,.3,coat=.4),n=40,loc=(x,y,ZF)); cs('szelep',[(0,26),(1.5,26,.2),(1.5,27.4,.2),(0,27.6)],REZ,n=24,loc=(x,y,ZF))
    for i,p_ in enumerate((((-60,40,ZF+.7),(-52,22,ZF+.7),(-62,4,ZF+.7),(-50,-14,ZF+.7),(-24,-34,ZF+.7)),((58,40,ZF+.7),(52,20,ZF+.7),(56,-16,ZF+.7),(30,-40,ZF+.7)))): tube('kabel',p_,.75,FEK,bres=3)
    # ablakkeret
    X0,X1,Z0,Z1=*HX,*HZ; W_,H_=X1-X0,Z1-Z0
    for it in ((X0+W_/2,FY1-.7,Z1,W_+4,2.4,2.4),(X0+W_/2,FY1-1.2,Z0,W_+6,4.2,1.8),(X0,FY1-.7,Z0+H_/2,2.4,2.4,H_),(X1,FY1-.7,Z0+H_/2,2.4,2.4,H_),(X0+W_/2,FY1-.6,Z0+H_/2,1.6,1.8,H_)): boxes('ker',[it],FAS,bev=.35)
    for i in range(1,6): boxes('racs',[(X0+W_*i/6,FY1-.5,Z0+H_/2,.55,1.0,H_)],ACS)
    for i in range(1,4): boxes('racs',[(X0+W_/2,FY1-.5,Z0+H_*i/4,W_,1.0,.55)],ACS)
    # polc a falon üvegekkel
    slab('polc',62,7,1.2,.6,.3,FA,loc=(-44,58,8)); [tube('konz',[(x,61.4,2),(x,57,7.8)],.5,REZ,smooth=False) for x in (-70,-44,-18)]
    for i in range(9): 
        x=-71+i*6.8; r=random.Random(i); m_=(LE,mat('f_lila','#b04dff',.3,emit=2.2),mat('f_narancs','#ff7a1e',.3,emit=2.2),KKL)[i%4]; h_=r.uniform(6,10); cs('u',[(0,0),(2.1,0,.3),(2.1,h_-2,.8),(1.1,h_-.8,.4),(1.1,h_)],P['G'],n=28,loc=(x,58,9.2)); cs('ul',[(0,.2),(1.9,.2,.2),(1.9,(h_-2)*r.uniform(.5,.9),.05),(0,(h_-2)*.5)],m_,n=24,loc=(x,58,9.2)); cs('ud',[(0,h_-.4),(1.0,h_-.4),(1.25,h_+.9,.15),(0,h_+.9)],FA,n=20,loc=(x,58,9.2))
# ablak: a vihar a játékban él, itt csak a fénye kell
bl=boxes('vihar',[((HX[0]+HX[1])/2,FY1-.35,(HZ[0]+HZ[1])/2,HX[1]-HX[0],.1,HZ[1]-HZ[0])],mat('f_eg','#5f8fd8',.5,emit=1.3)); elo('ablak',bl)
# csövek: a végük a testben, a játék rajzolja őket (itt csak árnyéknak és a helyük kipróbálásához)
def csovek():
    k=fel(-6.6,22.6)[0]; ny=Vector((16.2,2.4,4.4)); d=Vector((ex.x,ex.y,0)).normalized(); q=borfa.ray_cast(ny+d*14,-d)[0] or ny+d*6
    return dict(kar=[(-13,40.5,ZP+14),(-13.5,36,ZP+15.5),(-12,31,Z+6),(-9.5,27,Z+5.6),(-7.4,24.2,k.z+2.2),tuple(k-Vector((0,0,.4)))],nyak=[(59.5,2,ZF+27.5),(56,1,ZF+33),(49,-1.5,Z+3.6),(40,-6.5,Z+1.2),(31,-6.6,Z+1.4),tuple(q+d*3.4+Vector((0,0,.6))),tuple(q+d*1.8)])
CS_=csovek(); [tube('cso_',v,.62,LE if k=='kar' else mat('f_csolila','#c04dff',.3,emit=2.5)) for k,v in CS_.items()]
# --- fények
def feny():
    w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(*lin('#2c5a78'),1); w.node_tree.nodes['Background'].inputs[1].default_value=.55
    l=bpy.data.lights.new('mutolampa','SPOT'); l.energy=2.35e5; l.color=lin('#ffe6c0'); l.spot_size=math.radians(56); l.spot_blend=1; l.shadow_soft_size=5; o=bpy.data.objects.new('mutolampa',l); S.collection.objects.link(o); o.location=(-14,-26,84); o.rotation_euler=(Vector((1,2,0))-o.location).to_track_quat('-Z','Y').to_euler()
    area((57,58,20),(8,2,0),30,21000,'#7fb4ff',sy=34); area((-52,-40,26),(-18,-2,2),20,9000,'#a964ff'); area((66,2,-6),(28,4,2),14,9000,'#6dff3c'); area((-13,38,2),(-6,20,2),8,1500,'#6dff3c')
feny()

# ------------------------------------------------------------------ a játékba
JATEKBA=os.path.join(GYOKER,'public','models','labor')
def hely3(p): p=Vector(p); return [round(v,3) for v in (p.x,p.z,-p.y)]   # Blender -> three.js
def terkep():
    sorok=[]
    for k,i in SOR:
        p,n=lapos(k,i); sorok.append(hely3(p+n*.02)+[round(v,3) for v in (n.x,n.z,-n.y)])
    agy=H(0,7.4,7.6)+ez*.6; u1=(fr.CSUK_T-fr.KONY_T)/np.linalg.norm(fr.CSUK_T-fr.KONY_T); u2=(fr.BOKA_K-fr.TERD_K)/np.linalg.norm(fr.BOKA_K-fr.TERD_K); b1,b2=fr.KONY_T+u1*10.6,fr.TERD_K+u2*8.6
    lanc=[[hely3((b1[0],b1[1]+3.0,b1[2]-1)),hely3((*LANCSZEM[0],Z-.6))],[hely3((b2[0],b2[1]-3.3,b2[2]-1)),hely3((*LANCSZEM[1],Z-.6))]]
    j=lambda v:json.dumps(v)
    with open(os.path.join(GYOKER,'src','display','palyaadat.ts'),'w') as f:
        f.write('/** Kézzel ne írd: art/labor/paciens_palya.py terkep. A mezők helye és a felület iránya (x, y, z, nx, ny, nz), a src/shared/palya.ts sorrendjében, alvó testtartásban, az `alvas` mozgás REF mp-énél (30. kocka). */\nexport const REF = 1;\nexport const SPOTS: readonly (readonly number[])[] = [\n'+''.join('  '+j(r)+',\n' for r in sorok)+'];\n/** Az agy: ide érkezik, aki felébreszti. */\nexport const BRAIN: readonly number[] = '+j(hely3(agy)+hely3(ez))+';\n/** A test modellje méterben készült, a talppontja a hanyatt fekvő test közepe alatt van: szorzó és eltolás. */\nexport const MODEL = '+json.dumps({'scale':round(1/.03,4),'x':ELT[0],'y':ELT[2],'z':-ELT[1]})+';\n')
        f.write('/** Az élő díszlet helyei: gyertyalángok, a két Tesla-torony csúcsa, a bilincsek láncai (a testtől az ágyig) és a csövek (a végük a testben). */\nexport const LANGOK: readonly (readonly number[])[] = '+j([hely3(p) for p in LANGOK])+';\nexport const TORNYOK: readonly (readonly number[])[] = '+j([hely3(p) for p in KH])+';\nexport const LANCOK: readonly (readonly (readonly number[])[])[] = '+j(lanc)+';\nexport const CSOVEK: Readonly<Record<\'kar\' | \'nyak\', readonly (readonly number[])[]>> = '+j({k:[hely3(p) for p in v] for k,v in CS_.items()})+';\n')
ELT=(-2.477,-1.086,-4.014)
def nezo():
    """a sütött fények innen nézve csillannak: nagyjából ahonnan a játék kamerája"""
    c=bpy.data.cameras.new('nezo'); o=bpy.data.objects.new('nezo',c); S.collection.objects.link(o); o.location=(-2,-75,135); o.rotation_euler=(Vector((-2,0,0))-o.location).to_track_quat('-Z','Y').to_euler(); S.camera=o
def kepre(o,m,spp,nev,nagyok=(),kopeny=.3,tav=.8,magas=None):
    """a teljes megvilágítás a tárgy textúrájára sütve, nyers fényként (a fényerőt a paciens_osszerak.py állítja be); ha vannak `nagyok`, akkor a részletes hálókról"""
    if len(nagyok)>1:   # tárgyanként külön jelenetet építene a Blender, ezért egyetlen háló legyen belőlük
        with bpy.context.temp_override(active_object=nagyok[0],selected_editable_objects=nagyok,selected_objects=nagyok): bpy.ops.object.join()
        nagyok=nagyok[:1]
    mg=magas or m; im=bpy.data.images.new(nev,m,mg,float_buffer=True,is_data=False)
    if not S.camera: nezo()
    for sl in o.material_slots:
        mm=sl.material; mm.use_nodes=True; n=mm.node_tree.nodes.new('ShaderNodeTexImage'); n.image=im; mm.node_tree.nodes.active=n; n.select=True
    c=S.cycles; S.render.engine='CYCLES'; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=.03; c.max_bounces=5; c.diffuse_bounces=3; c.sample_clamp_indirect=3; c.sample_clamp_direct=12; c.caustics_reflective=False; c.caustics_refractive=False; S.render.bake.margin=max(4,m//170)
    b=S.render.bake; b.use_pass_direct=b.use_pass_indirect=b.use_pass_diffuse=b.use_pass_emit=b.use_pass_transmission=b.use_pass_glossy=True; b.view_from='ACTIVE_CAMERA'
    bpy.ops.object.select_all(action='DESELECT'); [(q.hide_set(False),q.select_set(True)) for q in nagyok]; o.hide_set(False); o.hide_render=False; o.select_set(True); bpy.context.view_layer.objects.active=o; t=__import__('time').time()
    bpy.ops.object.bake(type='COMBINED',use_clear=True,**(dict(use_selected_to_active=True,cage_extrusion=kopeny,max_ray_distance=tav) if nagyok else {}))
    a=np.empty(m*mg*4,np.float32); im.pixels.foreach_get(a); v=simit(a.reshape(mg,m,4)[::-1,:,:3]); np.save(os.path.join(pm.KI,nev+'.npy'),v.astype(np.float16)); print('SÜTVE',nev,m,mg,'%.0fs'%(__import__('time').time()-t),flush=True)
def simit(v):
    """a kevés mintából maradt szórt, fényes pontok ellen: ami a környezeténél sokkal világosabb, a környezete szintjére kerül"""
    from scipy.ndimage import median_filter
    med=median_filter(v,size=(3,3,1)); ki=v.max(2)>1.6*med.max(2)+.06; v=v.copy(); v[ki]=med[ki]; return v
def test():
    for n in ('Bor','Ruha','Reszlet'):
        if len(sys.argv)<5 or sys.argv[4]==n: kepre(bpy.data.objects[n],arg(2,1024)//(2 if n=='Reszlet' else 1),arg(3,16),'jatek_'+n.lower())
def osok(o):
    while o: yield o; o=o.parent
def halok(csoport,uveg=False):
    """egy csoport tárgyai kész, világkoordinátás hálóként; az élő darabok kimaradnak"""
    dg=bpy.context.evaluated_depsgraph_get(); ki=[]; E={o.name for l in UJ.values() for o in l}
    for o in list(S.objects):
        if o.type not in('MESH','CURVE','FONT') or o.name in E or not any(e.name.split('.')[0]==csoport for e in osok(o)): continue
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg)
        if any(m and 'ki' in m for m in me.materials)!=uveg: continue
        me.transform(o.matrix_world); me.flip_normals() if o.matrix_world.determinant()<0 else None
        q=bpy.data.objects.new('q_'+o.name,me); S.collection.objects.link(q); ki.append(q)
        if not uveg: o.hide_render=True
    return ki
def egybe(obs,nev):
    with bpy.context.temp_override(active_object=obs[0],selected_editable_objects=obs,selected_objects=obs): bpy.ops.object.join()
    q=obs[0]; q.name=q.data.name=nev
    while q.data.uv_layers: q.data.uv_layers.remove(q.data.uv_layers[0])
    q.data.calc_loop_triangles(); print(nev,'háromszög',len(q.data.loop_triangles),flush=True); return q
def ritkit(q,cel):
    q.data.calc_loop_triangles(); n=len(q.data.loop_triangles)
    if n>cel: d=q.modifiers.new('d','DECIMATE'); d.ratio=cel/n; pm.egyedul(q); bpy.ops.object.modifier_apply(modifier='d')
def lathato(q):
    """amit a játék egyik kamerája sem lát (alja, hátoldala), az nem kell sem a modellbe, sem a textúrába"""
    D=[]
    for don,ford in ((14,-40),(30,-38),(44,-12),(52,0),(46,8),(58,0),(74,0)): a,b=math.radians(don),math.radians(ford); D.append((math.cos(a)*math.sin(b),-math.cos(a)*math.cos(b),math.sin(a)))
    D=np.array(D); bm=bmesh.new(); bm.from_mesh(q.data); bmesh.ops.delete(bm,geom=[f for f in bm.faces if max(D@np.array(f.normal))<-.02],context='FACES'); bm.to_mesh(q.data); bm.free()
def kibont(q,margo=.002,szog=1.15):
    q.data.uv_layers.new(name='UVMap'); pm.egyedul(q); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=szog,island_margin=margo,area_weight=.6); bpy.ops.object.mode_set(mode='OBJECT')
def uvba(q,u0,v0,u1,v1):
    l=q.data.uv_layers.active.data; n=len(l); a=np.empty(n*2,np.float32); l.foreach_get('uv',a); a=a.reshape(-1,2); a=a*[u1-u0,v1-v0]+[u0,v0]; l.foreach_set('uv',a.astype(np.float32).ravel())
def sima_anyag(q,nev): q.data.materials.clear(); q.data.materials.append(bpy.data.materials.new(nev)); [setattr(f,'material_index',0) for f in q.data.polygons]
def sik(nev,o,u,v,rect,nu=1,nv=1):
    """egyszerű sík háló saját textúrarésszel: ide sül a csempék és a deszkák képe"""
    o,u,v=Vector(o),Vector(u),Vector(v); me=bpy.data.meshes.new(nev); me.from_pydata([tuple(o+u*i/nu+v*j/nv) for j in range(nv+1) for i in range(nu+1)],[],[(j*(nu+1)+i,j*(nu+1)+i+1,(j+1)*(nu+1)+i+1,(j+1)*(nu+1)+i) for j in range(nv) for i in range(nu)])
    L=me.uv_layers.new(name='UVMap'); u0,v0,u1,v1=rect
    for p in me.polygons:
        for li,vi in zip(p.loop_indices,p.vertices): i,j=vi%(nu+1),vi//(nu+1); L.data[li].uv=(u0+(u1-u0)*i/nu,v0+(v1-v0)*j/nv)
    q=bpy.data.objects.new(nev,me); S.collection.objects.link(q); return q
def agyhalo():
    N=halok('agy_')+halok('allvany_'); m=matrac(95,57,False,'mlap'); m.data.materials.clear(); me=m.data; L=me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        for li,vi in zip(p.loop_indices,p.vertices): c=me.vertices[vi].co; L.data[li].uv=(.004+(c.x+3+AW/2)/AW*.992,.004+(c.y+AD/2)/AD*.592)
    masol=[]
    for o in N:
        if o.name.startswith(('q_matrac','q_bgomb')): continue
        c=bpy.data.objects.new('r_',o.data.copy()); S.collection.objects.link(c); masol.append(c)
    r=egybe(masol,'keretr'); ritkit(r,7000); lathato(r); kibont(r); uvba(r,.004,.602,.996,.996); sima_anyag(r,'agy'); sima_anyag(m,'agy'); return egybe2([m,r],'agy'),N
def egybe2(obs,nev):
    with bpy.context.temp_override(active_object=obs[0],selected_editable_objects=obs,selected_objects=obs): bpy.ops.object.join()
    q=obs[0]; q.name=q.data.name=nev; q.data.materials.clear(); sima_anyag(q,nev); return q
def teremhalo():
    N=halok('terem_'); e=FX1-FX0; f=FY1-FY0; T=[sik('p',(FX0,FY0,ZF),(e,0,0),(0,f,0),(.002,.002,.70,.45),8,6),sik('h',(FX0,FY1,ZF),(e,0,0),(0,0,86),(.002,.455,.70,.80),8,4),sik('j',(FX1,FY1,ZF),(0,-f,0),(0,0,86),(.705,.455,.998,.80),6,4),
        sik('pl',(-113,36.5,ZP),(150,0,0),(0,25,0),(.002,.805,.70,.90)),sik('pe',(-113,36.5,ZF),(150,0,0),(0,0,ZP-ZF),(.002,.905,.70,.998)),sik('pj',(37,36.5,ZF),(0,25,0),(0,0,ZP-ZF),(.705,.805,.80,.90))]
    [sima_anyag(q,'terem') for q in T]; return egybe2(T,'terem'),N
def kellekhalo():
    q=egybe(halok('kellek_'),'kellek'); lathato(q); ritkit(q,46000); kibont(q,.0012,1.45); return q,[]
RESZEK=dict(agy=(agyhalo,1.3,3.6),terem=(teremhalo,2.4,6.0),kellek=(kellekhalo,0,0))
def asztal():
    """asztal <méret> <minta> [agy|terem|kellek|ossze]: a díszlet sütött hálói. Darabonként is futtatható, az `ossze` teszi egy glb-be."""
    mi=sys.argv[4] if len(sys.argv)>4 else 'mind'; f=lambda n:os.path.join(pm.KI,'_d_'+n+'.blend')
    for n in ('cso_',): [setattr(o,'hide_render',True) for o in S.objects if o.name.startswith(n)]
    for n,(fv,kop,tav) in RESZEK.items():
        if mi not in(n,'mind'): continue
        q,N=fv(); kepre(q,arg(2,1024),arg(3,16),'jatek_'+n,N,kop,tav); sima_anyag(q,n); bpy.data.libraries.write(f(n),{q},fake_user=True)
    if mi not in('ossze','mind'): return
    tar={}; u=egybe(halok('kellek_',True),'uveg'); lathato(u); ritkit(u,9000); ki=[u]
    for i,m in enumerate(u.data.materials): u.data.materials[i]=lib._kianyag(m,tar) if m and 'ki' in m else m
    for n in RESZEK:
        with bpy.data.libraries.load(f(n)) as (a,b): b.objects=[x for x in a.objects if x.split('.')[0]==n]
        for o in b.objects: S.collection.objects.link(o); o.name=n; ki.append(o)
    dg=bpy.context.evaluated_depsgraph_get()
    for n,l in UJ.items():
        k=[]
        for o in l: me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),depsgraph=dg); me.transform(o.matrix_world); q=bpy.data.objects.new('e_',me); S.collection.objects.link(q); k.append(q)
        q=egybe(k,'elo_'+n); ritkit(q,1800); [sima_anyag(q,'elo_'+n)] if n!='jelzo' else None; ki.append(q)
    for o in S.objects: o.select_set(o in ki)
    bpy.ops.export_scene.gltf(filepath=os.path.join(pm.KI,'jatek_asztal.glb'),export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_apply=False,export_vertex_color='NONE')
NEZET=dict(egesz=(-2,5,0,98,58,74,24,0),fej=(14,4,-4,62,36,44,26,-12),agy=(9,11,-5,58,33,20,28,-40),has=(-6,8,0,38,21.5,58,24,0),lab=(-28,3,4,50,28,46,26,8),kar=(2,6,-14,42,23.6,58,24,0))
def kep():
    """kep <nézet> [nagy]: ellenőrző kép a játék valamelyik beállításából"""
    n=NEZET[sys.argv[2]]; jatekkamera(*n[:7],tavol=1.0,fordul=n[7]); os.makedirs(os.path.join(pm.KI,'kepek'),exist_ok=True)
    render(os.path.join(pm.KI,'kepek','palya-'+sys.argv[2]+'.png'),*((1600,900,36) if nagy else (960,540,10)),adaptive=.12)
globals()[mod]()
