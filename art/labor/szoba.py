from props import *
def palyaszin():
    return dict(FAL=mat('csempe','#93c8e8',.22,coat=.5),FUGA=mat('fuga','#dfeff7',.8),FALF=mat('falfesték','#b4d8ec',.7),PAD=mat('pult','#eff5f8',.22,coat=.4),SZEK=mat('szekreny','#d9ebf5',.4))
def fal(P,Q,y=23,x0=-46,x1=46,ztop=13.6):
    s=4.6; g=.14; items=[]; nx=int((x1-x0)/s)+1; nz=3
    rnd=random.Random(3)
    def b(bm):
        for i in range(nx):
            for j in range(nz):
                bmesh.ops.create_cube(bm,size=1,matrix=Matrix.Translation((x0+i*s+s/2,y+rnd.uniform(-.015,.015),j*s+s/2-.2))@Matrix.Rotation(rnd.uniform(-.006,.006),4,'Z')@Matrix.Rotation(rnd.uniform(-.006,.006),4,'X')@Matrix.Diagonal((s-g,.5,s-g,1)))
    o=join_mesh('csempek',b,Q['FAL']); q=o.modifiers.new('b','BEVEL'); q.width=.12; q.segments=4; q.harden_normals=True
    boxes('fuga',[((x0+x1)/2,y+.2,6,x1-x0,.4,16)],Q['FUGA'])
    boxes('faltetele',[((x0+x1)/2,y+.25,ztop+20,x1-x0,.5,40)],Q['FALF'])
    slab('parkany',x1-x0,.9,.55,.12,.12,P['W'],loc=((x0+x1)/2,y,ztop))
def pult(P,Q,front=-15,back=22.8):
    d=back-front
    stack('pultlap',rr(100,d,1.2),[(.3,-1.6),(0,-1.5,.2),(0,0,.45),(.6,0)],Q['PAD'],loc=(0,(front+back)/2,0)); slab('hatperem',100,1.0,1.1,.2,.2,P['W'],loc=(0,back-.7,0))
def alatet(P,x,y,w,d,rot=0):
    """Vágólap-szerű szilikon alátét ráccsal."""
    m=mat('alatet','#bfe0f2',.55); m2=mat('alatetvonal','#eaf6fc',.6); m3=mat('alatetvonal2','#8cc6e6',.6)
    with grp('alatet',loc=(x,y,0),rot=(0,0,rot)):
        slab('lap',w,d,.16,.9,.06,m); z=.165; it=[]; it2=[]
        nx=int((w-2.4)//1); ny=int((d-2.4)//1); X=nx/2; Y=ny/2
        for i in range(nx+1): (it if i%5==0 else it2).append((-X+i,0,z,.05 if i%5==0 else .022,ny,.006))
        for j in range(ny+1): (it if j%5==0 else it2).append((0,-Y+j,z,nx,.05 if j%5==0 else .022,.006))
        boxes('racs',it,m2); boxes('racs2',it2,m2)
        tk=[(-X+i*.2,-Y-.14-(.08 if i%5==0 else 0),z,.022,.16 if i%5 else .32,.006) for i in range(nx*5+1)]; boxes('vonalzo',tk,m3)
        for i in range(0,nx+1): text(str(i),.3,m3,loc=(-X+i,-Y-.55,z),ex=.002)
def ablak(P,x,y,z,w,h):
    m=bpy.data.materials.new('eg'); m.use_nodes=True; n=m.node_tree.nodes; L=m.node_tree.links.new; n.clear()
    e=n.new('ShaderNodeEmission'); g=n.new('ShaderNodeValToRGB'); tc=n.new('ShaderNodeTexCoord'); sx=n.new('ShaderNodeSeparateXYZ'); o=n.new('ShaderNodeOutputMaterial')
    L(tc.outputs['Generated'],sx.inputs[0]); L(sx.outputs['Z'],g.inputs[0]); L(g.outputs[0],e.inputs[0]); L(e.outputs[0],o.inputs[0]); e.inputs[1].default_value=1.25
    g.color_ramp.elements[0].color=(1,1,1,1); g.color_ramp.elements[1].color=(.42,.75,.95,1); g.color_ramp.elements[1].position=.42
    with grp('ablak',loc=(x,y,z)):
        boxes('eg',[(0,.6,h/2,w,.1,h)],m)
        t=.8
        for a in ((0,0,h,w+t,1.3,t),(0,0,0,w+t,1.3,t),(-w/2,0,h/2,t,1.3,h),(w/2,0,h/2,t,1.3,h),(0,0,h/2,.5,1.0,h)): boxes('keret',[a],P['W'],bev=.14)
        slab('parkany',w+2.4,3.2,.5,.3,.15,P['W'],loc=(0,-1.0,-.75))
        for s in (-1,1):
            X=s*w/4; W=w/2-.75
            for i in range(24): boxes('redony',[(X,-.62,0,W,.6,.06)],P['W2'],bev=.02,loc=(0,0,3.3+i*.55),rot=(0,0,0))
            slab('redonyalj',W,.5,.3,.12,.06,P['W'],loc=(X,-.62,2.75))
            for q in (-.32,.32): tube('zsinor',[(X+q*W,-.95,2.8),(X+q*W,-.95,h)],.045,P['B2'],smooth=False)
        tube('huzo',[(w/4-1.0,-1.1,1.55),(w/4-1.0,-1.1,h)],.05,P['B2'],smooth=False); lathe('huzogomb',[(0,-.35),(.2,-.3,.08),(.13,.2,.05),(0,.25)],P['W'],loc=(w/4-1.0,-1.1,1.4),n=24)
def polc(P,x,y,z,w,d=4.6):
    slab('polc',w,d,.5,.35,.15,P['W'],loc=(x,y-d/2,z)); stack('polcel',rr(w+.04,d+.04,.37),[(0,z+.17),(0,z+.33)],P['B2'],loc=(x,y-d/2,0))
    for s in (-1,1):
        for q in (.42,): sil('konzol',[([(0,0,.05),(-d*.85,0,.1),(-d*.85,-.35,.2),(-.5,-2.6,.6),(0,-2.8,.1)],False)],.35,.08,P['ST'],loc=(x+s*w*q,y,z),rot=(90,0,90))
def befott(P,n,color,lid=True,fill=.35,r=1.75,h=5.0,lidpose=None,**k):
    """Alany üvege: szám és a játékos színe."""
    with grp('uveg%d'%n,**k):
        lathe('fal',[(0,.05),(r-.15,.05,.2),(r,.4,.3),(r,h-1.0,.5),(r*.82,h-.35,.3),(r*.82,h)],P['G'],n=80); lathe('talp',[(0,0),(r-.2,0,.1),(r-.05,.3,.1),(0,.22)],P['G2'],n=80)
        zl=.35+fill*(h-1.4); lathe('le',[(0,.3),(r-.2,.3,.2),(r-.09,.5,.2),(r-.09,zl,.03),(0,zl-.03)],P['LQ2'],n=72)
        lathe('szajkarika',[(r*.82-.05,h-.1),(r*.82+.12,h-.1,.05),(r*.82+.12,h+.12,.06),(r*.82-.05,h+.12)],P['G2'],n=72)
        with grp('cimke',loc=(0,-r-.02,h*.44),rot=(90,0,0)):
            def cur(name,w,hh,off,m):
                pts=[]; N=20; me=bpy.data.meshes.new(name); a=w/r; vs=[]; fs=[]
                for i in range(N+1):
                    t=-a/2+a*i/N
                    for v in (-hh/2,hh/2): vs.append(((r+off)*math.sin(t),v,(r+off)*math.cos(t)-r))
                    if i<N: b=2*i; fs.append((b,b+2,b+3,b+1))
                me.from_pydata(vs,[],fs); [setattr(p,'use_smooth',True) for p in me.polygons]; add(name,me,m=m)
            cur('papir',2.3,1.9,.03,P['CER']); 
            cur('szinsav',2.3,.5,.04,mat('alany%d'%n,color,.45)) 
            for o in PARENT[-1].children:
                if o.name.startswith('szinsav'): o.location=(0,.7,0)
            text(str(n),.95,P['INK'],loc=(0,-.22,.05),font='tabla',ex=.004)
        lp=lidpose or ((0,0,h+.12),(0,0,0))
        with grp('fedo',loc=lp[0],rot=lp[1]):
            stack('teto',knurl(r*.98,36,.05),[(.08,0),(0,.06,.04),(0,.75,.15),(.25,.85)],P['W'],ang=50); lathe('fedobetet',[(0,.84),(r*.62,.84),(r*.6,.92,.04),(0,.92)],P['B2'],n=64)
def fozopohar(P,r,h,fill,lq='LQ',rod=True,**k):
    with grp('fozopohar',**k):
        lathe('fal',[(0,0),(r-.1,0,.2),(r,.3,.2),(r,h-.25),(r+.16,h,.08)],P['G'],n=96)
        lathe('perem',[(r+.02,h-.05),(r+.18,h-.02,.04),(r+.16,h+.08,.04),(r+.02,h+.04)],P['G2'],n=96)
        zl=.15+fill*(h-.6); lathe('le',[(0,.12),(r-.2,.12,.15),(r-.09,.35,.1),(r-.09,zl,.04),(r-.25,zl-.04),(0,zl-.04)],P[lq],n=96)
        n=int((h-1.2)/.45)
        for i in range(n):
            z=.9+i*.45; w=.5 if i%2 else .85; me=bpy.data.meshes.new('o'); vs=[];fs=[]
            for q in range(9):
                t=math.radians(-100)+w/r*q/8; vs+=[((r+.015)*math.cos(t),(r+.015)*math.sin(t),z-.028),((r+.015)*math.cos(t),(r+.015)*math.sin(t),z+.028)]
                if q<8: fs.append((2*q,2*q+2,2*q+3,2*q+1))
            me.from_pydata(vs,[],fs); add('osztas',me,m=P['CER'])
            if i%2==0: text(str((i//2+1)*100),.36,P['CER'],loc=((r+.02)*math.sin(.42),-(r+.02)*math.cos(.42),z+.22),rot=(90,0,math.degrees(.42)),ex=.002)
        if rod: tube('bot',[(-r*.55,.2,.35),(r*1.05,-.1,h+2.4)],.13,P['G2'],smooth=False)
def erlenmeyer(P,s=1,lq='LQ',stop=True,**k):
    with grp('erlenmeyer',scale=s,**{a:b for a,b in k.items()}):
        lathe('fal',[(0,0),(2.1,0,.3),(2.2,.5,.3),(.72,4.2,.8),(.72,5.6),(.92,5.75,.06)],P['G'],n=96); lathe('le',[(0,.1),(2.0,.1,.25),(2.08,.5,.25),(1.47,2.1,.03),(1.3,2.06),(0,2.06)],P[lq],n=96)
        for i in range(5): boxes('o',[(-.1,-2.13+.36*(.3+i*.42)-.02,.85+i*.42,.7 if i%2==0 else .42,.02,.05)],P['CER'],rot=(0,0,0)) if False else None
        if stop: lathe('dugo',[(0,5.2),(.62,5.2),(.86,6.3,.1),(0,6.3)],P['B2'],n=48)
def kemcsotarto(P,n=6,levels=(.7,.45,.85,.3,.6,.5),**k):
    pit=1.5; W=n*pit+.5
    with grp('kemcsotarto',**k):
        slab('talp',W+.4,2.6,.4,.4,.12,P['W'])
        for z in (2.0,4.2):
            sil('lap',[([(-W/2,-1.0,.35),(W/2,-1.0,.35),(W/2,1.0,.35),(-W/2,1.0,.35)],False)]+[(circ(-W/2+.25+pit*(i+.5),0,.56),False) for i in range(n)],.28,.07,P['W'] if z>3 else P['B2'],loc=(0,0,z))
        for s in (-1,1):
            for y in (-.75,.75): cyl('oszlop',.13,4.3,P['ST'],loc=(s*(W/2-.02),y,.2),n=24)
            
        for i in range(n):
            with grp('kemcso',loc=(-W/2+.25+pit*(i+.5),0,.42)):
                q=[(.5*math.sin(t*math.pi/16),.5-.5*math.cos(t*math.pi/16)) for t in range(9)]
                lathe('fal',q+[(.5,5.9),(.62,6.0,.04)],P['G'],n=40); L=levels[i%len(levels)]; q2=[(a*.86,.06+b*.86) for a,b in q]; lathe('le',q2+[(.43,.5+L*4.4,.02),(0,.5+L*4.4)],P['LQ' if i%2==0 else 'LQ2'],n=40)
                if i in (1,4): lathe('dugo',[(0,5.7),(.44,5.7),(.6,6.05,.05),(.6,6.5,.12),(0,6.5)],P['B2'],n=32)
def spricni(P,**k):
    with grp('spricni',**k):
        m=mat('ldpe','#f3f9fc',.35,sss=.2)
        lathe('test',[(0,0),(1.5,0,.25),(1.6,.5,.3),(1.6,4.4,.9),(.8,5.5,.4),(.8,5.7),(0,5.7)],m,n=80); stack('kupak',knurl(.95,24,.05),[(.05,5.6),(0,5.65,.04),(0,6.4,.1),(.3,6.6)],P['B2'],ang=50); lathe('sav',[(1.6,1.6),(1.615,1.6),(1.615,3.2),(1.6,3.2)],P['B2'],n=80)
        text('H2O',.8,P['CER'],loc=(0,-1.63,2.4),rot=(90,0,0),font='tabla',ex=.02); tube('csor',path3([(0,0,6.4),(0,0,7.8),(-1.6,0,8.6),(-3.0,0,7.4)],.8),.16,P['W'],smooth=False,radii=None)
def petri(P,r=1.9,content=None,**k):
    with grp('petri',**k):
        lathe('talp',[(0,0),(r,0,.08),(r,.62,.03),(r-.07,.62,.03),(r-.08,.08),(0,.07)],P['G'],n=96)
        if content: lathe('agar',[(0,.09),(r-.1,.09),(r-.1,.26,.03),(0,.26)],P[content],n=80)
def ceruza(P,L=13,**k):
    with grp('ceruza',**k):
        def hexa(ins): return [((.42-ins)*math.cos(TAU*i/6+math.pi/6),(.42-ins)*math.sin(TAU*i/6+math.pi/6)) for i in range(6)]
        o=stack('test',hexa,[(0,1.3),(0,L)],P['B3']); b=o.modifiers.new('b','BEVEL'); b.width=.05; b.segments=3
        lathe('fa',[(.05,.25),(.13,.32),(.40,1.45),(0,1.5)],mat('fa','#f1dfc2',.6),n=48); lathe('hegy',[(0,0),(.055,.06,.03),(.135,.36),(0,.4)],P['INK'],n=32)
        lathe('gallér',[(0,L-.02),(.44,L-.02),(.44,L+.25,.03),(.41,L+.3),(.41,L+.4),(.44,L+.45,.03),(.44,L+.75),(0,L+.75)],P['ST'],n=48); lathe('radir',[(0,L+.7),(.41,L+.7),(.41,L+1.35,.2),(0,L+1.4)],P['W2'],n=48)
        text('SELEJTES KÍSÉRLETEK  HB',.3,P['CER'],loc=(0,-.372,L*.66),rot=(90,-90,0) if False else (90,90,0),ex=.004,space=1.1)
def jegyzet(P,**k):
    """Jegyzőkönyv SELEJT pecséttel."""
    pap=mat('papir','#fbfdfe',.75); blue=mat('pecset','#3f93cf',.6)
    with grp('jegyzet',**k):
        slab('mappa',9.6,12.4,.22,.5,.09,P['B2']); 
        for i in range(3): slab('lap',8.6,11.0,.03,.12,.01,pap,loc=(.02*i,-.25,.23+i*.035),rot=(0,0,(i-1)*.8))
        z=.345
        sil('csipesz',[([(-1.6,0,.3),(1.6,0,.3),(1.2,1.1,.4),(-1.2,1.1,.4)],False)],.35,.1,P['ST'],loc=(0,4.9,.45)); lathe('csipeszlyuk',[(.2,0),(.42,0,.05),(.42,.1,.05),(.2,.1)],P['INK'],loc=(0,5.6,.6),n=40)
        text('JEGYZŐKÖNYV',.8,P['INK'],loc=(-3.7,3.6,z),font='tabla',align='LEFT',ex=.003)
        for i in range(8): boxes('sor',[(-3.7+w/2+x,2.6-i*.72,z,w,.1,.006) for x,w in (((0,2.6),(3.0,1.6+(i*37%5)*.45)))],P['B1'])
        for i in range(8): boxes('kocka',[(3.5,2.6-i*.72,z,.42,.42,.006)],P['B2']); boxes('kocka2',[(3.5,2.6-i*.72,z+.002,.32,.32,.006)],pap)
        with grp('pecset',loc=(.2,-.7,z+.02),rot=(0,0,13)):
            stack('k',rr(6.6,2.1,.35),[(0,0),(0,.008)],blue); stack('k2',rr(6.2,1.7,.25),[(0,.006),(0,.013)],pap); text('SELEJT',1.75,blue,loc=(0,-.04,.016),font='tabla',ex=.002,space=1.06)
def gemkapocs(P,m=None,**k):
    with grp('gemkapocs',**k):
        pts=path3([(-.5,-1.0,0),(-.5,1.3,0),(.5,1.3,0),(.5,-1.6,0),(-.25,-1.6,0),(-.25,.9,0),(.25,.9,0),(.25,-.9,0)],.28,8); tube('g',pts,.075,m or P['ST'],smooth=False)
def periodus(P,Q,y,**k):
    """Periódusos rendszer, középen az Se elemmel."""
    with grp('tabla',**k):
        slab('lap',21,13.5,.3,.5,.1,P['W'],rot=(90,0,0)); rows=[(0,17),(0,1,12,13,14,15,16,17),(0,1,12,13,14,15,16,17)]+[tuple(range(18))]*3
        a=[];b=[];c=[]
        for r,cs in enumerate(rows):
            for q in cs:
                if (r,q) in ((3,15),): continue
                L=(a if q in(0,1) or (q==17) else b if 2<=q<=11 else c); L.append((-9.4+q*1.106,-.35,4.6-r*1.35,.98,.1,1.22))
        for r in range(2):
            for q in range(14): b.append((-7.0+q*1.106,-.35,-4.1-r*1.35,.98,.1,1.22))
        boxes('e1',a,P['B2'],bev=.05); boxes('e2',b,Q['SZEK'],bev=.05); boxes('e3',c,P['B1'],bev=.05)
        with grp('se',loc=(-9.4+15*1.106,-.75,4.6-3*1.35)):
            slab('kocka',2.0,2.4,.35,.2,.08,P['B3'],rot=(90,0,0)); text('Se',1.35,P['CER'],loc=(0,-.36,-.08),rot=(90,0,0),ex=.01); text('34',.38,P['CER'],loc=(-.62,-.36,.85),rot=(90,0,0),ex=.01)
        text('A SELEJTEK PERIÓDUSOS RENDSZERE',.62,P['B3'],loc=(-1.6,-.33,5.75),rot=(90,0,0),ex=.01) if False else None
