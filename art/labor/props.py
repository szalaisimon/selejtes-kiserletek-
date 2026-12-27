from lib import *
def palette():
    P={}
    P['W']=mat('zomanc','#f3f7f9',.3,coat=.35); P['W2']=mat('mattfeher','#eaf1f5',.55); P['CER']=mat('keramia','#f6fafb',.18,coat=.5)
    P['B1']=mat('halvany','#cfe5f3',.4,coat=.2); P['B2']=mat('vilagoskek','#8ccbf0',.33,coat=.35); P['B3']=mat('kek','#56b0e4',.33,coat=.3)
    P['INK']=mat('tinta','#17323d',.32,coat=.3); P['RUB']=mat('gumi','#4a6674',.7); P['ST']=mat('acel','#e4ebef',.22,metal=1); P['ST2']=mat('acel2','#c9d6de',.35,metal=1)
    P['LCD']=mat('lcd','#0f2831',.12,coat=.8); P['GLOW']=mat('feny','#8fe3ff',.4,emit=3.2); P['LAMP']=mat('lampa','#e9fbff',.3,emit=6)
    P['G']=glass('uveg'); P['G2']=glass('uveg2',tint=(.98,.992,.998),edge=(.6,.84,.95),body=.01); P['LQ']=liquid('folyadek'); P['LQ2']=liquid('folyadek2',(.85,.97,1),(.4,.76,.93),.5)
    P['EYE']=mat('szemfeher','#fbfcfb',.12,coat=.8); P['BLK']=mat('pupilla','#0b1216',.1,coat=1); P['IRIS']=mat('irisz','#49b4e6',.2,coat=.8); P['IRIS2']=mat('irisz2','#79d0c9',.2,coat=.8); P['VEIN']=mat('er','#e9a5a5',.4)
    P['TOOTH']=mat('fog','#fbf9ef',.25,coat=.4)
    return P

def multimat(o,mats,fn):
    me=o.data; me.materials.clear()
    for m in mats: me.materials.append(m)
    for p in me.polygons: p.material_index=fn(p.center)
def ring(name,r0,r1,z,m,h=.02,n=128,**k): return lathe(name,[(r0,z),(r0,z+h),(r1,z+h),(r1,z)],m,n=n,**k)
def ticks(name,r0,r1,z,n,w,m,a0=0,a1=360,h=.02,skip=None,**k):
    it=[]
    for i in range(n):
        if skip and skip(i): continue
        a=math.radians(a0+(a1-a0)*i/(n if a1-a0>=360 else n-1)); r=(r0+r1)/2; it.append((r*math.cos(a),r*math.sin(a),z,r1-r0,w,h,math.degrees(a)))
    return boxes(name,it,m,**k)
def screw(r,m,m2,**k):
    with grp('csavar',**k):
        lathe('fej',[(0,0),(r,0),(r,r*.35,r*.25),(0,r*.45)],m,n=32); boxes('horony',[(0,0,r*.44,r*1.4,r*.22,r*.08)],m2)
def knob(P,r,h,teeth=18,m=None,cap=None,mark=True,**k):
    m=m or P['W']; cap=cap or P['B2']
    with grp('gomb',**k):
        lathe('gallér',[(0,0),(r*1.18,0),(r*1.18,h*.16,h*.06),(0,h*.16)],cap)
        stack('test',knurl(r,teeth,r*.085),[(.12*r,h*.16),(0,h*.2,h*.05),(0,h*.93,h*.12),(r*.16,h)],m,ang=50)
        lathe('sapka',[(0,h),(r*.74,h),(r*.7,h*1.05,h*.05),(0,h*1.05)],cap)
        if mark: boxes('jel',[(0,r*.42,h*1.06,r*.13,r*.5,h*.05)],P['INK'],bev=.01)
def eyeball(P,r,iris='IRIS',look=(0,-1,0),veins=True,**k):
    with grp('szem',**k):
        q=Vector(look).normalized().to_track_quat('Z','Y').to_euler()
        with grp('nez') as g:
            g.rotation_euler=q
            ball('feher',r,P['EYE'])
            a=.62; lathe('irisz',[(0,r*1.035),(r*.2,r*1.03),(r*math.sin(a),r*math.cos(a)+.01*r)],P[iris],n=48)
            lathe('perem',[(r*math.sin(a+.05)*1.0,r*math.cos(a+.05)),(r*math.sin(a)*1.03,r*math.cos(a)*1.03,r*.02),(r*math.sin(a-.07)*1.03,r*math.cos(a-.07)*1.03)],P['INK'],n=48)
            lathe('pupilla',[(0,r*1.055),(r*.18,r*1.05),(r*.31,r*.985)],P['BLK'],n=40)
            ball('csillam',r*.1,P['LAMP'],seg=16,loc=(r*.16,r*.2,r*1.02)); 
            if veins:
                rnd=random.Random(int(r*100))
                for i in range(7):
                    b=TAU*i/7+rnd.uniform(-.2,.2); pts=[]
                    for j in range(5):
                        t=2.2-j*.24; bb=b+rnd.uniform(-.12,.12); pts.append((r*1.0*math.sin(t)*math.cos(bb),r*1.0*math.sin(t)*math.sin(bb),r*1.0*math.cos(t)))
                    tube('er',pts,r*.018,P['VEIN'],radii=[1.6,1.3,1,.7,.3])

def kevero(P,bar=20,sweep=True):
    """Mágneses keverő = Söprögető."""
    R=5.2
    with grp('kevero'):
        for x in (-4.3,4.3):
            for y in (-4.9,4.2): lathe('lab',[(0,0),(.7,0,.08),(.6,.4),(0,.4)],P['RUB'],loc=(x,y,0))
        with grp('test',loc=(0,-.4,.3)):
            slab('talp',11.0,11.4,.42,2.1,.12,P['B2'])
            stack('haz',rr(11.4,11.8,2.3,14),[(.25,.36),(.02,.42,.06),(0,.8),(0,1.12),(.07,1.15),(.07,1.23),(0,1.26),(0,2.0,.42),(.6,2.0)],P['W'])
            stack('haztetobetet',rr(10.2,10.5,1.9,14),[(.02,1.97),(0,2.0),(0,2.03,.02),(.05,2.03)],P['W2'])
            # előlap
            with grp('elolap',loc=(0,-6.3,1.63),rot=(90,0,0)):
                pass
        # kezelőfelület a haz homlokán
        with grp('homlok',loc=(0,-6.32,1.32),rot=(90,0,0)):
            stack('kijelzokeret',rr(3.7,1.12,.3),[(0,-.12),(0,.07,.05),(.08,.07)],P['B1'])
            stack('kijelzo',rr(3.3,.8,.2),[(0,0),(0,.1,.03),(.03,.1)],P['LCD'])
            text('1200',.62,P['GLOW'],loc=(-.42,0,.115),font='tabla',ex=.004); text('rpm',.27,P['GLOW'],loc=(.98,-.12,.115),ex=.004)
            for i in range(5): boxes('szint',[(.72+i*.13,.2,.115,.07,.06+.045*i,.01)],P['GLOW'])
            for x,l in ((-3.35,'FORDULAT'),(3.35,'HŐFOK')):
                ring('skala',.86,.9,.0,P['B2'],h=.03,loc=(x,0,0)); ticks('osztas',.9,1.02,.012,11,.035,P['INK'],a0=-40,a1=220,loc=(x,0,0))
                knob(P,.62,.62,teeth=16,loc=(x,0,0),rot=(0,0,-55 if x<0 else 30))
            for x in (-2.15,2.15): 
                cyl('led',.085,.06,P['GLOW'],b=.02,n=24,loc=(x,.25,0)); cyl('nyomo',.15,.09,P['B2'],b=.03,n=32,loc=(x,-.18,0))
        # szellőző az oldalán
        for s in (-1,1): boxes('szellozo',[(s*5.7,-1.2+i*.42,1.95,.05,.2,.5) for i in range(9)],P['RUB'],bev=.02)
        for x in (-4.75,4.75):
            for y in (-5.35,4.45): screw(.24,P['ST'],P['INK'],loc=(x*.98,y+.15,2.27),rot=(0,0,x*13+y*7))
        # tányér
        lathe('nyak',[(0,2.2),(4.5,2.2),(4.5,2.55),(0,2.55)],P['ST2'])
        lathe('tanyer',[(0,2.5),(R-.35,2.5),(R,2.72,.2),(R,3.05,.13),(R-.28,3.05,.04),(R-.32,3.0),(0,3.0)],P['CER'],n=160)
        z=3.0
        ring('gyuru1',R-.62,R-.42,z,P['B2']); ring('gyuru2',2.98,3.03,z,P['B2']); ring('gyuru3',1.5,1.54,z,P['B2'])
        ticks('beoszt',R-.86,R-.7,z+.01,72,.035,P['B3'],skip=lambda i:i%6==0); ticks('beoszt2',R-1.0,R-.7,z+.01,12,.07,P['B3'])
        for i in range(12):
            a=math.radians(90-30*i); r=R-1.32; text(str(i*30),.3,P['B3'],loc=(r*math.cos(a),r*math.sin(a),z+.01),rot=(0,0,-30*i+(180 if 3<i<9 else 0)),ex=.004)
        # keverőbot
        with grp('bot',loc=(0,0,z+.72),rot=(0,0,bar)):
            r=.5; L=4.55; prof=[(0,-L)]+[(r*math.sin(t*math.pi/2/10),-L+r-r*math.cos(t*math.pi/2/10)) for t in range(1,11)]
            edges=[-3.7,-2.95,-2.2,-1.45]; pr=prof+[(r,e) for e in edges]+[(r,-.95)]
            pr=pr+[(a,-b) for a,b in reversed(pr)]
            o=lathe('rud',pr,P['CER'],n=56,rot=(0,90,0))
            def f(c):
                q=abs(c.z); return 1 if (2.95<q<3.7 or 1.45<q<2.2) else 0
            multimat(o,[P['CER'],P['INK']],f)
            for s in (-1,1): lathe('karima',[(.5,-.12),(.62,-.12,.05),(.62,.12,.05),(.5,.12)],P['B2'],rot=(0,90,0),loc=(s*1.05,0,0))
        lathe('agy',[(0,z),(1.35,z,.0),(1.3,z+.18,.1),(1.0,z+.3,.1),(.95,z+1.15,.35),(.45,z+1.42,.2),(0,z+1.45)],P['W'],n=72)
        lathe('agygyuru',[(.99,z+.98),(1.05,z+.98,.03),(1.0,z+1.12,.03),(.9,z+1.12)],P['INK'],n=72); lathe('agysapka',[(0,z+1.44),(.36,z+1.44),(.3,z+1.55,.06),(0,z+1.55)],P['B2'],n=48)
        if sweep:
            m=bpy.data.materials.new('suhintas'); m.use_nodes=True; t=m.node_tree; n=t.nodes; L=t.links.new; b=n['Principled BSDF']; b.inputs['Base Color'].default_value=(*lin('#62b6e8'),1); b.inputs['Roughness'].default_value=.5
            at=n.new('ShaderNodeAttribute'); at.attribute_name='a'; L(at.outputs['Fac'],b.inputs['Alpha'])
            for s in (0,180):
                me=bpy.data.meshes.new('s'); vs=[];fs=[];al=[]; N=48; bands=[(1.6,2.05),(2.2,3.1),(3.2,4.3)]
                for bi,(ra,rb) in enumerate(bands):
                    ln=62-bi*4+ (12 if bi==1 else 0)
                    for i in range(N+1):
                        a=math.radians(bar+s+4+ln*i/N); base=len(vs); f=(1-i/N)**1.3*.95
                        w=(rb-ra)*(.5)*(1-.55*i/N); mid=(ra+rb)/2
                        vs+= [((mid-w)*math.cos(a),(mid-w)*math.sin(a),z+.028),((mid+w)*math.cos(a),(mid+w)*math.sin(a),z+.028)]; al+=[f,f]
                        if i<N: fs.append((base,base+1,base+3,base+2))
                me.from_pydata(vs,[],fs); at=me.attributes.new('a','FLOAT','POINT'); at.data.foreach_set('value',al); add('suhintas',me,m=m)
        # kábel hátul
        tube('kabel',[(3.5,5.7,1.1),(4.2,7.2,.9),(6.5,8.2,.25),(9,9.5,.2),(12,13,.2)],.17,P['RUB'])

def objective(P,L,r,bands,label=None,**k):
    """Objektív, a csúcsa -z felé."""
    with grp('objektiv',**k):
        lathe('foglalat',[(0,0),(r*1.0,0),(r*1.0,-.3,.05),(r*.9,-.34),(r*.9,-.42),(r,-.46,.04),(r,-L*.62,.06),(r*.82,-L*.72,.08),(r*.82,-L*.8,.05),(r*.6,-L*.93,.1),(r*.55,-L,.05),(0,-L)],P['ST'],n=64)
        for z,c in bands: lathe('sav',[(r*1.0,z),(r*1.025,z,.02),(r*1.025,z-.16,.02),(r*1.0,z-.16)],P[c],n=64)
        ticks('recez',r*.97,r*1.02,-.16,40,.05,P['ST2'],h=.24)
def mikroszkop(P,down=0.0):
    """Mikroszkóp = Prés. +x az eleje."""
    X=1.7
    with grp('mikroszkop'):
        for x in (-3.6,4.6):
            for y in (-2.7,2.7): lathe('lab',[(0,0),(.6,0,.08),(.5,.35),(0,.35)],P['RUB'],loc=(x,y,0))
        slab('talp0',10.6,7.4,.4,2.7,.12,P['B2'],loc=(.5,0,.25))
        stack('talp',rr(11,7.8,3.0,16),[(.2,.6),(0,.66,.06),(0,1.75,.5),(.7,1.75)],P['W'],loc=(.5,0,0))
        stack('talpbetet',rr(4.6,5.2,1.6,16),[(.05,1.7),(0,1.76),(0,1.8,.03),(.06,1.8)],P['B1'],loc=(X+.55,0,0))
        # megvilágító
        lathe('lampahaz',[(0,1.75),(1.55,1.75),(1.55,2.05,.08),(1.35,2.12,.05),(1.35,2.55,.1),(1.1,2.62,.04),(0,2.5)],P['W'],loc=(X,0,0)); ticks('lamparecez',1.33,1.4,2.32,48,.07,P['B2'],h=.26,loc=(X,0,0))
        lathe('lencse',[(0,2.78),(.6,2.7),(1.05,2.52)],P['LAMP'],loc=(X,0,0))
        # kar
        arm=[(-4.5,1.2),(-5.1,5.6,4),(-4.4,11.6,2.6),(-1.6,12.9,2),(X+1.5,12.9,.5),(X+1.5,11.1,.5),(-.2,10.7,1.4),(-1.7,9.2,1.8),(-2.35,6.4,4),(-1.4,1.2)]
        sil('kar',[(arm,False)],2.7,.42,P['W'],rot=(90,0,0))
        inner=[(-3.95,2.5,.6),(-4.35,5.8,4),(-3.7,11.0,2),(-1.4,12.1,1.4),(.2,12.1,.3),(.2,11.55,.3),(-1.0,11.3,1.2),(-2.5,9.6,1.8),(-3.0,6.4,4),(-2.35,2.5,.6)]
        sil('karbetet',[(inner,False)],2.82,.05,P['B1'],rot=(90,0,0))
        # élesség-gombok
        for s in (-1,1):
            with grp('elesseg',loc=(-3.35,s*1.38,4.7),rot=(90 if s<0 else -90,0,0)):
                lathe('tarcsa',[(0,0),(1.45,0),(1.45,.14,.05),(0,.14)],P['ST2']); knob(P,1.2,.8,teeth=26,mark=False); 
                with grp('fin',loc=(0,0,.8)): knob(P,.68,.75,teeth=16,m=P['B2'],cap=P['W'],mark=False)
        # sín és asztaltartó
        boxes('sin',[(-1.72,0,6.0,.35,1.5,6.2)],P['ST'],bev=.05); boxes('fogasléc',[(-1.52,0,3.4+i*.2,.1,.7,.09) for i in range(26)],P['ST2'])
        sil('konzol',[([(-2.2,4.0,.2),(-2.2,5.6,.2),(-.9,5.55,.2),(.6,4.4,.3),(.6,4.0,.1)],False)],2.0,.12,P['W2'],rot=(90,0,0))
        # kondenzor
        lathe('kondenzor',[(0,3.2),(.7,3.2),(1.0,3.5,.08),(1.0,3.6,.05),(1.25,3.65,.05),(1.25,4.14,.05),(0,4.14)],P['ST'],loc=(X,0,0)); lathe('kondgyuru',[(1.26,3.75),(1.34,3.75,.04),(1.34,3.98,.04),(1.26,3.98)],P['B2'],loc=(X,0,0))
        tube('iriszkar',[(X+1.2,-.4,3.5),(X+2.0,-.8,3.45)],.07,P['ST'],smooth=False); ball('iriszgomb',.17,P['INK'],loc=(X+2.05,-.83,3.45),seg=20)
        # tárgyasztal
        T=4.55
        slab('asztal',8.0,7.0,.42,.9,.12,P['W'],loc=(X,0,T-.42)); stack('asztalcsik',rr(8.06,7.06,.93),[(0,T-.3),(0,T-.18)],P['B2'],loc=(X,0,0),ang=30) 
        ring('fenyablak',1.3,1.45,T,P['ST2'],loc=(X,0,0)); lathe('fenykorong',[(0,T+.012),(1.3,T+.012)],P['LAMP'],loc=(X,0,0))
        boxes('racsv',[(X-3.4+i*.4,-2.95,T+.006,.03,.18 if i%5 else .34,.012) for i in range(18)],P['B3'])
        # tárgylemez
        with grp('lemez',loc=(X,.0,T+.03),rot=(0,0,0)):
            slab('uveglap',6.6,3.0,.16,.12,.04,P['G2']); slab('matt',1.1,2.96,.17,.12,.04,P['W2'],loc=(-2.72,0,.0)); text('13/B',.42,P['INK'],loc=(-2.72,0,.18),rot=(0,0,90),ex=.004)
        for s in (-1,1):
            with grp('leszorito',loc=(X+s*2.6,2.55,T)):
                cyl('csap',.3,.42,P['ST'],b=.06); sil('rugo',[([(-.16,.2,.15),(.16,.2,.15),(.12,-2.3,.12),(-.12,-2.3,.12)],False)],.09,.03,P['ST'],loc=(0,0,.3),rot=(3,0,s*10))
        # asztalmozgató
        with grp('xy',loc=(X+2.9,-2.4,T-.42)):
            for z,r in ((-1.0,.42),(-1.85,.34)): stack('tarcsa',knurl(r,22,.05),[(.05,z),(0,z+.05,.03),(0,z+.6,.05),(.05,z+.65)],P['B2'] if r>.4 else P['W'],ang=50)
            cyl('tengely',.13,1.9,P['ST'],loc=(0,0,-1.85))
        # fej, revolver, objektívek
        lathe('fejgyuru',[(0,10.6),(1.75,10.6,.1),(1.75,11.2,.1),(0,11.2)],P['B2'],loc=(X-.1,0,0))
        with grp('revolver',loc=(X-.1,0,10.65),rot=(0,0,0)):
            lathe('fel',[(0,0),(1.62,0,.05),(1.62,-.3,.1),(1.2,-.85,.5),(0,-1.0)],P['ST'],n=80); ticks('rev',1.6,1.66,-.15,60,.06,P['ST2'],h=.2)
            for a in (100,220): 
                with grp('f',rot=(0,0,a)): objective(P,1.7,.46,[(-.7,'B2' if a==100 else 'B3')],loc=(1.05,0,-.45),rot=(0,-38,0))
        # a présfej
        with grp('presfej',loc=(X,0,9.9-down)):
            lathe('kopeny',[(0,.4),(.62,.4),(.62,-.2),(0,-.2)],P['ST'],n=64)
            lathe('henger',[(0,0),(1.02,0,.08),(1.02,-.95,.05),(.95,-1.0),(.95,-1.08),(1.02,-1.13,.05),(1.02,-1.5,.12),(.8,-1.66,.05),(0,-1.66)],P['W'],n=80)
            lathe('sav',[(1.02,-.62),(1.05,-.62,.02),(1.05,-.84,.02),(1.02,-.84)],P['B2'],n=80); text('40x',.36,P['INK'],loc=(0,-1.025,-1.31),rot=(90,0,0),ex=.01)
            o=lathe('talp',[(0,-1.62),(1.5,-1.62,.1),(1.72,-1.78,.05),(1.72,-2.12,.08),(1.5,-2.2,.04),(0,-2.2)],P['CER'],n=96)
            multimat(o,[P['CER'],P['INK']],lambda c: 1 if (c.z<-1.79 and math.hypot(c.x,c.y)>1.70 and int((math.degrees(math.atan2(c.y,c.x))+360+ (c.z+1.95)*0)//22.5)%2==0) else 0)
            lathe('lencse',[(0,-2.27),(.7,-2.25),(1.0,-2.19)],P['B3'])
        # kétszemes fej
        lathe('nyak',[(0,12.8),(1.35,12.8),(1.35,13.1),(1.5,13.15,.05),(1.5,13.4,.08),(0,13.4)],P['ST'],loc=(X-.6,0,0))
        with grp('feje',loc=(X-.6,0,13.35)):
            sil('prizma',[([(-1.9,0,.6),(1.6,0,.7),(1.9,1.5,.9),(.6,2.5,.9),(-1.0,2.6,.8),(-2.3,1.2,.8)],False)],3.4,.36,P['W'],rot=(90,0,0))
            sil('prizmabetet',[([(-1.3,.5,.3),(1.2,.5,.4),(1.4,1.4,.6),(.4,2.0,.5),(-.8,2.1,.4),(-1.75,1.15,.3)],False)],3.5,.04,P['B1'],rot=(90,0,0))
            for s in (-1,1):
                with grp('okular',loc=(-1.1,s*.92,1.6),rot=(0,-48,0)):
                    lathe('cso',[(0,0),(.62,0),(.62,1.9,.05),(.74,1.95,.05),(.74,2.5,.08),(.66,2.55),(.66,2.75),(.86,2.8,.06),(.92,3.35,.1),(.6,3.35,.05),(.5,3.2),(0,3.2)],P['W'],n=64)
                    lathe('gumi',[(.87,2.86),(.95,2.86,.04),(1.0,3.4,.1),(.62,3.4,.05),(.62,3.3)],P['B2'],n=64); lathe('okularlencse',[(0,3.32),(.6,3.26)],P['B3'],n=48)
        text('SK-40',.5,P['B3'],loc=(-3.35,-1.42,8.2),rot=(90,-83,0),ex=.01)

def merleg(P,tilt=13,extra=None):
    """Kétkarú mérleg = Két kosár. A `tilt` pozitív: a jobb oldal süllyed."""
    H=10.6; half=5.3; hang=4.7; a=math.radians(tilt)
    with grp('merleg'):
        for x in (-3.9,3.9):
            for y in (-1.9,1.9):
                lathe('lab',[(0,0),(.62,0,.08),(.55,.18,.05),(.2,.2),(.2,.55),(0,.55)],P['ST'],loc=(x,y,0)); stack('csavar',knurl(.42,16,.05),[(.04,.24),(0,.28,.02),(0,.44,.02),(.04,.48)],P['B2'],ang=50,loc=(x,y,0))
        slab('talp0',9.8,5.6,.3,1.4,.1,P['B2'],loc=(0,0,.5)); stack('talp',rr(10.2,6.0,1.6,14),[(.15,.76),(0,.8,.05),(0,1.6,.4),(.55,1.6)],P['W'])
        # fiók és vízszintmérő
        with grp('fiok',loc=(0,-3.0,1.17),rot=(90,0,0)):
            stack('fiokelo',rr(3.6,.56,.14),[(0,-.05),(0,.05,.03),(.03,.05)],P['B1']); lathe('fogantyu',[(0,.04),(.1,.04),(.1,.14),(.17,.18,.04),(.17,.26,.05),(0,.28)],P['ST'],n=32)
        with grp('libella',loc=(3.4,-1.6,1.6)):
            lathe('perem',[(0,0),(.55,0),(.55,.12,.04),(.45,.14),(0,.05)],P['ST']); lathe('viz',[(0,.2),(.3,.17),(.45,.1)],P['LQ']); ball('buborek',.09,P['W'],seg=16,loc=(-.12,.03,.2))
        # oszlop
        lathe('oszlop',[(0,1.6),(1.5,1.6),(1.5,1.85,.1),(1.05,1.95,.1),(.92,2.4,.4),(.5,3.0,.8),(.46,8.6,.3),(.62,8.75,.05),(.62,8.95,.05),(.5,9.05,.05),(.5,9.7),(0,9.7)],P['W'],n=80)
        for z,r in ((1.9,1.4),(3.35,.56),(8.35,.53)): lathe('gyuru',[(r-.1,z-.09),(r,z-.09,.05),(r,z+.09,.05),(r-.1,z+.09)],P['B2'],n=64)
        # villa a csapágynak
        for s in (-1,1): sil('villa',[([(-.5,9.0,.1),(.5,9.0,.1),(.62,10.7,.6),(0,11.3,.6),(-.62,10.7,.6)],False)],.22,.06,P['W'],rot=(90,0,0),loc=(0,s*.62,0))
        # skála: ív a mutató alatt
        with grp('skala',loc=(0,-.72,H),rot=(90,0,0)):
            A=[math.radians(-90+x) for x in range(-30,31,3)]
            pts=[(5.55*math.cos(t),5.55*math.sin(t)) for t in A]+[(4.55*math.cos(t),4.55*math.sin(t)) for t in reversed(A)]
            sil('iv',[(pts,False)],.16,.05,P['CER']); ticks('osz',4.98,5.36,.09,21,.045,P['INK'],a0=-115,a1=-65,skip=lambda i:i%5==0); ticks('osz5',4.85,5.36,.09,5,.08,P['INK'],a0=-115,a1=-65)
            ticks('osz0',4.68,4.8,.09,1,.2,P['B3'],a0=-90,a1=-89) if False else None
        # gerenda
        with grp('gerenda',loc=(0,0,H),rot=(0,tilt,0)):
            out=[(-half-.35,-.28,.25),(-half-.35,.32,.25),(-half*.5,.75,2),(-.9,1.25,.8),(.9,1.25,.8),(half*.5,.75,2),(half+.35,.32,.25),(half+.35,-.28,.25),(.9,-.75,1.5),(-.9,-.75,1.5)]
            holes=[]
            for s in (-1,1):
                holes.append(([(s*1.15,-.28,.2),(s*1.15,.72,.2),(s*2.25,.45,.2),(s*2.25,-.15,.15)],False)); holes.append(([(s*2.6,-.1,.15),(s*2.6,.38,.15),(s*3.95,.18,.12),(s*3.95,-.02,.08)],False))
            sil('gerenda',[(out,False)]+holes,.62,.13,P['B2'],rot=(90,0,0))
            for s in (-1,1):
                lathe('csapagy',[(0,0),(1.0,0,.06),(1.0,.18,.08),(.7,.24,.05),(.62,.42,.1),(0,.46)],P['W'],loc=(0,s*.3,0),rot=(90 if s<0 else -90,0,0))
                screw(.2,P['ST'],P['INK'],loc=(s*4.6,-.32,.0),rot=(90,0,0))
            lathe('kozep',[(0,.72),(.36,.72),(.36,.9,.08),(0,.92)],P['INK'],rot=(90,0,0))
            # állítócsavarok
            for s in (-1,1):
                cyl('menet',.12,.9,P['ST'],loc=(s*(half+.3),0,0),rot=(0,90*s,0),b=.02,n=24); stack('anya',knurl(.34,14,.05),[(.04,0),(0,.05,.03),(0,.32,.04),(.04,.36)],P['W'],loc=(s*(half+.62),0,0),rot=(0,90*s,0),ang=50)
            # mutató
            sil('mutato',[([(-.17,-.5,.1),(.17,-.5,.1),(.035,-4.9,.02),(-.035,-4.9,.02)],False)],.1,.03,P['INK'],rot=(90,0,0),loc=(0,-.86,0))
            lathe('mutatoagy',[(0,0),(.36,0),(.36,.14,.05),(0,.14)],P['INK'],loc=(0,-.8,0),rot=(90,0,0))
        info={}
        for s,l in ((-1,'BAL'),(1,'JOBB')):
            ex=s*half*math.cos(a); ez=H-s*half*math.sin(a)
            with grp('kosar'+l,loc=(ex,0,ez)) as g:
                info[l]=g
                torus('szem',.3,.07,P['ST'],loc=(0,0,-.3),rot=(90,0,0),n=40); lathe('fej',[(0,-1.0),(.2,-1.0,.05),(.34,-.85,.08),(.2,-.6,.08),(0,-.58)],P['W'],n=40)
                R=2.55; zb=-hang
                for q in range(4):
                    t=math.radians((32,148,212,328)[q]); c,sn=math.cos(t),math.sin(t)
                    tube('rud',path3([(0.12*c,.12*sn,-.8),(R*.62*c,R*.62*sn,-1.15),(R*c,R*sn,-2.4),(R*c,R*sn,zb+.05)],1.0,8),.065,P['ST'],smooth=False,bres=4)
                    lathe('ful',[(0,zb-.05),(.16,zb-.05,.05),(.16,zb+.25,.08),(0,zb+.28)],P['ST'],n=24,loc=(R*c,R*sn,0))
                lathe('tal',[(0,zb-1.42),(.9,zb-1.42),(1.05,zb-1.3,.1),(2.1,zb-1.05,.9),(R-.02,zb-.1,.3),(R+.14,zb,.06),(R+.1,zb+.1,.05),(R-.06,zb+.06,.04),(R-.14,zb-.12,.3),(2.05,zb-.5,.5),(0,zb-.52)],P['W'],n=112)
                lathe('perem',[(R+.1,zb-.13),(R+.2,zb-.1,.05),(R+.2,zb+.1,.06),(R+.02,zb+.13,.04),(R-.02,zb+.06)],P['B2'],n=112); lathe('talalj',[(0,zb-1.55),(.85,zb-1.55,.05),(.95,zb-1.4),(0,zb-1.4)],P['B2'],n=64)
                lathe('belso',[(0,zb-.505),(1.9,zb-.49)],P['B1'],n=80)
                with grp('tabla',loc=(0,-R-.12,zb-.42),rot=(76,0,0)):
                    stack('lap',rr(1.9,.86,.22),[(0,-.25),(0,.08,.05),(.05,.08)],P['CER']); stack('keret',rr(1.76,.72,.16),[(0,.08),(0,.09)],P['INK']); stack('lap2',rr(1.66,.62,.13),[(0,.085),(0,.1)],P['CER']); text(l,.56,P['INK'],loc=(0,-.02,.1),font='tabla',ex=.012)
        return info,(H,half,hang,a)

def suly(P,**k):
    with grp('suly',**k):
        lathe('test',[(0,0),(.82,0,.1),(.82,.18,.05),(.78,.24,.04),(.78,1.05,.16),(.3,1.2,.12),(.24,1.35,.1),(.42,1.55,.12),(.36,1.78,.12),(0,1.82)],P['ST'],n=64); lathe('sav',[(.78,.3),(.795,.3),(.795,.42),(.78,.42)],P['B2'],n=64)
        stack('cimke',rr(1.06,.5,.12),[(0,-.3),(0,.05,.03),(.03,.05)],P['CER'],loc=(0,-.76,.72),rot=(90,0,0)); text('500 g',.33,P['INK'],loc=(0,-.815,.72),rot=(90,0,0),ex=.006)

def reaktor(P):
    """Lombik a melegítőkosárban = Túltöltött reaktor."""
    C=5.6; R=3.35
    with grp('reaktor'):
        for i in range(4):
            a=math.radians(45+90*i); lathe('lab',[(0,0),(.6,0,.08),(.5,.35),(0,.35)],P['RUB'],loc=(3*math.cos(a),3*math.sin(a),0))
        lathe('kosar0',[(0,.3),(3.9,.3,.1),(3.9,.7,.1),(0,.7)],P['B2'],n=128)
        lathe('kosar',[(0,.65),(4.05,.65,.1),(4.15,1.0,.2),(4.0,3.3,.6),(3.75,3.85,.2),(3.4,3.9,.15),(3.2,3.6,.3),(1,2.0),(0,2.0)],P['W'],n=128)
        lathe('kosarperem',[(3.2,3.62),(3.3,3.98,.12),(3.7,3.98,.12),(3.8,3.7)],P['B1'],n=128)
        lathe('ov',[(4.03,2.95),(4.09,2.95,.03),(4.05,3.2,.03),(3.98,3.2)],P['B2'],n=128)
        # kezelő
        with grp('kezelo',loc=(0,-4.1,1.85),rot=(88,0,0)):
            stack('lap',rr(4.6,1.5,.4),[(0,-.3),(0,.1,.06),(.06,.1)],P['B1'])
            knob(P,.45,.42,teeth=14,loc=(-1.55,0,.1),rot=(0,0,-110)); ticks('osz',.62,.72,.11,11,.035,P['INK'],a0=-50,a1=230,loc=(-1.55,0,0))
            stack('kij',rr(1.5,.7,.14),[(0,.05),(0,.16,.03),(.03,.16)],P['LCD'],loc=(0,.0,0)); text('99°',.52,P['GLOW'],loc=(0,-.01,.17),font='tabla',ex=.004)
            for i in range(3): cyl('led',.13,.1,P['GLOW'] if i<2 else P['INK'],b=.04,n=24,loc=(1.15+i*.42,.22,.08))
            for i in range(3): stack('gomb',rr(.3,.2,.06),[(0,.08),(0,.18,.03),(.03,.18)],P['W'],loc=(1.15+i*.42,-.25,0))
        # lombik
        def sph(r,z0,z1,n=26):
            t0=math.acos(max(-1,min(1,(z0-C)/r))); t1=math.acos(max(-1,min(1,(z1-C)/r))); return [(r*math.sin(t0+(t1-t0)*i/n),C+r*math.cos(t0+(t1-t0)*i/n)) for i in range(n+1)]
        nk=.95; zt=C+math.sqrt(R*R-(nk+.35)**2)
        lathe('lombik',sph(R,C-R,zt,40)+[(nk+.06,zt+.35),(nk,zt+.75),(nk,11.3),(nk+.05,11.45),(nk+.22,11.5,.08),(nk+.22,11.75,.08),(nk-.05,11.78)],P['G'],n=128)
        zl=C+.95; q=sph(R-.13,C-R+.13,zl,34); re=q[-1][0]
        lathe('le',q+[(re-.12,zl+.03,.04),(re*.75,zl+.0),(re*.4,zl+.1),(0,zl+.14)],P['LQ'],n=112)
        rnd=random.Random(4)
        for i in range(26):
            a=rnd.uniform(0,TAU); r=rnd.uniform(.2,2.6); rr_=rnd.uniform(.08,.3)
            ball('hab',rr_,P['LQ2'],seg=20,loc=(r*math.cos(a),r*math.sin(a),zl+.12+rr_*.3))
        for i in range(22):
            a=rnd.uniform(-2.6,-.5); z=rnd.uniform(C-1.6,zl-.3); r=math.sqrt(max(.1,(R-.3)**2-(z-C)**2)); ball('bub',rnd.uniform(.06,.17),P['W2'],seg=16,loc=(r*math.cos(a),r*math.sin(a),z))
        # arc
        with grp('arc'):
            for s,r,z,ln in ((-1,.98,.42,(.12,-1,-.38)),(1,.8,.55,(-.2,-1,-.42))):
                x=s*1.08; y=-math.sqrt((R-.25)**2-x*x-z*z); eyeball(P,r,iris='IRIS',look=ln,loc=(x,y,C+z))
                sil('szemoldok',[([(-1.0,-.05,.12),(-.9,.32,.15),(.9,.38,.15),(1.0,.0,.12)],False)],.34,.13,P['INK'],loc=(x*1.03,y-.42*r-.35,C+z+r*.93),rot=(78,s*17,s*12))
            mz=-1.12; my=-math.sqrt((R+.0)**2-mz*mz)
            with grp('szaj',loc=(0,my+.02,C+mz),rot=(70,0,0)):
                stack('ajak',rr(2.7,.98,.36),[(0,-.3),(0,.1,.1),(.12,.12)],P['INK'])
                for j,(y0,h) in enumerate(((.2,.34),(-.2,.34))):
                    for i in range(6):
                        w=.36; dx=-.98+i*.392; stack('fog',rr(w,h+(.03 if (i+j)%3==0 else 0),.09,6),[(0,.05),(0,.24,.08),(.07,.24)],P['TOOTH'],loc=(dx,y0,0),rot=(0,0,random.Random(i*7+j).uniform(-5,5)))
        # dugó, hőmérő, szelep
        lathe('dugo',[(0,11.4),(.86,11.4),(1.0,12.1,.1),(0,12.1)],P['B2'],n=64)
        tube('homero',[(-.3,0,8),(-.3,0,14.2)],.16,P['G2'],smooth=False); tube('higany',[(-.3,0,8),(-.3,0,13.3)],.07,P['INK'],smooth=False); boxes('homosz',[(-.3,-.165,12.4+i*.16,.2 if i%4 else .28,.01,.03) for i in range(11)],P['INK'])
        with grp('szelep',loc=(.42,0,12.1)):
            cyl('cso',.2,.9,P['ST'],b=.03,n=32); lathe('test',[(0,.5),(.42,.5,.08),(.42,1.0,.08),(.3,1.15,.05),(0,1.2)],P['ST'],n=48)
            tube('kiomlo',path3([(0,0,.75),(1.1,0,.75),(1.3,0,1.35)],.3),.17,P['ST'],smooth=False)
        # nyomásmérő a nyak oldalán
        with grp('manometer',loc=(0,-1.0,10.25),rot=(80,0,0)):
            cyl('szar',.2,.3,P['ST'],loc=(0,0,-.1)); lathe('haz',[(0,.1),(1.05,.1,.08),(1.15,.25,.05),(1.15,.55,.1),(.98,.6,.05),(.95,.5),(0,.5)],P['B2'],n=72); lathe('szamlap',[(0,.53),(.96,.53)],P['CER'],n=64)
            A=[math.radians(t) for t in range(-45,16,5)]; me=[(.82*math.cos(t),.82*math.sin(t)) for t in A]+[(.62*math.cos(t),.62*math.sin(t)) for t in reversed(A)]; sil('veszely',[(me,False)],.03,.004,P['INK'],loc=(0,0,.55))
            ticks('osz',.66,.84,.54,13,.035,P['INK'],a0=30,a1=225); sil('tu',[([(-.18,-.06,.02),(-.18,.06,.02),(.72,.015),(.72,-.015)],False)],.04,.01,P['INK'],loc=(0,0,.6),rot=(0,0,-18)); cyl('tutengely',.1,.12,P['INK'],loc=(0,0,.5),n=24,b=.03)
            text('BAR',.2,P['INK'],loc=(0,-.42,.54),ex=.004)

def felho(P,seed=1,n=9,r=.8,**k):
    m=mat('goz','#ffffff',.9,sss=.3,emit=.25); rnd=random.Random(seed)
    with grp('goz',**k):
        for i in range(n):
            t=i/n; ball('g',r*(.45+.55*math.sin(math.pi*(.15+.75*t)))*rnd.uniform(.8,1.1),m,seg=32,loc=(rnd.uniform(-.6,.6)*r+t*r*1.2,rnd.uniform(-.4,.4)*r,t*r*2.6))

def csoszem(P,n=4,**k):
    """Csőposta szemgolyókkal = Szemdekázás. Az alja z=0, felfelé nyúlik."""
    with grp('csoposta',**k):
        lathe('cso',[(1.18,.3),(1.18,16)],P['G'],n=80); None
        o=lathe('szajperem',[(1.1,0),(1.42,0,.08),(1.55,.12,.05)]+[(1.55,.12+.0),(1.55,.95,.06),(1.3,1.1,.08),(1.1,1.1),(1.1,0)],P['CER'],n=96)
        multimat(o,[P['CER'],P['INK']],lambda c: 1 if (math.hypot(c.x,c.y)>1.5 and int((math.degrees(math.atan2(c.y,c.x))+360)//22.5)%2==0) else 0)
        lathe('gallér',[(1.2,1.1),(1.42,1.15,.05),(1.42,1.45,.06),(1.2,1.5)],P['B2'],n=80)
        for z in (6.2,11.6): lathe('karmantyu',[(1.19,z),(1.4,z,.05),(1.4,z+.6,.05),(1.19,z+.6)],P['B2'],n=80); [screw(.1,P['ST'],P['INK'],loc=(1.4*math.cos(t),1.4*math.sin(t),z+.3),rot=(90,0,math.degrees(t)+90)) for t in (-2.2,-1.57,-.94)]
        looks=[(.1,-1,-.7),(.5,-1,.1),(-.6,-1,.0),(.1,-1,.5),(-.3,-1,-.3),(.6,-1,-.3)]
        for i in range(n): eyeball(P,1.02,iris=('IRIS','IRIS2','IRIS','IRIS2')[i%4],look=looks[i],loc=(0,0,.1+i*2.12 if i else -.12))

def emelo(P,w=7.6,d=6.6,h=2.6,**k):
    """Laboremelő (ollós)."""
    with grp('emelo',**k):
        slab('also',w,d,.35,.5,.1,P['W']); slab('felso',w,d,.35,.5,.1,P['W'],loc=(0,0,h-.35)); stack('felsocsik',rr(w+.05,d+.05,.52),[(0,h-.24),(0,h-.12)],P['B2'])
        hh=h-1.0; L=math.hypot(w-1.8,hh); a=math.degrees(math.atan2(hh,w-1.8))
        for y in (-d/2+.35,d/2-.35):
            for s,o in ((1,0),(-1,.17)):
                stack('kar',rr(L,.42,.2),[(.04,0),(0,.03,.02),(0,.13,.02),(.04,.16)],P['ST'] if s>0 else P['B2'],loc=(0,y+(.0 if y<0 else -.1)+o,h/2),rot=(90,-s*a,0))
            screw(.2,P['ST'],P['INK'],loc=(0,y-.17,h/2),rot=(90,0,0))
            for s in (-1,1):
                for z in (.5,h-.5): cyl('csap',.15,.5,P['ST'],loc=(s*(w/2-.9),y+.25,z),rot=(90,0,0),n=24)
        cyl('orso',.12,w+1.0,P['ST'],loc=(-w/2-.1,0,h/2),rot=(0,90,0),n=24)
        with grp('kerek',loc=(w/2+.7,0,h/2),rot=(0,90,0)): knob(P,.75,.5,teeth=14,mark=False)
def dobogo(P,r=1.75,h=3.0,**k):
    """Gumidugó mint dobogó."""
    with grp('dobogo',**k):
        lathe('dugo',[(0,0),(r*.86,0,.12),(r,h,.16),(0,h)],P['B2'],n=80); lathe('teto',[(0,h-.01),(r*.8,h-.01),(r*.78,h+.05,.03),(0,h+.05)],P['CER'],n=80)
        for z in (.35,.7,1.05): 
            q=r*(.86+.14*z/h); lathe('borda',[(q-.02,z-.06),(q+.05,z,.04),(q-.02,z+.06)],P['W'],n=80)
def ivek(P,pts,m,n=9,r0=.13):
    """Pontozott mozgásív."""
    for i,q in enumerate(pts): ball('pont',r0*(.35+.65*i/len(pts)),m,seg=16,loc=q)
