"""A Páciens a játékban: a pálya mezőinek helye, a sütött test és a műtőasztal. A test a paciens_modell.py kész, négyzethálós modellje.
Futtatás (előtte a paciens_modell.py lépései): .venv-blender/bin/python art/labor/paciens_palya.py terkep | test [méret] [minta] | asztal [méret] [minta] | kep egesz|fej|lab [nagy]
terkep: src/display/palyaadat.ts. test: a fény a testre sütve (ki/paciens/jatek_*.png). asztal: a díszlet sütött modellje. A kettőből a paciens_osszerak.py rakja össze a játék két modelljét.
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
MEZO=json.load(open(os.path.join(pm.KI,'mezok.json')))   # a src/shared/palya.ts mezői, `npx tsx art/labor/paciens_mezok.ts` írja
SOR=[(k,i) for k in SZ for i in range(len(SZ[k]))]; RESZ={q:m['part'] for q,m in zip(SOR,MEZO) if 'part' in m}; KUL={q for q,m in zip(SOR,MEZO) if 'event' in m}
def gomb(k,i):
    p,n=lapos(k,i); r_=(k,i) in RESZ; e=(k,i) in KUL; a=0 if (r_ or e) else rnd.uniform(0,90); X=Vector((math.cos(math.radians(a)),math.sin(math.radians(a)),0)); m=GOMBK if r_ else SOT if e else GOMB
    with grp('gomb',loc=p+n*.02,rot=fok(tengely(n,X))):
        lathe('g',[(0,-.35),(1.08,-.35,.05),(1.12,.12,.12),(1.02,.30,.10),(.82,.30,.08),(.72,.17,.08),(0,.17)],m,n=48)
        if not (r_ or e):
            for x,y in ((-.24,-.24),(.24,-.24),(-.24,.24),(.24,.24)): lathe('ly',[(0,.18),(.13,.18),(.13,.185),(0,.185)],CERNA,loc=(x,y,0),n=14)
            for s in (-1,1): tube('c',[(-.24*s,-.24,.1),(0,0,.27),(.24*s,.24,.1)],.065,CERNA,bres=2)
        if e: text('!',1.35,GOMB,loc=(0,-.48,.2),font='tabla',ex=.02)
    if r_:
        with grp('t',loc=p+Vector((0,.15,1.75)),rot=(-30,0,0)): T_.zsakmany(P,RESZ[(k,i)],2.1)
for q in SOR: gomb(*q)
# a gombokat öltés köti össze: ez az út
def olto(a,b):
    p,q=hely(*a),hely(*b); d=(q[0]-p[0]).length
    if d>5.5: return
    u=(q[0]-p[0]).normalized(); o=[]
    for t in (.32,.5,.68):
        c=p[0].lerp(q[0],t); f=fel(c.x,c.y) if a[0]!='C' else (lambda z:(z[0],z[1]))(borfa.ray_cast(c+ez*6,-ez)); o.append((f[0] or c)+Vector((0,0,.1)))
    tube('ut',[tuple(v) for v in o],.17,PIROSC,bres=3)
PIROSC=mat('f_ut','#f4efe2',.7)
utak=[('A',i) for i in range(len(SZ['A']))]
def lanc(l): [olto(a,b) for a,b in zip(l,l[1:])]
full=lambda k:[(k,i) for i in range(len(SZ[k]))]
lanc(full('A')+full('K1')+full('B')+full('K2')+full('C')); lanc([full('A')[-1]]+full('R1')+[full('B')[0]]); lanc([full('B')[-1]]+full('R2')+[full('C')[0]])
# ------------------------------------------------------------------ díszlet
# műtőasztal és halloweeni labor. A járható sáv körül nyugodt a felület, a részlet a test köré kerül.
AC=mat('f_acel','#c3ced5',.34,1); GYERTYA=mat('f_gyertya','#efe6cf',.5,sss=.3); LANG=mat('f_lang','#ffb347',.5,emit=9); REZ=mat('f_rez','#b8693a',.3,1); FA=mat('f_fa','#7a5637',.6)
Z=-1.95
pult(P,w=230,d=150,loc=(0,56,Z-7)); slab('asztal',98,60,1.8,5,.5,AC,loc=(-3,0,Z-1.95)); slab('matrac',93,55,.55,4,.2,mat('f_mat','#40596a',.62),loc=(-3,0,Z-.5))
def tok(x,y,s,r=0):
    """fehér halloweentök világító arccal"""
    with grp('tok',loc=(x,y,Z+.35*s),rot=(-34,0,r),scale=s):
        n,m=72,28; V_=[]; 
        def ru(a): return 1-.13*(1-abs(math.sin(a*5)))**2.2
        sug=lambda a,b:(3*math.cos(b)*ru(a)*(1+.0*b),2.35*math.sin(b))
        loft('tok',[[(sug(6.283*i/n,b)[0]*math.cos(6.283*i/n),sug(6.283*i/n,b)[0]*math.sin(6.283*i/n),2.3+sug(6.283*i/n,b)[1]-.35*math.exp(-((1.57-abs(b))/.3)**2)*(1 if b>0 else -1)) for i in range(n)] for b in [-1.5+3.0*j/m for j in range(m+1)]],mat('f_tok','#efe9da',.45,coat=.3)); tube('szar',[(0,0,4.3),(.1,.05,5.0),(.5,.2,5.6)],.42,mat('f_szar','#8a8f70',.7),radii=[1.2,.9,.8])
        L_=mat('f_tokfeny','#ffa53a',.5,emit=5)
        def folt(poly): # az arc darabjai a tök felszínére simulnak
            bm=bmesh.new(); c=(sum(p[0] for p in poly)/len(poly),sum(p[1] for p in poly)/len(poly)); N_=8; ringek=[]
            pts=[]; 
            for a,b in zip(poly,poly[1:]+poly[:1]): pts+=[(a[0]+(b[0]-a[0])*k/6,a[1]+(b[1]-a[1])*k/6) for k in range(6)]
            for j in range(N_+1): ringek.append([bm.verts.new((lambda a,b:(sug(a,b)[0]*1.012*math.cos(a),sug(a,b)[0]*1.012*math.sin(a),2.3+sug(a,b)[1]*1.012))(-math.pi/2+(c[0]+(p[0]-c[0])*j/N_),(c[1]+(p[1]-c[1])*j/N_))) for p in pts])
            for a,b in zip(ringek[1:],ringek[2:]): [bm.faces.new((a[i],a[(i+1)%len(a)],b[(i+1)%len(a)],b[i])) for i in range(len(a))]
            bm.faces.new(ringek[1]); bmesh.ops.recalc_face_normals(bm,faces=bm.faces[:]); me=bpy.data.meshes.new('f'); bm.to_mesh(me); bm.free(); add('f',me,m=L_)
        folt([(-.55,.18),(-.18,.22),(-.32,.62)]); folt([(.18,.22),(.55,.18),(.32,.62)]); folt([(-.09,.02),(.09,.02),(0,.2)]); folt([(-.7,-.08),(-.42,-.2),(-.32,-.08),(-.2,-.22),(.02,-.24),(.1,-.1),(.22,-.22),(.42,-.2),(.7,-.08),(.45,-.42),(.2,-.52),(.08,-.38),(-.06,-.53),(-.4,-.44)])
def gyertya(x,y,m,r=.9):
    with grp('gy',loc=(x,y,Z-.05)):
        lathe('gy',[(0,0),(r*1.7,0,.1),(r*1.5,.25,.1),(r*1.05,.45,.1),(r,m,.18),(r*.75,m-.1),(0,m-.2)],GYERTYA,n=40)
        for i in range(5): a=i*1.4+x; l=rnd.uniform(.3,.7)*m; tube('cs',[(r*1.0*math.cos(a),r*1.0*math.sin(a),m-.1),(r*1.04*math.cos(a),r*1.04*math.sin(a),m-l*.5),(r*1.04*math.cos(a),r*1.04*math.sin(a),m-l)],.17,GYERTYA,radii=[.8,.9,1.3])
        tube('kanoc',[(0,0,m-.3),(.05,0,m+.35)],.06,ink); lathe('lang',[(0,m+.15),(.26,m+.5,.1),(.16,m+1.0,.2),(0,m+1.5)],LANG,n=20)
def tekercs(x,y,m):
    """Tesla-tekercs kis szikrával"""
    with grp('tek',loc=(x,y,Z-.05)):
        lathe('talp',[(0,0),(3.0,0,.15),(3.0,.8,.2),(2.0,1.2,.2),(0,1.2)],P['INK'],n=56); lathe('osz',[(1.05,1.2),(1.05,m),(0,m)],W,n=40); tube('spir',[(1.2*math.cos(a*.5),1.2*math.sin(a*.5),1.5+(m-2.2)*a/220) for a in range(221)],.13,REZ,smooth=False,bres=2); torus('gyuru',1.9,.75,VAS,n=64,loc=(0,0,m+.3)); ball('g',.9,VAS,loc=(0,0,m+1.3))
def szikra(a,b,s=3):
    r=random.Random(s); a,b=Vector(a),Vector(b); n=11; tube('szik',[tuple(a.lerp(b,i/n)+(Vector((r.uniform(-1,1),r.uniform(-1,1),r.uniform(-1,1)))*.55 if 0<i<n else Vector((0,0,0)))) for i in range(n+1)],.09,mat('f_szikra','#8fe0ff',.5,emit=14),smooth=False,bres=2)
tekercs(27,31.5,8); tekercs(36,28.5,7); szikra((27,31.5,8),(36,28.5,7))
tok(-38.5,-19.5,1.15,-18); tok(-31.0,-21.8,.8,14); gyertya(-44,-18,4.2); gyertya(-26.6,-22.6,2.4,.75)
gyertya(-28,30.5,5); gyertya(-24.6,31.6,3.2)
preparatum(P,'szem',loc=(-37,31,Z),scale=1.0) ; reagens(P,'TRUTYI','NE RÁZD',loc=(-45,31.5,Z),scale=1.2); kemcsotarto(P,n=5,loc=(-13,32,Z),scale=1.0); preparatum(P,'agy',loc=(2,32,Z),scale=1.0); gomblombik(P,2.4,2.8,loc=(11,32,Z),scale=1.1)
# térdreflex: kalapács a lábnál; injekció: a karba szúrva; műtét: tálca; ragtapasz a nadrágon
with grp('kal',loc=(-18.5,-13.2,Z+.55),rot=(0,0,-158)):
    with grp('ny',rot=(0,90,0)): cyl('nyel',.34,8.2,FA)
    with grp('f',loc=(8.2,0,0),rot=(90,0,0)): lathe('fej',[(0,-1.9),(1.0,-1.9,.3),(.8,0),(1.0,1.9,.3),(0,1.9)],mat('f_gumi','#b5483a',.55),n=48)
p=fel(20.4,-19.2)[0]; fecskendo(P,loc=(27.5,-9.6,8.6),rot=(0,40,-28),scale=1.05)
with grp('tal',loc=(-6,-19.6,Z)): slab('talca',15,8.4,.6,1.2,.25,AC); slab('talcab',13.8,7.2,.2,1.0,.05,P['W2'],loc=(0,0,.5)); szike(P,L=8,loc=(-1,1.4,.9),rot=(0,0,8)); csipesz(P,L=7,loc=(1,-1.4,.9),rot=(0,0,-6)); tube('tu',[(-5.6,-1.8,.85),(-4.6,-.3,.85),(-5.2,1.6,.85)],.12,VAS)
for a in (0,90):
    pp=[]; c=Vector((-23.5,8.0,0)); u=Vector((math.cos(math.radians(a+38)),math.sin(math.radians(a+38)),0))
    q=[fel(*(c+u*t).xy) for t in (-2.2,-1.1,0,1.1,2.2)]; tube('tap',[tuple(v[0]+Vector((0,0,.0))) for v in q],.8,mat('f_tapasz','#d9bd98',.6),scale=1)
# bolha a távoli karon, a két sáv között
q=fel(-1.6,22.4)[0]
with grp('bolha',loc=q+Vector((0,1.1,.5)),scale=1.15):
    ball('b',.95,SOT); eyeball(P,.42,look=(-.2,-1,.9),loc=(-.38,-.75,.45)); eyeball(P,.42,look=(.2,-1,.9),loc=(.38,-.75,.45))
    for s in (-1,1):
        for k in (-.5,.1,.7): tube('l',[(s*.6,k,-.1),(s*1.35,k*1.2,.35),(s*1.6,k*1.4,-.9)],.09,SOT,smooth=False)
# szívroham: két defibrillátor-lapát a mellkas mellett
for x,y,r in ((-.6,3.4,20),(1.0,-4.4,-15)):
    q,n=fel(x,y)
    with grp('lap',loc=q+n*.05,rot=fok(tengely(n,Vector((math.cos(math.radians(r)),math.sin(math.radians(r)),0))))): slab('l',2.2,1.8,.4,.35,.12,W); slab('m',1.9,.7,.95,.3,.2,mat('f_lapat','#c23b34',.4,coat=.3),loc=(0,0,.35))
csempefal(P,w=210,h=44,loc=(0,60,Z)); 
laborfeny(); area((-16,-44,44),(0,0,2),26,13500,'#fff1df'); area((42,26,24),(10,4,2),9,8000,'#7fd6ff'); area((-46,10,20),(-20,2,2),9,3500,'#ffb066')


# ------------------------------------------------------------------ a játékba
JATEKBA=os.path.join(GYOKER,'public','models','labor')
def hely3(p): return [round(v,3) for v in (p.x,p.z,-p.y)]   # Blender -> three.js
def terkep():
    sorok=[]
    for k,i in SOR:
        p,n=lapos(k,i); sorok.append(hely3(p+n*.02)+[round(v,3) for v in (n.x,n.z,-n.y)])
    agy=H(0,7.4,7.6)+ez*.6
    with open(os.path.join(GYOKER,'src','display','palyaadat.ts'),'w') as f:
        f.write('/** Kézzel ne írd: art/labor/paciens_palya.py terkep. A mezők helye és a felület iránya (x, y, z, nx, ny, nz), a src/shared/palya.ts sorrendjében, alvó testtartásban, az `alvas` mozgás REF mp-énél (30. kocka). */\nexport const REF = 1;\nexport const SPOTS: readonly (readonly number[])[] = [\n'+''.join('  '+json.dumps(r)+',\n' for r in sorok)+'];\n/** Az agy: ide érkezik, aki felébreszti. */\nexport const BRAIN: readonly number[] = '+json.dumps(hely3(agy)+hely3(ez))+';\n/** A test modellje méterben készült, a talppontja a hanyatt fekvő test közepe alatt van: szorzó és eltolás. */\nexport const MODEL = '+json.dumps({'scale':round(1/.03,4),'x':ELT[0],'y':ELT[2],'z':-ELT[1]})+';\n')
ELT=(-2.477,-1.086,-4.014)
def kepre(o,m,spp,nev,szel=12):
    """a teljes megvilágítás a tárgy textúrájára sütve"""
    im=bpy.data.images.new(nev,m,m,float_buffer=True,is_data=False)
    for sl in o.material_slots:
        mm=sl.material; mm.use_nodes=True; n=mm.node_tree.nodes.new('ShaderNodeTexImage'); n.image=im; mm.node_tree.nodes.active=n; n.select=True
    c=S.cycles; S.render.engine='CYCLES'; c.samples=spp; c.use_adaptive_sampling=True; c.adaptive_threshold=.05; c.max_bounces=5; c.diffuse_bounces=3; c.sample_clamp_indirect=3; c.caustics_reflective=False; c.caustics_refractive=False; S.render.bake.margin=max(4,m//170)
    b=S.render.bake; b.use_pass_direct=b.use_pass_indirect=b.use_pass_diffuse=b.use_pass_emit=b.use_pass_transmission=True; b.use_pass_glossy='fem' in o.get('mod',''); b.view_from='ABOVE_SURFACE'
    bpy.ops.object.select_all(action='DESELECT'); o.hide_set(False); o.select_set(True); bpy.context.view_layer.objects.active=o; t=__import__('time').time(); bpy.ops.object.bake(type='COMBINED',use_clear=True)
    a=np.empty(m*m*4,np.float32); im.pixels.foreach_get(a); v=np.clip(a.reshape(m,m,4)[::-1,:,:3],0,1); v=np.where(v<=.0031308,v*12.92,1.055*np.maximum(v,1e-9)**(1/2.4)-.055)
    from skimage.io import imsave
    ut=os.path.join(pm.KI,nev+'.png'); imsave(ut,(v*255+.5).astype(np.uint8),check_contrast=False); print('SÜTVE',nev,m,'%.0fs'%(__import__('time').time()-t),flush=True)
def test():
    for n in ('Bor','Ruha','Reszlet'): kepre(bpy.data.objects[n],arg(2,1024)//(2 if n=='Reszlet' else 1),arg(3,16),'jatek_'+n.lower())
def asztal():
    """a díszlet két sütött hálóba: nagy felületek és kellékek. Az üveg élő, áttetsző anyag marad."""
    dg=bpy.context.evaluated_depsgraph_get(); csop={'nagy':[],'kellek':[],'uveg':[]}; tar={}
    def osok(o):
        while o: yield o; o=o.parent
    ki=[o for o in S.objects if o.type in('MESH','CURVE','FONT') and not o.hide_render and o.name.split('.')[0] not in('Bor','Ruha','Reszlet','szik') and not any(e.name.startswith(('gomb','t.','ut')) or e.name=='t' for e in osok(o))]
    for o in ki:
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg); me.transform(o.matrix_world)
        if o.matrix_world.determinant()<0: me.flip_normals()
        g='uveg' if any(m and 'ki' in m for m in me.materials) else 'nagy' if max(o.dimensions)>50 else 'kellek'; q=bpy.data.objects.new('q_'+o.name,me); S.collection.objects.link(q); csop[g].append(q)
        if g!='uveg': o.hide_render=True
    ki_=[]
    for g,obs in csop.items():
        with bpy.context.temp_override(active_object=obs[0],selected_editable_objects=obs,selected_objects=obs): bpy.ops.object.join()
        q=obs[0]; q.name=q.data.name=g
        while q.data.uv_layers: q.data.uv_layers.remove(q.data.uv_layers[0])
        q.data.calc_loop_triangles(); print(g,'háromszög',len(q.data.loop_triangles),'tárgy',len(obs),flush=True); ki_.append(q)
        cel=dict(nagy=9000,kellek=42000,uveg=9000)[g]
        if len(q.data.loop_triangles)>cel: d=q.modifiers.new('d','DECIMATE'); d.ratio=cel/len(q.data.loop_triangles); bpy.context.view_layer.objects.active=q; bpy.ops.object.modifier_apply(modifier='d')
        if g=='uveg': q.hide_render=True; continue
        q.data.uv_layers.new(name='UVMap'); bpy.ops.object.select_all(action='DESELECT'); q.select_set(True); bpy.context.view_layer.objects.active=q
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.003,area_weight=.6); bpy.ops.object.mode_set(mode='OBJECT')
    for q in ki_[:2]: q['mod']='fem'; kepre(q,arg(2,1024),arg(3,16),'jatek_'+q.name)
    for q in ki_:
        for i,m in enumerate(q.data.materials):
            if q.name=='uveg': q.data.materials[i]=lib._kianyag(m,tar) if m and 'ki' in m else m
        if q.name!='uveg': q.data.materials.clear(); q.data.materials.append(bpy.data.materials.new(q.name)); [setattr(f,'material_index',0) for f in q.data.polygons]
    for o in S.objects: o.select_set(o in ki_)
    bpy.ops.export_scene.gltf(filepath=os.path.join(pm.KI,'jatek_asztal.glb'),export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_apply=False,export_vertex_color='NONE')
def kep():
    if sys.argv[2]=='egesz': jatekkamera(-3,.4,-2.4,104,58.5,57,24,tavol=1.0)
    elif sys.argv[2]=='fej': jatekkamera(15,6,-6,37,21,50,28,tavol=1.0,fordul=-8)
    else: jatekkamera(-24,5,3,44,24.5,46,28,tavol=1.0,fordul=10)
    render(os.path.join(pm.KI,'kepek','palya-'+sys.argv[2]+'.png'),*((1600,900,36) if nagy else (960,540,8)),adaptive=.12)
globals()[mod]()
