"""A három eleve prémium játék képei: Zuhanórepülés, Röntgen, Csontdaru.

Futtatás (bpy kell hozzá): python3 art/labor/ujak.py <akna|aknaoldal|rontgen|csontdaru|targyak|test> [szélesség] [minták] [kimeneti mappa]
Kimenet: public/premium/*.webp. Az `akna` és az `aknaoldal` függőlegesen ismétlődő csempe, merőleges kamerával.
A `rontgen` és a `csontdaru` kamerája ugyanaz, mint a src/minigames/<jatek>/view.ts `shot` értéke.
A `targyak` és a `test` valódi átvilágítás: minden felület hozzáad egy kis fényt, a széle többet, ezért az él világít.
"""
import premium as pr
from premium import *
import lib, numpy as np, cv2
KAM=dict(rontgen=(0,6.3,-1,32,18,7,24),csontdaru=(0,7.2,0,35,19.69,7,22))
KI=os.path.join(lib.GYOKER,'public','premium')
def ment(png,nev,ki,szurke=False,minoseg=90,elet=True):
    i=cv2.imread(png).astype(np.float32)/255
    if szurke: i=np.repeat(i.max(2,keepdims=True),3,2)
    elif elet: i=np.clip(i+.10*(i-.5)*4*i*(1-i),0,1); g=i.mean(2,keepdims=True); i=np.clip(g+(i-g)*1.1,0,1)
    cv2.imwrite(os.path.join(ki,nev+'.webp'),(i*255+.5).astype(np.uint8),[cv2.IMWRITE_WEBP_QUALITY,minoseg])
def orto(w,h):
    c=bpy.data.cameras.new('c'); c.type='ORTHO'; c.sensor_fit='HORIZONTAL'; c.ortho_scale=w; c.clip_end=200; o=bpy.data.objects.new('c',c); lib.S.collection.objects.link(o); o.location=(0,0,60); lib.S.camera=o; return o

# ------------------------------------------------------------------ akna: a kép síkja xy, a fal előtte z irányban domborodik
MAG=16
def ismetel(f):
    for k in (-1,0,1):
        with grp(f'i{k}',loc=(0,k*MAG,0)): f()
def fenyfal():
    world(.75,top='#ffffff',bot='#cfe4ee')
    for loc,e,c in (((-10,14,26),2.6,'#fff1dd'),((16,4,20),.8,'#cfeaff')):
        l=bpy.data.lights.new('nap','SUN'); l.energy=e; l.color=lin(c); l.angle=math.radians(7); o=bpy.data.objects.new('nap',l); lib.S.collection.objects.link(o); o.rotation_euler=(-Vector(loc)).to_track_quat('-Z','Y').to_euler()
def panelek(P,W,oszlop,sorok,szin):
    g=.16; w=W/oszlop; y=-MAG/2
    boxes('hatlap',[(0,0,-.35,W+2,MAG+.01,.3)],P['TOLO'])
    for j,h in enumerate(sorok):
        for i in range(oszlop):
            x=-W/2+w*(i+.5); m=szin[(i*2+j*3)%len(szin)]
            stack('panel',rr(w-g,h-g,.5,8),[(0,-.2),(0,.04,.14),(.14,.04),(.24,.0,.05),(.3,0)],m,loc=(x,y+h/2,0),seg=4)
            for sx in (-1,1):
                for sy in (-1,1): screw(.15,P['ST'],P['INK'],loc=(x+sx*(w/2-.62),y+h/2+sy*(h/2-.62),0),rot=(0,0,37*i+21*j))
        y+=h
def fuggocso(P,x,r,m,z=.9,gy=(2,-5)):
    cyl('fcso',r,MAG+.02,m,b=0,n=48,loc=(x,MAG/2,z),rot=(90,0,0))
    for y in gy:
        cyl('perem',r+.2,.7,P['ST'],b=.08,n=48,loc=(x,y+.35,z),rot=(90,0,0)); boxes('bilincs',[(x,y,z*.5,r*2+.9,.34,z)],P['ST2'],bev=.05)
def racs_(P,x,y,w,h,szem=False):
    lap('rkeret',w,h,.28,.35,.09,P['W'],loc=(x,y,0)); lap('rlyuk',w-.6,h-.6,.06,.2,.02,P['INK'],loc=(x,y,.26))
    if szem:
        for s in (-1,1): eyeball(P,.42,look=(.2*s,-.35,1),loc=(x+s*.55,y+.05,.25))
    for k in range(int((h-.7)/.42)+1): lap('lamella',w-.7,.14,.1,.05,.03,P['W2'],loc=(x,y-h/2+.42+k*.42,.42),rot=(28,0,0))
def matrica(P,s,x,y,w,h,m,sz,t='INK',rot=0):
    with grp('matrica',loc=(x,y,.04),rot=(0,0,rot)): lap('mat',w,h,.03,.16,.01,m,loc=(0,0,0)); text(s,sz,P[t],loc=(0,0,.045),font='tabla',ex=.004)
def akna(P):
    W=26; sarga=mat('sarga','#ffd84a',.5); sz=[mat('pa','#dff0f1',.32,coat=.4),mat('pb','#c4e3e6',.32,coat=.4),mat('pc','#eef6f3',.32,coat=.4),mat('pd','#b2dcd3',.32,coat=.4)]
    def f():
        panelek(P,W,4,(5,6,5),sz)
        fuggocso(P,-9.0,.55,mat('csokek','#5fb4de',.25,coat=.6),gy=(3,-5)); fuggocso(P,-7.7,.3,mat('csofeher','#f4f8f9',.25,coat=.6),z=.7,gy=(3,-5)); fuggocso(P,9.2,.72,mat('csomenta','#7fcdb4',.25,coat=.6),z=1.0,gy=(6,-2))
        racs_(P,-3.2,-5.5,3.6,2.6,True); racs_(P,3.4,5.6,3.6,2.4); racs_(P,3.3,-.2,2.6,2.6)
        matrica(P,'SELEJT  ↓',-3.2,5.5,4,1.15,sarga,.8,rot=-3); matrica(P,'LEFELÉ TILOS',3.4,-5.6,4.2,1.0,P['PAP'],.62,rot=2); matrica(P,'13. EMELET',-3.3,.2,3.2,.95,P['B2'],.62)
        for x,y in ((6.4,-5.5),(-5.9,.6),(6.3,4.6)): cs('lampa',[(.62,0),(.62,.2,.06),(.44,.24),(.4,.16)],P['ST2'],n=40,loc=(x,y,0)); ball('lampab',.42,mat('lampaf','#fff3c4',.3,emit=2.2),loc=(x,y,.14))
        tube('drot',[(-1,-8,.2),(-.6,-4,.35),(-1.1,0,.2),(-.4,4,.35),(-1,8,.2)],.09,P['RUB'])
    ismetel(f); fenyfal(); orto(W,MAG); return W
def aknaoldal(P):
    W=20; sz=[mat('oa','#b9dde4',.35,coat=.4),mat('ob','#cfe9ea',.35,coat=.4),mat('oc','#a3d3da',.35,coat=.4)]
    def f():
        panelek(P,W,3,(8,8),sz)
        fuggocso(P,-3.4,.5,mat('csofeher','#f4f8f9',.25,coat=.6),gy=(4,-4)); fuggocso(P,3.0,.4,mat('csokorall','#f3a493',.3,coat=.5),z=.8,gy=(0,))
        for y in (-6,-2,2,6): boxes('letra',[(-7.2,y,.7,2.2,.2,.2)],P['ST'],bev=.05); 
        boxes('letraszar',[(-8.3,0,.7,.22,MAG+.02,.22),(-6.1,0,.7,.22,MAG+.02,.22)],P['ST'],bev=0)
        racs_(P,-.2,4,2.6,2.6); boxes('csik',[(8.4,-MAG/2+(k+.5)*2,.03,1.2,1,.03) for k in range(8)],P['INK']); boxes('csikh',[(8.4,0,.015,1.2,MAG+.02,.02)],mat('sarga','#ffd84a',.5))
    ismetel(f); fenyfal(); orto(W,MAG); return W

# ------------------------------------------------------------------ röntgen: nagy képernyő a falon, előtte pult
def rontgen(P):
    pr.ASZT=0; F=valt
    csempefal(F(P,FAL='#dcefe9',FUGA='#f7fbf9'),92,h=23,loc=(0,8.5,-2)); 
    lap('pult',60,13,.7,.8,.22,mat('pultlap','#f6f8f8',.3,coat=.4),loc=(0,1.6,-.7)); boxes('pultel',[(0,-4.82,-1.6,60,.3,2.4)],P['B2']); boxes('pultcsik',[(0,-4.98,-.95,60,.05,.16)],P['B3'])
    lap('szonyeg',21,4.6,.06,.8,.02,P['SZONYEG'],loc=(0,-1.1,.0)); boxes('szvon',[(x*3.5,-1.1,.07,.05,4.2,.01) for x in range(-2,3)],P['SZVON'])
    # a készülék: a képernyő közepe (0, 7.6), 13,4 x 8
    with grp('gep',loc=(0,5.6,7.6),rot=(90,0,0)):
        lap('haz',16,10.4,1.7,1.5,.4,P['W'],loc=(0,0,-1.7)); lap('keret',14.6,9.2,.3,.9,.12,P['TOLO'],loc=(0,0,0)); lap('kep',13.4,8,.06,.4,.02,P['LCD'],loc=(0,0,.28))
        for sx in (-1,1):
            for sy in (-1,1): screw(.27,P['ST'],P['INK'],loc=(sx*7.55,sy*4.75,0),rot=(0,0,30*sx+sy*17))
        fenyek(P,-.95,-4.88,-.12,3,['#7dff8a','#ffc94d','#ff6a5e'])
        # válaszpanelek kétoldalt
        for sx in (-1,1):
            for sy in (-1,1):
                lap('vhaz',6.0,3.5,1.0,.8,.25,P['W'],loc=(sx*11.6,sy*2.1+.4,-1.0)); lap('vkeret',5.3,2.8,.18,.5,.07,P['TOLO'],loc=(sx*11.6,sy*2.1+.4,0)); lap('vkij',5,2.5,.05,.3,.02,P['LCD'],loc=(sx*11.6,sy*2.1+.4,.16))
            boxes('kar',[(sx*8.3,2.5,-.8,1.4,.7,.6),(sx*8.3,-1.7,-.8,1.4,.7,.6)],P['ST'],bev=.08)
    for s in (-1,1): lap('lab',1.8,1.8,2.9,.4,.15,P['W'],loc=(s*4.8,5.8,0)); lap('labt',3,2.8,.35,.5,.12,P['B3'],loc=(s*4.8,5.6,0))
    # sugárforrás felül
    with grp('forras',loc=(0,3.9,13.7),rot=(18,0,0)): cs('cso',[(0,0),(1.5,0,.3),(1.5,1.6,.2),(.9,2.0,.1),(.9,3.4),(0,3.4)],P['B1'],n=64); cs('lencse',[(0,-.12),(1.05,-.12,.05),(1.12,.05)],mat('lencse','#9fe8ff',.1,coat=1,emit=1.2),n=48)
    z=.02
    kaktusz(F(P,LEVEL='#86c56f'),loc=(15.3,.6,z),scale=.72); bogre(P,'FŐNÖK',loc=(-14.9,.6,z),rot=(0,0,-14),scale=.68); erlenmeyer(F(P,LQ='le_menta',B2='menta'),.68,loc=(-11.6,2.6,z)); reagens(F(P,LQ2='le_barack',B2='barack'),'BÁRIUM','KÁSA',loc=(11.4,2.6,z),scale=.68)
    gomblombik(F(P,LQ='le_levendula'),1.1,1.5,loc=(-17.3,3.2,z)); szemgolyo(P,.6,(-.3,-.8,.4),loc=(12.4,-1.7,z+.1)); gemkapocs(P,P['B3'],loc=(-12.6,-2.6,z),rot=(0,0,30)); cetli(F(P,B1='vanilia2'),'NE NYELD LE!',loc=(14.8,-2.4,z),rot=(0,0,-8),scale=1.2)

# ------------------------------------------------------------------ csontdaru: hosszú műtőasztal, fölötte darupálya
def csontdaru(P):
    pr.ASZT=0; F=valt
    csempefal(F(P,FAL='#e6e2f6',FUGA='#faf9fe'),96,h=27.6,loc=(0,8.5,-3)); 
    boxes('padlo',[(0,-2,-4.2,110,30,.4)],mat('padlo','#bcd9d6',.6))
    lap('asztal',36,6.4,.8,.9,.25,mat('muto','#f4f8f9',.22,coat=.6),loc=(0,0,-.8)); lap('asztalel',36.3,6.7,.34,1.0,.1,P['B2'],loc=(0,0,-1.1)); boxes('eloke',[(0,-2.9,-2.3,34.5,.3,2.2)],P['W'],bev=.08)
    for x in (-15,-5,5,15): lap('lab',1.1,1.1,3,.3,.1,P['ST'],loc=(x,-1.8,-4))
    for x in range(-17,18,1): boxes('nitt',[(x,-3.06,-1.45,.09,.06,.09)],P['ST'])
    # darupálya
    boxes('sin',[(0,.55,14.6,44,.7,.35),(0,.55,13.75,44,.7,.22)],mat('sinkek','#2f8fc4',.35,coat=.4),bev=.05); boxes('borda',[(x*1.5,.55,14.17,.14,.5,.62,0) for x in range(-14,15)],mat('sinkek','#2f8fc4',.35,coat=.4))
    boxes('csik',[(x*1.5+.35,.18,14.6,.7,.05,.3) for x in range(-14,15)],mat('sarga','#ffd84a',.5))
    for x in (-19.5,19.5): lap('oszlop',1.6,1.6,19,.35,.12,P['W'],loc=(x,.7,-4)); lap('oszlopcs',2.2,2.2,.8,.4,.12,P['B3'],loc=(x,.7,14.2))
    # a falon: átvilágító táblák, polc csontokkal
    for x,s in ((-11.5,-3),(-7.4,2)):
        with grp('tabla',loc=(x,8.3,9.0),rot=(90,0,s)):
            lap('tk',3.6,5,.25,.3,.08,P['TOLO']); lap('tf',3.2,4.6,.05,.2,.02,mat('film','#1d5c86',.3,emit=.5),loc=(0,0,.24)); cm=mat('filmcsont','#bfe9ff',.4,emit=1.3)
            for k in range(4): torus('borda',.95-.1*k,.09,cm,arc=math.pi,loc=(0,1.2-k*.7,.33),scale=(1,.5,.3))
            boxes('gerinc',[(0,1.7-k*.42,.33,.34,.26,.06) for k in range(9)],cm)
    polc(P,14,3.4,loc=(9.5,8.3,7.4))
    for x,n in ((4.2,'COMB'),(8.0,'SÍP'),(11.9,'EGYÉB')): reagens(F(P,LQ2='le_vanilia' if n=='SÍP' else 'le_menta' if n=='COMB' else 'le_korall',B2='levendula'),n,'CSONT',loc=(x,6.9,7.45),scale=.85)
    szemgolyo(P,.7,(-.4,-.8,.2),loc=(14.4,6.7,7.5)); 
    with grp('ora',loc=(0,8.2,10.6),rot=(90,0,0)):
        cs('oh',[(0,0),(1.7,0,.1),(1.75,.35,.12),(1.5,.42,.05),(1.48,.3),(0,.3)],P['B3'],n=80); cs('ol',[(0,.31),(1.48,.31)],P['CER'],n=64); ticks('oo',1.15,1.38,.32,12,.09,P['INK']); boxes('om',[(0,.4,.36,.11,.9,.04),(.32,-.05,.36,.7,.11,.04,-12)],P['INK'])
    kaktusz(F(P,LEVEL='#86c56f'),loc=(-17.6,-.4,.02),scale=.8); 

# ------------------------------------------------------------------ átvilágítás
def rmat(nev,ero=.16,el=.9,p=2.2):
    if nev in MATS: return MATS[nev]
    m=bpy.data.materials.new(nev); m.use_nodes=True; t=m.node_tree; n=t.nodes; n.clear(); L=t.links.new
    lw=n.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value=.5; pw=n.new('ShaderNodeMath'); pw.operation='POWER'; pw.inputs[1].default_value=p; L(lw.outputs['Facing'],pw.inputs[0])
    ad=n.new('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; ad.inputs[1].default_value=el; ad.inputs[2].default_value=ero; L(pw.outputs[0],ad.inputs[0])
    e=n.new('ShaderNodeEmission'); L(ad.outputs[0],e.inputs['Strength']); tr=n.new('ShaderNodeBsdfTransparent'); a=n.new('ShaderNodeAddShader'); L(e.outputs[0],a.inputs[0]); L(tr.outputs[0],a.inputs[1])
    o=n.new('ShaderNodeOutputMaterial'); L(a.outputs[0],o.inputs[0]); MATS[nev]=m; return m
def rrender(ut,w,h,spp):
    S=lib.S; S.render.engine='CYCLES'; S.cycles.samples=spp; S.cycles.use_denoising=False; S.cycles.transparent_max_bounces=64; S.cycles.max_bounces=2
    if not S.world: S.world=bpy.data.worlds.new('w')
    S.world.use_nodes=True; S.world.node_tree.nodes['Background'].inputs[1].default_value=0
    S.view_settings.view_transform='Standard'; S.render.resolution_x=w; S.render.resolution_y=h; S.render.filepath=ut; S.render.image_settings.file_format='PNG'; bpy.ops.render.render(write_still=True)
FEL=(-90,0,0)   # a forgástest tengelye a kép síkjában felfelé
def T_villa(m): sil('v',[([(-.075,-1),(.075,-1),(.07,.1),(.27,.3),(.27,.98),(.18,.98),(.18,.45),(.115,.45),(.115,.98),(.03,.98),(.03,.45),(-.03,.45),(-.03,.98),(-.115,.98),(-.115,.45),(-.18,.45),(-.18,.98),(-.27,.98),(-.27,.3),(-.07,.1)],False)],.12,.025,m)
def T_fesu(m):
    boxes('g',[(-.2,0,0,.16,1.96,.14)],m,bev=.05); boxes('f',[(.06,-.86+k*.123,0,.36,.05,.08) for k in range(15)],m,bev=.012)
def T_kulcs(m):
    torus('k',.27,.085,m,loc=(0,.68,0)); cyl('sz',.075,1.4,m,n=32,loc=(0,-1,0),rot=FEL); boxes('t',[(.2,-.86,0,.3,.13,.1),(.17,-.62,0,.24,.13,.1),(.22,-.4,0,.2,.1,.1)],m,bev=.02); torus('gy',.1,.035,m,loc=(0,.32,0),rot=(90,0,0))
def T_fogkefe(m):
    lathe('ny',[(0,-1),(.1,-1,.06),(.13,-.4,.1),(.07,0,.1),(.06,.3,.05),(.09,.45),(.09,.98,.05),(0,.98)],m,n=40,rot=FEL); boxes('s',[(.21,.5+k*.085,0,.26,.035,.12) for k in range(6)],m)
def T_ora(m):
    torus('t',.78,.09,m); cyl('l',.76,.05,m,n=64); torus('k',.13,.04,m,loc=(0,.98,0)); boxes('m',[(0,.24,.06,.06,.52,.05),(.18,-.06,.06,.4,.06,.05,-18)],m,bev=.01); ticks('o',.56,.68,.05,12,.05,m); cyl('kz',.07,.12,m,n=20)
def T_fank(m): torus('f',.54,.32,m); [ball('sz',.045,m,seg=12,loc=(.54*math.cos(a*1.3),.54*math.sin(a*1.3)+.08*math.sin(a*5),.3)) for a in range(14)]
def T_gomb(m): sil('g',[(circ(0,0,.84),True)]+[(circ(a*.2,b*.2,.1,14),True) for a in (-1,1) for b in (-1,1)],.16,.05,m); torus('p',.7,.07,m,loc=(0,0,.06))
def T_fogaskerek(m):
    pts=[]; n=14
    for i in range(n):
        for d,r in ((-.32,.7),(-.2,.88),(.2,.88),(.32,.7)): a=TAU*(i+d)/n; pts.append((r*math.cos(a),r*math.sin(a)))
    sil('g',[(pts,False),(circ(0,0,.2),True)],.18,.03,m); torus('b',.52,.05,m,loc=(0,0,.08)); torus('a',.27,.06,m)
def T_kacsa(m):
    ball('t',1,m,loc=(-.12,-.38,0),scale=(.76,.5,.5)); ball('f',.36,m,loc=(.42,.42,0)); cs('cs',[(0,0),(.16,0,.03),(.1,.3,.05),(0,.32)],m,n=32,loc=(.72,.36,0),rot=(0,90,0),scale=(.6,1,1)); ball('sz',.07,m,loc=(.52,.52,.2)); ball('sz2',.07,m,loc=(.52,.52,-.2)); sil('fa',[([(-.72,-.3),(-1,.12),(-.6,.02)],False)],.2,.05,m); sil('sz',[([(-.5,-.3),(-.1,-.22),(.12,-.45),(-.2,-.62)],True)],.05,.01,m)
def T_hal(m):
    ball('t',1,m,loc=(.16,0,0),scale=(.72,.42,.3)); sil('f',[([(-.42,0),(-.95,.42),(-.8,0),(-.95,-.42)],False)],.08,.02,m); sil('u',[([(-.05,.38),(.4,.36),(.1,.68)],False)],.06,.01,m); ball('sz',.08,m,loc=(.62,.1,.12))
    for k in range(6): boxes('sz',[(-.3+k*.14,0,0,.03,.5-.04*abs(k-2)*1.6,.03)],m)
    boxes('g',[(.08,0,0,.95,.04,.04)],m)
def T_csiga(m):
    tube('h',[(-.1+(.05+.058*a)*math.cos(a),.12+(.05+.058*a)*math.sin(a),0) for a in [k*.25 for k in range(39)]],.085,m,smooth=False); tube('t',[(-.95,-.62,0),(-.4,-.58,0),(.3,-.58,0),(.62,-.4,0),(.72,-.02,0)],.16,m,radii=[.4,1,1,.95,.95]); 
    for x in (.62,.86): tube('cs',[(.72,.05,0),(x+.02,.42,0)],.03,m,smooth=False); ball('b',.07,m,loc=(x+.02,.45,0))
def T_malac(m):
    ball('t',1,m,loc=(-.12,0,0),scale=(.68,.46,.42)); ball('f',.33,m,loc=(.5,.1,0)); cyl('o',.15,.16,m,n=32,loc=(.78,.08,0),rot=(0,90,0)); [cyl('l',.1,.36,m,n=24,loc=(x,-.68,z),rot=FEL) for x,z in ((-.5,.2),(-.42,-.2),(.16,.2),(.24,-.2))]
    sil('fu',[([(.34,.34),(.5,.42),(.36,.68)],False)],.06,.01,m); tube('fa',[(-.78+.05*k,.08+.09*math.sin(k*1.5),.09*math.cos(k*1.5)) if False else (-.78-.045*k,.12+.09*math.sin(k*1.4),0) for k in range(6)],.035,m); boxes('ny',[(-.15,.44,0,.3,.05,.06)],m); ball('sz',.05,m,loc=(.6,.22,.2))
def T_korte(m):
    lathe('k',[(0,-.92),(.3,-.92,.15),(.62,-.55,.35),(.56,-.05,.35),(.28,.3,.3),(.24,.6,.15),(0,.68)],m,n=64,rot=FEL,seg=10); tube('sz',[(0,.6,0),(.03,.82,0),(.1,.98,0)],.035,m); sil('l',[([(.05,.8),(.3,.92),(.5,.82),(.28,.72)],True)],.04,.01,m); [ball('m',.055,m,loc=(s*.09,-.42,0),scale=(.7,1.2,.7)) for s in (-1,1)]
def T_izzo(m):
    lathe('b',[(0,-.62),(.24,-.6),(.26,-.35,.2),(.6,.15,.35),(.56,.62,.35),(.2,.9,.2),(0,.93)],m,n=64,rot=FEL,seg=10); lathe('f',[(.24,-.6),(.27,-.62,.02)]+[(.24+.04*(k%2),-.64-.055*k,.02) for k in range(6)]+[(.12,-.98),(0,-1)],m,n=48,rot=FEL); tube('sz',[(-.12,-.55,0),(-.14,.1,0),(-.2,.3,0),(-.1,.2,0),(-.03,.32,0),(.04,.2,0),(.11,.32,0),(.2,.3,0),(.14,.1,0),(.12,-.55,0)],.022,m,smooth=False)
def T_gomba(m):
    lathe('k',[(0,.92),(.36,.86,.2),(.72,.42,.3),(.74,.14,.08),(.5,.06,.05),(.16,.08)],m,n=64,rot=FEL,seg=10); lathe('t',[(0,-.95),(.3,-.95,.15),(.26,-.5,.2),(.16,-.1),(.17,.1),(0,.12)],m,n=48,rot=FEL); [cs('p',[(0,0),(.11,0,.03),(0,.04)],m,n=24,loc=(x,y,.3)) for x,y in ((-.3,.5),(.05,.68),(.36,.42))]; torus('gy',.23,.03,m,loc=(0,-.2,0),rot=(90,0,0))
def T_babu(m):
    lathe('b',[(0,-1),(.2,-1,.05),(.34,-.4,.4),(.3,-.05,.3),(.12,.38,.2),(.15,.56,.15),(.2,.75,.15),(.12,.95,.1),(0,1)],m,n=64,rot=FEL,seg=10); [torus('cs',r,.028,m,loc=(0,y,0),rot=(90,0,0)) for y,r in ((.36,.14),(.48,.145))]
def T_ollo(m):
    for s in (-1,1):
        with grp('o',rot=(0,0,s*13)): sil('p',[([(-.05,-.05),(.09,-.05),(.03,1.0),(-.05,.8)] if s>0 else [(.05,-.05),(-.09,-.05),(-.03,1.0),(.05,.8)],False)],.06,.015,m,loc=(0,0,s*.05)); tube('sz',[(0,0,0),(0,-.45,0)],.06,m,smooth=False); torus('gy',.2,.06,m,loc=(s*-.04,-.7,0),scale=(1,1.25,1))
    cyl('cs',.07,.2,m,n=24,loc=(0,0,-.1))
def T_kalapacs(m):
    lathe('ny',[(0,-1),(.11,-1,.05),(.12,-.5,.2),(.07,0,.1),(.07,.8),(0,.8)],m,n=40,rot=FEL); boxes('f',[(.02,.72,0,.5,.24,.24)],m,bev=.05); cyl('u',.16,.18,m,n=32,loc=(-.45,.72,0),rot=(0,90,0)); sil('k',[([(.24,.84),(.5,.78),(.62,.52),(.44,.64),(.24,.6)],False)],.2,.03,m)
def T_csavarhuzo(m):
    stack('ny',knurl(.2,8,.05),[(.06,-1,.03),(0,-.92,.05),(0,-.2,.1),(.09,-.05)],m,rot=FEL); cyl('sz',.055,.8,m,n=24,loc=(0,-.06,0),rot=FEL); sil('h',[([(-.055,.72),(.055,.72),(.11,.88),(.09,1.0),(-.09,1.0),(-.11,.88)],False)],.05,.01,m)
def T_kanal(m):
    ball('k',1,m,loc=(0,.62,0),scale=(.29,.38,.08)); ball('k2',1,m,loc=(0,.62,.03),scale=(.23,.31,.06)); sil('n',[([(-.05,.3),(.05,.3),(.05,-.4),(.1,-.9),(.05,-1),(-.05,-1),(-.1,-.9),(-.05,-.4)],True)],.07,.02,m)
def targyak(ki,w,spp):
    for nev in [k[2:] for k in globals() if k.startswith('T_') and k!='T_'] if CSAK is None else CSAK:
        S=reset(); lib.S=S; lib.FONTS.clear(); m=rmat('r',.13,.62); globals()['T_'+nev](m); orto(2.3,2.3); rrender('/tmp/rt.png',w,w,spp); ment('/tmp/rt.png','rtg-'+nev,ki,True,88); print(nev,flush=True)
CSAK=None
def test(ki,w,spp):
    """A szörny teste, 13,4 x 8 egység. A bordák külön kép, mert a végén elhalványulnak."""
    for nev in ('test','bordak'):
        S=reset(); lib.S=S; a=rmat('lagy',.035,.16,2.6); c=rmat('csont',.10,.42)
        if nev=='test':
            ball('has',1,a,loc=(0,-.6,0),scale=(4.9,4.1,2.4)); ball('mell',1,a,loc=(0,3.0,0),scale=(4.0,2.6,2)); ball('gyomor',1,rmat('gyomor',.05,.34,2.4),loc=(0,-.5,0),scale=(3.0,2.75,1.6)); tube('nyelocso',[(0,4.6,0),(.25,3.4,0),(-.15,2.6,0),(.1,2.1,0)],.34,a)
            for s in (-1,1): tube('kar',[(s*3.5,3.6,0),(s*5.2,2.0,0),(s*6.2,-.6,0)],.95,a,radii=[1,.8,.7]); tube('karcs',[(s*3.7,3.3,0),(s*5.1,1.9,0)],.2,c,smooth=False); tube('karcs2',[(s*5.25,1.6,0),(s*6.1,-.6,0)],.16,c,smooth=False); [ball('iz',.3,c,loc=(s*x,y,0)) for x,y in ((3.65,3.35),(5.15,1.8))]
            for s in (-1,1): ball('med',1,c,loc=(s*1.25,-3.9,0),scale=(1.3,.9,.4)); tube('bel',[(s*3.4+.35*math.sin(k*1.7),-3.4+.5*k*.55,0) for k in range(7)],.2,a)
        else:
            boxes('ger',[(0,3.9-k*.62,0,.62-.02*k,.42,.4) for k in range(13)],c,bev=.1)
            for k in range(6):
                y=3.3-k*.82; r=(2.5,3.1,3.5,3.65,3.5,3.0)[k]
                for s in (-1,1): tube('b',[(s*.3,y,0),(s*r*.55,y+.28,.3),(s*r,y-.35,.2),(s*r*.86,y-1.0,.4),(s*r*.42,y-1.15,.6)],.17,c,radii=[1,1,1,.85,.6])
        orto(13.4,8); rrender('/tmp/rt.png',w,int(w*8/13.4),spp); ment('/tmp/rt.png','rtg-'+nev,ki,True,86)

if __name__=='__main__':
    mit=sys.argv[1].split(':'); w=int(sys.argv[2]) if len(sys.argv)>2 else 0; spp=int(sys.argv[3]) if len(sys.argv)>3 else 0; ki=sys.argv[4] if len(sys.argv)>4 else KI
    if len(mit)>1: CSAK=mit[1].split(',')
    mit=mit[0]
    if mit=='targyak': targyak(ki,w or 384,spp or 24)
    elif mit=='test': test(ki,w or 1072,spp or 24)
    else:
        S=reset(); lib.S=S; P=pr.P0=hpal(); alap(P); w=w or (2240 if mit in KAM else 1536); spp=spp or 48
        if mit in KAM:
            globals()[mit](P); k=KAM[mit]; megvilagit((0,0,3),redony=False); jatekkamera(*k,tavol=1); c=S.camera.data; c.angle=2*math.atan(math.tan(c.angle/2)*lib.TULLOG); h=int(w*9/16)
        else: W=globals()[mit](P); h=int(w*MAG/W)
        render('/tmp/'+mit+'.png',w,h,spp,adaptive=.03 if spp>30 else .1); ment('/tmp/'+mit+'.png',mit,ki)
