"""Közös kültéri kellékek: ég, domb, felhő, fa, bokor, szikla, víz, tűz, hó, kerítés, zászló, SELEJT-pecsét.

A labor makettjének folytatása: kevés, nagy, telt, lekerekített forma, zománcos és matt műanyagból, halvány pasztellben. Nincs fotótextúra, fűszál, szőr vagy szimuláció:
a tűz, a felhő, a víz és a hó is tömör, gömbölyded tárgy. Minden tárgy origója a talaj síkján, a közepén van (z=0).
Használat: `from kulter import *`, `reset()`, `K=kpal()`, majd ég, talaj, tárgyak, `jatekkamera(...)` és egy fény (`nappal()`, `este()`, `alkony()`).
Mintalap minden kellékről: python art/labor/kulter.py
"""
from szoba import *
import lib
from szinek import SZIN

# A helyszínt a fő szín különbözteti meg, nem az erős telítettség.
KSZIN=dict(fu='#d3e3ca',fu1='#e0ecd9',fu2='#b0cfa6',lomb='#a9d2a4',lomb1='#c3e1b8',lomb2='#86bd92',fenyo='#93c2ae',torzs='#dcc0a5',torzs2='#c6a78c',fold='#ecd5b3',homok='#f8e2cf',homok1='#fcefe2',homok2='#ebc8ad',
    ko='#d5dce2',ko1='#e8edf1',ko2='#b3c0ca',ho='#f7fbff',ho2='#dcecf8',felho='#ffffff',deszka='#efddc4',deszka2='#dfc6a6',feher='#fbfdfe',viz='#b5dcec',viz2='#8cc4de',lang='#ffb877',lang1='#ffe3a1',parazs='#ef9f90')

def kpal():
    """Kültéri anyagok névvel. A labor `palette()` kulcsai is benne vannak (W, INK, ST, B1...), így a labor kellékei is használhatók."""
    P=dict(palette()); fenyes=('ko','ko1','ko2','feher','viz2')
    for n,c in KSZIN.items(): P[n]=mat('k_'+n,c,.34 if n in fenyes else .62,coat=.3 if n in fenyes else 0)
    for n in ('lang','lang1','parazs'): P[n]=mat('k_'+n+'_f',KSZIN[n],.4,coat=.3,emit=.55)
    P['VIZLE']=liquid('k_vizle',(.86,.97,1),(.45,.74,.86),.72,emit=.3)
    return P

# ------------------------------------------------------------------ ég és fény
def eg(teto='#bfe0f2',alja='#f3faff',ero=.38,fold=None):
    """Színátmenetes ég: a kamera a képernyőn fentről lefelé `teto` - `alja` átmenetet lát, a tárgyakat puhán megvilágítja. `fold`: az alulról jövő szórt fény."""
    w=bpy.data.worlds.new('eg'); lib.S.world=w; w.use_nodes=True; t=w.node_tree; n=t.nodes; L=t.links.new; n.clear()
    tc=n.new('ShaderNodeTexCoord'); out=n.new('ShaderNodeOutputWorld')
    def atmenet(also,felso,forras,k,b):
        s=n.new('ShaderNodeSeparateXYZ'); L(tc.outputs[forras],s.inputs[0]); m=n.new('ShaderNodeMath'); m.operation='MULTIPLY_ADD'; m.use_clamp=True; m.inputs[1].default_value=k; m.inputs[2].default_value=b; L(s.outputs['Y' if forras=='Window' else 'Z'],m.inputs[0])
        r=n.new('ShaderNodeValToRGB'); r.color_ramp.interpolation='EASE'; r.color_ramp.elements[0].color=(*lin(also),1); r.color_ramp.elements[1].color=(*lin(felso),1); L(m.outputs[0],r.inputs[0]); return r.outputs[0]
    kep_=n.new('ShaderNodeBackground'); L(atmenet(alja,teto,'Window',1.7,-.7),kep_.inputs[0]); kep_.inputs[1].default_value=1
    szort=n.new('ShaderNodeBackground'); L(atmenet(fold or alja,'#f6fbff','Generated',.5,.5),szort.inputs[0]); szort.inputs[1].default_value=ero
    lp=n.new('ShaderNodeLightPath'); mx=n.new('ShaderNodeMixShader'); L(lp.outputs['Is Camera Ray'],mx.inputs[0]); L(szort.outputs[0],mx.inputs[1]); L(kep_.outputs[0],mx.inputs[2]); L(mx.outputs[0],out.inputs[0])
def _feny(fo,derit,hatso,szin,ero=1,kozep=(0,0,3)):
    """A `laborfeny()` elrendezése nagyobb térre: puha, meleg főfény balról, hideg derítés jobbról, hátulról enyhe perem."""
    x,y,z=kozep
    area((x-24,y-24,34),kozep,12,fo*ero,szin); area((x+30,y-18,20),kozep,20,derit*ero,'#cfeaff'); area((x-8,y+26,32),(x,y+6,4),20,hatso*ero,'#eaf7ff')
def nappal(ero=1,kozep=(0,0,3)): _feny(19000,3200,5200,'#fff5e6',ero,kozep)
def alkony(ero=1,kozep=(0,0,3)): _feny(17000,3600,6000,'#ffdcbc',ero,kozep)
def este(ero=1,kozep=(0,0,3)):
    """Holdfényes, világoskék éjszaka: hideg főfény, hogy a figurák teljesen látszódjanak."""
    _feny(11500,3400,6500,'#d5e6ff',ero,kozep)

# ------------------------------------------------------------------ talaj, dombok
def talaj(m,szel=160,elol=-40,hatul=60,z=0,nev='talaj'): slab(nev,szel,hatul-elol,2,1,.2,m,loc=(0,(elol+hatul)/2,z-2))
def domb(m,w=22,h=5,d=12,**k):
    """Lágy, gömbölyű domb: a talajból kiemelkedő lapított félgömb."""
    with grp('domb',**k): ball('domb',1,m,seg=96,scale=(w/2,d/2,h))
def dombsor(m,db=5,szel=90,y=40,h=6,mag=1,d=14,z=0):
    r=random.Random(mag)
    for i in range(db): domb(m,szel/db*r.uniform(1.5,2.1),h*r.uniform(.65,1.15),d,loc=(-szel/2+(i+.5)*szel/db+r.uniform(-2,2),y+r.uniform(-2,2),z))

# ------------------------------------------------------------------ gömbölyű formák
def _gombok(nev,lista,m,**k):
    """Egybeolvadt gömbökből álló, sima test. lista: (x,y,z,r)."""
    with grp(nev,**k):
        mb=bpy.data.metaballs.new(nev); mb.resolution=mb.render_resolution=.16*max(.5,max(r for *_,r in lista)); mb.threshold=.35
        for x,y,z,r in lista:
            e=mb.elements.new(); e.co=(x,y,z); e.radius=r*1.42
        tmp=bpy.data.objects.new('tmp_'+nev+str(len(bpy.data.objects)),mb); lib.S.collection.objects.link(tmp); dg=bpy.context.evaluated_depsgraph_get(); dg.update()
        me=bpy.data.meshes.new_from_object(tmp.evaluated_get(dg)); bpy.data.objects.remove(tmp); bpy.data.metaballs.remove(mb)
        for p in me.polygons: p.use_smooth=True
        o=add(nev,me,m=m); s=o.modifiers.new('s','SMOOTH'); s.iterations=6; s.factor=.6; return o
def felho(P,s=1,mag=0,m=None,**k):
    """Telt, gömbölyű felhő, lapos aljjal. Kb. 6 x 2,6 egység, a közepe az origó."""
    r=random.Random(mag+7); l=[(0,0,.45,1.25),(-1.45,.1,.1,.95),(1.5,0,.15,1.0),(-2.5,0,-.2,.6),(2.55,.05,-.15,.66),(r.uniform(-.9,-.5),.1,.95,.85),(r.uniform(.5,.9),-.1,.9,.8)]
    with grp('felho',scale=s,**k): _gombok('pamacs',l,m or P['felho'],scale=(1,.8,.9))
def lombkorona(P,m=None,mag=0,**k):
    r=random.Random(mag+3); l=[(0,0,0,1.5)]+[(1.05*math.cos(a+r.uniform(-.2,.2)),.95*math.sin(a),r.uniform(-.35,.55),r.uniform(.8,1.05)) for a in (TAU*i/6 for i in range(6))]+[(.15,0,1.05,.95)]
    _gombok('lomb',l,m or P['lomb'],**k)
def fa(P,s=1,mag=0,m=None,**k):
    """Gömbölyű lombú fa, kb. 6,2 magas."""
    with grp('fa',scale=s,**k):
        lathe('torzs',[(0,0),(.62,0,.1),(.36,.7,.4),(.3,3.4),(0,3.4)],P['torzs'],n=40)
        tube('ag',[(0,0,2.2),(.55,-.1,2.9),(1.0,-.1,3.5)],.14,P['torzs'])
        lombkorona(P,m,mag,loc=(0,0,4.4),scale=1.05)
def fenyo(P,s=1,m=None,ho=False,**k):
    """Három telt kúpból rakott fenyő, kb. 6,5 magas. `ho`: hósapkák a szinteken."""
    with grp('fenyo',scale=s,**k):
        cyl('torzs',.34,1.3,P['torzs'],n=32)
        for i,(r,z,h) in enumerate(((1.9,.9,2.5),(1.5,2.5,2.2),(1.05,4.0,2.2))):
            lathe('szint',[(0,z),(r,z,.28),(.16,z+h,.16),(0,z+h)],m or P['fenyo'],n=48,seg=8)
            if ho: lathe('hosapka',[(r*.52,z+h*.5),(r*.62,z+h*.42,.1),(.2,z+h+.08,.16),(0,z+h+.08)],P['ho'],n=48,seg=8)
def bokor(P,s=1,mag=0,m=None,**k):
    r=random.Random(mag+11); _gombok('bokor',[(0,0,.55,.95),(-.95,0,.35,.7),(.95,.05,.4,.75),(r.uniform(-.4,.4),-.3,.35,.75)],m or P['lomb2'],scale=s,**k)
def fucsomo(P,s=1,m=None,**k):
    """Öt telt fűlevél: ennyi jelzi a rétet, nem fűszálak."""
    with grp('fu',scale=s,**k):
        for i,(x,d,h) in enumerate(((-.36,28,.62),(-.17,12,.9),(.02,-3,1.05),(.2,-15,.85),(.38,-30,.6))): lathe('level',[(0,0),(.1,.02,.05),(.12,h*.45,.2),(.02,h,.02),(0,h)],m or P['fu2'],n=16,loc=(x,0,0),rot=(0,-d,0),scale=(1,.6,1))
def virag(P,s=1,szin='vanilia2',**k):
    with grp('virag',scale=s,**k):
        cyl('szar',.05,.7,P['lomb2'],b=.02,n=12); [ball('szirom',.15,mat('szirom_'+szin,SZIN.get(szin,szin),.5),seg=16,loc=(.17*math.cos(TAU*i/5),0,.76+.17*math.sin(TAU*i/5)),scale=(1,.5,1)) for i in range(5)]; ball('kozep',.12,P['feher'],seg=16,loc=(0,-.06,.76))
def szikla(P,s=1,mag=0,m=None,**k):
    """Sima, telt kavics vagy szikla, kb. 2 széles. Egy nagy és egy kisebb tömb."""
    r=random.Random(mag+5)
    def ko(rr_,loc,sc):
        bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=2,radius=rr_)
        for v in bm.verts: v.co*=1+r.uniform(-.13,.13)
        me=bpy.data.meshes.new('ko'); bm.to_mesh(me); bm.free(); o=add('ko',me,loc=loc,rot=(0,0,r.uniform(0,360)),scale=sc,m=m or P['ko']); q=o.modifiers.new('s','SUBSURF'); q.levels=q.render_levels=2
        for p in me.polygons: p.use_smooth=True
    with grp('szikla',scale=s,**k): ko(1,(0,0,.35),(1.05,.85,.8)); ko(.55,(.95,-.35,.15),(1,.9,.8))

# ------------------------------------------------------------------ víz, tűz, hó
def viz(P,w,d,z=0,m=None,hullam=True,mag=0,**k):
    """Kocsonyás víztükör, rajta néhány lapos, gyűrű alakú fodor."""
    with grp('viz',**k):
        slab('viztukor',w,d,.6,min(w,d)*.12,.12,m or P['viz'],loc=(0,0,z-.6)); r=random.Random(mag)
        if hullam:
            for _ in range(int(w*d/55)+2):
                R=r.uniform(.6,1.5); torus('fodor',R,.045,P['feher'],n=64,k2=8,loc=(r.uniform(-w/2+2,w/2-2),r.uniform(-d/2+1.5,d/2-1.5),z+.01),scale=(1,.55,.6))
def hullamsor(P,w,h=1,m=None,db=None,**k):
    """Tömör, taréjos hullámsor (a kép elejére vagy a horizontra), felül fehér habbal."""
    db=db or int(w/2.6); L_=w/db
    pts=[(-w/2,-h*1.6)]+[(-w/2+i*L_/8,h*(.5-.5*math.cos(TAU*i/8))**1.4*.8) for i in range(db*8+1)]+[(w/2,-h*1.6)]
    with grp('hullamsor',**k):
        sil('hullam',[(pts,False)],1.1,.14,m or P['viz2'],rot=(90,0,0))
        for i in range(db): ball('hab',.24*h,P['feher'],seg=20,loc=(-w/2+(i+.5)*L_,-.25,h*.78),scale=(1.7,1,.7))
def tuz(P,s=1,fahasab=True,**k):
    """Tábortűz: három tömör, csepp alakú láng, körülötte kövek, alatta keresztbe rakott hasábok. Kb. 2,6 magas. A fényét külön kell adni (`tuzfeny`)."""
    def csepp(r,h,m,loc,rot=(0,0,0)): lathe('lang',[(0,0),(r*.55,.03,.2),(r,h*.3,.5),(r*.45,h*.68,.4),(.03,h,.03),(0,h)],m,n=40,seg=10,loc=loc,rot=rot)
    with grp('tuz',scale=s,**k):
        csepp(.78,2.5,P['parazs'],(0,.15,.25)); csepp(.55,1.7,P['lang'],(-.3,-.25,.25),(0,-10,0)); csepp(.42,1.35,P['lang'],(.42,-.2,.25),(0,13,0)); csepp(.36,1.0,P['lang1'],(.02,-.55,.25))
        if fahasab:
            for a in (20,80,140): cyl('hasab',.2,2.3,P['torzs2'],b=.06,n=24,loc=(-1.15*math.cos(math.radians(a)),-1.15*math.sin(math.radians(a)),.22),rot=(0,90,a))
        for i in range(9): a=TAU*i/9; ball('ko',.3,P['ko' if i%2 else 'ko2'],seg=20,loc=(1.45*math.cos(a),1.45*math.sin(a),.12),scale=(1,1,.75))
def tuzfeny(loc,ero=900,szin='#ffbf86',r=1.2):
    l=bpy.data.lights.new('tuz','POINT'); l.energy=ero; l.color=lin(szin); l.shadow_soft_size=r; o=bpy.data.objects.new('tuz',l); lib.S.collection.objects.link(o); o.location=loc; o.visible_camera=False; return o
def hokupac(P,s=1,mag=0,**k): _gombok('hokupac',[(0,0,.1,1.1),(-1.1,.1,0,.8),(1.15,0,0,.85),(.3,-.2,.4,.7)],P['ho'],scale=(s,s,s*.8),**k)
def hoember(P,s=1,**k):
    with grp('hoember',scale=s,**k):
        for r,z in ((1.0,.85),(.72,2.15),(.52,3.15)): ball('golyo',r,P['ho'],loc=(0,0,z))
        for x in (-.18,.18): ball('szem',.075,P['INK'],seg=16,loc=(x,-.47,3.28))
        lathe('repa',[(0,0),(.11,0,.04),(.02,.6,.02),(0,.6)],P['lang'],n=20,loc=(0,-.46,3.12),rot=(90,0,0)); [ball('gomb',.08,P['INK'],seg=16,loc=(0,-.7-.03*i,2.35-.35*i)) for i in range(2)]
        cyl('karima',.62,.08,P['B3'],n=40,loc=(0,0,3.55)); cyl('kalap',.4,.6,P['B3'],n=40,loc=(0,0,3.6))
def nap(szin='#fff3cf',r=3,**k):
    with grp('nap',**k): ball('korong',r,mat('nap'+szin,szin,.6,emit=.9),scale=(1,.15,1))
def hold(P,r=2.6,**k):
    with grp('hold',**k):
        ball('korong',r,mat('hold','#f4f8ff',.6,emit=.75),scale=(1,.25,1)); [cyl('krater',a*r,.05,mat('krater','#dbe6f5',.7,emit=.6),n=32,loc=(x*r,-.27*r*math.sqrt(max(.05,1-x*x-z*z))+.02,z*r),rot=(90,0,0)) for a,x,z in ((.2,-.35,.3),(.13,.3,-.1),(.16,-.1,-.45),(.09,.4,.45))]

# ------------------------------------------------------------------ építmények
def kerites(P,hossz=12,h=1.9,m=None,**k):
    """Fehér léckerítés, lekerekített hegyű lécekkel. x mentén, a közepe az origó."""
    m=m or P['feher']; n=int(hossz/.95)
    with grp('kerites',**k):
        for z in (h*.32,h*.72): slab('korlat',hossz,.16,.24,.07,.05,m,loc=(0,.14,z))
        for i in range(n+1): sil('lec',[([(-.27,0,.05),(.27,0,.05),(.27,h-.22,.12),(0,h+.12,.14),(-.27,h-.22,.12)],False)],.18,.05,m,loc=(-hossz/2+i*hossz/n,0,0),rot=(90,0,0))
def deszkafal(P,w,h,m=None,m2=None,**k):
    """Álló deszkafal két váltakozó árnyalattal."""
    n=max(2,int(w/1.1))
    with grp('deszkafal',**k):
        for i in range(n): slab('deszka',w/n-.05,.35,h,.08,.06,(m or P['deszka']) if i%2 else (m2 or P['deszka2']),loc=(-w/2+(i+.5)*w/n,0,0))
def zaszlo(P,szin='korall',h=5,**k):
    m=mat('zaszlo_'+szin,SZIN.get(szin,szin),.55)
    with grp('zaszlo',**k):
        cyl('rud',.1,h,P['feher'],n=24); ball('gomb',.2,P['ST'],seg=24,loc=(0,0,h+.1))
        loft('lobogo',[[(x,.22*math.sin(x*2.1)+q_,h-.25-(0 if t else 1.35)+(.14*x if not t else -.14*x)) for q_,t in ((-.03,0),(.03,0),(.03,1),(-.03,1))] for x in [i*.14 for i in range(17)]],m)
def lada(P,s=1,**k):
    with grp('lada',scale=s,**k):
        slab('doboz',1.6,1.6,1.45,.1,.06,P['deszka']); [slab('lec',1.72,1.72,.24,.1,.06,P['deszka2'],loc=(0,0,z)) for z in (0,1.3)]; [slab('lap',.46,1.5,.08,.05,.03,P['deszka'],loc=(x,0,1.52)) for x in (-.52,0,.52)]
def hordo(P,m=None,**k):
    with grp('hordo',**k): lathe('test',[(0,0),(.7,0,.12),(.86,1.0,.8),(.7,2.0,.12),(0,2.0)],m or P['B2'],n=56,seg=8); [torus('abroncs',.79,.07,P['ST2'],loc=(0,0,z)) for z in (.5,1.5)]
def tabla(P,felirat,w=5,h=1.5,lab=2.2,m=None,**k):
    """Kétlábú fatábla a játék betűtípusával."""
    with grp('tabla',**k):
        for x in (-w*.36,w*.36): cyl('lab',.15,lab+h*.5,P['deszka2'],n=24,loc=(x,.15,0))
        slab('lap',w,h,.26,.22,.08,m or P['feher'],loc=(0,.12,lab+h/2),rot=(90,0,0)); text(felirat,h*.56,P['INK'],loc=(0,-.16,lab+h/2-.03),rot=(90,0,0),font='tabla')
def selejt(P,s=1,szin='korall2',**k):
    """A minden helyszínen elrejtett pecsét: keretes SELEJT felirat, a síkja az xy (forgasd a felületre)."""
    m=mat('selejt_'+szin,SZIN.get(szin,szin),.6)
    with grp('selejt',scale=s,**k):
        text('SELEJT',.62,m,font='tabla',ex=.02)
        for y in (-.42,.42): slab('keret',2.5,.07,.03,.03,.01,m,loc=(0,y,0))
        for x in (-1.25,1.25): slab('keret',.07,.9,.03,.03,.01,m,loc=(x,0,0))

def mintalap():
    reset(); lib.S=bpy.context.scene; P=kpal(); eg('#bfe0f2','#f1f9ff'); talaj(P['fu']); dombsor(P['fu1'],y=46,h=9)
    hely=iter([(x,y) for y in (14,6,-2,-9) for x in (-17,-11,-5,1,7,13,19)])
    for f in (lambda **k:fa(P,**k),lambda **k:fa(P,mag=4,m=P['lomb1'],**k),lambda **k:fenyo(P,**k),lambda **k:fenyo(P,ho=True,**k),lambda **k:hoember(P,**k),lambda **k:zaszlo(P,**k),lambda **k:tabla(P,'SELEJT TANYA',4.6,1.3,**k),
        lambda **k:bokor(P,1.3,**k),lambda **k:szikla(P,1.4,**k),lambda **k:szikla(P,1.3,mag=2,m=P['homok2'],**k),lambda **k:tuz(P,**k),lambda **k:hokupac(P,**k),lambda **k:lada(P,**k),lambda **k:hordo(P,**k),
        lambda **k:kerites(P,5,**k),lambda **k:deszkafal(P,4.4,3,**k),lambda **k:fucsomo(P,1.4,**k),lambda **k:virag(P,1.8,**k),lambda **k:viz(P,5,4,z=.3,**k),lambda **k:hullamsor(P,5,**k),lambda **k:selejt(P,1.6,**k)):
        x,y=next(hely); f(loc=(x,y,.02))
    felho(P,1.6,loc=(-14,30,14)); felho(P,1.2,mag=3,loc=(6,34,17)); hold(P,loc=(20,40,15)); nap(loc=(-28,44,16))
    jatekkamera(1,6,-2,42,24,17,24,tavol=1); nappal(1.5)
if __name__=='__main__':
    mintalap(); ut=os.path.join(os.environ.get('LABOR_KI','/tmp'),'kulter.png'); render(ut,1120,630,20,adaptive=.1,threads=2); print(ut)
