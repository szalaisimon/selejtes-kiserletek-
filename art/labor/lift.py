"""Zörög a lift = mintalift az automata vegyszerszekrényben. Zörög, amíg két polc között jár; a polcnál megáll, csend lesz, és az ellenőr hátrafordul.

Futtatás a projekt gyökeréből: .venv-blender/bin/python art/labor/lift.py [proba|kesz|glb] [játékosszám], a játékba: jatek [akna,lap,glb] [gyors]
Mozgó részek (a játék koordinátáival, w = half(n), a kabin fél szélessége):
  kabin            minden, ami zörög (x, y remegés)
    lampa_b/_j     a mennyezeten függnek, z körül lengenek, x = ±max(3.1, .62 w)
    zajmero        x = -(w - 1.3); benne zajmero_tu z körül: +1 rad (csend) ... -1 rad (zörög)
    ajto_b/_j      x = ±(.925 + nyitás * 1.85)
    emelet_0..4    a számlapok; bennük emelet_N_be és emelet_N_ki, egyszerre az egyik látszik
    oldal_b/_j     a két oldalfal, x = ±w;  bovites_5 csak öt, bovites_6 csak hat játékosnál látszik
    ellenor        > ellenor_kar (x), _fej, _kalap, _szem > _pupilla, _szemhej (x), _ful_b/_j (z, skála), _szaj
  polc_1..3        a szekrény polcai, a lift mögött mennek el, egymástól 8 egységre; 24 egységenként ismétlődnek
  vezetosin_b/_j   x = ±(w + .68)
  folyoso          a nyíló ajtó mögött, csak nyitott ajtónál kell
  kialtas, gaz, has, pok
"""
from lib import *; import lib; from props import *; from szoba import *
import hatter as H; from szinek import *
GAP,ROW,HATUL,MAG,AJTO_W,AJTO_H,BOSS=2.45,.7,-2.6,7.1,3.7,4.75,-1.35
OSZT=8.0              # két polc távolsága
CLR=['#e5231f','#1f62e8','#f0b41c','#1fae4b','#8a35e0','#f0701c']
BOR=['#ef2929','#1c76ef','#efb51c','#29c144','#a945ef','#ef6911']; HASA=['#f3a38f','#b7bdec','#ecd49a','#a9e79c','#d9b3f8','#efc78c']
fel=lambda n:max(4,n)/2*GAP+.35
HY=-HATUL             # a hátfal helye Blenderben (y)

# ------------------------------------------------------------------ a kabin
def mattuveg():
    m=glass('mattuveg',tint=(.93,.97,.99),edge=(.74,.88,.96),body=.6,gloss=.5,rough=.25); m['ki_alfa']=.72; return m
def huz(name,x0,x1,y0,y1,z0,z1,r,m,sarok=(1,1,1,1)):
    """Lekerekített keresztmetszet x mentén végighúzva, egyenes véggel: a kabin darabjai varrat nélkül érnek össze. sarok: bal lent, jobb lent, jobb fent, bal fent (y szerint)."""
    p=fillet([(y0,z0,r*sarok[0]),(y1,z0,r*sarok[1]),(y1,z1,r*sarok[2]),(y0,z1,r*sarok[3])],4,closed=True)
    bm=bmesh.new(); a=[bm.verts.new((x0,y,z)) for y,z in p]; b=[bm.verts.new((x1,y,z)) for y,z in p]; n=len(p)
    for i in range(n): j=(i+1)%n; bm.faces.new((a[i],a[j],b[j],b[i]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); finish(me,38)
    if sum(f.normal.y*(f.center.y-(y0+y1)/2)+f.normal.z*(f.center.z-(z0+z1)/2) for f in me.polygons)<0: me.flip_normals()
    return wn(add(name,me,m=m))
def torzs(P,a,b):
    """Padló, mennyezet, alváz, homlok: egy darab a és b között."""
    c=(a+b)/2; w=b-a; W=P['W']
    huz('padlo',a,b,-2.67,2.63,-.34,0,.07,W); huz('mennyezet',a,b,-2.4,2.63,MAG,MAG+.42,.04,W)
    boxes('szonyeg',[(c,-.32,.004,w,3.5,.02)],P['B1']); boxes('szonyegcsik',[(c,-.32+q_*1.6,.016,w,.05,.01) for q_ in (-1,1)],P['B2']); boxes('borda',[(c,-1.32+i*.25,.014,w,.035,.012) for i in range(9)],P['W2'])
    huz('alvaz',a,b,-2.6,-2.1,-1.66,-.38,.09,W); boxes('alvazcsik',[(c,-2.605,-1.5,w,.04,.13)],P['B2']); boxes('arnyekhezag',[(c,-2.35,-.36,w,.4,.08)],P['B3'])
    huz('homlok',a,b,-2.7,-2.3,MAG-.05,MAG+1.3,.08,W); boxes('homlokcsik',[(c,-2.705,MAG+.24,w,.04,.1)],P['B2'])
def hatszakasz(P,x0,x1):
    """A hátfal, a padló és a mennyezet egy darabja, mindkét oldalon."""
    M=mattuveg()
    for s in (-1,1):
        a,b=sorted((s*x0,s*x1)); c=(a+b)/2; w=b-a
        slab('keretalso',w,.34,.42,.05,.04,P['W'],loc=(c,HY,.0)); slab('keretfelso',w,.34,.5,.05,.04,P['W'],loc=(c,HY,MAG-.5)); boxes('oszto',[(c,HY,2.62,w,.3,.24)],P['W'],bev=.05)
        boxes('oszlop',[(s*x1-s*.13,HY,MAG/2,.26,.36,MAG)],P['W'],bev=.06)
        boxes('mattlap',[(c-s*.13,HY+.03,1.5,w-.26,.05,2.1)],M); boxes('tisztalap',[(c-s*.13,HY+.03,4.67,w-.26,.05,3.9)],P['G2'])
        for z in (.46,2.46,2.78,6.56): boxes('tomites',[(c-s*.13,HY-.13,z,w-.26,.07,.07)],P['B2'],bev=.02)
        for z in (.2,2.62,6.85): screw(.085,P['ST'],P['INK'],loc=(s*x1-s*.13,HY-.18,z),rot=(90,0,z*40))
        # padló és mennyezet
        torzs(P,a,b)
        # kapaszkodó
        tube('kapaszkodo',[(a,HY-.42,2.36),(b,HY-.42,2.36)],.085,P['ST'],smooth=False); tube('kapaszkodotarto',path3([(s*(x0+x1)/2,HY-.1,2.62),(s*(x0+x1)/2,HY-.42,2.62),(s*(x0+x1)/2,HY-.42,2.4)],.15),.06,P['ST'],smooth=False)
def ajto(P,nyit=0):
    """Tolóajtó csíkos kerettel: a vesztes itt repül ki."""
    w=AJTO_W/2
    # csíkos keret
    b=.36; it=[[],[]]; n=11; h=AJTO_H/n
    for s in (-1,1):
        for i in range(n): it[i%2].append((s*(w+b/2),HY-.08,h*(i+.5),b,.5,h))
    n2=9; u=(AJTO_W+2*b)/n2
    for i in range(n2): it[1-i%2].append((-(w+b)+u*(i+.5),HY-.08,AJTO_H+b/2,u,.5,b))
    boxes('keret_t',it[0],P['INK']); boxes('keret_f',it[1],P['CER'])
    boxes('keretbel',[(s*(w+.02),HY-.05,AJTO_H/2,.06,.62,AJTO_H) for s in (-1,1)],P['ST']); boxes('kuszob',[(0,HY-.1,.02,AJTO_W,.6,.05)],P['ST'],bev=.015); boxes('kuszobcsik',[(0,HY-.25+i*.12,.048,AJTO_W,.03,.01) for i in range(3)],P['ST2'])
    # fejléc a számoknak
    stack('fejlec',rr(5.3,1.16,.2),[(0,-.2),(0,.12,.05),(.05,.12)],P['B1'],loc=(0,HY-.16,5.76),rot=(90,0,0)); stack('fejleckeret',rr(4.6,.98,.14),[(0,.1),(0,.16,.02),(.03,.16)],P['LCD'],loc=(0,HY-.16,5.76),rot=(90,0,0))
    for x in (-2.48,2.48): screw(.08,P['ST'],P['INK'],loc=(x,HY-.29,5.76),rot=(90,0,x*30))
    boxes('fejlecfolott',[(0,HY-.02,6.72,AJTO_W+.70,.38,.8)],P['W'])
    for nev,s in (('ajto_b',-1),('ajto_j',1)):
        with mozgo(nev,loc=(s*(w/2+nyit*w),HY+.36,0)):
            slab('lap',w-.02,.14,AJTO_H,.03,.03,P['W2']); boxes('elgumi',[(-s*(w/2-.03),-.0,AJTO_H/2,.05,.17,AJTO_H)],P['RUB'])
            with grp('allo',loc=(0,-.08,0),rot=(90,0,0)):
                stack('ablakkeret',rr(1.05,2.0,.3),[(0,-.02),(0,.06,.03),(.08,.06)],P['B2'],loc=(0,3.15,0)); stack('ablak',rr(.83,1.78,.22),[(0,.0),(0,.075)],mattuveg(),loc=(0,3.15,0)); stack('ablakhatter',rr(.83,1.78,.22),[(0,.0),(0,.065)],P['B1'],loc=(0,3.15,0))
                stack('labazat',rr(w-.3,.7,.1),[(0,-.01),(0,.03,.015),(.02,.03)],P['ST'],loc=(0,.55,0))
            tube('fogo',path3([(-s*.55,-.06,1.55),(-s*.55,-.24,1.55),(-s*.55,-.24,2.0),(-s*.55,-.06,2.0)],.08),.045,P['ST'],smooth=False) if False else None
def szamlapok(P,emelet,megallo):
    for i in range(5):
        with mozgo(f'emelet_{i}',loc=((megallo/2-i)*.86,HY-.33,5.76)):
            for v in ('be','ki'):
                with mozgo(f'emelet_{i}_{v}') as e:
                    be=v=='be'
                    with grp('sz',rot=(90,0,0)):
                        stack('lap',rr(.74,.8,.1),[(0,-.02),(0,.03,.015),(.015,.03)],P['GLOW'] if be else P['LCD']); text(str(i),.7,P['LCD'] if be else (P['B3'] if i>emelet else P['B1']),loc=(0,-.01,.034),font='tabla',ex=.004)
                if RENDER[0] and be!=(i==emelet): rejt(e)
            if RENDER[0] and i>megallo: rejt(PARENT[-1])
RENDER=[True]; KIJ=[None]; CSIK=[False]
def rejt(o):
    o.hide_render=True
    for c in o.children: rejt(c)
def zajmero(P,zaj,x):
    """Nagy zörgésmérő: a tinta mezőben csend van és tilos, a kékben szabad."""
    R=1.36
    with mozgo('zajmero',loc=(x,HY-.3,4.5)):
        with grp('allo',rot=(90,0,0)):
            lathe('haz',[(0,-.2),(R+.05,-.2,.06),(R+.16,.0,.05),(R+.16,.28,.1),(R-.02,.34,.05),(R-.05,.22),(0,.22)],P['B2'],n=112); lathe('lap',[(0,.24),(R-.04,.24)],P['CER'],n=96)
            def iv(n,a0,a1,r0,r1,m,z=.25):
                A=[math.radians(a0+(a1-a0)*i/24) for i in range(25)]; sil(n,[([(r0*math.cos(t),r0*math.sin(t)) for t in A]+[(r1*math.cos(t),r1*math.sin(t)) for t in reversed(A)],False)],.02,.004,m,loc=(0,0,z))
            iv('tilos',116,206,.80,1.2,P['INK']); iv('szabad',-26,112,.80,1.2,P['B2'])
            ticks('osz',1.0,1.17,.27,13,.03,P['CER'],a0=-20,a1=200)
            for t,a,m in (('CSEND',161,P['CER']),('ZÖRÖG',43,P['CER'])): pass
            text('CSEND',.3,P['INK'],loc=(-.5,-.62,.25),font='tabla',ex=.004); text('ZÖRÖG',.3,P['B3'],loc=(.52,-.62,.25),font='tabla',ex=.004); boxes('valaszto',[(0,-.62,.25,.03,.34,.01)],P['INK'])
            text('TILOS',.2,P['INK'],loc=(-.5,-.9,.25),font='tabla',ex=.004); text('SZABAD',.2,P['B3'],loc=(.5,-.9,.25),font='tabla',ex=.004)
            for a in (45,135,225,315): screw(.06,P['ST'],P['INK'],loc=((R+.07)*math.cos(math.radians(a)),(R+.07)*math.sin(math.radians(a)),.33),rot=(0,0,a))
        with mozgo('zajmero_tu',loc=(0,-.32,0),rot=(0,math.degrees(-1+2*zaj),0)):
            sil('tu',[([(-.075,-.3,.03),(.075,-.3,.03),(.02,1.1),(-.02,1.1)],False)],.05,.015,P['INK'],rot=(90,0,0)); lathe('agy',[(0,0),(.17,0),(.17,.1,.04),(0,.12)],P['ST'],rot=(90,0,0),n=32)
        lathe('uveg',[(R-.05,.32),(R*.6,.42,.3),(0,.45)],P['G2'],rot=(90,0,0),n=64)
def lampak(P,w,leng=0,fenyes=1):
    L=max(3.1,w*.62); k=mat('korte','#fdf9ee',.3,emit=4.5*fenyes)
    for nev,s in (('lampa_b',-1),('lampa_j',1)):
        lathe('rozsa',[(0,MAG-.08),(.22,MAG-.08,.04),(.22,MAG+.02),(0,MAG+.02)],P['B2'],loc=(s*L,-.2,0),n=40)
        with mozgo(nev,loc=(s*L,-.2,MAG),rot=(0,s*leng,0)):
            tube('zsinor',[(0,0,0),(0,0,-.5)],.035,P['INK'],smooth=False); lathe('bura',[(.0,-.42),(.13,-.42,.04),(.16,-.62,.05),(.3,-.7,.12),(.74,-1.06,.03),(.72,-1.09,.02),(.62,-1.03),(.24,-.78)],szin('korall'),n=64); lathe('perem',[(.7,-1.05),(.75,-1.04,.02),(.77,-1.11,.02),(.7,-1.1)],P['B2'],n=64); ball('korte',.25,k,seg=24,loc=(0,0,-1.0))
def oldalfal(P):
    for nev,s in (('oldal_b',-1),('oldal_j',1)):
        with mozgo(nev,loc=(s*fel(N[0]),0,0)):
            boxes('fal',[(s*.17,.0,MAG/2-.2,.34,5.5,MAG+1.0)],P['W'],bev=.1); boxes('falcsik',[(s*.0,-.1,2.62,.05,4.9,.16)],P['B2'],bev=.015); boxes('fallap',[(-s*.01,-.1,z,.04,4.3,h) for z,h in ((1.4,2.0),(4.7,3.4))],szin('vanilia1'),bev=.015)
            boxes('elcsik',[(s*.17,-2.76,MAG/2-.2,.16,.05,MAG+.4)],P['B2'],bev=.015)
            for z in (.6,3.6,6.4): lathe('gorgo',[(0,-.16),(.34,-.16,.05),(.34,.16,.05),(0,.16)],P['RUB'],loc=(s*.62,1.2,z),rot=(90,0,0),n=40); cyl('tengely',.1,.6,P['ST'],loc=(s*.62,1.5,z),rot=(90,0,0),n=20)
N=[6]
def jelzo(P,x):
    """Világító tábla a zajmérő párja: két élő állása van, `jelzo_be` és `jelzo_ki`, egyszerre az egyik látszik."""
    with grp('jelzo',loc=(x,HY-.42,4.35)):
        with grp('allo',rot=(90,0,0)):
            stack('hazj',rr(3.0,1.42,.24),[(0,-.26),(0,.1,.05),(.07,.1)],P['B2']); stack('kavaj',rr(2.76,1.18,.16),[(0,.05),(0,.13,.02),(.03,.13)],P['LCD'])
            for sx in (-1,1): lathe('fuggo',[(0,0),(.05,0),(.05,2.2),(0,2.2)],P['ST'],loc=(sx*1.1,.6,-.1),rot=(-90,0,0),n=16)
        for v in ('be','ki'):
            with mozgo(f'jelzo_{v}'):
                with grp('sz',rot=(90,0,0)): stack('lapj',rr(2.62,1.04,.12),[(0,.1),(0,.17,.015),(.015,.17)],P['GLOW'] if v=='be' else P['LCD']); text('ERESZD!' if v=='be' else 'CSEND!',.66,P['LCD'] if v=='be' else P['CER'],loc=(0,-.02,.176),font='tabla',ex=.004)
def kabin(P,n,zaj=0,emelet=2,megallo=4,nyit=0,leng=0,**boss):
    N[0]=n; w=fel(n)
    with mozgo('kabin'):
        hatszakasz(P,AJTO_W/2+.36,5.25)
        # középső padló, alváz, mennyezet
        m=AJTO_W/2+.36
        torzs(P,-m,m)
        for i,x0,x1 in ((5,5.25,6.475),(6,5.25,7.7)):
            with mozgo(f'bovites_{i}') as e: hatszakasz(P,x0,x1)
            if RENDER[0] and n!=i: rejt(e)
        # az alváz kezelője
        with grp('kezelo',loc=(0,-2.6,-.93),rot=(90,0,0)):
            text('MINTALIFT',.56,P['INK'],loc=(-1.35,-.02,.0),font='tabla',ex=.012,space=1.08)
            stack('kijkeret',rr(1.7,.62,.12),[(0,-.02),(0,.05,.02),(.03,.05)],P['B1'],loc=(1.15,0,0)); stack('kij',rr(1.54,.48,.08),[(0,.03),(0,.065,.01),(.01,.065)],P['LCD'],loc=(1.15,0,0)); text(KIJ[0] or f'{emelet}. POLC',.36,P['GLOW'],loc=(1.15,-.01,.07),font='tabla',ex=.003)
            for i in range(3): cyl('gomb',.13,.1,(P['W'],P['B2'],P['INK'])[i],b=.03,n=28,loc=(2.4+i*.4,0,0))
        for s in (-1,1):
            boxes('szellozo',[(s*(3.9+i*.2),-2.6,-.93,.08,.05,.52) for i in range(9)],P['B1'],bev=.02)
        ajto(P,nyit); szamlapok(P,emelet,megallo); zajmero(P,zaj,-(w-1.3)); jelzo(P,w-1.65); lampak(P,w,leng); oldalfal(P); ellenor(P,**boss)
        # teherbírás tábla, futómacska és kötelek a tetőn
        with grp('teher',loc=(0,-2.7,MAG+.78),rot=(90,0,0)): stack('l',rr(5.6,.6,.12),[(0,-.03),(0,.04,.02),(.03,.04)],P['CER']); text('MAX. 6 SELEJT VAGY 40 DKG',.36,P['INK'],loc=(0,-.01,.042),font='tabla',ex=.004); [screw(.06,P['ST'],P['INK'],loc=(x,0,.04),rot=(0,0,x*40)) for x in (-2.62,2.62)]
        huz('gerenda',-3.4,3.4,-.5,.5,MAG+1.38,MAG+1.86,.1,P['B2']); boxes('talp',[(s*2.7,0,MAG+.9,.6,1.0,1.0) for s in (-1,1)],P['W'],bev=.08)
        for s in (-1,1): lathe('anya',[(0,0),(.2,0,.03),(.2,.16,.05),(0,.18)],P['ST'],loc=(s*2.7,0,MAG+1.86),n=6)
        with grp('csiga',loc=(0,0,MAG+2.75),rot=(90,0,0)):
            lathe('kerek',[(.2,-.2),(1.0,-.2,.05),(1.0,-.11,.03),(.86,0,.1),(1.0,.11,.03),(1.0,.2,.05),(.2,.2)],P['W'],n=80); lathe('kerekcsik',[(.62,.195),(.7,.195),(.7,.212),(.62,.212)],P['B2'],n=64)
            for z in (-.34,.26): sil('villa',[([(-.75,-1.15,.05),(.75,-1.15,.05),(.34,.25,.34),(-.34,.25,.34)],False)],.1,.03,P['B2'],loc=(0,0,z+.04))
            lathe('agy',[(0,-.42),(.2,-.42,.04),(.2,.42,.05),(0,.42)],P['ST'],n=32)
        for s in (-1,1): tube('kotel',[(s*.9,0,MAG+2.75),(s*.9,0,MAG+14)],.07,P['ST2'],smooth=False,bres=3)

# ------------------------------------------------------------------ az ellenőr
def kesztyu(P,mutat=True):
    """Fehér kesztyűs kéz, a -z felé mutat."""
    C=P['CER']; ball('tenyer',.31,C,seg=28,scale=(1,.8,1.1)); lathe('mandzsetta',[(.2,.42),(.33,.42,.04),(.36,.22,.05),(.2,.2)],C,n=40); lathe('mandzsettacsik',[(.345,.36),(.355,.36),(.368,.29),(.358,.29)],P['B2'],n=40)
    if mutat: tube('mutatoujj',[(-.12,-.08,-.18),(-.12,-.1,-.6),(-.12,-.08,-1.0)],.125,C,radii=[1.05,1,.92]); ball('ujjbegy',.115,C,seg=20,loc=(-.12,-.08,-1.0))
    for i in range(3): x=(.06 if mutat else -.18)+.15*i; tube('ujj',[(x,-.1,-.2),(x,-.24,-.36),(x,-.3,-.2),(x,-.2,-.08)],.095,C)
    tube('hvujj',[(-.24,-.06,.08),(-.33,-.24,-.06),(-.14,-.36,-.2)],.1,C)
def ellenor(P,nez=0,ful=1,mutat=0,mereg=0,kel=1):
    """Tintakabátos ellenőr: egy nagy szem, két hallótölcsér. nez: fok, ful/mutat: 0-1."""
    I=P['INK']; W=P['CER']
    with mozgo('ellenor',loc=(0,-BOSS,0),rot=(0,0,nez*.86),scale=.93):
        with grp('kabat',scale=(1,.72,1)):
            o=lathe('kabat',[(0,0),(1.40,0),(1.44,.06,.04),(1.42,.14),(1.365,.42),(1.08,1.7,.8),(1.12,2.5,.5),(.98,2.95,.3),(.5,3.22,.1),(0,3.3)],I,n=128)
            multimat(o,[I,W],lambda c: 1 if (.13<c.z<.43 and math.hypot(c.x,c.y)>1.2 and int((math.degrees(math.atan2(c.y,c.x))+371.25)//22.5)%2==0) else 0)
            lathe('ov',[(1.10,1.62),(1.15,1.62,.03),(1.15,1.86,.03),(1.10,1.86)],P['B3'],n=96)
        # hajtóka, gombok, zseb, felirat a hátán
        for s in (-1,1): sil('hajtoka',[([(s*.04,1.98),(s*.2,3.12),(s*.62,3.06),(s*.74,2.72,.06),(s*.5,2.62,.03),(s*.56,2.5,.04)],False)],.07,.025,W,loc=(0,-.80,0),rot=(90-6,0,s*13))
        for z in (.82,1.25): lathe('gomb',[(0,0),(.1,0),(.1,.05,.03),(.06,.06),(0,.03)],W,loc=(0,-.72*(1.44-.21*z)-.0,z),rot=(83,0,0),n=28)
        boxes('csat',[(0,-.845,1.74,.42,.06,.34)],P['ST'],bev=.03)
        with grp('hat',loc=(0,.835,2.35),rot=(90,0,180)): stack('tabla',rr(1.5,.44,.08),[(0,-.06),(0,.03,.02),(.02,.03)],W); text('ELLENŐR',.36,I,loc=(0,-.01,.032),font='tabla',ex=.004)
        # bal kéz jegyzettömbbel
        ball('vall',.285,I,seg=32,loc=(-1.0,0,2.68)); tube('kar2',[(-1.0,0,2.7),(-1.36,-.05,2.1),(-1.3,-.42,1.6),(-.98,-.86,1.68)],.27,I,radii=[1.05,1,.95,.85])
        with grp('kez2',loc=(-.86,-.98,1.72),rot=(-62,0,40)): kesztyu(P,False)
        with grp('tomb',loc=(-.74,-1.36,1.92),rot=(62,0,14)): slab('lap',.95,1.2,.07,.07,.02,P['B2']); slab('papir',.84,1.02,.03,.03,.008,W,loc=(0,-.04,.07)); boxes('sor',[(0,.28-i*.17,.105,.6,.045,.008) for i in range(4)],P['INK']); boxes('csipesz',[(0,.52,.1,.4,.14,.08)],P['ST'],bev=.02)
        with mozgo('ellenor_kar',loc=(1.0,0,2.65),rot=(-math.degrees(mutat*1.36),math.degrees(-.17*(1-mutat)),0)):
            ball('vall',.305,I,seg=32,loc=(0,0,.04)); tube('ujja',[(0,0,.05),(.03,-.03,-.7),(0,0,-1.35)],.29,I,radii=[1.05,1,.88])
            with grp('kez',loc=(0,0,-1.68),rot=(0,0,180)): kesztyu(P)
        lathe('gallér',[(.42,3.1),(.68,3.02,.04),(.74,3.3,.03),(.68,3.32,.03),(.5,3.2)],W,n=64)
        for i in range(5): torus('nyak',.33,.075,P['ST'],loc=(0,0,3.25+i*.1),n=48,k2=8)
        with mozgo('ellenor_fej',loc=(0,0,3.5),rot=(math.degrees(mereg*.12),0,nez*.14)):
            ball('koponya',.7,I,seg=48,loc=(0,0,.6))
            with mozgo('ellenor_szem',loc=(0,-.46,.68),scale=1+.18*mutat):
                torus('foglalat',.47,.075,P['ST'],loc=(0,.02,0),rot=(90,0,0),n=64); ball('feher',.45,P['EYE'],seg=40)
                with mozgo('ellenor_pupilla',rot=(8,0,nez*.12)):
                    a=.6; r=.45
                    with grp('elore',rot=(90,0,0)):
                        lathe('irisz',[(0,r*1.035),(r*.2,r*1.03),(r*math.sin(a),r*math.cos(a)+.01*r)],P['IRIS'],n=40); lathe('perem',[(r*math.sin(a+.05),r*math.cos(a+.05)),(r*math.sin(a)*1.03,r*math.cos(a)*1.03,r*.02),(r*math.sin(a-.07)*1.03,r*math.cos(a-.07)*1.03)],I,n=40); lathe('pupilla',[(0,r*1.055),(r*.18,r*1.05),(r*.29,r*.99)],P['BLK'],n=36); ball('csillam',r*.1,P['LAMP'],seg=14,loc=(r*.16,r*.2,r*1.02))
                with mozgo('ellenor_szemhej',rot=(-math.degrees(.35+.35*mutat),0,0)):
                    lathe('hej',[(0,.485),(.485*math.sin(.5),.485*math.cos(.5)),(.485*math.sin(1.0),.485*math.cos(1.0)),(.485*math.sin(1.4),.485*math.cos(1.4)),(.485,0),(.47,-.02),(.455,0)],I,n=48,ang=60)
            # kémcsőkefe-bajusz és száj
            with grp('bajusz',loc=(0,-.62,.2),scale=1.2):
                for s in (-1,1):
                    
                    for i in range(6): stack('sorte',knurl(.2-.018*i,10,.075,n=40),[(.05,0),(0,.03),(0,.11),(.05,.14)],W if i%2==0 else P['B1'],loc=(s*(.0+i*.13),.03*i,-.03*i*(i-2.2)*.35),rot=(0,s*(94+i*3.5),i*7),ang=70)
                    ball('vege',.045,P['ST'],seg=12,loc=(s*.8,.17,-.16))
            with mozgo('ellenor_szaj',loc=(0,-.57,.06),scale=(1,1,.35+.65*mereg)):
                with grp('sz',rot=(80,0,0)):
                    stack('ajak',rr(.58,.34,.15,8),[(0,-.2),(0,.05,.04),(.04,.05)],P['BLK']); [stack('fog',rr(.12,.12,.03,4),[(0,0),(0,.08,.02),(.02,.08)],P['TOOTH'],loc=(-.18+.12*i,.08,0)) for i in range(4)]
            with mozgo('ellenor_kalap',loc=(0,.03,1.02),rot=(-4,-10,0)):
                lathe('karima',[(0,.0),(.86,-.02),(.96,.07,.03),(.95,.12,.03),(.84,.05,.05),(.66,.07),(0,.07)],I,n=80); lathe('kobak',[(.67,.05),(.67,.3,.3),(.58,.62,.4),(.25,.8,.3),(0,.81)],I,n=72); lathe('szalag',[(.672,.07),(.695,.07,.01),(.695,.25,.01),(.672,.26)],P['B2'],n=72)
            for nev,s in (('ellenor_ful_b',-1),('ellenor_ful_j',1)):
                k=.85+.4*ful
                with mozgo(nev,loc=(.5*s,.16,.6),rot=(0,-s*math.degrees(-1.45+1.75*ful),0),scale=(k*s,k,k)):
                    with grp('tolcser',rot=(0,90,-12)):
                        lathe('tolcser',[(.0,-.1),(.11,-.1),(.11,.28,.1),(.2,.42,.1),(.62,.98,.12),(.66,1.02,.02),(.63,1.04,.02),(.55,.97),(.14,.44),(0,.4)],W,n=72); lathe('perem',[(.6,.97),(.67,.985,.02),(.69,1.05,.03),(.62,1.06)],P['B2'],n=72); lathe('belso',[(0,.46),(.145,.47),(.5,.93)],P['B1'],n=56); lathe('huvely',[(.11,-.02),(.17,-.02,.02),(.17,.14,.02),(.11,.14)],P['ST'],n=40)

# ------------------------------------------------------------------ a hely: automata vegyszerszekrény
def ivlap(r,w,h,m,off=.02,z=0,a0=0,N_=18):
    """Hengerre simuló címke, a -y oldalon."""
    a=w/r; vs=[];fs=[]
    for i in range(N_+1):
        t=a0-a/2+a*i/N_
        for v in (-h/2,h/2): vs.append(((r+off)*math.sin(t),-(r+off)*math.cos(t),z+v))
        if i<N_: b=2*i; fs.append((b,b+2,b+3,b+1))
    me=bpy.data.meshes.new('cimke'); me.from_pydata(vs,[],fs); [setattr(p,'use_smooth',True) for p in me.polygons]; return add('cimke',me,m=m)
def felirat(P,r,z,sorok,m=None,meret=.42):
    """Sorok egy hengeres üvegre: a szöveg a felszínre hajlik."""
    n=len(sorok)
    for i,s in enumerate(sorok):
        o=text(s,meret,m or P['INK'],font='tabla',ex=.0); dg=bpy.context.evaluated_depsgraph_get(); dg.update(); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); bpy.data.objects.remove(o)
        zz=z+(n-1)/2*meret*1.02-i*meret*1.02
        for v in me.vertices: t=v.co.x/r; y=v.co.y; v.co=((r+.035)*math.sin(t),-(r+.035)*math.cos(t),zz+y)
        for p in me.polygons: p.use_smooth=False
        add('felirat',me,m=m or P['INK'])
def reagens(P,r,h,sorok,fill=.6,kupak='W',lq='LQ',uveg='G',meret=.42,cimke=True,rot=0,**k):
    """Vegyszeres üveg recés kupakkal, papírcímkével."""
    with grp('reagens',rot=(0,0,rot),**k):
        nk=r*.46; vall=h*.70
        lathe('fal',[(0,.06),(r-.12,.0,.15),(r,.25,.2),(r,vall,r*.55),(nk,vall+r*.62,.2),(nk,h-.55)],P[uveg],n=72); lathe('talp',[(0,.0),(r-.12,0,.08),(r-.05,.18,.06),(0,.14)],P['G2'],n=56)
        if fill: lathe('le',[(0,.2),(r-.18,.2,.15),(r-.08,.4,.1),(r-.08,.3+fill*(vall-.5),.03),(0,.3+fill*(vall-.5)-.02)],P[lq],n=56)
        stack('kupak',knurl(nk*1.22,22,.045,n=132),[(.05,h-.7),(0,h-.66,.03),(0,h-.12,.09),(.12,h)],P[kupak],ang=50); lathe('gyuru',[(nk,h-.82),(nk*1.16,h-.82,.03),(nk*1.16,h-.72,.03),(nk,h-.72)],P['B2' if kupak!='B2' else 'W'],n=48)
        if cimke:
            hh=max(.95,len(sorok)*meret*1.1+.34); z=.35+(vall-.35)*.52; ivlap(r,min(2.2*r,2.3*r),hh,P['CER'],z=z); ivlap(r,2.2*r,.09,P['B2'],off=.026,z=z+hh/2-.1); felirat(P,r,z-.05,sorok,meret=meret)
def befottes(P,r,h,sorok,tart='szem',meret=.4,rot=0,**k):
    """Csatos befőttesüveg valami oda nem illővel."""
    with grp('befottes',rot=(0,0,rot),**k):
        lathe('fal',[(0,.05),(r-.12,.0,.15),(r,.3,.2),(r,h-.9,.35),(r*.84,h-.45,.15),(r*.84,h-.2)],P['G'],n=80); lathe('talp',[(0,0),(r-.12,0,.08),(r-.05,.2,.06),(0,.16)],P['G2'],n=56); lathe('le',[(0,.22),(r-.16,.22,.15),(r-.08,.45,.1),(r-.08,h-1.25,.03),(0,h-1.27)],P['LQ2'],n=64)
        lathe('fedo',[(0,h-.22),(r*.9,h-.22,.05),(r*.92,h+.05,.1),(r*.5,h+.22,.1),(0,h+.24)],P['W'],n=72); lathe('gumi',[(r*.84,h-.3),(r*.93,h-.3,.03),(r*.93,h-.2,.03),(r*.84,h-.2)],P['B2'],n=64); tube('csat',path3([(-.3,-r*.95,h-.75),(-.3,-r*1.0,h-.05),(0,-r*.55,h+.33),(.3,-r*1.0,h-.05),(.3,-r*.95,h-.75)],.2),.05,P['ST'],smooth=False)
        if tart=='szem':
            for i,(x,y,z,rr_) in enumerate(((-.3,-.35,.85,.62),(.42,-.2,1.75,.55),(-.35,-.1,2.7,.5))): eyeball(P,rr_*r/1.35,iris='IRIS' if i%2 else 'IRIS2',look=((.4,-1,.2),(-.6,-1,-.1),(.2,-1,-.5))[i],loc=(x*r/1.35,y,z*h/4.4))
        elif tart=='agy':
            agy=mat('agy','#dfe3ee',.4,sss=.2,coat=.4); rnd=random.Random(5)
            with grp('agy',loc=(0,-.1,h*.45),scale=r*.72):
                for s in (-1,1):
                    pts=[]; 
                    for i in range(46): t=i/45; a=t*TAU*5.2; q_=math.sin(math.pi*t); pts.append((s*(.08+.42*q_*(.62+.38*math.cos(a))),-.85+1.7*t+.05*math.sin(a*2),.5*q_*math.sin(a)*.95+.05))
                    tube('tekerveny',pts,.15,agy,bres=4,res=4)
        elif tart=='fog':
            for i,(z_,a_) in enumerate(((.7,14),(1.55,-22))): H.fogsor(P,loc=(0,-.1,z_),rot=(-8,0,a_),scale=r*.42)
        elif tart=='kez':
            bor=mat('muanyagkez','#d7e6ef',.5,sss=.2)
            with grp('kez',loc=(0,-.1,h*.32),scale=r*.85):
                ball('t',.5,bor,scale=(1,.55,1.15),loc=(0,0,.15)); tube('cs',[(0,0,-.75),(0,0,-.2)],.3,bor)
                for i,(x,l,b_) in enumerate(((-.36,.72,-.25),(-.13,.95,-.06),(.12,.9,.08),(.35,.7,.25))): tube('u',[(x,0,.45),(x+b_*.4,-.05,.45+l*.55),(x+b_,-.12,.45+l)],.125,bor)
                tube('h',[(-.42,0,.0),(-.72,-.1,.25),(-.78,-.15,.55)],.13,bor)
        z=h*.27; hh=len(sorok)*meret*1.1+.3
        ivlap(r,2.0*r,hh,P['CER'],z=z); ivlap(r,2.0*r,.09,P['B2'],off=.026,z=z+hh/2-.1); felirat(P,r,z-.05,sorok,meret=meret)
def doboz(P,w,d,h,sorok,szin='B1',meret=.5,**k):
    with grp('doboz',**k):
        slab('doboz',w,d,h*.72,.14,.06,P[szin]); slab('fedel',w+.12,d+.12,h*.34,.18,.07,P['W'],loc=(0,0,h*.68))
        for i,s in enumerate(sorok): text(s,meret,P['INK'],loc=(0,-d/2-.01,h*.36+(len(sorok)-1)/2*meret-i*meret*1.05),rot=(90,0,0),font='tabla',ex=.004)
def kanna(P,s1,s2,**k):
    """Műanyag kanna."""
    m=mat('ldpe','#f3f9fc',.35,sss=.2)
    with grp('kanna',**k):
        stack('test',rr(3.0,2.0,.5),[(.1,0),(0,.06,.1),(0,3.6,.35),(.5,4.2,.2),(.9,4.25)],m); stack('kupak',knurl(.5,18,.05,n=108),[(.04,4.2),(0,4.24,.03),(0,4.85,.08),(.1,4.95)],P['B2'],loc=(-.95,0,0),ang=50); tube('ful',path3([(-.3,0,4.1),(-.3,0,4.85),(1.05,0,4.85),(1.05,0,3.9)],.35),.2,m,smooth=False)
        for z in (.7,3.3): boxes('borda',[(0,-1.0,z,2.6,.08,.1)],m,bev=.04)
        with grp('c',loc=(0,-1.02,2.0),rot=(90,0,0)): stack('cimke',rr(2.3,1.9,.12),[(0,0),(0,.03)],P['CER']); text(s1,.62,P['INK'],loc=(0,.32,.035),font='tabla',ex=.004); text(s2,.62,P['INK'],loc=(0,-.36,.035),font='tabla',ex=.004)
L_=2.25               # a polc hátsó, magasabb lépcsője
def lepcso(P):
    for s in (-1,1): slab('lepcso',11.6,3.4,L_,.2,.08,P['W'],loc=(s*8.4,2.1,0)); boxes('lepcsocsik',[(s*8.4,.38,L_-.2,11.4,.05,.12)],P['B2'],bev=.015)
def tartalom(P,k):
    """Három polcnyi holmi. A közép (|x|<2,5) üres, ott jár az ajtó; a feliratos üvegek a hátsó lépcsőn állnak, a fejek fölött."""
    lepcso(P); a=dict(P=P); Y=1.75; z=L_
    if k==0:
        befottes(P,1.3,4.1,['PÓTSZEM'],'szem',rot=-4,meret=.42,loc=(4.15,Y,z)); reagens(P,.64,3.5,['VALAMI'],.4,lq='LQ2',rot=-2,meret=.32,loc=(6.2,Y-.2,z)); reagens(P,.64,3.5,['VALAMI 2'],.9,rot=3,meret=.28,loc=(7.55,Y-.2,z)); reagens(P,1.0,4.6,[],.6,cimke=False,loc=(7.2,Y+1.5,z)); reagens(P,1.0,4.4,['TÖMÉNY','VÍZ'],.75,meret=.44,loc=(10.2,Y,z))
        reagens(P,.72,3.7,['VICCES','SAV'],.55,rot=3,meret=.34,loc=(-3.2,Y,z)); reagens(P,.72,3.7,['KOMOLY','SAV'],.8,kupak='B2',rot=-3,meret=.33,loc=(-4.85,Y,z)); reagens(P,1.0,4.7,[],.5,cimke=False,lq='LQ2',loc=(-4.0,Y+1.5,z)); kanna(P,'NEM','INNI',loc=(-7.9,Y,z),rot=(0,0,-5),scale=.95); reagens(P,1.0,4.4,['LEJÁRT','1987'],.3,lq='LQ2',meret=.4,loc=(-10.9,Y,z))
        for x,r,h in ((3.2,.55,1.9),(4.9,.6,2.0),(7.4,.6,1.8),(-3.3,.55,1.8),(-6.6,.62,2.0),(-8.6,.55,1.9)): reagens(P,r,h,[],.6,cimke=False,kupak='B2',loc=(x,-1.0,0))
    elif k==1:
        befottes(P,1.35,4.2,['ÉSZ (HASZNÁLT)'],'agy',meret=.32,rot=4,loc=(4.0,Y,z)); reagens(P,1.05,4.3,['SÓ','(TALÁN)'],.6,lq='LQ2',kupak='B2',meret=.42,loc=(6.9,Y,z)); reagens(P,.85,3.6,['KÖD','SŰRÍTVE'],.9,lq='LQ2',meret=.34,loc=(9.1,Y,z)); reagens(P,1.0,4.6,[],.6,cimke=False,loc=(11.0,Y+.6,z))
        befottes(P,1.25,4.1,['SEGÍTŐ KÉZ'],'kez',meret=.34,rot=-4,loc=(-3.75,Y,z)); doboz(P,3.0,2.4,1.9,['HÉTFŐI','MARADÉK'],loc=(-8.2,Y,z),meret=.48); fozopohar(P,.85,2.0,.6,rod=False,loc=(-7.8,Y,z+1.98)); reagens(P,1.0,4.5,[],.45,cimke=False,loc=(-5.8,Y+.6,z)); reagens(P,1.0,4.3,['NEM INNI'],.8,meret=.36,loc=(-11.2,Y,z))
        for x,r,h in ((3.3,.6,2.0),(5.6,.55,1.8),(8.0,.6,2.0),(-4.4,.6,1.9),(-7.2,.55,1.8)): reagens(P,r,h,[],.5,cimke=False,lq='LQ2',loc=(x,-1.0,0))
    else:
        for i in range(4): reagens(P,.62,2.9,['ABCD'[i]],.3+.17*i,kupak='B2',lq='LQ' if i%2 else 'LQ2',meret=.5,loc=(3.4+i*1.5,Y-.4,z))
        reagens(P,1.1,4.4,['HARMAT','(HAMIS)'],.7,meret=.38,loc=(10.2,Y,z)); doboz(P,3.4,2.4,1.5,['KESZTYŰ XXL'],loc=(-4.4,Y,z),meret=.46); doboz(P,3.0,2.2,1.3,['BAL KÉZRE'],szin='B2',loc=(-4.6,Y,z+1.55),rot=(0,0,6),meret=.42); reagens(P,1.05,4.4,['INNI','(NE)'],.8,meret=.42,loc=(-7.6,Y,z)); spricni(P,loc=(-10.4,Y,z),scale=.62)
        for x,r,h in ((3.6,.6,2.0),(6.2,.55,1.8),(-4.0,.6,1.9),(-7.6,.55,1.8)): reagens(P,r,h,[],.5,cimke=False,loc=(x,-1.0,0))
OLDAL=(9.05,11.35)    # az oldalsó rekeszek a lift két oldalán
def rekesz(P,k):
    """Az oldalsó rekeszek holmija: polconként két szint, a lift mellett elöl."""
    a,b=OLDAL; c=(a+b)/2; w=b-a
    hely={0:[(-1,0,lambda:reagens(P,.92,3.5,['NEM','INNI'],.7,meret=.42)),(1,0,lambda:reagens(P,.92,3.5,['INNI','(NE)'],.5,lq='LQ2',kupak='B2',meret=.42)),(-1,1,lambda:H.kaktusz(P,scale=.42)),(1,1,lambda:befottes(P,.98,3.2,['PÓTFOG'],'fog',meret=.36))],
          1:[(-1,0,lambda:befottes(P,.98,3.2,['PÓTSZEM 2'],'szem',meret=.27)),(1,0,lambda:doboz(P,2.0,2.0,1.5,['BAL KÉZ'],meret=.4)),(-1,1,lambda:fozopohar(P,.85,2.4,.6,rod=False)),(1,1,lambda:reagens(P,.9,3.3,['LEJÁRT','1987'],.3,lq='LQ2',meret=.36))],
          2:[(-1,0,lambda:doboz(P,2.0,2.0,1.4,['JOBB KÉZ'],meret=.38)),(1,0,lambda:reagens(P,.92,3.4,['HARMAT','(HAMIS)'],.6,meret=.32)),(-1,1,lambda:reagens(P,.92,3.3,['TÖMÉNY','VÍZ'],.8,meret=.36)),(1,1,lambda:befottes(P,.98,3.2,['HÉTFŐ'],'agy',meret=.36))]}[k]
    for s in (-1,1):
        for sz in (0,1):
            z=sz*OSZT/2; slab('rekeszlap',w,7.2,.3,.06,.05,P['W'],loc=(s*c,-3.4,z-.3)); boxes('rekeszel',[(s*c,-7.02,z-.15,w,.05,.12)],P['B2'],bev=.015)
            stack('cimke',rr(1.0,.32,.06),[(0,-.02),(0,.03)],P['CER'],loc=(s*c,-7.05,z-.15),rot=(90,0,0)); text(f'{"CAB"[k]}/{(1 if s<0 else 2)+2*sz}',.27,P['INK'],loc=(s*c,-7.09,z-.15),rot=(90,0,0),font='tabla',ex=.003)
            for x in (-.85,.85): screw(.06,P['ST'],P['INK'],loc=(s*c+x,-7.0,z-.15),rot=(90,0,x*50))
            boxes('rekeszled',[(s*c,-6.5,z+OSZT/2-.32,w-.3,.2,.04)],mat('led','#eefaff',.3,emit=5),bev=.015)
    for s,sz,f in hely:
        with grp('targy',loc=(s*c,-5.55,sz*OSZT/2),rot=(0,0,-s*5)): f()
        with grp('hatso',loc=(s*(c+.1),-2.6,sz*OSZT/2)): reagens(P,.8,3.3,[],.35+.2*((k+sz)%3),cimke=False,lq='LQ' if (k+sz+s)%2 else 'LQ2')
def szekreny(P,n,meszes=0):
    """Mozgó polcok a kabin mögött és mellett, hátlap, vezetősín, a szekrény elülső kerete."""
    Y0=HY+1.0; D=6.2
    for k in range(3):
        with mozgo(f'polc_{k+1}',loc=(0,Y0+D/2,meszes+(0 if k==0 else OSZT if k==1 else -OSZT))):
            slab('polclap',30,D,.38,.12,.08,P['W'],loc=(0,0,-.38)); boxes('polcel',[(0,-D/2-.02,-.19,30,.06,.16)],P['B2'],bev=.02); boxes('ledsav',[(0,-D/2+.5,-.41,29,.22,.05)],mat('led','#eefaff',.3,emit=5),bev=.015)
            with grp('holmi',loc=(0,-1.2,0)): tartalom(P,k)
            rekesz(P,k)
    # hátlap lyuksoros sínekkel
    Yh=Y0+D+.5
    for s in (-1,1): boxes('hatlap',[(s*9.0,Yh,2,13.0,.3,40)],mat('hatlap','#cdeee3',.5,coat=.15)); 
    if CSIK[0]: boxes('hatlapkozep',[(0,Yh+.2,2,6,.3,40)],mat('hatlap'))
    else: boxes('hatlapkozep',[(0,Yh+.2,13.7,6,.3,16.8),(0,Yh+.2,-9.1,6,.3,18)],mat('hatlap'))
    boxes('sinek',[(s*x,Yh-.2,2,.34,.12,40) for s in (-1,1) for x in (3.4,6.9,10.4)],P['ST2'],bev=.02); boxes('sinlyuk',[(s*x,Yh-.27,-12+j*.6,.12,.02,.3) for s in (-1,1) for x in (3.4,6.9,10.4) for j in range(48)],P['RUB'])
    for s in (-1,1): boxes('oldallap',[(s*(OLDAL[1]+.22),2.2,2,.4,13.6,40)],P['W2']); boxes('oldalsin',[(s*(OLDAL[1]-.02),y,2,.08,.36,40) for y in (-3.4,-.4)],P['ST'],bev=.02); boxes('oldallyuk',[(s*(OLDAL[1]-.065),y,-12+i*.6,.02,.14,.28) for y in (-3.4,-.4) for i in range(48)],P['RUB'])
    # vezetősín fogasléccel, a kabin két oldalán
    for nev,s in (('vezetosin_b',-1),('vezetosin_j',1)):
        with mozgo(nev,loc=(s*(fel(n)+.68),1.0,0)):
            boxes('sin',[(0,.32,2,.42,.24,40)],P['ST'],bev=.04); boxes('sintalp',[(0,.5,2,.7,.12,40)],P['B2'],bev=.03); boxes('fog',[(0,.17,-12+i*.3,.24,.1,.15) for i in range(100)],P['ST2'])
    # a szekrény elülső kerete és a kihajtott ajtók zsanérjai
    for s in (-1,1):
        x=s*(OLDAL[1]+.32); boxes('keret',[(x,-4.2,2,.62,1.0,40)],P['W'],bev=.12); boxes('keretcsik',[(x-s*.17,-4.72,2,.1,.05,40)],P['B2'],bev=.015); boxes('tomites',[(x-s*.33,-4.2,2,.06,.5,40)],P['RUB'],bev=.02)
        for z in (-9.6,-5.6,-1.6,2.4,6.4,10.4,14.4): cyl('zsaner',.16,1.0,P['ST'],loc=(x+s*.36,-4.72,z-.5),b=.04,n=28); boxes('zsanerlap',[(x+s*.05,-4.74,z,.42,.06,.8)],P['ST'],bev=.02); [screw(.05,P['ST2'],P['INK'],loc=(x+s*.02,-4.78,z-.22+j*.44),rot=(90,0,j*50)) for j in (0,1)]
        boxes('ajtoszarny',[(x+s*1.5,-4.85,2,2.0,.3,40)],P['W2'],bev=.08); boxes('ajtouveg',[(x+s*1.7,-5.02,2,1.4,.06,39)],P['B1'])
    if not CSIK[0]: folyoso(P)
    zoldit(); targyszin('reagens',{},dict(LQ='le_barack',LQ2='le_barack',B2='barack'),dict(LQ='le_levendula',LQ2='le_levendula',B2='levendula'),{},dict(LQ='le_vanilia',LQ2='le_vanilia',B2='korall'),dict(LQ='le_menta',LQ2='le_menta',B2='menta'))
    targyszin('doboz',dict(B1='vanilia',B2='korall'),dict(B1='levendula',B2='menta2'),dict(B1='barack',B2='vanilia')); targyszin('befottes',dict(B2='korall'),dict(B2='levendula'),dict(B2='menta2')); targyszin('kanna',dict(B2='korall'))
def folyoso(P):
    """Az ajtó mögött: átjáró a szekrény hátán, túl rajta a napfényes labor."""
    with mozgo('folyoso',loc=(0,HY,0)):
        fe=mat('kintifeny','#f2fbff',.6,emit=1.6)
        for i in range(9): 
            sil('borda',[([(-2.45,-.12,.4),(2.45,-.12,.4),(2.45,5.3,.9),(-2.45,5.3,.9)],False),([(-2.1,.0,.3),(2.1,.0,.3),(2.1,4.95,.75),(-2.1,4.95,.75)],False)],.5,.1,P['W'] if i%2==0 else P['B2'],rot=(90,0,0),loc=(0,1.4+i*1.55,0))
        for x,w_,z,h in ((-2.3,.1,2.5,5.2),(2.3,.1,2.5,5.2)): boxes('fal',[(x,7.7,z,w_,13.2,h)],P['B1'])
        boxes('pad',[(0,7.7,-.1,4.6,13.2,.12)],P['W2']); boxes('teto',[(0,7.7,5.1,4.6,13.2,.1)],P['B1']); boxes('kint',[(0,17.4,3,9,.1,12)],fe)
def pok(P,**k):
    """Egyszemű pók a mennyezetről lógva."""
    with mozgo('pok',**k):
        z=-1.0; tube('fonal',[(0,.1,0),(0,.1,z+.1)],.014,P['CER'],smooth=False,bres=1); ball('potroh',.27,P['INK'],seg=28,loc=(0,.2,z)); eyeball(P,.2,look=(-.45,-1,-.45),veins=False,loc=(0,-.06,z-.02))
        for s in (-1,1):
            for i in range(4):
                a=math.radians((52,18,-14,-44)[i]); u=(.62,.7,.66,.52)[i]; tube('lab',[(s*.16,.15,z+.1*math.sin(a)),(s*u*.62*math.cos(a),.1,z+.16+u*.75*math.sin(a)),(s*u*math.cos(a)*1.08,.02,z-.16+u*.9*math.sin(a))],.026,P['INK'],bres=3,radii=[1.3,1.1,.6])

# ------------------------------------------------------------------ gáz, has, kiáltás
def gaz(P,s=1,**k):
    m=mat('gaz','#d9e6cf',.9,sss=.25,emit=.12)
    with grp('pamacs',scale=s,**k):
        for x,y,z,r in ((0,0,0,.5),(.46,.05,.16,.36),(-.4,0,.22,.32),(.08,-.05,.44,.36),(-.1,-.3,-.1,.3),(.78,0,.34,.2),(.98,-.02,.56,.12)): ball('g',r,m,seg=28,loc=(x,y,z))
def has(bor,folt,P,**k):
    with grp('has',**k):
        ball('gomb',1.0,bor,seg=56)
        with grp('f',rot=(90+12.6,0,0)): lathe('folt',[(0,1.012)]+[(1.012*math.sin(t*.94/12),1.012*math.cos(t*.94/12)) for t in range(1,13)]+[(.995*math.sin(.97),.995*math.cos(.97))],folt,n=56,ang=60)
        with grp('koldok',loc=(0,-.99,-.3)): [tube('v',[(-.1*s,0,-.1),(0,.025,0),(.1*s,.02,.1)],.034,P['INK'],smooth=False) for s in (-1,1)]
def pufok(P,i,x,ac,f,kover,nez=0,dol=0,has_=True):
    """Alany a játék szerint felfújva: a törzse nő, a feje és a karja a felszínen marad."""
    before=set(bpy.data.objects); ba=set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=lib.CH+f'alany-{i}.glb')
    new=[o for o in bpy.data.objects if o not in before]; rig=[o for o in new if o.type=='ARMATURE'][0]; body=[o for o in new if o.type=='MESH' and o.name.startswith('Alany')][0]
    acts={a.name.split('.')[0]:a for a in bpy.data.actions if a not in ba}; ad=rig.animation_data
    for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
    ad.action=acts[ac]
    if hasattr(ad,'action_slot') and ad.action.slots: ad.action_slot=ad.action.slots[0]
    f0,f1=ad.action.frame_range; fr=f0+(f1-f0)*f; lib.S.frame_set(int(fr),subframe=fr-int(fr)); ad.action=None
    w,t,d=.72+1.2*kover,.86+1.2*kover,.62+1.1*kover; pb=rig.pose.bones; b=pb['body']
    b.scale=(b.scale[0]*w,b.scale[1]*t,b.scale[2]*d); b.location=(b.location[0],b.location[1]+.34*(t-1),b.location[2])
    for c in b.children:
        if c.name.startswith(('arm','head')): c.scale=(c.scale[0]/w,c.scale[1]/t,c.scale[2]/d)
    h=pb['head']; h.rotation_mode='QUATERNION'; h.rotation_quaternion=h.rotation_quaternion@Euler((0,nez*.6,0)).to_quaternion()
    dg=bpy.context.evaluated_depsgraph_get(); dg.update(); ev=body.evaluated_get(dg); me=bpy.data.meshes.new_from_object(ev,preserve_all_data_layers=True,depsgraph=dg); me.transform(ev.matrix_world)
    for o in new: bpy.data.objects.remove(o)
    for a in list(bpy.data.actions):
        if a not in ba: bpy.data.actions.remove(a)
    with grp(f'alany_{i}',loc=(x,-ROW,0),rot=(0,math.degrees(dol),math.degrees(nez*.45))):
        add(f'alany{i}',me)
        if has_: m=max(.3,.42+.68*kover); has(mat(f'alanybor{i}',BOR[i],.42,coat=.15),mat(f'alanyhas{i}',HASA[i],.45,coat=.1),P,loc=(0,-(.08+.42*kover),max(.78,m+.04)),scale=m)
def kialtas(P,**k):
    with mozgo('kialtas',**k):
        n=11; pts=[]
        for i in range(n*2): a=i/n*math.pi; r=.72 if i%2 else 1.08 if i%4 else 1.3; pts.append((math.cos(a)*r*1.25,math.sin(a)*r*.8,.05))
        with grp('allo',rot=(90,0,0)): sil('csillag',[(pts,False)],.2,.05,P['INK']); text('!',1.45,P['CER'],loc=(0,-.03,.1),font='tabla',ex=.03)

# ------------------------------------------------------------------ játék közbeni pillanat: megállt, csend, valaki lebukott
def jelenet(n=6,aldozat=None,kover=(.62,.9,.28,.1,.55,.2)):
    S=reset(); lib.S=S; P=H.hpal(); RENDER[0]=True
    v=max(1,n-2) if aldozat is None else aldozat; sor=lambda i:(i-(n-1)/2)*GAP; vx=sor(v); w=fel(n)
    nez=max(-.7,min(.7,math.atan2(vx,ROW-BOSS)))
    kabin(P,n,zaj=.04,emelet=2,megallo=4,leng=0,nez=math.degrees(nez),ful=1,mutat=1,mereg=1)
    szekreny(P,n); pok(P,loc=(w*.9,-.6,MAG))
    kialtas(P,loc=(math.copysign(1.95,vx),-.1,4.6),rot=(0,-4,0),scale=.86)
    for i in range(n):
        cel=0 if i==v else math.atan2(vx-sor(i),1.4)
        pufok(P,i,sor(i),'Hit' if i==v else 'Idle',(.35,.2,.6,.45,.4,.5)[i],kover[i],nez=cel,dol=(.2 if i==v else 0))
    with grp('alany_gaz',loc=(vx+1.08,-ROW-.35,.62)): gaz(P,.78)
    feny(P,vx,w)
    # javaslat a játéknak: 1,45-szor nagyobb kivágás, a nézőpont y = 3,1 + (szélesség - 12,4) * 0,08
    szel=w*2+1.9; jatekkamera(0,3.1+(szel-12.4)*.08,ROW,szel,7.5,5,20,fstop=.42,tavol=1.45)
def feny(P,vx,w):
    world(.42,top='#f3faff',bot='#d8ebf6')
    area((-13,-24,17),(0,0,2.5),8,5600,'#fff5e6'); area((16,-20,9),(1,0,3),12,1900,'#d8efff')
    area((0,-1.2,MAG-.05),(0,-.6,0),w*1.7,330,'#fffaf0',sy=2.2)
    area((0,HY+1.6,7.6),(0,HY+5,2),24,900,'#f2fbff',sy=1.2); area((0,HY+3,16),(0,HY+4,0),20,1500,'#eaf7ff',sy=5)
    for s in (-1,1): area((s*10.2,-17,9),(s*10.2,-3,3),4,420,'#fff8ec',sy=10)
    # a bámulás fénye: puha kúp a lebukóra
    l=bpy.data.lights.new('sp','SPOT'); l.energy=1500; l.spot_size=math.radians(20); l.spot_blend=.35; l.shadow_soft_size=.25; l.color=lin('#ffffff'); o=bpy.data.objects.new('sp',l); lib.S.collection.objects.link(o); o.location=(vx*.4,-9,11); o.rotation_euler=(Vector((vx,-ROW,1.2))-o.location).to_track_quat('-Z','Y').to_euler()
def konnyit():
    """A GLB-hez: kevesebb pont a recéken és a lekerekítéseken. Csak ebben a futásban, a közös fájlok érintése nélkül."""
    k0,s0=lib.knurl,lib.stack
    kn=lambda R,teeth,depth,n=None,p=1:k0(R,teeth,depth,teeth*4,p)
    st=lambda name,outline,prof,m,seg=5,**k:s0(name,outline,prof,m,seg=min(seg,3),**k)
    for g in (lib.__dict__,sys.modules['props'].__dict__,sys.modules['szoba'].__dict__,H.__dict__,globals()): g['knurl']=kn; g['stack']=st
def modell():
    lib.Q[0]=.5; konnyit(); RENDER[0]=False; S=reset(); lib.S=S; P=H.hpal()
    kabin(P,6,zaj=1,emelet=4,megallo=4,nez=180,ful=0); szekreny(P,6); pok(P,loc=(6.9,-.6,MAG)); kialtas(P,loc=(1.95,-.1,4.6))
    with mozgo('gaz',loc=(0,-ROW,1)): gaz(P)
    with mozgo('has',loc=(0,-ROW,1.2)): has(mat('has_bor','#dfe9ef',.42),mat('has_folt','#ffffff',.45),P)
    kiir('lift')
# ------------------------------------------------------------------ a játékba: a fülke képe átlátszó ablakokkal, mögötte külön, függőlegesen ismétlődő kép a szekrényről
SZEL=fel(6)*2+1.9; KY=3.1+(SZEL-12.4)*.08; TAVOL=1.45     # ugyanez a Shot a view.ts-ben
MAGAS=24.0; CSW=32.0                                      # a csík egy ismétlődése és szélessége, egységben
def jatekjelenet():
    lib.S=S=reset(); P=H.hpal(); RENDER[0]=False; KIJ[0]='LEFELÉ'; CSIK[0]=True
    kabin(P,6,zaj=1,emelet=4,megallo=4,nez=0,ful=0,mutat=0,mereg=0); rejt(bpy.data.objects['bovites_5']); folyoso(P); pok(P,loc=(6.95,-.6,MAG)); kialtas(P,loc=(1.95,-.1,4.6))
    with mozgo('gaz',loc=(0,-ROW,1)): gaz(P)
    with mozgo('has',loc=(0,-ROW,1.2)): has(mat('has_bor','#dfe9ef',.42),mat('has_folt','#ffffff',.45),P)
    feny(P,0,fel(6)); bpy.data.objects.remove(bpy.data.objects['sp'])
    S.render.film_transparent=True; jatekkamera(0,KY,ROW,SZEL,7.5,5,20,tavol=TAVOL)
SUT=('kabin','bovites_5','bovites_6','oldal_b','oldal_j','zajmero','folyoso',*[f'emelet_{i}' for i in range(5)],*[f'emelet_{i}_ki' for i in range(5)])
def csik(szeles=2048,spp=16):
    """public/models/labor/lift-akna.webp: a szekrény a fülke nélkül. Vízszintesen a játék kamerájának távlatával (x szerint széthúzva), függőlegesen párhuzamos vetítéssel, ezért 24 egységenként varrat nélkül ismétlődik."""
    import numpy as np
    lib.S=S=reset(); P=H.hpal(); RENDER[0]=False; CSIK[0]=True; szekreny(P,6); lib.S=S
    p=math.radians(5); far=max(7.5,SZEL*9/16)*TAVOL/(2*math.tan(math.radians(10)))
    bpy.context.view_layer.update(); dg=bpy.context.evaluated_depsgraph_get(); dg.update(); uj=[]
    regi=[o for o in S.objects if o.type in ('MESH','CURVE','FONT')]
    for o in regi:
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg); me.transform(o.matrix_world)
        if o.matrix_world.determinant()<0: me.flip_normals()
        c=np.empty(len(me.vertices)*3,'f'); me.vertices.foreach_get('co',c); c=c.reshape(-1,3); d=(c[:,1]+ROW)*math.cos(p)
        c[:,0]*=far/(far+d); c[:,2]+=(c[:,1]+ROW)*math.sin(p); me.vertices.foreach_set('co',c.ravel()); me.update()
        polc=any((e.get('mozgo') or '').startswith('polc') for e in lib._osok(o)); uj+=[(me,z) for z in ((-MAGAS,0,MAGAS) if polc else (0,))]
    for o in list(S.objects): bpy.data.objects.remove(o)
    for me,z in uj: o=bpy.data.objects.new('cs',me); o.location.z=z; S.collection.objects.link(o)
    world(.62,top='#f3faff',bot='#d8ebf6')
    for rot,e,sz,c in ((( 50,0,-28),2.6,12,'#fff5e6'),((58,0,40),.9,30,'#d8efff')):
        l=bpy.data.lights.new('nap','SUN'); l.energy=e; l.angle=math.radians(sz); l.color=lin(c); o=bpy.data.objects.new('nap',l); S.collection.objects.link(o); o.rotation_euler=[math.radians(v) for v in rot]
    c=bpy.data.cameras.new('k'); c.type='ORTHO'; c.ortho_scale=CSW; c.clip_end=200; o=bpy.data.objects.new('k',c); S.collection.objects.link(o); o.location=(0,-60,2); o.rotation_euler=(math.pi/2,0,0); S.camera=o
    os.makedirs(lib.JATEK,exist_ok=True); ut=os.path.join(lib.JATEK,'lift-akna.png')
    with open('/tmp/selejtes/labor/zar','w') as f: fcntl.flock(f,fcntl.LOCK_EX); render(ut,szeles,int(szeles*MAGAS/CSW),spp,adaptive=.06)
    import subprocess; subprocess.run([lib.shutil_which(),'-loglevel','error','-y','-i',ut,'-quality','88',ut[:-4]+'.webp'],check=True); os.remove(ut)
def jatek(mit,k):
    if 'akna' in mit: csik(**k)
    if 'lap' in mit: jatekjelenet(); jatekba('lift',sut=SUT,mit=('lap',),**k)
    if 'glb' in mit: lib.Q[0]=.4; konnyit(); jatekjelenet(); jatekba('lift',sut=SUT,mit=('glb',))
if __name__=='__main__':
    mod=sys.argv[1] if len(sys.argv)>1 else 'proba'; n=int(sys.argv[2]) if sys.argv[2:] and sys.argv[2].isdigit() else 6
    if mod=='jatek': jatek(sys.argv[2].split(',') if len(sys.argv)>2 else ('akna','lap','glb'),dict(szeles=1000,spp=12) if 'gyors' in sys.argv else {})
    elif mod=='glb': modell()
    else: jelenet(n); kep('lift',kesz=mod=='kesz')
