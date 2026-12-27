"""Közös labor-berendezés: a terem elemei és kb. hatvan apró tárgy, amelyekből minden helyszín összeállítható.

Használat a saját fájlodban (a szokásos importok után):
    from hatter import *
    P=hpal()                      # a palette() színei, plusz a berendezés anyagai; mehet a props/szoba függvényeinek is
    V=tavoli(P)                   # ugyanaz világosabban, lágyabban: a leghátsó tárgyaknak add ezt P helyett
    terem(P)                      # csempefal, felső fal, párkány, pult, hátperem, kábelcsatorna
    reagens(P,'NaCl',loc=(4,18,0)); asztalilampa(P,loc=(-12,16,0),rot=(0,0,30))
Minden tárgy: f(P, ..., loc=, rot=, scale=). Az origója a talpa közepe (falra valónál a háta közepe), az eleje a néző felé (-y) néz.
Mindegyik külön `mozgo()` csomópont, a neve a tárgyé (ismétlésnél nev_2, nev_3). Ami rajta belül mozoghat, az is külön csomópont.
Lista: `TARGYAK` a fájl végén. Képes katalógus: ki/hatter-keszlet.png. Kész terem: ki/hatter.png.
"""
from lib import *; import lib
from props import *; import props
from szoba import palyaszin
from mathutils import noise

# ------------------------------------------------------------------ alap
def T(nev,loc=(0,0,0),rot=(0,0,0),scale=1):
    n=nev; i=1
    while n in bpy.data.objects: i+=1; n=f'{nev}_{i}'
    return mozgo(n,loc=loc,rot=rot,scale=scale)
def hpal():
    lib.FONTS.clear(); P=palette(); P.update(palyaszin())
    P['PAP']=mat('papir','#fbfdfe',.75); P['PAP2']=mat('papir2','#e3eff6',.8); P['PEC']=mat('pecset','#3f93cf',.6)
    P['FA']=mat('fa','#f1dfc2',.6); P['HUS']=mat('hus','#f3b1a8',.32,coat=.4,sss=.2); P['CSONT']=mat('csont','#f4eedd',.4,coat=.2,sss=.15)
    P['LDPE']=mat('ldpe','#f3f9fc',.35,sss=.2); P['SZIL']=mat('szilikon','#a9d6ef',.5,coat=.1); P['RONGY']=mat('rongy','#b7dbef',.9); P['LEVEL']=mat('level','#a9cbd0',.45,coat=.2)
    P['VIZ']=liquid('viz',(.90,.985,1),(.42,.76,.92),.30,emit=.12); P['FORM']=liquid('formalin',(.985,.995,1),(.74,.91,.97),.06,emit=.1); P['TEJ']=glass('tejuveg',tint=(.9,.96,.99),edge=(.72,.88,.96),body=.45,rough=.25)
    P['TABLA']=glass('uvegtabla',tint=(.985,.995,1),edge=(.7,.88,.97),body=.01,gloss=.22,rough=.08); P['LANG']=mat('lang','#a9e4ff',.4,emit=2.4,alpha=.75); P['VATTA']=mat('vatta','#fbfdff',.95,sss=.2)
    return P
def tavoli(P,k=.42,szin='#c9e3f2'):
    """Légtávlat: a leghátsó tárgyak anyagai kevésbé kontrasztosak, alig tükröznek."""
    V={}; kod=lin(szin)
    for n,m in P.items():
        b=m.node_tree.nodes.get('Principled BSDF') if m.node_tree and 'ki' not in m else None
        if not b or n in ('GLOW','LAMP','LANG'): V[n]=m; continue
        nev=m.name.split('.')[0]+'_tav'
        if nev not in MATS:
            u=m.copy(); u.name=nev; b=u.node_tree.nodes['Principled BSDF']; c=b.inputs['Base Color'].default_value; kk=k*(1.35 if n in ('INK','LCD','RUB','BLK') else 1)
            b.inputs['Base Color'].default_value=(*[a*(1-kk)+z*kk for a,z in zip(c[:3],kod)],1); b.inputs['Coat Weight'].default_value*=.35; b.inputs['Roughness'].default_value=max(.35,b.inputs['Roughness'].default_value); MATS[nev]=u
        V[n]=MATS[nev]
    return V
def lap(name,w,d,h,R,r,m,**k):
    """Lekerekített lap, fekvő. Mint a `slab`, de a részletességet követi."""
    r=min(r,h*.49); return stack(name,rr(w,d,R,q(8,2)),[(r,0),(0,0,r),(0,h,r),(r,h)],m,seg=q(4,1),**k)
def tab(name,w,h,t,R,m,**k):
    """Álló lap az xz síkban, a közepe az origó, a néző felé néz, a háta y=0."""
    with grp(name+'_a',**k): return lap(name,w,h,t,R,min(.08,t*.4),m,rot=(90,0,0))
def cs(name,prof,m,n=64,seg=5,**k): return lathe(name,prof,m,n=n,seg=seg,**k)
def elek(name,items,m,bev=.03,**k):
    o=boxes(name,items,m,**k); b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=q(3,1); b.harden_normals=True; return o
def ivlap(name,r,w,h,z,m,off=.03,kozep=0,n=20):
    """Hengerre simuló címke, a közepe `kozep` fokra a szembe iránytól."""
    n=q(n,8); a=w/r; me=bpy.data.meshes.new(name); vs=[]; fs=[]; k=math.radians(kozep); R=r+off
    for i in range(n+1):
        t=k-a/2+a*i/n
        for v in (z-h/2,z+h/2): vs.append((R*math.sin(t),-R*math.cos(t),v))
        if i<n: b=2*i; fs.append((b,b+2,b+3,b+1))
    me.from_pydata(vs,[],fs); [setattr(p,'use_smooth',True) for p in me.polygons]; return add(name,me,m=m)
def ivszoveg(s,size,m,r,z,off=.045,font='tabla',kozep=0,space=1):
    """Hengerre simuló felirat."""
    o=text(s,size,m,font=font,ex=0,space=space); dg=bpy.context.evaluated_depsgraph_get(); dg.update(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
    R=r+off; k=math.radians(kozep)
    for v in me.vertices: t=k+v.co.x/R; v.co=(R*math.sin(t),-R*math.cos(t),z+v.co.y)
    return add('t_'+s[:8],me,m=m)
def cimke(P,r,w,h,z,cim,al='',sav='B2',kozep=0):
    ivlap('cimke',r,w,h,z,P['CER'],kozep=kozep)
    if sav: ivlap('cimkesav',r,w,h*.16,z+h*.42,P[sav],off=.036,kozep=kozep)
    s=cim.split('\n'); ivszoveg(cim,min(h*(.52 if al else .62)/(1 if len(s)==1 else len(s)*.82),w*2.0/max(1,*[len(a) for a in s])),P['INK'],r,z+(h*.06 if al else -h*.06 if sav else 0),kozep=kozep)
    if al: ivszoveg(al,h*.15,P['INK'],r,z-h*.3,font='semi',kozep=kozep)
def osztas(P,r,z0,z1,n,nagy=5,w=.7,kozep=-28,m='CER',szam=None):
    """Beosztás üvegre, a hengeren: minden `nagy`-odik hosszabb, `szam(i)` a felirata."""
    for i in range(n+1):
        z=z0+(z1-z0)*i/n; b=i%nagy==0; ivlap('osztas',r,w if b else w*.55,.045,z,P[m],off=.02,kozep=kozep,n=6)
        if b and szam and i: ivszoveg(szam(i),w*.5,P[m],r,z,off=.02,kozep=kozep+math.degrees(w*1.05/r))
def rajz(name,o,suru,ero,seed=0):
    """Szerves felszín: zajjal elmozdított háló."""
    for v in o.data.vertices: v.co+=v.co.normalized()*ero*(noise.noise(v.co*suru+Vector((seed*7.3,seed*3.1,0))))
    return o

# ------------------------------------------------------------------ terem
def csempefal(P,w=92,h=13.8,s=4.6,seed=3,**k):
    """Kék csempefal, az eleje y=0, alul z=0. Fuga, apró dőlések, hogy éljen a tükröződés."""
    g=.14; nx=round(w/s); nz=max(1,round(h/s)); rnd=random.Random(seed)
    with T('csempefal',**k):
        def b(bm):
            for i in range(nx):
                for j in range(nz): bmesh.ops.create_cube(bm,size=1,matrix=Matrix.Translation((-nx*s/2+i*s+s/2,.25+rnd.uniform(-.015,.015),j*s+s/2))@Matrix.Rotation(rnd.uniform(-.006,.006),4,'Z')@Matrix.Rotation(rnd.uniform(-.006,.006),4,'X')@Matrix.Diagonal((s-g,.5,s-g,1)))
        o=join_mesh('csempek',b,P['FAL']); m=o.modifiers.new('b','BEVEL'); m.width=.12; m.segments=q(4,1); m.harden_normals=True
        boxes('fuga',[(0,.3,nz*s/2,nx*s,.4,nz*s)],P['FUGA'])
def festettfal(P,w=92,h=30,**k):
    with T('festettfal',**k): boxes('fal',[(0,.25,h/2,w,.5,h)],P['FALF'])
def parkany(P,w=92,**k):
    with T('parkany',**k): lap('parkany',w,.9,.55,.12,.12,P['W']); lap('el',w+.02,.94,.1,.12,.03,P['B2'],loc=(0,0,.12))
def pult(P,w=100,d=37.8,perem=True,**k):
    """Munkalap: a teteje z=0, a hátsó éle y=0, előre d mély."""
    with T('pult',**k):
        stack('pultlap',rr(w,d,1.2,q(8,2)),[(.3,-1.6),(0,-1.5,.2),(0,0,.45),(.6,0)],P['PAD'],loc=(0,-d/2,0)); stack('elcsik',rr(w+.04,d+.04,1.22,q(8,2)),[(0,-1.18),(0,-.86)],P['B2'],loc=(0,-d/2,0))
        if perem: lap('hatperem',w,1.0,1.1,.2,.2,P['W'],loc=(0,-.7,0))
def csatorna(P,w=30,n=4,**k):
    """Kábelcsatorna konnektorokkal, falra. A közepe az origó."""
    with T('csatorna',**k):
        with grp('f',rot=(90,0,0)):
            lap('test',w,2.3,.6,.22,.12,P['W']); lap('fedel',w-.5,1.5,.66,.12,.04,P['CER'])
            for i in range(n):
                x=-w/2+w*(i+.5)/n
                lap('keret',1.9,1.9,.78,.28,.07,P['B1'],loc=(x,0,0)); stack('szegely',rr(1.6,1.6,.2,q(6,2)),[(0,.7),(0,.82,.03),(.05,.82)],P['CER'],loc=(x,0,0)); cs('feszek',[(.56,.83),(.62,.84,.02),(.66,.83)],P['ST2'],n=40,loc=(x,0,0)); cs('fenek',[(0,.826),(.56,.826)],P['PAP2'],n=40,loc=(x,0,0))
                for s in (-1,1): cs('lyuk',[(0,.832),(.09,.832)],P['INK'],n=16,loc=(x+s*.26,0,0))
            x=w/2-1.0; lap('kapcsolo',.7,1.0,.8,.1,.06,P['B2'],loc=(x,0,0)); cs('led',[(0,.86),(.08,.86,.02),(.09,.8)],P['GLOW'],n=16,loc=(x,.3,0))
def terem(P,w=92,melyseg=37.8,fal_y=23,csat=True):
    """Az egész terem alapja a mintakép méreteivel: a csempefal eleje y=fal_y, a pult teteje z=0, a párkány z=13,6."""
    csempefal(P,w,loc=(0,fal_y-.25,-.2)); festettfal(P,w,loc=(0,fal_y,13.6)); parkany(P,w,loc=(0,fal_y-.2,13.6)); pult(P,w+8,melyseg,loc=(0,fal_y-.2,0))
    if csat: csatorna(P,26,4,loc=(-9,fal_y-.26,8.2))
def ablak(P,w=21,h=18,kilatas=True,redony=.45,nyil=0,**k):
    """Kétszárnyú ablak párkánnyal, kilincsekkel, zsinóros redőnnyel. Alul z=0, a háta y=0, `redony`: mennyire van leengedve (0-1)."""
    with T('ablak',**k):
        m=MATS.get('eg')
        if not m:
            m=bpy.data.materials.new('eg'); m.use_nodes=True; n=m.node_tree.nodes; L=m.node_tree.links.new; n.clear(); e=n.new('ShaderNodeEmission'); g=n.new('ShaderNodeValToRGB'); tc=n.new('ShaderNodeTexCoord'); sx=n.new('ShaderNodeSeparateXYZ'); o=n.new('ShaderNodeOutputMaterial')
            L(tc.outputs['Generated'],sx.inputs[0]); L(sx.outputs['Z'],g.inputs[0]); L(g.outputs[0],e.inputs[0]); L(e.outputs[0],o.inputs[0]); e.inputs[1].default_value=1.1; g.color_ramp.elements[0].color=(.97,.99,1,1); g.color_ramp.elements[1].color=(.46,.76,.95,1); g.color_ramp.elements[1].position=.7
            m['ki']='eg'; m['ki_szin']=lin('#cfeafa'); m['ki_alfa']=1.0; MATS['eg']=m
        boxes('eg',[(0,-.02,h/2,w,.04,h)],m)
        if kilatas:
            a=mat('tav1','#d3e9f6',1,emit=.75); b=mat('tav2','#bfdff1',1,emit=.7); f=mat('felhok','#ffffff',1,emit=1.0); rnd=random.Random(5)
            x=-w/2; it=[]
            while x<w/2:
                ww=rnd.uniform(1.2,2.6); hh=rnd.uniform(1.6,4.6); it.append((min(x+ww/2,w/2-ww/2),-.06,hh/2,ww,.04,hh)); x+=ww
            boxes('hazak',it,a); boxes('gyar',[(-w*.3,-.1,1.5,4.6,.04,3.0),(-w*.3-1.6,-.1,3.4,.55,.04,6.8),(-w*.3-.6,-.1,2.9,.55,.04,5.8),(w*.27,-.1,1.1,5.4,.04,2.2)],b)
            for cx,cz,sc in ((-w*.3-1.0,8.2,1.0),(-w*.3+.6,9.6,1.35),(w*.24,h*.62,1.5)):
                for i in range(5): cs('felho',[(0,0),(sc*(.55+.4*math.sin(i*1.3+1)),0)],f,n=28,loc=(cx+(i-2)*sc*.75,-.14-.01*i,cz+.25*sc*math.sin(i*2.1)),rot=(90,0,0))
        t=.8
        for it in ((0,0,h,w+t,1.3,t),(0,0,0,w+t,1.3,t),(-w/2,0,h/2,t,1.3,h),(w/2,0,h/2,t,1.3,h),(0,0,h/2,.62,1.0,h)): elek('keret',[it],P['W'],.14)
        for s in (-1,1):
            X=s*w/4; W=w/2-1.0
            for it in ((X,-.1,.72,W,.7,.5),(X,-.1,h-.72,W,.7,.5),(X-W/2+.22,-.1,h/2,.45,.7,h-1.2),(X+W/2-.22,-.1,h/2,.45,.7,h-1.2)): elek('szarny',[it],P['CER'],.1)
            boxes('uvegtabla',[(X,-.25,h/2,W,.02,h-1.4)],P['TABLA'])
            for z in (h*.16,h*.84): cyl('zsaner',.14,.9,P['ST'],b=.04,n=20,loc=(s*(w/2-.38),-.66,z))
        with grp('kilincs',loc=(.42,-.55,h*.36)): lap('lemez',.34,1.5,.12,.12,.04,P['ST'],rot=(90,0,0)); tube('kar',path3([(0,-.1,0),(0,-.55,0),(0,-.6,-1.5)],.25),.12,P['ST'],smooth=False)
        lap('ablakparkany',w+2.6,3.4,.5,.3,.15,P['W'],loc=(0,-1.1,-.85)); lap('parkanyel',w+2.64,3.44,.1,.32,.03,P['B2'],loc=(0,-1.1,-.75))
        if redony>0:
            n=int((h-.8)/.55*redony)
            for s in (-1,1):
                X=s*w/4; W=w/2-.75; zb=h-.7-n*.55
                with mozgo(bpy_nev('redony')):
                    elek('lamella',[(X,-.85,h-.7-i*.55,W,.62,.055) for i in range(n)],P['W2'],.02)
                    lap('redonyalj',W,.55,.3,.12,.06,P['W'],loc=(X,-.85,zb-.45)); lap('redonytok',W+.1,.9,.6,.15,.08,P['W'],loc=(X,-.85,h-.62))
                    for d in (-.32,.32): tube('zsinor',[(X+d*W,-1.18,zb-.3),(X+d*W,-1.18,h-.4)],.04,P['B2'],smooth=False)
            with mozgo(bpy_nev('huzo'),loc=(w/4-1.0,-1.35,h-.4)): tube('zsinor',[(0,0,0),(0,0,-h*.72)],.045,P['B2'],smooth=False); cs('huzogomb',[(0,-.35),(.2,-.3,.08),(.13,.2,.05),(0,.25)],P['W'],n=24,loc=(0,0,-h*.72-.1))
def bpy_nev(nev):
    n=nev; i=1
    while n in bpy.data.objects: i+=1; n=f'{nev}_{i}'
    return n
def polc(P,w=24,d=4.8,konzol=True,**k):
    """Falipolc: a teteje z=0, a háta y=0."""
    with T('polc',**k):
        lap('lap',w,d,.55,.35,.15,P['W'],loc=(0,-d/2,-.55)); stack('polcel',rr(w+.04,d+.04,.37,q(8,2)),[(0,-.36),(0,-.2)],P['B2'],loc=(0,-d/2,0))
        if konzol:
            for s in (-1,1):
                sil('konzol',[([(0,0,.05),(-d*.85,0,.1),(-d*.85,-.35,.2),(-.5,-2.6,.6),(0,-2.8,.1)],False),([(-.45,-.5,.15),(-d*.55,-.5,.15),(-.45,-1.9,.2)],False)],.35,.08,P['ST'],loc=(s*w*.42,0,-.55),rot=(90,0,90))
                for z in (-.95,-2.7): screw(.14,P['ST'],P['INK'],loc=(s*w*.42+.32,-.06,z),rot=(90,0,0))
def szekreny(P,w=30,h=34,d=11,polcok=(11,22),ajto=(105,-100),**k):
    """Nyitott vegyszerszekrény: korpusz, polcok (z magasságok), két üveges ajtó a megadott fokban nyitva (0: csukva, None: nincs). A háta y=0."""
    with T('szekreny',**k):
        t=.7
        elek('hat',[(0,-.2,h/2,w,.4,h)],P['SZEK'],.05)
        for s in (-1,1): elek('oldal',[(s*(w/2-t/2),-d/2,h/2,t,d,h)],P['W'],.12); elek('sinek',[(s*(w/2-t-.06),y,h/2,.12,.35,h-2) for y in (-1.6,-d+1.6)],P['ST2'],.03); boxes('sinlyuk',[(s*(w/2-t-.125),y,1.6+i*.9,.02,.16,.3) for y in (-1.6,-d+1.6) for i in range(int((h-3)/.9))],P['INK'])
        elek('teto',[(0,-d/2,h-t/2,w+.5,d+.5,t)],P['W'],.14); elek('alj',[(0,-d/2,t/2,w-t,d,t)],P['W'],.1); boxes('elcsik',[(0,-d-.26,h-t/2,w+.3,.03,.2)],P['B2'])
        for z in polcok:
            lap('polc',w-2*t-.3,d-1.0,.45,.12,.1,P['CER'],loc=(0,-d/2+.1,z-.45)); tube('korlat',path3([(-w/2+t+.5,-d+1.2,z),(-w/2+t+.5,-d+.75,z+1.0),(w/2-t-.5,-d+.75,z+1.0),(w/2-t-.5,-d+1.2,z)],.3),.07,P['ST'],smooth=False)
        for s,a in zip((-1,1),ajto):
            if a is None: continue
            W=w/2-.15; H=h-1.2
            with mozgo(bpy_nev('ajto'),loc=(s*(w/2-.1),-d-.12,.75),rot=(0,0,a if s>0 else a)):
                x=-s*W/2
                for it in ((x,-.3,.6,W,.55,1.2),(x,-.3,H-.6,W,.55,1.2),(x-W/2+.55,-.3,H/2,1.1,.55,H),(x+W/2-.55,-.3,H/2,1.1,.55,H)): elek('keret',[it],P['W'],.12)
                boxes('uveg',[(x,-.3,H/2,W-2,.05,H-2.2)],P['TABLA']); tube('fogantyu',path3([(-s*(W-.55),-.55,H*.42),(-s*(W-.55),-1.1,H*.42),(-s*(W-.55),-1.1,H*.42+3),(-s*(W-.55),-.55,H*.42+3)],.3),.13,P['ST'],smooth=False)
                for z in (1.8,H-1.8): cyl('zsaner',.22,1.3,P['ST'],b=.05,n=24,loc=(0,-.1,z-.65))
def elszivofulke(P,w=40,h=30,d=18,tolo=.72,**k):
    """Elszívófülke belülről: terelőlemezes hátfal, oldalfalak, lámpa, légáram-kijelző, gázcsapok, felhúzott üveg tolóablak. A munkalap z=0, a hátfal eleje y=0, elöl y=-d. `tolo`: mennyire van felhúzva."""
    with T('elszivofulke',**k):
        elek('hatfal',[(0,.5,h/2,w,.4,h)],P['SZEK'],.05); boxes('res',[(0,.26,z,w-2,.1,.5) for z in (.9,h*.42,h*.8)],P['RUB'])
        for z0,z1 in ((1.25,h*.42-.3),(h*.42+.3,h*.8-.3),(h*.8+.3,h-.4)):
            with grp('terelo',loc=(0,.12,(z0+z1)/2),rot=(90,0,0)): lap('t',w-1.4,z1-z0,.22,.4,.08,P['W'])
            for x in (-w/2+1.6,0,w/2-1.6):
                for z in (z0+.7,z1-.7): screw(.2,P['ST'],P['INK'],loc=(x,-.1,z),rot=(90,0,x*9+z*31))
        for s in (-1,1):
            elek('oldal',[(s*(w/2+.3),-d/2,h/2,.6,d+1,h)],P['W2'],.1); elek('oszlop',[(s*(w/2+1.5),-d-.6,h/2,3.2,1.6,h)],P['W'],.3)
            for j,z in enumerate((5.2,8.4)):
                with grp('gazcsap',loc=(s*(w/2-.02),-d*.42-j*3,z),rot=(0,-s*90,0)): cs('rozetta',[(0,0),(.75,0),(.7,.18,.08),(0,.2)],P['CER'],n=40); cyl('szar',.2,1.0,P['ST'],b=.05,n=24); stack('csapgomb',knurl(.62,8,.12,n=q(64,24)),[(.06,.95),(0,1.0,.04),(0,1.5,.1),(.1,1.55)],P['B2' if j else 'B3'],ang=50); tube('csonk',path3([(0,0,.55),(-1.2,0,.55),(-1.5,0,1.1)],.25),.13,P['ST'],smooth=False)
        elek('teto',[(0,-d/2,h+.3,w+1.2,d+1,.6)],P['W2'],.1); boxes('lampatest',[(0,-d*.55,h-.15,w*.6,2.2,.3)],P['W']); boxes('lampa',[(0,-d*.55,h-.32,w*.56,1.6,.06)],P['LAMP'])
        lap('szarnyel',w,1.6,.35,.5,.15,P['ST'],loc=(0,-d-.5,.25))
        Z=h*tolo
        with mozgo(bpy_nev('toloablak'),loc=(0,-d-.35,Z)):
            H=h*.75; boxes('uveg',[(0,0,H/2,w-.6,.08,H)],P['TABLA']); elek('alsokeret',[(0,-.05,.35,w-.1,.7,.8)],P['W'],.15); tube('fogo',path3([(-w*.3,-.4,.35),(-w*.3,-1.0,.35),(w*.3,-1.0,.35),(w*.3,-.4,.35)],.35),.16,P['ST'],smooth=False)
        elek('fejlec',[(0,-d-.9,h+1.6,w+6,1.4,3.2)],P['W'],.3)
        with grp('kijelzo',loc=(w/2+1.5,-d-1.42,h*.62),rot=(90,0,0)):
            lap('keret',2.4,4.6,.14,.3,.05,P['B1']); lap('lcd',1.9,1.5,.2,.15,.03,P['LCD'],loc=(0,1.1,0)); text('0,5',.72,P['GLOW'],loc=(0,1.2,.21),font='tabla',ex=.004); text('m/s',.26,P['GLOW'],loc=(0,.65,.21),ex=.003)
            for i in range(3): cyl('nyomo',.32,.26,P['B2'] if i else P['W'],b=.06,n=32,loc=(0,-.3-i*.8,0))
        text('ELSZÍVÁS',1.3,P['B3'],loc=(-w*.5,-d-1.62,h+1.6),rot=(90,0,0),font='tabla',align='LEFT')
def mosogato(P,w=24,d=15,h=8,viz=.55,pw=60,pd=24,**k):
    """Mosogató a pultba süllyesztve: a pult teteje z=0, a medence közepe az origó. A víz (`vizfelszin`) és a lefolyó külön csomópont."""
    with T('mosogato',**k):
        sil('pultlap',[([(-pw/2,-pd/2,1),(pw/2,-pd/2,1),(pw/2,pd/2,.3),(-pw/2,pd/2,.3)],False),([(-w/2,-d/2,2),(w/2,-d/2,2),(w/2,d/2,2),(-w/2,d/2,2)],False)],1.4,.2,P['PAD'],loc=(0,0,-.7)); lap('hatperem',pw,1.0,1.1,.2,.2,P['W'],loc=(0,pd/2-.5,0))
        R=rr(w+.9,d+.9,2.4,q(10,3)); loft('perem',[[(x,y,z) for x,y in R(i)] for i,z in fillet([(0,0),(.02,.16,.1),(.5,.16,.1),(.62,-.3)],q(4,2))],P['ST'],cap=False)
        loft('medence',[[(x,y,z) for x,y in R(i)] for i,z in fillet([(.6,-.2),(.75,-h+.2,1.4),(w*.3,-h-.25)],q(8,3))],P['ST'],cap=True)
        with grp('lefolyo',loc=(0,0,-h-.2)): cs('gyuru',[(.9,0),(1.5,.0),(1.5,.1,.04),(.95,.12,.04),(.9,.02)],P['ST'],n=48); cs('mely',[(0,.01),(.92,.01)],P['INK'],n=40); elek('racs',[(0,0,.05,1.8,.16,.08),(0,0,.05,.16,1.8,.08)],P['ST'],.02)
        if viz:
            z=-h+h*viz
            with mozgo(bpy_nev('vizfelszin'),loc=(0,0,z)):
                bm=bmesh.new(); f=bm.faces.new([bm.verts.new((x,y,0)) for x,y in rr(w-.7,d-.7,1.7,q(10,3))(0)]); me=bpy.data.meshes.new('viz'); bm.to_mesh(me); bm.free(); add('viz',me,m=P['VIZ'])
def csap(P,h=11,ki=6.5,csepp=True,**k):
    """Hattyúnyakú laborcsap karral. A `csepp` a kifolyó alatt külön csomópont."""
    with T('csap',**k):
        cs('talp',[(0,0),(1.25,0),(1.25,.3,.1),(.8,.5,.15),(.62,1.2,.2),(.62,2.6,.1),(.74,2.65,.04),(.74,3.0,.06),(.5,3.1),(0,3.1)],P['W'],n=56); cs('gyuru',[(.6,1.45),(.68,1.45,.03),(.68,1.7,.03),(.6,1.7)],P['B2'],n=48)
        r=ki/2; pts=[(0,0,3.0),(0,0,h-r)]+[(0,-r+r*math.cos(t),h-r+r*math.sin(t)) for t in [math.pi*i/14 for i in range(1,14)]]+[(0,-ki,h-r),(0,-ki,h-r-1.0)]
        tube('nyak',pts,.36,P['ST'],smooth=False,bres=8); cs('kifolyo',[(0,0),(.4,0,.05),(.5,.15,.05),(.5,.95,.08),(.36,1.05)],P['W'],n=40,loc=(0,-ki,h-r-1.8))
        with mozgo(bpy_nev('csapkar'),loc=(.6,0,2.0)): cyl('tengely',.26,.8,P['ST'],b=.06,n=28,rot=(0,90,0)); tube('kar',path3([(.7,0,0),(1.3,-.2,.2),(1.9,-1.4,.9)],.4),.17,P['W'],smooth=False); ball('vege',.27,P['B2'],seg=24,loc=(1.9,-1.4,.9))
        if csepp:
            with mozgo(bpy_nev('csepp'),loc=(0,-ki,h-r-2.5)): cs('csepp',[(0,.42),(.06,.25),(.2,-.02,.1),(.17,-.18,.1),(0,-.24)],P['VIZ'],n=24)
def radiator(P,w=18,h=11,**k):
    with T('radiator',**k):
        n=int(w/1.5)
        for i in range(n): lap('tag',1.28,1.7,h,.55,.45,P['W'],loc=(-w/2+.75+i*1.5,-1.1,1.0))
        for z in (1.9,h-.0): cyl('cso',.32,w+.6,P['W'],b=.05,n=24,loc=(-w/2-.3,-1.1,z),rot=(0,90,0))
        with grp('szelep',loc=(w/2+.5,-1.1,h)): cyl('test',.45,.9,P['ST'],n=28,rot=(0,90,0)); stack('fej',knurl(.7,14,.07,n=q(112,28)),[(.05,.8),(0,.85,.04),(0,2.2,.15),(.2,2.3)],P['W'],rot=(0,90,0),ang=50)
def szellozo(P,w=9,h=5,**k):
    with T('szellozo',**k):
        with grp('f',rot=(90,0,0)): lap('keret',w,h,.3,.4,.1,P['W']); boxes('mely',[(0,0,.31,w-1.2,h-1.2,.02)],P['RUB'])
        n=int((h-1.2)/.55); elek('lamella',[(0,0,0,w-1.2,.5,.1)],P['W2'],.02) if False else None
        for i in range(n): elek('lamella',[(0,0,0,w-1.2,.55,.1)],P['W2'],.03,loc=(0,-.45,-h/2+.85+i*.55),rot=(35,0,0))

# ------------------------------------------------------------------ falra való
def falora(P,r=4.2,ora=(10,8),**k):
    """Falióra, a mutatók külön csomópontok (`kismutato`, `nagymutato`, `masodperc`), a tengelyük körül foroghatnak."""
    with T('falora',**k):
        with grp('f',rot=(90,0,0)):
            cs('haz',[(0,0),(r,0),(r,.8,.3),(r-.4,.95,.1),(r-.5,.6),(0,.6)],P['W'],n=96); ring('karika',r-.62,r-.48,.6,P['B2'],h=.05,n=q(96)); cs('lap',[(0,.62),(r-.6,.62)],P['CER'],n=80)
            ticks('perc',r-1.05,r-.8,.63,60,.05,P['B2'],skip=lambda i:i%5==0); ticks('orajel',r-1.45,r-.8,.63,12,.15,P['INK'])
            for i in range(1,13): a=math.radians(90-30*i); R=r-1.95; text(str(i),.72,P['INK'],loc=(R*math.cos(a),R*math.sin(a),.64),font='tabla',ex=.003)
            H,M=ora
            for nev,L,W,z,a in (('kismutato',r*.42,.26,.7,-(H%12+M/60)*30),('nagymutato',r*.68,.18,.76,-M*6)):
                with mozgo(bpy_nev(nev),loc=(0,0,z),rot=(0,0,a)): sil('m',[([(-W/2,-.5,.05),(W/2,-.5,.05),(W*.3,L,.04),(-W*.3,L,.04)],False)],.05,.015,P['INK'])
            with mozgo(bpy_nev('masodperc'),loc=(0,0,.82),rot=(0,0,-140)): elek('m',[(0,r*.25,0,.05,r*.9,.03)],P['B3'],.005); cyl('kozep',.2,.1,P['B3'],b=.03,n=24,loc=(0,0,-.03))
            cs('uveg',[(0,1.02),(r*.6,1.0),(r-.42,.9)],P['G2'],n=80)
def figyelmezteto(P,sor1='NE NYALD MEG!',sor2='MÉG EGYSZER',jel='!',w=8.5,**k):
    """Figyelmeztető tábla háromszöggel, saját felirattal."""
    with T('figyelmezteto',**k):
        h=3.6
        with grp('f',rot=(90,0,0)):
            lap('tabla',w,h,.22,.4,.07,P['CER']); stack('keret',rr(w-.35,h-.35,.3,q(8,2)),[(0,.22),(0,.235)],P['INK']); stack('belso',rr(w-.55,h-.55,.22,q(8,2)),[(0,.23),(0,.245)],P['CER'])
            x=-w/2+1.75; R=1.25; tri=lambda r,g:[(x+r*math.cos(math.radians(90+120*i)),-.22+r*math.sin(math.radians(90+120*i)),g) for i in range(3)]
            sil('haromszog',[(tri(R,.18),False),(tri(R*.66,.06),False)],.04,.008,P['INK'],loc=(0,0,.262)); text(jel,.85,P['INK'],loc=(x,-.2,.25),font='tabla',ex=.004)
            W=w-3.6; text(sor1,min(1.35,W*2.15/len(sor1)),P['INK'],loc=(.85+.0,.5,.25),font='tabla',ex=.004)
            if sor2: text(sor2,min(.8,W*1.9/len(sor2)),P['PEC'],loc=(.85,-.6,.25),font='tabla',ex=.004)
            for sx in (-1,1):
                for sy in (-1,1): cs('szeg',[(0,.32),(.1,.3,.03),(.12,.22)],P['ST'],n=16,loc=(sx*(w/2-.36),sy*(h/2-.36),0))
def latastabla(P,sorok=('S','EL','EJT','SELEJT','KÍSÉRLETEK'),w=6.6,h=10,**k):
    """Látásvizsgáló tábla."""
    with T('latastabla',**k):
        with grp('f',rot=(90,0,0)):
            lap('lap',w,h,.2,.3,.06,P['PAP']); y=h/2-1.5
            for i,s in enumerate(sorok): sz=2.6*(.66**i); text(s,sz,P['INK'],loc=(0,y,.21),font='tabla',ex=.003,space=1.25); y-=sz*.62+.62*(.8**i)
            boxes('vonal',[(0,-h/2+.75,.21,w-1.4,.07,.01)],P['B3'])
            for z in (h/2,-h/2): cyl('lec',.2,w+.5,P['W'],b=.05,n=20,loc=(-w/2-.25,z,.1),rot=(0,90,0))
def naptar(P,nap='13',ho='PÉNTEK',**k):
    with T('naptar',**k):
        with grp('f',rot=(90,0,0)):
            lap('hat',4.6,5.6,.2,.25,.06,P['W']); [lap('lap',4.2,4.9,.04,.08,.01,P['PAP'],loc=(0,-.25,.2+i*.05),rot=(0,0,(i-1.5)*.5)) for i in range(4)]
            boxes('fej',[(0,1.7,.41,4.2,1.0,.012)],P['B2']); text(ho,.62,P['CER'],loc=(0,1.68,.42),font='tabla',ex=.003); text(nap,2.7,P['INK'],loc=(0,-.7,.41),font='tabla',ex=.003)
            for x in (-1.3,1.3): torus('karika',.28,.06,P['ST'],loc=(x,2.4,.35),rot=(0,90,0),n=24)
def periodus(P,**k):
    """Periódusos rendszer, középen az Se elemmel."""
    with T('periodus',**k):
        with grp('f',rot=(90,0,0)): lap('lap',21,13.5,.3,.5,.1,P['W'])
        rows=[(0,17),(0,1,12,13,14,15,16,17),(0,1,12,13,14,15,16,17)]+[tuple(range(18))]*3; a=[];b=[];c=[]
        for r,cz in enumerate(rows):
            for q_ in cz:
                if (r,q_)!=(3,15): (a if q_ in(0,1) or q_==17 else b if 2<=q_<=11 else c).append((-9.4+q_*1.106,-.35,4.6-r*1.35,.98,.1,1.22))
        for r in range(2):
            for q_ in range(14): b.append((-7.0+q_*1.106,-.35,-4.1-r*1.35,.98,.1,1.22))
        elek('e1',a,P['B2'],.05); elek('e2',b,P['SZEK'],.05); elek('e3',c,P['B1'],.05)
        text('A SELEJTEK PERIÓDUSOS RENDSZERE',1.15,P['PEC'],loc=(-1.6,-.31,5.35),rot=(90,0,0),font='tabla',ex=.004); [boxes('jelek',[(x-.12,-.41,z+.18,.34,.01,.3),(x-.1,-.41,z-.32,.55,.01,.07)],P['W']) for x,_,z,*__ in a+b[:0]]
        with grp('se',loc=(-9.4+15*1.106,-.45,4.6-3*1.35),rot=(90,0,0)): lap('kocka',2.0,2.4,.4,.2,.08,P['B3']); text('Se',1.35,P['CER'],loc=(0,-.08,.41),ex=.01); text('34',.38,P['CER'],loc=(-.62,.85,.41),ex=.01)
def poszter(P,**k):
    """Anatómiai tábla: egy selejt keresztmetszete."""
    with T('poszter',**k):
        with grp('f',rot=(90,0,0)):
            lap('lap',9,12,.14,.1,.03,P['PAP']); text('A SELEJT RÉSZEI',.95,P['PEC'],loc=(0,5.0,.15),font='tabla',ex=.003)
            body=[(-1.7,-3.4,.6),(-2.0,-.5,1.5),(-1.3,2.2,1.2),(1.3,2.2,1.2),(2.0,-.5,1.5),(1.7,-3.4,.6),(.5,-3.2,.3),(0,-2.8,.3),(-.5,-3.2,.3)]
            sil('test',[(body,False)],.03,.006,P['B2'],loc=(0,-.2,.16)); sil('belso',[([(-1.0,-2.0,.6),(-1.0,-.2,.8),(1.0,-.2,.8),(1.0,-2.0,.6)],False)],.03,.006,P['B1'],loc=(0,-.2,.18))
            for x,y,r in ((-.65,1.1,.62),(.7,1.25,.8)): cs('szem',[(0,.2),(r,.2)],P['CER'],n=32,loc=(x,y,0)); cs('pup',[(0,.21),(r*.4,.21)],P['INK'],n=24,loc=(x+.1,y,0))
            for (x0,y0),(x1,y1),t in (((.8,1.3),(3.0,2.6),'SZEM'),((-.65,1.1),(-3.0,2.9),'MÁSIK SZEM'),((0,-1.3),(3.0,-1.4),'TRUTYI'),((-1.5,-3.0),(-3.0,-2.6),'LÁB (?)')):
                L=math.hypot(x1-x0,y1-y0); boxes('vonal',[((x0+x1)/2,(y0+y1)/2,.225,L,.05,.01,math.degrees(math.atan2(y1-y0,x1-x0)))],P['INK']); text(t,.56,P['INK'],loc=(x1+(.0 if x1<0 else .1),y1+.42,.2),font='tabla',ex=.003,align='CENTER')
            for i in range(3): boxes('sor',[(0,-4.6-i*.4,.15,6-i,.09,.01)],P['B1'])

# ------------------------------------------------------------------ üvegek
def _gomb(r,cz,z0,z1,n=26):
    t0=math.acos(max(-1,min(1,(z0-cz)/r))); t1=math.acos(max(-1,min(1,(z1-cz)/r))); return [(r*math.sin(t0+(t1-t0)*i/n),cz+r*math.cos(t0+(t1-t0)*i/n)) for i in range(n+1)]
def fozopohar(P,r=2.4,h=6,szint=.55,le='LQ',keverobot=False,**k):
    with T('fozopohar',**k):
        cs('fal',[(0,0),(r-.1,0,.2),(r,.3,.2),(r,h-.25),(r+.16,h,.08)],P['G'],n=80); cs('perem',[(r+.02,h-.05),(r+.18,h-.02,.04),(r+.16,h+.08,.04),(r+.02,h+.04)],P['G2'],n=80)
        if szint: zl=.15+szint*(h-.6); cs('le',[(0,.12),(r-.2,.12,.15),(r-.09,.35,.1),(r-.09,zl,.04),(r-.25,zl-.04),(0,zl-.04)],P[le],n=80)
        n=int((h-1.6)/.4); osztas(P,r,.9,.9+n*.4,n,2,szam=lambda i:str(i*25),w=r*.36)
        if keverobot: tube('bot',[(-r*.55,.2,.35),(r*1.05,-.1,h+2.4)],.13,P['G2'],smooth=False)
def erlenmeyer(P,s=1,szint=.42,le='LQ',dugo=True,buborek=0,**k):
    """Erlenmeyer-lombik. `buborek`: ennyi `buborek` csomópont a folyadékban."""
    with T('erlenmeyer',**k):
        with grp('m',scale=s):
            cs('fal',[(0,0),(2.1,0,.3),(2.2,.5,.3),(.72,4.2,.8),(.72,5.6),(.92,5.75,.06)],P['G'],n=80); f=lambda z:2.12-(z-.5)*.40; zl=.5+szint*3.6
            cs('le',[(0,.1),(2.0,.1,.25),(f(.5)-.04,.5,.25),(f(zl)-.04,zl,.03),(f(zl)-.2,zl-.04),(0,zl-.04)],P[le],n=80)
            for i in range(4): z=1.0+i*.55; ivlap('o',f(z)+.09,.7 if i%2==0 else .4,.045,z,P['CER'],kozep=-20,n=6)
            if dugo: cs('dugo',[(0,5.2),(.62,5.2),(.86,6.3,.1),(0,6.3)],P['B2'],n=40)
            rnd=random.Random(3)
            for i in range(buborek):
                with mozgo(bpy_nev('buborek'),loc=(rnd.uniform(-1,1),rnd.uniform(-1.2,-.4),rnd.uniform(.5,zl-.3))): ball('b',rnd.uniform(.07,.16),P['W2'],seg=14)
def gomblombik(P,r=2.6,nyak=3,szint=.45,le='LQ',gyuru=True,**k):
    """Gömblombik parafagyűrűn."""
    with T('gomblombik',**k):
        z=.5+r if gyuru else r; nk=r*.27; zt=z+math.sqrt(r*r-(nk*1.3)**2)
        if gyuru: torus('gyuru',r*.62,.38,P['B2'],loc=(0,0,.38),n=q(56))
        cs('fal',_gomb(r,z,z-r,zt,34)+[(nk*1.05,zt+.3),(nk,zt+.6),(nk,zt+nyak),(nk+.2,zt+nyak+.05,.07),(nk+.2,zt+nyak+.28,.07),(nk,zt+nyak+.3)],P['G'],n=80); zl=z-r+2*r*szint; g=_gomb(r-.1,z,z-r+.1,zl,26); cs('le',g+[(g[-1][0]*.6,zl-.03),(0,zl-.03)],P[le],n=80)
def merohenger(P,r=1.0,h=10,szint=.6,le='LQ',**k):
    with T('merohenger',**k):
        stack('talp',lambda ins:[((2.0*r-ins)*math.cos(TAU*i/6),(2.0*r-ins)*math.sin(TAU*i/6)) for i in range(6)],[(.08,0),(0,.04,.04),(0,.4,.1),(.3,.5)],P['B2'],seg=q(4,1),ang=30); cs('fal',[(r*1.1,.45),(r,.7,.1),(r,h-.2),(r+.12,h,.06)],P['G'],n=56); zl=.6+szint*(h-1.4); cs('le',[(0,.55),(r-.07,.55,.06),(r-.07,zl+.06),(r-.2,zl,.05),(0,zl-.04)],P[le],n=56)
        n=int((h-2.4)/.24); osztas(P,r,1.4,1.4+n*.24,n,5,w=r*.75,szam=lambda i:str(i*2),kozep=-30)
def merolombik(P,r=1.9,h=9,szint=.4,le='LQ2',**k):
    with T('merolombik',**k):
        cs('fal',[(0,0),(r*.7,0,.2),(r,r*.85,1.0),(r*.62,r*1.9,.9),(.42,r*2.2,.5),(.4,h-.5),(.5,h-.3,.1),(.5,h)],P['G'],n=72); cs('le',[(0,.1),(r*.66,.1,.2),(r-.09,r*.85,1.0),(r-.12,r*(.6+szint),.02),(0,r*(.6+szint)-.03)],P[le],n=64); cs('jel',[(.41,h*.72),(.43,h*.72),(.43,h*.72+.05),(.41,h*.72+.05)],P['CER'],n=32); cs('dugo',[(0,h-.5),(.36,h-.5),(.42,h+.05),(.65,h+.1,.05),(.65,h+.45,.12),(0,h+.5)],P['B2'],n=40)
def kemcso(P,szint=.5,le='LQ',dugo=False,h=5.9,**k):
    with T('kemcso',**k):
        g=[(.5*math.sin(t*math.pi/16),.5-.5*math.cos(t*math.pi/16)) for t in range(9)]; cs('fal',g+[(.5,h),(.62,h+.1,.04)],P['G'],n=36); g2=[(a*.86,.06+b*.86) for a,b in g]; cs('le',g2+[(.43,.5+szint*(h-1.5),.02),(0,.5+szint*(h-1.5))],P[le],n=36)
        if dugo: cs('dugo',[(0,h-.2),(.44,h-.2),(.6,h+.15,.05),(.6,h+.6,.12),(0,h+.6)],P['B2'],n=32)
def kemcsotarto(P,n=6,szintek=(.7,.45,.85,.3,.6,.5),dugok=(1,4),ures=(),**k):
    """Kémcsőállvány; az `ures` helyekről hiányzik a kémcső."""
    p=1.5; W=n*p+.5
    with T('kemcsotarto',**k):
        lap('talp',W+.4,2.6,.4,.4,.12,P['W'])
        for z in (2.0,4.2): sil('lap',[([(-W/2,-1.0,.35),(W/2,-1.0,.35),(W/2,1.0,.35),(-W/2,1.0,.35)],False)]+[(circ(-W/2+.25+p*(i+.5),0,.56,q(40,16)),False) for i in range(n)],.28,.07,P['W'] if z>3 else P['B2'],loc=(0,0,z))
        for s in (-1,1):
            for y in (-.75,.75): cyl('oszlop',.13,4.3,P['ST'],loc=(s*(W/2-.02),y,.2),n=24)
        for i in range(n): 
            if i not in ures: kemcso(P,szintek[i%len(szintek)],'LQ' if i%2==0 else 'LQ2',i in dugok,loc=(-W/2+.25+p*(i+.5),0,.42))
def petri(P,r=1.9,tartalom=None,fedo=False,**k):
    with T('petri',**k):
        cs('talp',[(0,0),(r,0,.08),(r,.62,.03),(r-.07,.62,.03),(r-.08,.08),(0,.07)],P['G'],n=72)
        if tartalom: cs('agar',[(0,.09),(r-.1,.09),(r-.1,.26,.03),(0,.26)],P[tartalom],n=64)
        if fedo: cs('fedo',[(r+.05,.25),(r+.1,.25),(r+.1,.74,.08),(0,.74)],P['G2'],n=72)
def telep(P,r=1.9,**k):
    """Petri-csésze baktériumteleppel, ami véletlenül smiley lett."""
    with T('telep',**k):
        petri(P,r,'LQ2'); rnd=random.Random(2)
        for a in [(-.6,.5),(.6,.5)]+[(1.05*math.cos(t),1.05*math.sin(t)-.05) for t in [math.radians(200+i*17.5) for i in range(9)]]: s=rnd.uniform(.13,.2); cs('telep',[(0,s*.5),(s*.8,s*.35,s*.2),(s,0)],P['CER'],n=20,loc=(a[0]*r/1.9,a[1]*r/1.9,.26))
def petriallo(P,n=4,r=1.7,**k):
    with T('petriallo',**k):
        for i in range(n): cs('csesze',[(0,0),(r,0,.07),(r,.55),(r+.06,.3),(r+.06,.62,.06),(0,.62)],P['TEJ' if i%2 else 'G'],n=56,loc=(.05*math.sin(i*2),.04*math.cos(i*3),i*.66)); cs('agar',[(0,.08),(r-.08,.08),(r-.08,.24,.03),(0,.24)],P['LQ2'],n=48,loc=(.05*math.sin(i*2),.04*math.cos(i*3),i*.66))
def kristalyosito(P,r=7,h=3.6,viz=.6,**k):
    """Nagy lapos üvegkád, kiöntővel. A `vizfelszin` külön csomópont."""
    with T('kristalyosito',**k):
        cs('fal',[(0,0),(r-.3,0,.5),(r,.7,.5),(r,h-.15),(r+.18,h,.1),(r+.12,h+.14,.07),(r-.1,h+.02),(r-.12,.75,.5),(r-.4,.16,.4),(0,.16)],P['G'],n=112)
        if viz: 
            z=.16+viz*(h-.4); cs('viz',[(0,.18),(r-.45,.18,.4),(r-.14,.75,.4),(r-.14,z)],P['VIZ'],n=96)
            with mozgo(bpy_nev('vizfelszin'),loc=(0,0,z)): cs('felszin',[(0,0),(r-.4,0),(r-.13,.07)],P['VIZ'],n=96)
def reagens(P,nev='NaCl',al='99,9 %',r=1.7,h=5.2,szint=.55,le='LQ2',uveg='G',sav='B2',**k):
    """Csiszolt dugós reagensüveg címkével."""
    with T('reagens',**k):
        cs('fal',[(0,0),(r-.15,0,.15),(r,.25,.25),(r,h*.68,.55),(r*.46,h*.86,.35),(r*.46,h*.98),(r*.62,h,.06),(r*.62,h+.14,.05),(r*.42,h+.14)],P[uveg],n=72); zl=.2+szint*h*.62; cs('le',[(0,.14),(r-.22,.14,.15),(r-.1,.35,.2),(r-.1,zl,.03),(0,zl-.03)],P[le],n=64)
        cs('dugo',[(0,h-.6),(r*.36,h-.6),(r*.41,h+.16),(r*.3,h+.3,.08),(r*.52,h+.55,.12),(r*.5,h+.95,.12),(0,h+1.02)],P['TEJ'],n=48)
        cimke(P,r,r*1.25,h*.36,h*.36,nev,al,sav)
def csavaros(P,nev='VÍZ',r=1.8,h=6.4,szint=.6,le='LQ2',kupak='B2',**k):
    """Csavaros laborüveg beosztással."""
    with T('csavaros',**k):
        cs('fal',[(0,0),(r-.15,0,.2),(r,.35,.3),(r,h*.62,.7),(r*.58,h*.82,.4),(r*.58,h*.9)],P['G'],n=72); zl=.2+szint*h*.56; cs('le',[(0,.14),(r-.22,.14,.2),(r-.1,.42,.25),(r-.1,zl,.03),(0,zl-.03)],P[le],n=64)
        cs('gyuru',[(r*.58,h*.80),(r*.72,h*.80,.05),(r*.72,h*.85,.05),(r*.58,h*.85)],P[kupak],n=56); stack('kupak',knurl(r*.74,30,.05,n=q(180,60)),[(.05,h*.86),(0,h*.87,.04),(0,h*1.0,.14),(.2,h*1.03)],P[kupak],ang=50); osztas(P,r,h*.12,h*.56,8,2,kozep=38,w=r*.4); cimke(P,r,r*1.1,h*.26,h*.33,nev,'',None,kozep=-18)
def cseppentos(P,nev='SELEJTSAV',**k):
    with T('cseppentos',**k):
        r=1.0; cs('fal',[(0,0),(r-.1,0,.12),(r,.2,.15),(r,2.0,.4),(.45,2.6,.2),(.45,2.9)],P['G'],n=56); cs('le',[(0,.1),(r-.15,.1,.1),(r-.08,.25,.1),(r-.08,1.3,.02),(0,1.28)],P['LQ'],n=48); stack('gallér',knurl(.62,18,.05,n=q(108,36)),[(.03,2.75),(0,2.8,.03),(0,3.4,.06),(.12,3.45)],P['W'],ang=50); cs('gumi',[(.3,3.4),(.32,3.6,.05),(.42,4.0,.2),(.4,4.7,.2),(0,5.0)],P['B2'],n=36); tube('cso',[(0,0,.5),(0,0,3.2)],.11,P['G2'],smooth=False); cimke(P,r,1.5,1.1,1.05,nev,'',None)
def befott(P,n=1,color='#e5231f',fedo=True,szint=.35,r=1.75,h=5.0,fedohely=None,**k):
    """Alany üvege: szám és a játékos színe. A `fedohely` (hely, forgatás), ha nincs a helyén."""
    with T('befott',**k):
        cs('fal',[(0,.05),(r-.15,.05,.2),(r,.4,.3),(r,h-1.0,.5),(r*.82,h-.35,.3),(r*.82,h)],P['G'],n=72); cs('talp',[(0,0),(r-.2,0,.1),(r-.05,.3,.1),(0,.22)],P['G2'],n=72); zl=.35+szint*(h-1.4); cs('le',[(0,.3),(r-.2,.3,.2),(r-.09,.5,.2),(r-.09,zl,.03),(0,zl-.03)],P['LQ2'],n=64); cs('szajkarika',[(r*.82-.05,h-.1),(r*.82+.12,h-.1,.05),(r*.82+.12,h+.12,.06),(r*.82-.05,h+.12)],P['G2'],n=64)
        ivlap('papir',r,2.3,1.9,h*.44,P['CER']); ivlap('szinsav',r,2.3,.5,h*.44+.7,mat('alany%d'%n,color,.45),off=.04); ivszoveg(str(n),.95,P['INK'],r,h*.44-.22)
        if fedo:
            l,ro=fedohely or ((0,0,h+.12),(0,0,0))
            with mozgo(bpy_nev('fedo'),loc=l,rot=ro): stack('teto',knurl(r*.98,36,.05,n=q(216,72)),[(.08,0),(0,.06,.04),(0,.75,.15),(.25,.85)],P['W'],ang=50); cs('fedobetet',[(0,.84),(r*.62,.84),(r*.6,.92,.04),(0,.92)],P['B2'],n=56)
def agy(P,r=1,**k):
    with grp('agy',**k):
        for s in (-1,1):
            bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=5 if Q[0]>=1 else 4,radius=r); me=bpy.data.meshes.new('agy'); bm.to_mesh(me); bm.free()
            for v in me.vertices:
                p=v.co.copy(); w=p*(2.6/r)+Vector((s*5,0,0)); f=abs(noise.noise(w)+.5*noise.noise(w*1.9)); v.co=Vector((p.x*.56,p.y*1.0,p.z*.82))*(1-.16*max(0,1-f*5)); v.co.x+=s*r*.42
            for p in me.polygons: p.use_smooth=True
            add('felteke',me,m=P['HUS'])
        cs('torzs',[(0,-r*1.15),(r*.16,-r*1.12,.05),(r*.24,-r*.5),(0,-r*.4)],P['HUS'],n=24)
def csap_(P,L=3.4,r=.42,**k):
    with grp('csáp',**k):
        n=26; pts=[]; rad=[]
        for i in range(n+1): t=i/n; a=t*7.2; R=1.0*(1-t)**.8+.12; pts.append((R*math.cos(a)*(.5+.5*min(1,t*3)),R*math.sin(a)*.8,L*t**.85)); rad.append(1.05-t*.88)
        tube('csap',pts,r,P['HUS'],radii=rad,res=4,bres=6)
        for i in range(2,n-3,2): p=Vector(pts[i]); d=Vector((p.x,p.y,0)).normalized() if p.xy.length>.01 else Vector((1,0,0)); w=r*rad[i]; torus('tapado',w*.42,w*.16,P['CSONT'],n=16,k2=8,loc=p+d*w*.93,rot=[math.degrees(x) for x in d.to_track_quat('Z','Y').to_euler()])
def fogsor(P,**k):
    with grp('fogsor',**k):
        for z,s in ((.32,1),(-.32,-1)):
            tube('iny',[(1.0*math.cos(t),-.95*math.sin(t),z+s*.3) for t in [math.pi*i/10 for i in range(11)]],.3,P['HUS'],res=3)
            for i in range(9): t=math.pi*(i+.5)/9; lap('fog',.3,.24,.62 if i%4 else .75,.09,.08,P['TOOTH'],loc=(1.0*math.cos(t),-.98*math.sin(t),z+s*.05 -(.62 if s>0 else 0)+(.25 if s>0 else -.25)),rot=(0,0,90-math.degrees(t)))
def halcsont(P,L=3,**k):
    with grp('halcsont',**k):
        tube('gerinc',[(0,0,0),(.12,0,L*.5),(0,0,L)],.07,P['CSONT'])
        for i in range(8): z=.5+i*L*.095; w=.75*math.sin(math.pi*(i+1.5)/10); tube('borda',[(-w,0,z-.25),(0,0,z+.05),(w,0,z-.25)],.045,P['CSONT'])
        sil('fej',[([(-.45,0,.15),(0,.95,.15),(.45,0,.15)],False),(circ(.08,.35,.1,16),False)],.3,.08,P['CSONT'],rot=(90,0,0),loc=(0,0,L-.1)); sil('farok',[([(-.6,-.5,.1),(0,.2,.05),(.6,-.5,.1),(0,-.25,.1)],False)],.12,.04,P['CSONT'],rot=(90,0,0))
def preparatum(P,mi='szem',cim=None,r=2.0,h=6.4,le='FORM',**k):
    """Preparátumos üveg: `mi`: szem, szemek, agy, csap, fogsor, hal, dugo (üres, a lakója megszökött). A tartalma külön csomópont, lebeghet."""
    nevek=dict(szem='BAL\nSZEM',szemek='TARTALÉK',agy='AGY\n(HASZNÁLT)',csap='KAR?',fogsor='VENDÉG\nFOGA',hal='EBÉD',dugo='MINDJÁRT\nJÖVÖK')
    with T('preparatum',**k):
        cs('fal',[(0,0),(r-.12,0,.15),(r,.25,.2),(r,h-.5,.3),(r-.2,h-.2),(r-.2,h)],P['G'],n=80); cs('le',[(0,.14),(r-.2,.14,.15),(r-.09,.35,.15),(r-.09,h*.8,.03),(r-.25,h*.8-.04),(0,h*.8-.04)],P[le],n=72)
        cs('fedel',[(0,h-.05),(r+.02,h-.05,.05),(r+.02,h+.2,.06),(r-.5,h+.32,.1),(.35,h+.36,.1),(.28,h+.55,.08),(.42,h+.85,.15),(0,h+1.05)],P['TEJ'],n=72); torus('tomites',r-.08,.07,P['B3'],loc=(0,0,h-.08),n=q(64))
        with mozgo(bpy_nev('tartalom'),loc=(0,0,h*.44)):
            if mi=='szem': eyeball(P,r*.6,look=(.3,-1,.15)); tube('ideg',[(0,r*.55,0),(.2,r*.75,-.6),(-.1,r*.6,-1.3),(.15,r*.45,-1.9)],.12,P['HUS'],radii=[1.3,1,.8,.4])
            elif mi=='szemek': [eyeball(P,R,iris='IRIS2' if i%2 else 'IRIS',look=l,veins=False,loc=p) for i,(R,p,l) in enumerate(((.72,(-.75,-.4,-1.7),(-.3,-1,.2)),(.62,(.8,-.5,-1.75),(.6,-1,.5)),(.66,(.1,-.7,-.55),(0,-1,.1)),(.55,(-.7,.3,.35),(-.5,-1,.6)),(.6,(.65,-.1,.75),(.3,-1,-.4))))]
            elif mi=='agy': agy(P,r*.74,rot=(0,0,35))
            elif mi=='csap': csap_(P,h*.66,.4,loc=(0,0,-h*.38))
            elif mi=='fogsor': fogsor(P,scale=1.15)
            elif mi=='hal': halcsont(P,h*.5,loc=(0,0,-h*.25),rot=(0,14,-20))
            else: lap('cetli',2.0,1.3,.04,.05,.01,P['PAP'],rot=(80,6,0),loc=(0,-.4,0)); text('KIMENTEM',.4,P['INK'],loc=(0,-.52,.02),rot=(80,6,0),font='tabla',ex=.003)
        cimke(P,r,r*1.35,h*.23,h*.19,cim or nevek.get(mi,''),'',None)
def exszikkator(P,**k):
    with T('exszikkator',**k):
        r=4.2; cs('also',[(0,0),(2.4,0,.2),(2.6,.4,.3),(2.5,2.2,.6),(r-.3,3.2,.7),(r,5.2,.2),(r+.55,5.3,.1),(r+.55,5.65,.1),(r,5.65)],P['G'],n=96); cs('felso',[(r+.55,5.72),(r+.55,6.05,.1),(r,6.1,.1),(r-.4,8.0,1.6),(1.0,9.4,.6),(.6,9.6,.2),(.55,10.0,.2),(1.0,10.4,.3),(.7,10.9,.25),(0,11.0)],P['G'],n=96); cs('zsir',[(r+.45,5.62),(r+.56,5.62),(r+.56,5.74),(r+.45,5.74)],P['B2'],n=80)
        cs('tarcsa',[(0,3.3),(r-.35,3.3,.08),(r-.35,3.55,.08),(0,3.55)],P['CER'],n=72); rnd=random.Random(4); [ball('gyongy',.24,P['B3' if rnd.random()<.6 else 'B1'],seg=12,loc=(R*math.cos(a),R*math.sin(a),.35+rnd.uniform(0,.9))) for R,a in [(2.1*math.sqrt(rnd.random()),rnd.uniform(0,TAU)) for _ in range(90)]]
def tolcser(P,**k):
    with T('tolcser',**k): cs('t',[(.22,0),(.28,2.0,.1),(1.9,4.2,.1),(2.0,4.5,.05)],P['G'],n=64); cs('papir',[(.1,2.05),(1.75,4.15),(1.72,4.4)],P['PAP'],n=40)
def allvany(P,h=17,kar=9.5,lombik=True,**k):
    """Bunsen-állvány fogóval, benne gömblombik."""
    with T('allvany',**k):
        lap('talp',7,5,.5,.6,.14,P['W'],loc=(0,-1.2,0)); cyl('rud',.22,h,P['ST'],b=.08,n=28,loc=(0,.4,.4))
        with grp('dio',loc=(0,.4,kar)): elek('kocka',[(0,-.1,0,1.0,1.1,.9)],P['B2'],.12); [stack('csavar',knurl(.3,10,.06,n=q(60,20)),[(.03,.5),(0,.55,.03),(0,1.0,.05)],P['ST'],rot=r,ang=50) for r in ((0,90,0),(-90,0,0))]; cyl('kar',.16,3.4,P['ST'],b=.04,n=24,rot=(90,0,0),loc=(0,-.4,0)); [tube('ujj',[(0,-3.6,0),(s*.7,-4.0,0),(s*.85,-4.9,0),(s*.5,-5.5,0)],.14,P['ST']) for s in (-1,1)]
        if lombik: gomblombik(P,2.0,3.4,.5,gyuru=False,loc=(0,-4.3,kar-5.6))
def gazego(P,lang=True,**k):
    """Bunsen-égő, a `lang` külön csomópont."""
    with T('gazego',**k):
        cs('talp',[(0,0),(1.7,0,.08),(1.7,.3,.1),(.7,.6,.3),(.5,1.0,.1),(.5,1.5),(0,1.5)],P['W'],n=64); cs('cso',[(.38,1.4),(.38,5.6),(.46,5.65,.03),(.46,5.95,.03),(.34,5.95)],P['ST'],n=40); stack('leveg',knurl(.62,20,.05,n=q(120,40)),[(.03,1.7),(0,1.75,.03),(0,2.4,.04),(.05,2.45)],P['B2'],ang=50); tube('cso2',path3([(.4,0,1.05),(1.6,0,1.05),(2.1,0,.8)],.2),.16,P['ST'],smooth=False); tube('gumi',[(2.0,0,.85),(3.2,.2,.3),(4.6,1.4,.2),(5.6,3.4,.2)],.26,P['B2'])
        if lang:
            with mozgo(bpy_nev('lang'),loc=(0,0,5.95)): cs('kulso',[(.34,0),(.5,.7,.4),(.34,1.8,.6),(0,3.2)],P['LANG'],n=28); cs('belso',[(.2,.02),(.24,.5,.2),(0,1.4)],P['LAMP'],n=20)
def haromlab(P,h=6.2,**k):
    with T('haromlab',**k):
        torus('karika',1.9,.17,P['ST'],loc=(0,0,h),n=q(56)); [tube('lab',[(1.85*math.cos(a),1.85*math.sin(a),h),(2.6*math.cos(a),2.6*math.sin(a),0)],.15,P['ST'],smooth=False) for a in (math.radians(30+120*i) for i in range(3))]; elek('halo',[(0,0,h+.2,4.4,4.4,.07)],P['ST2'],.02); cs('keramia',[(0,h+.24),(1.5,h+.24),(1.5,h+.28)],P['CER'],n=48)
def szaritoallvany(P,w=13,h=14,**k):
    """Falra vagy hátfalhoz támasztott csepegtető, pár üveggel a pálcákon."""
    with T('szaritoallvany',**k):
        with grp('f',rot=(90,0,0)): lap('lap',w,h,.5,.5,.15,P['W'],loc=(0,h/2+.4,0))
        lap('talca',w+.6,2.6,.7,.3,.15,P['B1'],loc=(0,-1.5,0)); nx=int((w-1)/2.6); nz=int((h-3)/2.7)
        for i in range(nx):
            for j in range(nz):
                x=(i-(nx-1)/2)*2.6; z=3.2+j*2.7
                with grp('palca',loc=(x,-.5,z),rot=(62,0,0)): cyl('p',.16,2.3,P['B2'],b=.1,n=20)
        for i,j,f in ((0,2,0),(2,1,1),(nx-1,3,0),(1,0,2)):
            if j<nz:
                with grp('szarad',loc=((i-(nx-1)/2)*2.6,-1.9,3.2+j*2.7+.75),rot=(-118,0,0),scale=.62):
                    if f==0: cs('erl',[(0,2.6),(2.1,2.6,.3),(2.2,2.1,.3),(.72,-1.6,.8),(.72,-3.0),(.92,-3.15,.06)],P['G'],n=56)
                    elif f==1: cs('gomb',_gomb(1.9,1.0,2.9,-.75,24)+[(.55,-1.0),(.55,-3.0),(.75,-3.1,.05)],P['G'],n=56)
                    else: cs('poh',[(0,2),(1.4,2,.2),(1.5,1.7,.2),(1.5,-2),(1.64,-2.2,.06)],P['G'],n=56)
def pipettatarto(P,n=4,**k):
    """Körbeforgó állvány mikropipettákkal."""
    with T('pipettatarto',**k):
        cs('talp',[(0,0),(2.8,0,.1),(2.8,.35,.12),(.5,.7,.3),(.32,1.4,.2),(.32,9.6),(0,9.6)],P['W'],n=64); cs('korong',[(0,9.2),(1.5,9.2,.06),(1.5,9.5,.06),(0,9.5)],P['B2'],n=56); ball('gomb',.45,P['W'],seg=28,loc=(0,0,9.95))
        for i in range(n):
            with grp('hely',loc=(0,0,9.3),rot=(0,0,360*i/n+20)): mikropipetta(P,loc=(0,-1.75,-7.0))
def mikropipetta(P,**k):
    """Mikropipetta állva, a hegye z=0."""
    with T('mikropipetta',**k):
        cs('hegy',[(.05,0),(.09,.05),(.24,1.8),(.24,2.0)],P['TEJ'],n=24); cs('szar',[(.2,1.9),(.24,2.0,.03),(.3,4.4,.1),(.42,4.7,.1),(.42,5.0)],P['W'],n=32); stack('markolat',rr(1.0,.86,.36,q(6,2)),[(.15,4.95),(0,5.1,.1),(0,7.7,.2),(.2,7.85)],P['W'],seg=q(4,2)); stack('ablak',rr(.36,.9,.06,q(4,2)),[(0,5.5),(0,6.7)],P['LCD'],seg=1); elek('kampo',[(0,-.75,7.55,.5,.8,.2)],P['W'],.08); cs('nyomo',[(.16,7.8),(.16,8.5),(.36,8.55,.05),(.36,8.9,.1),(0,8.95)],P['B2'],n=28)
def mozsar(P,**k):
    with T('mozsar',**k):
        cs('tal',[(0,0),(1.3,0,.1),(1.35,.35,.15),(1.7,.6,.3),(2.5,2.6,.5),(2.65,2.7,.06),(2.6,2.85,.08),(2.35,2.75,.1),(1.5,1.0,.9),(0,.75)],P['CER'],n=80); cs('csik',[(2.38,2.2),(2.42,2.2),(2.5,2.42),(2.46,2.42)],P['B2'],n=64)
        with grp('toro',loc=(-.4,0,1.3),rot=(0,42,20)): cs('t',[(0,0),(.55,.1,.2),(.62,.7,.3),(.28,1.3,.3),(.24,3.6,.1),(.42,4.2,.2),(0,4.5)],P['CER'],n=40)
def spriccflaska(P,felirat='H2O',**k):
    with T('spriccflaska',**k):
        cs('test',[(0,0),(1.5,0,.25),(1.6,.5,.3),(1.6,4.4,.9),(.8,5.5,.4),(.8,5.7),(0,5.7)],P['LDPE'],n=72); stack('kupak',knurl(.95,24,.05,n=q(144,48)),[(.05,5.6),(0,5.65,.04),(0,6.4,.1),(.3,6.6)],P['B2'],ang=50); ivlap('sav',1.6,3.2,1.6,2.4,P['B2'],off=.015); ivszoveg(felirat,.95,P['CER'],1.6,2.36); tube('csor',path3([(0,0,6.4),(0,0,7.8),(-1.6,0,8.6),(-3.0,0,7.4)],.8),.16,P['W'],smooth=False)
def centrifugacso(P,**k):
    with T('centrifugacso',**k): cs('fal',[(0,0),(.12,.02,.05),(.5,1.3,.1),(.5,4.6)],P['G'],n=32); cs('le',[(0,.1),(.08,.12),(.44,1.35),(.44,2.6,.02),(0,2.58)],P['LQ'],n=32); stack('kupak',knurl(.62,18,.04,n=q(108,36)),[(.03,4.4),(0,4.45,.03),(0,5.2,.08),(.1,5.25)],P['B2'],ang=50); osztas(P,.5,1.6,4.0,8,2,w=.34,kozep=20,m='INK')
def csotarto(P,**k):
    """Hab-állvány centrifugacsövekkel."""
    with T('csotarto',**k):
        lap('hab',7.6,3.8,2.2,.4,.2,P['SZIL']); [cs('lyuk',[(0,2.205),(.62,2.205)],P['INK'],n=24,loc=((i-2)*1.45,(j-.5)*1.7,0)) for i in range(5) for j in range(2)]; [centrifugacso(P,loc=((i-2)*1.45,(j-.5)*1.7,.9)) for i,j in ((0,0),(1,0),(1,1),(3,1),(4,0),(4,1))]

# ------------------------------------------------------------------ iroda
def iratrendezo(P,cim='SELEJT',ev='',w=3.2,h=15,d=12.5,szin='B2',**k):
    """Iratrendező a gerincével előre."""
    with T('iratrendezo',**k):
        elek('gerinc',[(0,-d/2+.12,h/2,w,.24,h)],P[szin],.1); [elek('fedel',[(s*(w/2-.1),0,h/2,.2,d,h)],P[szin],.06) for s in (-1,1)]; elek('lapok',[(0,.1,h/2,w-.7,d-.7,h-.7)],P['PAP'],.03)
        with grp('cimke',loc=(0,-d/2,h*.62),rot=(90,0,0)): lap('c',w-.7,h*.44,.05,.12,.02,P['PAP']); boxes('sav',[(0,h*.17,.05,w-.7,.5,.01)],P['B3']); text(cim,min(1.4,h*.6/max(1,len(cim))),P['INK'],loc=(0,-.45,.055),rot=(0,0,90),font='tabla',ex=.003)
        with grp('lyuk',loc=(0,-d/2,h*.16),rot=(90,0,0)): cs('k',[(.42,0),(.68,0,.04),(.68,.09,.04),(.5,.12,.04),(.42,.02)],P['ST'],n=40); cs('m',[(0,.012),(.45,.012)],P['INK'],n=32)
def konyv(P,w=1.6,h=9,d=7,szin='B2',cim='',fekve=False,**k):
    with T('konyv',**k):
        with grp('f',rot=(0,90,0) if fekve else (0,0,0),loc=(-h/2,0,w/2) if fekve else (0,0,0)):
            [elek('borito',[(s*(w/2-.08),0,h/2,.16,d,h)],P[szin],.05) for s in (-1,1)]; r=w/2
            sil('gerinc',[([(-r,-.05,.02),(-r,.12,.2),(0,.3,.6),(r,.12,.2),(r,-.05,.02)],False)],h,.05,P[szin],loc=(0,-d/2,h/2),rot=(180,0,0)); elek('lapok',[(0,.05,h/2,w-.3,d-.35,h-.4)],P['PAP'],.02); [boxes('csik',[(0,-d/2-.31,z,w*.6,.03,.12)],P['CER']) for z in (h*.18,h*.84)]
            if cim: text(cim,min(w*.62,h*.95/len(cim)),P['CER'],loc=(0,-d/2-.32,h*.51),rot=(90,90,0),font='tabla',ex=.004)
def konyvsor(P,n=6,seed=1,cimek=('TRUTYITAN','CSONTOK A-ZS','HIBÁK','MÉG TÖBB HIBA','SZEMÉSZET','KÍSÉRLET II.','ZOKNIKÉMIA','RECEPTEK'),**k):
    """Könyvek egymás mellett, az utolsó megdőlve."""
    rnd=random.Random(seed); x=0
    with T('konyvsor',**k):
        for i in range(n):
            w=rnd.uniform(1.1,2.1); h=rnd.uniform(7,10); last=i==n-1; x+=w/2; konyv(P,w,h,rnd.uniform(6,7.2),('B2','W','B1','B3','SZEK')[(i*2+seed)%5],cimek[(i+seed)%len(cimek)] if (i*2+seed)%5 in (0,3) else '',loc=(x+(h*.16 if last else 0),0,0),rot=(0,-10 if last else 0,0)); x+=w/2+.05
def papirkupac(P,n=9,w=8.6,d=11.5,nehezek=False,**k):
    rnd=random.Random(n)
    with T('papirkupac',**k):
        for i in range(n): lap('lap',w,d,.07,.08,.02,P['PAP' if i%3 else 'PAP2'],loc=(rnd.uniform(-.12,.12),rnd.uniform(-.12,.12),i*.08),rot=(0,0,rnd.uniform(-3,3)))
        z=n*.08+.005; boxes('sorok',[(-.4+rnd.uniform(-.3,.3),d*.34-i*.62,z+.0,w*.66,.09,.006) for i in range(11)],P['B1']); text('HIBAJEGYZÉK',.7,P['INK'],loc=(0,d*.43,z),font='tabla',ex=.003)
        if nehezek: eyeball(P,1.0,look=(.2,-.6,1),loc=(w*.2,-d*.2,z+.95))
def jegyzet(P,cim='JEGYZŐKÖNYV',pecset='SELEJT',**k):
    """Csiptetős mappa jegyzőkönyvvel és pecséttel."""
    with T('jegyzet',**k):
        lap('mappa',9.6,12.4,.22,.5,.09,P['B2']); [lap('lap',8.6,11.0,.03,.12,.01,P['PAP'],loc=(.02*i,-.25,.23+i*.035),rot=(0,0,(i-1)*.8)) for i in range(3)]; z=.345
        sil('csipesz',[([(-1.6,0,.3),(1.6,0,.3),(1.2,1.1,.4),(-1.2,1.1,.4)],False)],.35,.1,P['ST'],loc=(0,4.9,.45)); text(cim,.8,P['INK'],loc=(-3.7,3.6,z),font='tabla',align='LEFT',ex=.003)
        boxes('sor',[(-3.7+w/2+x,2.6-i*.72,z,w,.1,.006) for i in range(8) for x,w in ((0,2.6),(3.0,1.6+(i*37%5)*.45))],P['B1']); boxes('kocka',[(3.5,2.6-i*.72,z,.42,.42,.006) for i in range(8)],P['B2']); boxes('kocka2',[(3.5,2.6-i*.72,z+.002,.32,.32,.006) for i in range(8)],P['PAP'])
        if pecset:
            with grp('pecset',loc=(.2,-.7,z+.02),rot=(0,0,13)): stack('k',rr(6.6,2.1,.35,q(8,2)),[(0,0),(0,.008)],P['PEC']); stack('k2',rr(6.2,1.7,.25,q(8,2)),[(0,.006),(0,.013)],P['PAP']); text(pecset,min(1.75,9.6/len(pecset)),P['PEC'],loc=(0,-.04,.016),font='tabla',ex=.002,space=1.06)
def asztalilampa(P,be=True,a1=22,a2=-62,**k):
    """Karos asztali lámpa. A `lampafej` külön csomópont. `be`: valódi fényt is ad."""
    with T('asztalilampa',**k):
        cs('talp',[(0,0),(3.1,0,.1),(3.1,.5,.2),(2.7,.75,.2),(0,.8)],P['W'],n=80); cs('talpgyuru',[(3.05,.16),(3.13,.16,.02),(3.13,.32,.02),(3.05,.32)],P['B2'],n=80); cyl('nyak',.45,1.2,P['ST'],n=32,loc=(0,0,.7))
        L1,L2=9.5,8.5
        with grp('kar1',loc=(0,0,1.7),rot=(0,-a1,0)):
            [tube('rud',[(o,0,0),(o,0,L1)],.17,P['W'],smooth=False) for o in (-.35,.35)]; [cs('csuklo',[(0,-.55),(.62,-.55,.06),(.62,.55,.06),(0,.55)],P['B2'],n=36,loc=(0,0,z),rot=(90,0,0)) for z in (0,L1)]
            tube('rugo',[(.35*0+.16*math.cos(t),.16*math.sin(t),1.2+t*.045) for t in [i*.6 for i in range(110)]],.045,P['ST'],smooth=False,bres=2)
            with grp('kar2',loc=(0,0,L1),rot=(0,-a2+a1,0)):
                [tube('rud',[(o,0,0),(o,0,L2)],.15,P['W'],smooth=False) for o in (-.3,.3)]
                with mozgo(bpy_nev('lampafej'),loc=(0,0,L2),rot=(0,a2+178,0)):
                    cs('fej',[(.5,-.6),(.75,-.55,.1),(.8,.6,.2),(1.3,1.0,.3),(2.7,3.5,.1),(2.75,3.7,.05),(2.6,3.65),(1.2,1.15,.3),(0,1.1)],P['W'],n=80); cs('perem',[(2.62,3.42),(2.78,3.5,.03),(2.84,3.76,.04),(2.66,3.76)],P['B2'],n=80); ball('korte',.8,P['LAMP' if be else 'CER'],seg=28,loc=(0,0,2.3)); cs('kupak',[(0,-1.0),(.45,-.95,.1),(.5,-.5),(0,-.5)],P['B2'],n=32)
                    if be:
                        l=bpy.data.lights.new('lampa','SPOT'); l.energy=1400; l.color=lin('#fff3dd'); l.spot_size=math.radians(95); l.spot_blend=.7; l.shadow_soft_size=1.2; o=bpy.data.objects.new('lampafeny',l); S_().collection.objects.link(o); o.parent=PARENT[-1]; o.location=(0,0,2.9); o.rotation_euler=(math.pi,0,0)
def S_(): return lib.S
def bogre(P,felirat='FŐNÖK',tartalom='ceruzak',**k):
    """Bögre; tartalom: ceruzak, kave, None. A fülén csorba."""
    with T('bogre',**k):
        r=2.1; h=4.6; cs('test',[(0,0),(r-.2,0,.2),(r,.3,.25),(r,h,.08),(r-.17,h,.08),(r-.2,.45,.3),(0,.3)],P['CER'],n=80); tube('ful',path3([(r-.1,0,h*.8),(r+1.35,0,h*.8),(r+1.35,0,h*.24),(r-.1,0,h*.24)],.8),.27,P['CER'],smooth=False); ivlap('sav',r,TAU*r*.999,.22,.75,P['B2'],off=.01,n=64); ivszoveg(felirat,min(1.15,4.6/len(felirat)),P['PEC'],r,h*.52,off=.015)
        if tartalom=='kave': cs('kave',[(0,h*.82),(r-.18,h*.82)],mat('kave','#8a6a58',.12,coat=.6),n=56)
        elif tartalom=='ceruzak':
            for i,(x,y,a,b,L,c) in enumerate(((-.7,.3,8,-10,8.2,'B3'),(.5,.5,6,12,7.4,'W'),(.1,-.6,-8,3,7.8,'B2'),(.9,-.3,-3,17,6.8,'ST'))):
                with grp('c',loc=(x*.55,y*.55,.6),rot=(-a,b,20*i)): cs('t',[(0,0),(.27,0),(.27,L-1),(.22,L-.95)],P[c],n=6 if c!='ST' else 24,ang=25); cs('f',[(.26,L-1),(.09,L-.25),(0,L-.25)],P['FA'],n=20); cs('h',[(.09,L-.27),(0,L)],P['INK'],n=12)
def cetli(P,szoveg='NE NYÚLJ\nHOZZÁ',szin='B1',s=2.2,**k):
    """Öntapadós cetli, az alja felkunkorodik. Fekve; falra rot=(90,0,0)."""
    with T('cetli',**k):
        n=10; bm=bmesh.new(); vs=[[bm.verts.new((x*s/2,s/2-s*j/n,.02+.32*(j/n)**4)) for x in (-1,1)] for j in range(n+1)]; [bm.faces.new((a[0],b[0],b[1],a[1])) for a,b in zip(vs,vs[1:])]; me=bpy.data.meshes.new('cetli'); bm.to_mesh(me); bm.free(); finish(me); add('cetli',me,m=P[szin])
        for i,t in enumerate(szoveg.split('\n')): text(t,min(.62,s*2.0/max(3,len(t))),P['INK'],loc=(0,s*.18-i*.62,.055),font='tabla',ex=.002)
def pecset(P,felirat='SELEJT',**k):
    """Fanyelű pecsét a párnáján."""
    with T('pecset',**k):
        lap('parna',4.6,3.2,.5,.3,.1,P['W']); lap('tinta',4.0,2.6,.56,.15,.03,P['PEC'])
        with grp('nyomo',loc=(.2,.1,.58),rot=(0,0,-14)): lap('gumi',3.4,1.6,.18,.08,.03,P['B3']); lap('talp',3.6,1.8,.55,.12,.08,P['W'],loc=(0,0,.18)); cs('nyel',[(0,.7),(.5,.7,.05),(.4,1.0,.15),(.32,2.0,.4),(.72,3.0,.4),(.55,3.6,.3),(0,3.75)],P['B2'],n=48)
def szamologep(P,ki='80085',**k):
    with T('szamologep',**k):
        lap('test',4.8,7.2,.75,.5,.2,P['W']); lap('kijelzo',4.0,1.4,.8,.15,.04,P['LCD'],loc=(0,2.5,0)); text(ki,.95,P['GLOW'],loc=(1.8,2.48,.81),font='tabla',ex=.003,align='RIGHT')
        for i in range(4):
            for j in range(5): lap('gomb',.82,.72,.98,.14,.09,P['B2' if i==3 else 'B1' if j==0 else 'CER'],loc=(-1.6+i*1.06,1.05-j*.98,0)); text(('C','%','±','÷','7','8','9','×','4','5','6','-','1','2','3','+','0','0',',','=')[j*4+i],.42,P['INK'],loc=(-1.6+i*1.06,1.05-j*.98,.985),font='tabla',ex=.002)
def telefon(P,**k):
    """Régi vonalas készülék, a kagyló külön csomópont."""
    with T('telefon',**k):
        sil('test',[([(-3.6,0,.2),(-3.7,.95,.5),(-.1,3.15,.7),(3.1,3.15,.7),(3.5,0,.2)],False)],7.6,.3,P['W'],rot=(90,0,90)); lap('talp',7.9,7.4,.3,.6,.08,P['B2'],loc=(0,-.1,-.02))
        with grp('tarcsa',loc=(0,-1.95,2.0),rot=(31.4,0,0)): cs('t',[(0,.0),(1.75,.0),(1.75,.3,.1),(0,.34)],P['B2'],n=64); cs('k',[(0,.33),(.78,.36,.05),(0,.42)],P['CER'],n=48); [cs('lyuk',[(0,.345),(.23,.345)],P['CER'],n=20,loc=(1.25*math.cos(a),1.25*math.sin(a),0)) for a in (math.radians(60+i*30) for i in range(10))]
        for s in (-1,1): lap('villa',1.0,1.3,.9,.2,.12,P['W'],loc=(s*2.1,1.2,3.0))
        with mozgo(bpy_nev('kagylo'),loc=(0,1.2,4.0)): tube('szar',[(-3.2,0,.2),(-1.6,0,1.0),(1.6,0,1.0),(3.2,0,.2)],.55,P['W'],radii=[1,1.05,1.05,1]); [cs('fej',[(0,-.7),(1.0,-.7,.1),(1.15,-.3,.1),(.7,.35,.3),(0,.5)],P['W'],n=44,loc=(s*3.2,0,0)) for s in (-1,1)]
        tube('zsinor',[(-3.6+.0+i*.045,-2.2-.3*0+.35*math.cos(i*.9),.4+.35*math.sin(i*.9)) for i in range(0,1)]+[(-4,1,1)],.05,P['W']) if False else None
def ceruza(P,L=9.5,**k):
    """Fekvő ceruza, a hegye -x felé."""
    with T('ceruza',**k):
        with grp('c',loc=(-L/2,0,.37),rot=(0,90,0)):
            o=stack('test',lambda ins:[((.42-ins)*math.cos(TAU*i/6+math.pi/6),(.42-ins)*math.sin(TAU*i/6+math.pi/6)) for i in range(6)],[(0,1.3),(0,L)],P['B3']); b=o.modifiers.new('b','BEVEL'); b.width=.05; b.segments=q(3,1)
            cs('fa',[(.05,.25),(.13,.32),(.40,1.45),(0,1.5)],P['FA'],n=40); cs('hegy',[(0,0),(.055,.06,.03),(.135,.36),(0,.4)],P['INK'],n=28); cs('gallér',[(0,L-.02),(.44,L-.02),(.44,L+.25,.03),(.41,L+.3),(.41,L+.4),(.44,L+.45,.03),(.44,L+.75),(0,L+.75)],P['ST'],n=40); cs('radir',[(0,L+.7),(.41,L+.7),(.41,L+1.35,.2),(0,L+1.4)],P['W2'],n=40)
def gemkapocs(P,m=None,**k):
    with T('gemkapocs',**k): tube('g',path3([(-.5,-1.0,0),(-.5,1.3,0),(.5,1.3,0),(.5,-1.6,0),(-.25,-1.6,0),(-.25,.9,0),(.25,.9,0),(.25,-.9,0)],.28,q(8,3)),.075,m or P['ST'],smooth=False,loc=(0,0,.08))
def gemlanc(P,n=9,s=.72,**k):
    """Lelógó gemkapocslánc (szökőkötél). Az origó a felső vége; az egész lenghet."""
    with T('gemlanc',**k):
        for i in range(n): gemkapocs(P,P['ST'] if i%2 else P['W'],loc=(.12*math.sin(i*.9),0,-1.1*s/.72-2.39*s*i),rot=(90,7*math.sin(i*1.7),(18 if i%2 else -38)),scale=s)
def rajzszog(P,**k):
    with T('rajzszog',**k): cs('r',[(0,0),(.55,0,.05),(.5,.18,.08),(.24,.3,.1),(.2,.7,.1),(.36,.85,.08),(.34,1.0,.06),(0,1.04)],P['B3'],n=32); cs('tu',[(0,-.9),(.045,-.7),(.045,0)],P['ST'],n=10)
def vonalzo(P,L=15,**k):
    with T('vonalzo',**k): lap('v',L,1.7,.12,.12,.04,P['SZIL']); boxes('o',[(-L/2+.5+i*.1*5/5,.85-(.17 if i%5 else .3)/1-.02,.122,.025,.32 if i%5 else .58,.004) for i in range(int((L-1)*10)) if i%2==0 or i%5==0],P['INK']); [text(str(i),.42,P['INK'],loc=(-L/2+.5+i,-.15,.122),font='tabla',ex=.002) for i in range(0,int(L-.5))]
def tuzogep(P,**k):
    with T('tuzogep',**k): lap('talp',7,1.7,.35,.5,.1,P['W']); lap('also',6.4,1.2,.4,.2,.08,P['ST'],loc=(.2,0,.9),rot=(0,-4,0)); lap('felso',6.6,1.5,.9,.6,.3,P['B2'],loc=(.2,0,1.35),rot=(0,-7,0)); elek('villa',[(2.8,0,.8,.9,1.55,1.3)],P['W'],.15)
def kesztyusdoboz(P,**k):
    """Gumikesztyű-adagoló, kilóg belőle egy."""
    with T('kesztyusdoboz',**k):
        elek('doboz',[(0,0,2.4,9.4,5.2,4.8)],P['W'],.18); boxes('sav',[(0,-2.61,1.2,9.0,.02,1.7)],P['B2']); text('KESZTYŰ',1.15,P['CER'],loc=(-4.0,-2.63,1.2),rot=(90,0,0),font='tabla',align='LEFT',ex=.004); text('BAL KÉZ',.55,P['INK'],loc=(3.9,-2.63,1.2),rot=(90,0,0),font='tabla',align='RIGHT',ex=.004)
        with grp('nyilas',loc=(0,-2.62,3.25),rot=(90,0,0)): stack('ny',rr(5.2,1.7,.84,q(10,3)),[(0,0),(0,.02)],P['INK'])
        ball('tenyer',1,P['SZIL'],seg=36,loc=(0,-3.0,2.5),scale=(1.05,.36,1.15)); cs('csuklo',[(.95,0),(.8,.5,.2),(1.0,1.2,.1)],P['SZIL'],n=32,loc=(0,-2.9,3.1),rot=(60,0,0),scale=(1,.5,1))
        for x,a,L in ((-.78,-14,1.35),(-.28,-4,1.7),(.24,5,1.65),(.74,15,1.3)): cs('ujj',[(.24,-.3),(.27,L*.5,.2),(.25,L),(.14,L+.2,.1),(0,L+.25)],P['SZIL'],n=24,loc=(x,-3.02,1.75),rot=(186,0,-a) if False else (186,a,0))
        cs('huvelyk',[(.25,-.2),(.28,.6,.2),(.25,1.0),(.13,1.2,.1),(0,1.25)],P['SZIL'],n=24,loc=(.85,-3.0,2.6),rot=(180,-52,0))
def papirtorlo(P,**k):
    with T('papirtorlo',**k): cs('talp',[(0,0),(2.6,0,.1),(2.6,.35,.12),(0,.4)],P['W'],n=64); cs('tekercs',[(.7,.42),(2.5,.42,.06),(2.5,8.2,.06),(.7,8.2),(.7,.42)],P['PAP'],n=80); cyl('rud',.25,9.6,P['ST'],b=.1,n=24); ball('gomb',.5,P['B2'],seg=28,loc=(0,0,9.7)); sil('lapvege',[([(0,0,.02),(2.2,0,.1),(2.4,.3,.1),(0,.06,.02)],False)],7.6,.02,P['PAP'],loc=(0,-2.52,4.3)); cs('perf',[(2.505,3),(2.51,3.03),(2.505,3.06)],P['B1'],n=64)
def stopper(P,**k):
    with T('stopper',**k):
        with grp('f',loc=(0,0,0)): cs('haz',[(0,0),(2.0,0,.15),(2.2,.35,.2),(2.1,.8,.15),(1.85,.85,.05),(1.8,.72),(0,.72)],P['ST'],n=80); cs('lap',[(0,.725),(1.8,.725)],P['CER'],n=64); ticks('o',1.45,1.7,.73,60,.035,P['INK'],skip=lambda i:i%5==0,h=.01); ticks('o5',1.3,1.7,.73,12,.08,P['INK'],h=.01); cyl('gomb',.4,.9,P['ST'],n=28,loc=(0,2.0,.45),rot=(-90,0,0)); torus('karika',.6,.1,P['ST'],loc=(0,3.0,.45),n=q(32))
        with mozgo(bpy_nev('stoppermutato'),loc=(0,0,.76),rot=(0,0,-50)): elek('m',[(0,.55,0,.06,1.7,.03)],P['B3'],.008); cyl('k',.13,.06,P['INK'],b=.02,n=16)

# ------------------------------------------------------------------ boncasztal
def szike(P,L=10,**k):
    """Szike, fekve, a hegye -y felé."""
    with T('szike',**k):
        with grp('f',loc=(0,0,.14)):
            sil('nyel',[([(-.32,-L*.18,.15),(-.42,L*.35,1),(-.34,L*.7,.25),(.34,L*.7,.25),(.42,L*.35,1),(.32,-L*.18,.15),(.2,-L*.24,.05),(-.2,-L*.24,.05)],False)],.26,.07,P['ST']); elek('recek',[(0,i*.32,.13,.6,.12,.06) for i in range(9)],P['ST2'],.02); boxes('sav',[(0,L*.5,.132,.7,.5,.01)],P['B2'])
            sil('penge',[([(-.2,-L*.2,.04),(.2,-L*.2,.04),(.3,-L*.27,.1),(.34,-L*.36,.4),(-.12,-L*.47,.03),(-.2,-L*.3,.1)],False)],.07,.03,P['ST'],loc=(0,0,.04)); sil('res',[([(-.05,-L*.21,.03),(.05,-L*.21,.03),(.05,-L*.3,.03),(-.05,-L*.3,.03)],False)],.09,.01,P['INK'],loc=(0,0,.04))
def csipesz(P,L=10,nyil=6,**k):
    """Csipesz, fekve, a hegye -y felé."""
    with T('csipesz',**k):
        for s in (-1,1):
            with grp('szar',loc=(0,L*.5,.3),rot=(0,0,s*nyil/2)): sil('sz',[([(-.34,0,.1),(-.36,-L*.3,1),(-.28,-L*.62,.8),(-.07,-L*.98,.04),(.07,-L*.98,.04),(.28,-L*.62,.8),(.36,-L*.3,1),(.34,0,.1)],False)],.12,.04,P['ST'],rot=(0,s*82,0),loc=(s*.1,0,0)); elek('recek',[(s*.2,-L*.33-i*.22,0,.07,.09,.5) for i in range(9)],P['ST2'],.02)
        lap('to',.42,.7,.6,.12,.06,P['ST'],loc=(0,L*.5-.1,0))
def ollo(P,L=11,nyil=26,erfogo=False,**k):
    """Sebészolló, vagy érfogó (`erfogo=True`), fekve, a hegye -y felé."""
    with T('erfogo' if erfogo else 'ollo',**k):
        for s in (-1,1):
            with grp('fel',loc=(0,0,.16+.17*(s>0)),rot=(0,0,s*nyil/2)):
                B=L*(.3 if erfogo else .42); H=L-B; w=.2 if erfogo else .34
                sil('penge',[([(-s*.05,.3,.1),(s*w*1.1,.35,.2),(s*w,-B*.5,1),(-s*.04,-B,.05),(-s*.1,-B*.9,.05),(-s*.12,-.2,.1)],False)],.17,.05,P['ST'])
                tube('szar',[(0,.1,0),(-s*.32,H*.35,0),(-s*.55,H*.62,0),(-s*.3,H*.78,0)],.17,P['ST'],radii=[1.2,1,1,1]); torus('ful',.85,.17,P['ST'],loc=(-s*1.1,H*.86,0),n=q(40),scale=(.85,1.15,1))
                if erfogo: elek('fogas',[(s*.25-s*.5,H*.6,0,1.0,.3,.14)],P['ST'],.03)
        with grp('csavar',loc=(0,0,.42)): screw(.3,P['ST'],P['INK'])
def vesetal(P,tartalom='szemek',**k):
    """Vesetál. Tartalom: szemek, vatta, csavarok, None."""
    with T('vesetal',**k):
        def ki(ins,n=q(72,36)):
            out=[]
            for i in range(n):
                a=TAU*i/n; R=1-ins/3.6; x=5.4*math.cos(a); y=2.9*math.sin(a); y+=1.05*math.exp(-(x/2.2)**2)*(1 if y<0 else .25); out.append((x*R,(y-.2)*R))
            return out
        loft('tal',[[(x,y,z) for x,y in ki(i)] for i,z in fillet([(1.2,.12),(1.05,0,.1),(.5,.25,.5),(.12,2.1,.2),(-.12,2.15,.05),(-.12,2.3,.05),(.1,2.3,.08),(.32,2.0,.2),(.72,.42,.5),(1.3,.3)],q(5,2))],P['CER'],cap=True); loft('csik',[[(x,y,z) for x,y in ki(i)] for i,z in ((-.10,2.12),(-.15,2.16),(-.15,2.28),(-.1,2.33))],P['B2'],cap=False)
        if tartalom=='szemek': [eyeball(P,r,iris='IRIS2' if i%2 else 'IRIS',look=l,loc=p) for i,(r,p,l) in enumerate(((1.05,(-2.6,-.2,1.35),(-.3,-.7,1)),(.95,(-.4,.7,1.3),(.4,-.5,1)),(1.0,(2.2,-.1,1.35),(.1,-1,.9))))]
        elif tartalom=='vatta': [ball('v',r,P['VATTA'],seg=28,loc=p) for r,p in ((.9,(-2.4,0,1.2)),(.8,(-.8,.8,1.2)),(.95,(.8,.6,1.25)),(.85,(2.4,-.1,1.2)),(.8,(-.2,.6,2.2)))]
        elif tartalom=='csavarok': [stack('anya',lambda ins:[((.5-ins)*math.cos(TAU*i/6),(.5-ins)*math.sin(TAU*i/6)) for i in range(6)],[(.05,0),(0,.05,.04),(0,.4,.05),(.05,.45)],P['ST'],loc=p,rot=r,ang=30) for p,r in (((-2.2,0,.6),(10,20,0)),((-1,.6,.6),(40,0,30)),((.6,.5,.6),(0,15,60)),((1.9,.1,.65),(60,10,0)),((2.6,-.3,.6),(5,5,20)))]
def gombostu(P,szin='B3',L=3,**k):
    """Gömbfejű tű, a hegye az origó."""
    with T('gombostu',**k): cs('tu',[(0,0),(.05,.3),(.05,L)],P['ST'],n=12); ball('fej',.32,P[szin],seg=28,loc=(0,0,L+.15))
def barca(P,nev='SELEJT 7',ok='TRUTYI',**k):
    """Lábujjcédula madzaggal."""
    with T('barca',**k):
        sil('lap',[([(-3.2,-1.5,.15),(2.4,-1.5,.15),(3.4,-.7,.2),(3.4,.7,.2),(2.4,1.5,.15),(-3.2,1.5,.15)],False),(circ(2.75,0,.22,q(24,12)),False)],.08,.02,P['PAP'],loc=(0,0,.06)); torus('ringli',.32,.09,P['B2'],loc=(2.75,0,.1),n=q(28)); tube('madzag',[(2.75,0,.12),(3.5,.5,.25),(4.6,.3,.08),(5.6,1.2,.08),(6.4,.9,.08)],.06,P['CSONT']); tube('madzag',[(2.75,0,.12),(3.6,-.3,.2),(4.4,.6,.08),(5.2,.2,.08),(6.0,-.5,.08)],.06,P['CSONT'])
        text(nev,.95,P['INK'],loc=(-2.9,.7,.105),font='tabla',align='LEFT',ex=.002); text('HALÁL OKA:',.42,P['PEC'],loc=(-2.9,-.2,.105),font='tabla',align='LEFT',ex=.002); text(ok,.62,P['INK'],loc=(-2.9,-.85,.105),font='tabla',align='LEFT',ex=.002)
def fecskendo(P,nyomva=.4,L=7,**k):
    """Fecskendő, fekve, a tűje -y felé."""
    with T('fecskendo',**k):
        with grp('f',loc=(0,0,.75),rot=(90,0,0)):
            cs('test',[(.18,L*.55),(.3,L*.5,.05),(.75,L*.46,.15),(.75,-L*.42),(1.1,-L*.43,.05),(1.1,-L*.47,.05),(.68,-L*.47)],P['G'],n=48); z=L*.46-L*.8*(1-nyomva); cs('le',[(0,L*.45),(.68,L*.44,.1),(.68,z+.3),(0,z+.3)],P['LQ'],n=44); cs('dugo',[(0,z+.28),(.68,z+.28,.05),(.68,z-.1,.05),(0,z-.1)],P['INK'],n=40); elek('szar',[(0,0,z-L*.42,.8,.12,L*.8),(0,0,z-L*.42,.12,.8,L*.8)],P['W'],.03); cs('nyomo',[(0,z-L*.82),(.85,z-L*.82,.05),(.85,z-L*.82-.16,.05),(0,z-L*.82-.16)],P['B2'],n=40)
            cs('tufej',[(.3,L*.53),(.24,L*.64),(.1,L*.68)],P['B2'],n=28); cs('tu',[(.05,L*.66),(.05,L*.98),(0,L*1.02)],P['ST'],n=12)
        with grp('oszt',loc=(0,0,.75)): boxes('o',[(0,L*.42-i*.35,.755,.5 if i%5 else .85,.045,.01) for i in range(16)],P['INK'])
def vattauveg(P,**k):
    with T('vattauveg',**k): cs('fal',[(0,0),(2.1,0,.2),(2.25,.3,.2),(2.25,4.8,.1)],P['G'],n=72); cs('fedel',[(2.3,4.8),(2.35,5.0,.05),(1.6,5.4,.3),(.3,5.5,.1),(.25,5.7,.05),(0,6.1)],P['ST'],n=64); ball('fgomb',.4,P['ST'],seg=24,loc=(0,0,6.0)); rnd=random.Random(6); [ball('v',rnd.uniform(.75,.95),P['VATTA'],seg=24,loc=(1.15*math.cos(i*2.3),1.15*math.sin(i*2.3),.9+i*.36)) for i in range(10)]; cimke(P,2.25,2.6,1.1,2.4,'VATTA','',None)
def tucerna(P,**k):
    """Sebvarró cérna orsón, befűzött tűvel."""
    with T('tucerna',**k):
        cs('orso',[(0,0),(1.0,0,.08),(1.0,.3,.08),(.55,.35),(.55,1.75),(1.0,1.8,.08),(1.0,2.1,.08),(.3,2.1),(.3,1.6),(0,1.6)],P['W'],n=56); cs('cerna',[(.55,.36)]+[(.86+.03*(i%2),.38+i*.055) for i in range(25)]+[(.55,1.74)],P['PEC'],n=48,ang=80); tube('szal',[(.86,-.2,1.0),(1.4,-1.2,.3),(2.6,-1.6,.07),(3.8,-.6,.07),(5.2,-1.2,.07),(6.0,-.4,.1)],.05,P['PEC']); tube('tu',[(6.0,-.4,.1),(6.9,.3,.12),(7.3,1.4,.1),(7.0,2.4,.08)],.075,P['ST'],radii=[1.2,1,.9,.2])
def mutolampa(P,be=True,**k):
    """Műtőlámpa: kerek fej hét izzóval, karral. Az origó a fej közepe, lefelé világít."""
    with T('mutolampa',**k):
        cs('fej',[(0,1.9),(1.6,1.9,.3),(4.2,1.4,.6),(5.6,.4,.3),(5.6,0,.1),(5.3,-.1),(5.2,.1),(0,.5)],P['W'],n=112); cs('perem',[(5.55,.0),(5.75,.05,.05),(5.75,.4,.05),(5.55,.42)],P['B2'],n=112)
        for i in range(7):
            x,y=(0,0) if i==6 else (3.3*math.cos(TAU*i/6),3.3*math.sin(TAU*i/6)); cs('foglalat',[(1.15,.05),(1.35,.0,.05),(1.35,.6),(1.0,.6)],P['ST'],n=48,loc=(x,y,-.05)); cs('izzo',[(0,.02),(1.1,.08)],P['LAMP' if be else 'TEJ'],n=40,loc=(x,y,-.08))
        cyl('fogo',.4,2.4,P['B2'],b=.2,n=32,loc=(0,0,-2.6)); tube('kar',path3([(0,0,1.8),(0,0,3.2),(0,9,5.5),(0,14,12)],1.4),.42,P['W'],smooth=False)
def lehuzo(P,w=15.6,nyel=12,**k):
    """Gumilehúzó. Az origó a gumiél elülső éle a lapon, +x felé tol, a gumi y mentén `w` hosszú, a nyele hátra (-x) áll."""
    with T('lehuzo',**k):
        elek('gumi',[(-.18,0,.55,.24,w,1.1)],P['INK'],.05); elek('gumi2',[(-.18,0,1.2,.5,w-.1,.35)],P['RUB'],.08)
        with grp('sin',loc=(-.55,0,1.25),rot=(90,0,0)): sil('profil',[([(-.55,0,.2),(.75,0,.12),(.75,.55,.12),(.2,1.05,.35),(-.55,.75,.3)],False)],w-.5,.06,P['ST'])
        [screw(.24,P['ST2'],P['INK'],loc=(-.35,y,2.22),rot=(0,40,y*40)) for y in (-w*.4,-w*.2,w*.2,w*.4)]; [elek('veg',[(-.42,s*(w/2-.12),1.4,1.4,.5,1.5)],P['B2'],.18) for s in (-1,1)]
        with grp('nyel',loc=(-.8,0,1.9),rot=(0,-76,0)):
            stack('hidfo',rr(1.2,2.8,.5,q(8,2)),[(.1,-.6),(0,-.5,.1),(0,.2,.4),(.3,.8,.4),(.3,1.2)],P['W'],seg=q(5,2)); cs('szar',[(.5,1.0),(.58,1.15,.1),(.58,1.7,.1),(.74,1.75,.05),(.74,2.05,.05),(.66,2.1)],P['W'],n=48)
            cs('markolat',[(.62,2.05),(.78,2.2,.1)]+[(.84+.05*(1 if i%2 else -1),2.4+i*.3) for i in range(int((nyel-4.1)/.3))]+[(.88,nyel-1.4,.2),(1.0,nyel-.6,.3),(.8,nyel,.3),(0,nyel+.15)],P['B2'],n=56,ang=80); cs('lyuk',[(.2,-.75),(.34,-.75,.04),(.34,.75,.04),(.2,.75)],P['W'],n=28,loc=(0,0,nyel-.8),rot=(90,0,0))
def talca(P,w=26,d=16,h=1.6,**k):
    """Acéltálca kerek peremmel, belül a lapja z=.12."""
    with T('talca',**k): f=rr(w,d,2.2,q(10,3)); loft('talca',[[(x,y,z) for x,y in f(i)] for i,z in fillet([(1.2,0),(.9,0,.1),(.3,h-.2,.2),(-.2,h-.1,.08),(-.25,h+.1,.1),(.05,h+.12,.08),(.5,h-.35,.2),(1.05,.12,.4),(2,.12)],q(5,2))],P['ST'])

# ------------------------------------------------------------------ mosogató, vizes pult, növény, egyéb
def szivacs(P,**k):
    with T('szivacs',**k):
        o=lap('sziv',4.6,3.0,1.2,.4,.2,P['SZIL']); lap('surolo',4.6,3.0,.35,.4,.1,P['B3'],loc=(0,0,1.2)); rnd=random.Random(1); [cs('lik',[(0,0),(rnd.uniform(.06,.17),.0)],P['PEC'],n=10,loc=(rnd.uniform(-1.9,1.9),-1.505,rnd.uniform(.25,1.0)),rot=(90,0,0)) for _ in range(22)]
def kefe(P,L=10,**k):
    """Kémcsőkefe, állva, a szőre felül."""
    with T('kefe',**k):
        tube('drot',path3([(0,0,0),(0,0,L)],.1),.08,P['ST'],smooth=False); torus('fogo',.5,.08,P['ST'],loc=(0,0,-.5),rot=(90,0,0),n=q(32))
        def b(bm):
            n=300 if Q[0]>=1 else 110
            for i in range(n):
                a=i*2.4; z=L*.6+L*.4*i/n; r=.62*math.sin(math.pi*min(1,.25+.75*i/n)*.9+.15); M=Matrix.Translation((r/2*math.cos(a),r/2*math.sin(a),z))@Matrix.Rotation(a,4,'Z')@Matrix.Diagonal((r,.035,.035,1)); bmesh.ops.create_cube(bm,size=1,matrix=M)
        join_mesh('szor',b,P['B2'])
def szappan(P,felirat='SZAPPAN?',**k):
    with T('szappan',**k): cs('test',[(0,0),(1.6,0,.25),(1.7,.5,.3),(1.7,4.4,.7),(.6,5.2,.2),(.6,5.5)],P['G'],n=64); cs('le',[(0,.14),(1.5,.14,.2),(1.6,.5,.25),(1.6,3.2,.03),(0,3.17)],P['LQ'],n=56); cs('fej',[(0,5.4),(.75,5.4,.06),(.75,5.9,.08),(.22,6.0),(.22,6.8),(.6,6.85,.05),(.55,7.2,.12),(0,7.3)],P['W'],n=40); tube('csor',path3([(0,0,7.02),(0,-1.9,7.02),(0,-2.1,6.6)],.3),.18,P['W'],smooth=False); cimke(P,1.7,2.2,1.3,2.2,felirat,'',None)
def vodor(P,r=3.6,h=6,viz=.6,**k):
    with T('vodor',**k):
        cs('test',[(0,0),(r*.78,0,.2),(r,h,.1),(r+.25,h+.02,.08),(r+.25,h+.25,.08),(r-.08,h+.2,.06),(r*.74,.25,.2),(0,.25)],P['W'],n=80); cs('csik',[(r*.92,h*.62),(r*.945,h*.62),(r*.965,h*.72),(r*.94,h*.72)],P['B2'],n=80); tube('ful',[((r+.1)*math.cos(t),-(r+.1)*.9*math.sin(t),h-.2-2.2*math.sin(t)) for t in [math.pi*i/12 for i in range(13)]],.12,P['ST'],smooth=False)
        if viz: 
            with mozgo(bpy_nev('vizfelszin'),loc=(0,0,h*viz)): cs('viz',[(0,0),(r*(.76+.23*viz)-.1,0)],P['VIZ'],n=64)
def rongy(P,w=8,d=6,seed=0,**k):
    """Leterített, gyűrött törlőkendő."""
    with T('rongy',**k):
        n=q(44,18); bm=bmesh.new(); vs=[]
        for i in range(n+1):
            for j in range(n+1):
                u=i/n-.5; v=j/n-.5; p=Vector((u*4.2+seed,v*3.4,seed*2)); z=.08+.5*max(0,noise.noise(p)+.15)+.12*max(0,noise.noise(p*2.7)); vs.append(bm.verts.new((u*w+.25*noise.noise(p+Vector((9,0,0))),v*d+.25*noise.noise(p+Vector((0,9,0))),z)))
        for i in range(n):
            for j in range(n): a=i*(n+1)+j; bm.faces.new((vs[a],vs[a+n+1],vs[a+n+2],vs[a+1]))
        me=bpy.data.meshes.new('rongy'); bm.to_mesh(me); bm.free(); finish(me,80); o=add('rongy',me,m=P['RONGY']); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.1; s.offset=1
def kaktusz(P,szem=True,**k):
    """Szemkaktusz főzőpohárban: a virága egy szem."""
    with T('kaktusz',**k):
        cs('pohar',[(0,0),(1.7,0,.2),(1.8,.3,.2),(1.8,3.0),(1.95,3.2,.06)],P['G'],n=64); cs('fold',[(0,.12),(1.62,.12,.15),(1.7,.35,.1),(1.7,2.3,.1),(0,2.45)],mat('kavics','#dbe6ea',.9),n=56)
        bm=bmesh.new(); n=q(120,40); rings=[]; prof=fillet([(.5,2.2),(1.25,2.9,.6),(1.4,4.4,1.2),(1.0,6.0,.9),(.0,6.5)],q(8,3))
        for r,z in prof: rings.append([(max(.01,r)*(1-.13*(.5-.5*math.cos(10*TAU*i/n)))*math.cos(TAU*i/n),max(.01,r)*(1-.13*(.5-.5*math.cos(10*TAU*i/n)))*math.sin(TAU*i/n),z) for i in range(n)])
        bm.free(); loft('test',rings,P['LEVEL'],ang=60)
        for i in range(10):
            a=TAU*i/10
            for z,r in ((3.2,1.3),(3.9,1.38),(4.6,1.36),(5.3,1.2)): [tube('tuske',[(r*.98*math.cos(a),r*.98*math.sin(a),z),((r+.45)*math.cos(a+d),(r+.45)*math.sin(a+d),z+.25)],.022,P['CSONT'],smooth=False,bres=1) for d in (-.12,.12)]
        if szem: eyeball(P,.62,look=(-.3,-1,.35),loc=(0,-.1,6.75))
        with grp('kar',loc=(1.15,0,3.9)): tube('k',[(0,0,0),(1.0,0,.1),(1.35,0,.9),(1.35,0,1.6)],.46,P['LEVEL'],radii=[.8,1,1,.7]); ball('v',.32,P['LEVEL'],seg=20,loc=(1.35,0,1.62))
def szemgolyo(P,r=1,nezes=(0,-1,.3),irisz='IRIS',**k):
    with T('szemgolyo',**k): eyeball(P,r,iris=irisz,look=nezes,loc=(0,0,r))
def gumidugo(P,r=.9,**k):
    with T('gumidugo',**k): cs('d',[(0,0),(r*.78,0,.08),(r,r*1.5,.1),(0,r*1.5)],P['B2'],n=40)
def cso_tomlo(P,pts=((0,0,.3),(3,1,.3),(5,-1,.3),(8,0,.3)),r=.3,**k):
    with T('tomlo',**k): tube('t',list(pts),r,P['SZIL'])
def rekesz(P,w=11,d=7,h=4.5,felirat='TÖRÖTT',**k):
    """Műanyag tárolóláda, tele törött üvegcsővel."""
    with T('rekesz',**k):
        f=rr(w,d,.7,q(8,2)); loft('lada',[[(x,y,z) for x,y in f(i)] for i,z in fillet([(.7,0),(.6,0,.1),(.1,h-.4,.1),(-.12,h-.35,.05),(-.12,h,.08),(.1,h,.05),(.8,.3,.2),(1.5,.3)],q(4,2))],P['W']); tab('c',w*.5,1.4,.08,.15,P['CER'],loc=(0,-d/2+.12,h*.45)); text(felirat,.85,P['INK'],loc=(0,-d/2+.02,h*.45),rot=(90,0,0),font='tabla',ex=.004)
        rnd=random.Random(9); [tube('cso',[(x,y,.8),(x+rnd.uniform(-2.2,2.2),y+rnd.uniform(-1,1),h+rnd.uniform(.4,2.2))],rnd.uniform(.14,.34),P['G' if i%2 else 'G2'],smooth=False) for i,(x,y) in enumerate((rnd.uniform(-w*.33,w*.33),rnd.uniform(-d*.28,d*.28)) for _ in range(11))]
def alatet(P,w=31,d=19.5,**k):
    """Szilikon alátét ráccsal és vonalzóval."""
    m=mat('alatet','#bfe0f2',.55); m2=mat('alatetvonal','#eaf6fc',.6); m3=mat('alatetvonal2','#8cc6e6',.6)
    with T('alatet',**k):
        lap('lap',w,d,.16,.9,.06,m); z=.165; it=[]; it2=[]; nx=int((w-2.4)//1); ny=int((d-2.4)//1); X=nx/2; Y=ny/2
        for i in range(nx+1): (it if i%5==0 else it2).append((-X+i,0,z,.05 if i%5==0 else .022,ny,.006))
        for j in range(ny+1): (it if j%5==0 else it2).append((0,-Y+j,z,nx,.05 if j%5==0 else .022,.006))
        boxes('racs',it,m2); boxes('racs2',it2,m2); boxes('vonalzo',[(-X+i*.2,-Y-.14-(.08 if i%5==0 else 0),z,.022,.16 if i%5 else .32,.006) for i in range(nx*5+1)],m3); [text(str(i),.3,m3,loc=(-X+i,-Y-.55,z),ex=.002) for i in range(0,nx+1)]

# ------------------------------------------------------------------ nagy bútorok az összképhez
def alsoszekreny(P,w=44,h=14.4,oszlop=6.2,cimkek=('SZEMEK','FOGAK','BAL KEZEK','EGYÉB','CSAVAROK','TRUTYI','ZOKNI','SELEJT'),**k):
    """Munkaasztal alatti szekrénysor: fiókok és ajtók felváltva, feliratos fogantyúkkal. A teteje z=0, az eleje y=0."""
    with T('alsoszekreny',**k):
        elek('korpusz',[(0,6,-h/2+.6,w,11.6,h-1.6)],P['SZEK'],.06); boxes('labazat',[(0,6.6,-h+.0,w-.4,11,1.6)],P['B2']); n=max(1,round(w/oszlop)); W=w/n; c=0
        for i in range(n):
            x=-w/2+W*(i+.5); H=h-1.9
            if i%2==0:
                for j,(z,hh) in enumerate(((-.3-H*.14,H*.27),(-.3-H*.42,H*.27),(-.3-H*.78,H*.42))):
                    with grp('fiok',loc=(x,.1,z),rot=(90,0,0)): lap('e',W-.35,hh-.3,.5,.3,.1,P['W'])
                    with grp('huzo',loc=(x,-.4,z+hh*.12),rot=(90,0,0)): lap('keret',W*.56,1.25,.12,.18,.04,P['ST']); lap('cim',W*.52,.95,.14,.1,.02,P['PAP']); text(cimkek[c%len(cimkek)],.72,P['INK'],loc=(0,0,.145),font='tabla',ex=.003); c+=1
            else:
                with grp('ajto',loc=(x,.1,-.3-H/2),rot=(90,0,0)): lap('e',W-.35,H-.3,.5,.3,.1,P['W']); lap('betet',W-1.7,H-1.9,.54,.3,.03,P['CER'])
                s=1 if i%4==1 else -1; tube('fogo',path3([(x+s*(W/2-.65),-.4,-2.2),(x+s*(W/2-.65),-1.0,-2.2),(x+s*(W/2-.65),-1.0,-5.2),(x+s*(W/2-.65),-.4,-5.2)],.3),.14,P['ST'],smooth=False)
def laborszek(P,h=11,**k):
    """Forgó laborszék, a talpa z=0."""
    with T('laborszek',**k):
        for i in range(5):
            a=TAU*i/5+.3; tube('lab',path3([(0,0,1.9),(1.6*math.cos(a),1.6*math.sin(a),1.8),(4.0*math.cos(a),4.0*math.sin(a),1.1)],.6),.34,P['W'],smooth=False); ball('gorgo',.55,P['RUB'],seg=20,loc=(4.0*math.cos(a),4.0*math.sin(a),.55))
        cs('oszlop',[(.55,1.4),(.55,5),(.36,5.1),(.36,h-1)],P['ST'],n=32); torus('labtarto',2.6,.17,P['ST'],loc=(0,0,4.4),n=q(56)); [tube('kull',[(0,0,4.4),(2.6*math.cos(a),2.6*math.sin(a),4.4)],.13,P['ST'],smooth=False) for a in (0,TAU/3,TAU*2/3)]
        cs('ules',[(0,h-1),(2.6,h-1,.2),(3.5,h-.6,.3),(3.6,h+.1,.4),(3.0,h+.35,.3),(0,h+.2)],P['B2'],n=80); cs('szegely',[(3.45,h-.62),(3.66,h-.55,.05),(3.68,h-.3,.05),(3.5,h-.28)],P['W'],n=80)
def kuka(P,felirat='SELEJT',**k):
    """Pedálos kuka, a fedele nyitva felejtve, valami kinéz belőle."""
    with T('kuka',**k):
        r=3.4; h=8.2; cs('test',[(0,0),(r-.1,0,.12),(r,.2,.1),(r,h,.06),(r-.2,h,.04),(r-.22,.4),(0,.4)],P['W'],n=80); ivlap('sav',r,TAU*r*.999,.8,1.1,P['B2'],off=.015,n=64); ivszoveg(felirat,1.9,P['PEC'],r,h*.56); elek('pedal',[(0,-r-.4,.4,1.5,1.3,.22)],P['ST'],.08)
        with mozgo(bpy_nev('kukafedo'),loc=(0,r-.1,h+.05),rot=(28,0,0)): cs('fedo',[(0,.85),(1.6,.8,.4),(r-.1,.35,.3),(r+.08,.05,.05),(r+.08,-.1),(r-.2,-.1)],P['B2'],n=80,loc=(0,-r+.1,0))
        for x,z,l,i in ((-1.0,h-.1,(-.2,-1,.1),'IRIS'),(.55,h+.15,(.1,-1,-.05),'IRIS2')): eyeball(P,.8,iris=i,look=l,loc=(x,-r*.55,z-.2))
def legcsatorna(P,h=14,r=2.1,**k):
    """Elszívócső a fülke tetejéről a mennyezetig."""
    with T('legcsatorna',**k):
        cs('cso',[(r,0),(r,h)],P['W'],n=64); [cs('gyuru',[(r-.05,z),(r+.18,z,.05),(r+.18,z+.45,.05),(r-.05,z+.45)],P['B2' if i==0 else 'ST'],n=64) for i,z in enumerate((.3,h*.36,h*.68))]
        with grp('szelep',loc=(0,-r,h*.52),rot=(90,0,0)): cs('t',[(0,0),(.7,0),(.7,.25,.05),(0,.3)],P['ST'],n=36); elek('kar',[(0,.5,.4,.3,1.9,.18)],P['B3'],.05)
def padlo(P,w=120,d=60,**k):
    with T('padlo',**k): boxes('padlo',[(0,-d/2+20,-.25,w,d,.5)],mat('padlo','#cfe2ee',.35,coat=.2))
def nagyterem(P,V=None):
    """Az egész labor egyben: vegyszerszekrény, íróasztal, mosogató az ablak alatt, munkahely polcokkal, elszívófülke. A pult teteje z=0, a fal y=23."""
    V=V or P; F=23; CLR=['#e5231f','#1f62e8','#f0b41c','#1fae4b','#8a35e0','#f0701c']
    csempefal(V,184,31.4,seed=3,loc=(0,F-.25,-17.4)); festettfal(V,184,44,loc=(0,F,14)); parkany(V,184,loc=(0,F-.2,14)); padlo(V,184,loc=(0,F-22,-16))
    # vegyszerszekrény a bal szélen, a padlón áll
    szekreny(P,16,42,8,polcok=(8.5,16.5,24.5,32.5),ajto=(-62,None),loc=(-46.5,F-.4,-16))
    X=-46.5; sor=((-7.5,(('reagens','ECET','(TALÁN)'),('csavaros','VÍZ'),('reagens','SÓ','(HOMOK)'))),(.5,(('preparatum','csap'),('gomblombik',),('csavaros','LÉ'))),(8.5,(('reagens','TRUTYI','NE RÁZD'),('merolombik',),('reagens','MÉG TRUTYI',''))),(16.5,(('petriallo',),('befott0',),('erlenmeyer',))),(-15.3,(('rekesz',),)))
    for z,l in sor:
        for i,t in enumerate(l):
            x=X+(i-(len(l)-1)/2)*4.5; n=t[0]
            if n=='befott0': cseppentos(P,'?',loc=(x,F-4.4,z)); continue
            f=globals()[n]; kw=dict(loc=(x,F-4.4,z),scale=.95)
            f(P,*t[1:],**kw) if n!='rekesz' else f(P,10,5.5,4,'TÖRÖTT',**kw)
    # munkapult két darabban, közte a mosogató
    pult(P,24.4,24.2,loc=(-26,F-.2,0)); mosogato(P,18,12.5,8,.6,pw=26,pd=24.2,loc=(-.8,F-.2-12.1,0)); pult(P,42,24.2,loc=(33.2,F-.2,0))
    alsoszekreny(P,24,loc=(-26,F-23,-1.6)); alsoszekreny(P,26,cimkek=('SZIVACS','DUGÓ','BÉKA?'),loc=(-.8,F-23,-1.6)); alsoszekreny(P,42,cimkek=('CSIPESZ','CSAVAR','HIÁNYZIK','FOGAK','GOMBOK','NE!','PÓTLÁS','LÁB','EGYÉB'),loc=(33.2,F-23,-1.6))
    # íróasztal
    periodus(V,loc=(-25.8,F-.05,23.4)); csatorna(V,16,3,loc=(-26,F-.26,10.6))
    for i,(c,s_,w) in enumerate((('SELEJT','B2',3.0),('HIBÁK','W',3.0),('MÉG HIBÁK','B1',3.4),('KIFOGÁSOK','B2',2.8))): iratrendezo(P,c,w=w,h=12.5,d=9,szin=s_,loc=(-36.2+i*3.25+(.9 if i==3 else 0),F-7.2,0),rot=(0,-7 if i==3 else 0,0))
    asztalilampa(P,be=False,loc=(-17.4,F-9,0),rot=(0,0,14)); papirkupac(P,14,nehezek=True,loc=(-25.8,F-14,0),rot=(0,0,6),scale=.9); bogre(P,'FŐNÖK',loc=(-20.6,F-14.8,0),rot=(0,0,-12)); telefon(P,loc=(-34.0,F-17.4,0),rot=(0,0,14),scale=.86); pecset(P,loc=(-26.6,F-21.2,0),rot=(0,0,-10)); cetli(P,'KEDD:\nMÉG ÉL',loc=(-20.6,F-.3,7.0),rot=(90,4,0),scale=1.2); cetli(P,'SZERDA:\nHM.',szin='B2',loc=(-17.4,F-.3,6.4),rot=(90,-5,0),scale=1.2)
    # mosogató az ablak alatt
    ablak(V,21,17.5,redony=.42,loc=(-.8,F,16.2)); csap(P,10.5,7,loc=(-.8,F-4.4,0)); szappan(P,loc=(6.6,F-4.6,0)); szivacs(P,loc=(-8.4,F-5.0,0),rot=(0,0,-14),scale=.8); kaktusz(P,loc=(-6.6,F-1.6,15.85),scale=.62); szemgolyo(P,.85,(.6,-1,.2),loc=(5.2,F-1.7,15.85))
    vodor(P,loc=(3.4,-5.4,-16),rot=(0,0,30))
    # munkahely a polcok alatt
    polc(P,20,5,loc=(22.4,F-.2,15.6)); polc(P,20,5,loc=(22.4,F-.2,25.2))
    lids=[None,None,((-2.0,-.7,1.72),(0,-78,0)),None,((.5,-.1,5.3),(0,16,0)),None]
    for i in range(6): befott(P,i+1,CLR[i],szint=(.3,.5,.2,.42,.33,.25)[i],fedohely=lids[i],loc=(14.7+i*3.1,F-2.8,15.6),scale=.78)
    for i,(m_,s_) in enumerate((('agy',.86),('szem',.8),('csap',.92),('fogsor',.8),('hal',.86))): preparatum(P,m_,loc=(15.0+i*3.75,F-2.8,25.2),scale=s_)
    figyelmezteto(P,'NE NYALD MEG!','MÉG EGYSZER',loc=(22.4,F-.3,9.6))
    allvany(P,10.6,7.4,loc=(16.4,F-6,0),scale=1); kemcsotarto(P,6,loc=(26.6,F-7,0),rot=(0,0,-5)); merohenger(P,1,8.4,loc=(20.9,F-4.6,0)); fozopohar(P,2.0,5,keverobot=True,loc=(21.8,F-9.8,0)); mozsar(P,loc=(27.4,F-14.5,0),scale=.9); stopper(P,loc=(22.4,F-17.6,0),rot=(0,0,20)); telep(P,1.8,loc=(16.8,F-17.4,0)); jegyzet(P,loc=(32.2,F-17.2,0),rot=(0,0,-9),scale=.62); ceruza(P,7,loc=(27.0,F-20.8,0),rot=(0,0,8))
    # elszívófülke
    elszivofulke(P,15,19,13,tolo=.66,loc=(43.6,F-1.6,0)); erlenmeyer(P,1.35,.5,buborek=10,dugo=False,loc=(41.4,F-9,0)); haromlab(P,4.6,loc=(47.3,F-8.4,0),scale=.86); gomblombik(P,1.9,2.4,gyuru=False,loc=(47.3,F-8.4,4.1),scale=.86); gazego(P,loc=(47.3,F-8.4,0),scale=.42); legcsatorna(V,18,loc=(47.4,F-8,22.8)); falora(P,3.6,loc=(39.0,F-.05,29.6))
    laborszek(P,loc=(-27.5,-8.5,-16),rot=(0,0,20)); kuka(P,loc=(14.6,-5.2,-16),rot=(0,0,-12))
def teremfeny():
    world(.5,top='#f3faff',bot='#d8ebf6'); area((-46,-70,52),(-4,16,6),18,62000,'#fff5e6'); area((58,-46,30),(10,14,8),30,9000,'#cfeaff'); area((-.8,16,26),(-.8,0,-4),16,2600,'#e6f6ff')
def teremkamera(szeles=114,z=8.8,x=1.0,dontes=7,szog=20): return jatekkamera(x,z,-14,szeles,szeles*9/16,dontes,szog,tavol=1)

# ------------------------------------------------------------------ jegyzék: név -> (függvény, mintahívás)
TARGYAK={k:v for k,v in dict(
    fozopohar=lambda P,**k:fozopohar(P,keverobot=True,**k),erlenmeyer=lambda P,**k:erlenmeyer(P,buborek=6,**k),gomblombik=gomblombik,merohenger=merohenger,merolombik=merolombik,kemcsotarto=kemcsotarto,petri=lambda P,**k:petri(P,tartalom='LQ2',fedo=True,**k),telep=telep,petriallo=petriallo,
    kristalyosito=lambda P,**k:kristalyosito(P,4.5,2.6,**k),reagens=reagens,csavaros=csavaros,cseppentos=cseppentos,befott=befott,preparatum=preparatum,preparatum_agy=lambda P,**k:preparatum(P,'agy',**k),preparatum_csap=lambda P,**k:preparatum(P,'csap',**k),preparatum_fogsor=lambda P,**k:preparatum(P,'fogsor',**k),preparatum_hal=lambda P,**k:preparatum(P,'hal',**k),preparatum_szemek=lambda P,**k:preparatum(P,'szemek',**k),preparatum_dugo=lambda P,**k:preparatum(P,'dugo',**k),
    exszikkator=exszikkator,tolcser=tolcser,allvany=allvany,gazego=gazego,haromlab=haromlab,szaritoallvany=szaritoallvany,pipettatarto=pipettatarto,mozsar=mozsar,spriccflaska=spriccflaska,csotarto=csotarto,
    iratrendezo=iratrendezo,konyvsor=konyvsor,papirkupac=lambda P,**k:papirkupac(P,nehezek=True,**k),jegyzet=jegyzet,asztalilampa=lambda P,**k:asztalilampa(P,be=False,**k),bogre=bogre,cetli=cetli,pecset=pecset,szamologep=szamologep,telefon=telefon,ceruza=ceruza,gemkapocs=gemkapocs,rajzszog=rajzszog,vonalzo=vonalzo,tuzogep=tuzogep,kesztyusdoboz=kesztyusdoboz,papirtorlo=papirtorlo,stopper=stopper,
    szike=szike,csipesz=csipesz,ollo=ollo,erfogo=lambda P,**k:ollo(P,erfogo=True,nyil=14,**k),vesetal=vesetal,gombostu=gombostu,barca=barca,fecskendo=fecskendo,vattauveg=vattauveg,tucerna=tucerna,mutolampa=mutolampa,lehuzo=lehuzo,talca=talca,
    csap=csap,szivacs=szivacs,kefe=kefe,szappan=szappan,vodor=vodor,rongy=rongy,kaktusz=kaktusz,szemgolyo=szemgolyo,gumidugo=gumidugo,rekesz=rekesz,
    falora=falora,figyelmezteto=figyelmezteto,latastabla=latastabla,naptar=naptar,periodus=periodus,poszter=poszter,szellozo=szellozo,radiator=radiator).items()}

SOROK=(('fozopohar erlenmeyer gomblombik merohenger merolombik kemcsotarto petriallo mozsar haromlab gazego kristalyosito csotarto exszikkator'),
    ('reagens csavaros cseppentos befott preparatum preparatum_agy preparatum_csap preparatum_fogsor preparatum_hal preparatum_szemek preparatum_dugo vattauveg szappan spriccflaska vesetal'),
    ('allvany pipettatarto szaritoallvany kaktusz csap papirtorlo asztalilampa konyvsor iratrendezo jegyzet papirkupac'),
    ('bogre telefon szamologep pecset tuzogep kesztyusdoboz stopper cetli telep vonalzo ceruza gemkapocs rajzszog szivacs kefe vodor rekesz'),
    ('szike csipesz ollo erfogo fecskendo barca tucerna gombostu szemgolyo gumidugo talca rongy naptar figyelmezteto latastabla'),
    ('falora periodus poszter szellozo radiator'))
FEKVO=set('szamologep jegyzet papirkupac stopper cetli telep vonalzo ceruza gemkapocs szike csipesz ollo erfogo fecskendo barca tucerna talca rongy'.split())
def befoglalo(o0):
    dg=bpy.context.evaluated_depsgraph_get(); dg.update(); lo=[1e9]*3; hi=[-1e9]*3; sor=[o0]
    while sor:
        o=sor.pop(); sor+=o.children
        if o.type in('MESH','CURVE','FONT'):
            for c in o.evaluated_get(dg).bound_box:
                w=o.matrix_world@Vector(c)
                for i in range(3): lo[i]=min(lo[i],w[i]); hi[i]=max(hi[i],w[i])
    return lo,hi
def katalogus(P,W=112):
    """Minden tárgy polcokon, alatta a függvény neve."""
    z=0; adat=[]
    for sor in SOROK[:4]+(SOROK[4]+' '+SOROK[5],):
        t=[]
        for n in sor.split():
            b=set(bpy.data.objects); TARGYAK[n](P,rot=(84,0,0) if n in FEKVO else (0,0,0)); o=[a for a in bpy.data.objects if a not in b and a.parent is None][0]; t.append((n,o,*befoglalo(o)))
        ossz=sum(hi[0]-lo[0] for _,_,lo,hi in t); m=max(hi[2]-lo[2] for _,_,lo,hi in t); adat.append((t,ossz,m))
    for t,ossz,m in reversed(adat):
        s=min(1,(W-6)/(ossz+1.0*len(t))); res=(W-4-ossz*s)/len(t); x=-W/2+2+res/2
        polc(P,W,9,konzol=False,loc=(0,0,z))
        for n,o,lo,hi in t:
            w=(hi[0]-lo[0])*s; o.scale=(s,)*3; o.location=(x-lo[0]*s,-1.0-hi[1]*s if hi[1]-lo[1]<7.5 else -.3-hi[1]*s,z-lo[2]*s+.02); text(n.split('_')[-1] if '_' in n else n,1.2,P['INK'],loc=(x+w/2,-9.05,z-1.3),rot=(90,0,0),font='semi',ex=.01); x+=w+res
        z+=m*s+3.4
    return z
if __name__=='__main__':
    mod=sys.argv[1] if len(sys.argv)>1 else 'proba'
    if mod in('proba','kesz'): S=reset(); lib.S=S; P=hpal(); nagyterem(P,tavoli(P,.3)); teremfeny(); teremkamera(); kep('hatter',kesz=mod=='kesz')
    if mod in('keszlet','keszletproba'):
        S=reset(); lib.S=S; P=hpal(); z=katalogus(P); boxes('fal',[(0,.3,z/2,300,.5,300)],P['FALF']); teremfeny(); W=max(114,(z+2)*16/9); jatekkamera(0,z/2-1.2,0,W,W*9/16,4,16,tavol=1); kep('hatter-keszlet',kesz=mod=='keszlet')
    if mod in('glb','kesz'): lib.Q[0]=.4; S=reset(); lib.S=S; P=hpal(); nagyterem(P,tavoli(P,.3)); kiir('hatter')
