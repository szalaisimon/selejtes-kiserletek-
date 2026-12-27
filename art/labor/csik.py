"""Trutyicsík: bonctálca felülről. Zománcos tálca, benne kockás szilikonpárna: ezen csúszkálnak a kígyós játékban.

Futtatás: .venv-blender/bin/python art/labor/csik.py proba|kesz|jatek [próbaszélesség]   (alapból próbakép)
`jatek`: a játék háttere (public/models/labor/csik.webp). Mozgó rész nincs, ezért glb sem kell: a csíkot és a cseppeket a játék maga építi.
A pálya mérete: a tálca belső fala FALX x FALY, a src/minigames/csik/state.ts HALF_X, HALF_Z ennél 0,75-tel kisebb.
"""
from lib import *; import lib
from props import *
from hatter import *
from szinek import *
CLR=['#e5231f','#1f62e8','#f0b41c','#1fae4b','#8a35e0','#f0701c']
HALF,HEIGHT=.42,.24
FALX,FALY,SAROK=14.6,8.3,2.3     # a tálca belső fala és a sarka
ASZT=-.42                                 # a boncasztal lapja (a párna teteje z=0)
# Játékállás a próbaképhez: x, z, irány, kiesett-e; és a csíkok pontjai
HELYEK=[(9.1,5.3,2.52,False),(-9.3,3.65,.24,False),(5,1.04,-1.07,False),(8.35,2.16,-1.5,True),(-4.1,-.7,.98,False),(1,-5.5,1.6,False)]
CSIKOK=[[[(4.3,5.7),(4.9,5.5),(5.6,5.4),(6.2,5.6),(6.8,5.9),(7.5,6.1),(8.1,6.2),(8.7,5.8),(9.1,5.3)]],
        [[(-10.6,-.6),(-10.8,.1),(-11.1,.6),(-10.9,1.3),(-10.7,1.9),(-10.3,2.5),(-9.8,3.0),(-9.4,3.5)]],
        [[(7.6,-2.2),(7.3,-1.6),(6.8,-1),(6.4,-.2),(5.9,.4),(5.1,1.0)]],[],
        [[(-9.5,-.1),(-9.3,-.7),(-8.7,-1.0),(-8.1,-1.1),(-7.5,-.9),(-6.8,-.8),(-6.2,-.7),(-5.7,-1.0),(-5.1,-1.2),(-4.3,-.9)]],[[(-2,-5.2),(-1,-5.6),(0,-5.4),(1,-5.5)]]]

def szines(i):
    c=lin(CLR[i]); f=lambda k,w:tuple(min(1,a*k*(1-w)+w) for a in c)
    s=.78 if i==2 else .6; return liquid(f'trutyi{i}',f(1.0,.05),f(s,.01),.94,rough=.1,emit=.12)
def sima(pts,ds=.13):
    """Sima görbe a pontokon át, egyenletes lépésekkel."""
    P=[Vector(p) for p in pts]; P=[P[0]*2-P[1]]+P+[P[-1]*2-P[-2]]; o=[]
    for a,b,c,d in zip(P,P[1:],P[2:],P[3:]):
        n=max(2,int((c-b).length/.05))
        for k in range(n): t=k/n; o.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    o.append(P[-2]); ki=[o[0]]; s=0
    for a,b in zip(o,o[1:]):
        s+=(b-a).length
        if s>=ds: ki.append(b); s=0
    return ki
def trutyi(i,pts,seed=0):
    """Egy csíkszakasz: a játék keresztmetszetével (0,84 széles, 0,24 magas), lekerekített véggel, apró buborékokkal."""
    m=szines(i); p=sima(pts); n=14; rings=[]; rnd=random.Random(seed); s=0; L=len(p)
    def gy(c,d,w):
        nx=Vector((-d.y,d.x)); r=[]
        for j in range(n+1):
            a=math.pi*j/n; x=math.cos(a); h=max(0,math.sin(a))**.72; r.append((*(c+nx*x*HALF*w*(1+.07*(1-h))),.012+h*HEIGHT*min(1,w)))
        return r
    irany=lambda k:(p[min(L-1,k+1)]-p[max(0,k-1)]).normalized()
    for k in range(6): f=1-k/6; rings.append(gy(p[0]-irany(0)*HALF*f,irany(0),math.sqrt(max(.0,1-f*f))+.02))
    for k in range(L):
        if k: s+=(p[k]-p[k-1]).length
        rings.append(gy(p[k],irany(k),1+.09*math.sin(s*2.7)*math.sin(s*.9)+.03*math.sin(s*5.1+seed)))
    for k in range(1,7): f=k/6; rings.append(gy(p[-1]+irany(L-1)*HALF*f,irany(L-1),math.sqrt(max(.0,1-f*f))+.02))
    loft('csik',rings,m,ang=70)
    b=mat(f'buborek{i}',tuple(min(1,a*.6+.4) for a in lin(CLR[i])),.1,coat=.8)
    for _ in range(int(L*.13/1.1)):
        k=rnd.randrange(L); d=irany(k); o=rnd.uniform(-.24,.24); r=rnd.uniform(.03,.075); c=p[k]+Vector((-d.y,d.x))*o; ball('bub',r,b,seg=14,loc=(c.x,c.y,HEIGHT*(1-(o/HALF)**2)**.5+.005))
def tocsa_halo(m,seed=1,name='tocsa'):
    """Egységnyi sugarú, egységnyi magas tócsa: a játék (1,5; 0,3; 1,5)-re méretezi."""
    rnd=random.Random(seed); nyul=[(TAU*(i+rnd.uniform(-.25,.25))/9,rnd.uniform(.10,.34),rnd.uniform(.13,.2)) for i in range(9)]; N=q(144,72); R=q(12,6)
    def r(a): return .8+max(h*math.exp(-(((a-c+math.pi)%TAU-math.pi)/w)**2) for c,h,w in nyul)
    rings=[]
    for k in range(R+1):
        t=math.pi/2*k/R; f=math.cos(t)**.55 if k<R else .001; rings.append([(r(TAU*i/N)*f*math.cos(TAU*i/N),r(TAU*i/N)*f*math.sin(TAU*i/N),math.sin(t)**.9) for i in range(N)])
    loft(name,rings,m,ang=80)
    for c,h,w in nyul[::2]: d=1.05+h+rnd.uniform(.05,.2); s=rnd.uniform(.05,.1); cs('csepp',[(0,.62),(s*.7,.5,.1),(s,0)],m,n=24,loc=(d*math.cos(c),d*math.sin(c),0))

def bonctalca(P):
    """A pálya: zománcos tálca, benne a kockás párna."""
    PAR=mat('parna','#eef7fb',.42,coat=.2); V1=mat('parnavonal','#d3e8f4',.6); V2=mat('parnavonal2','#b2d8ee',.6); V3=mat('parnajel','#7fc0e6',.6)
    O=.46; g=rr(2*(FALX+O),2*(FALY+O),SAROK,q(12,3))
    loft('talca',[[(x,y,z) for x,y in g(i)] for i,z in fillet([(1.4,ASZT),(.5,ASZT,.15),(.18,.55,.2),(.02,.9,.05),(.0,1.02,.09),(.16,1.12,.12),(.5,1.06,.12),(O,.85,.1),(O,-.1),(2,-.1)],q(6,2))],P['CER'])
    loft('perem',[[(x,y,z) for x,y in g(i)] for i,z in fillet([(.12,.80),(-.05,.86,.07),(-.07,1.08,.12),(.12,1.19,.1),(.3,1.15)],q(6,3))],P['B3'],cap=False)
    lap('parna',2*FALX-.06,2*FALY-.06,.3,.45,.04,PAR,loc=(0,0,-.3))
    X,Y=14,8; boxes('racs',[(x,0,.003,.03,2*Y,.006) for x in range(-X,X+1) if x%4]+[(0,y,.003,2*X,.03,.006) for y in range(-Y,Y+1) if y],V1); boxes('racs4',[(x,0,.004,.05,2*Y,.006) for x in range(-X,X+1,4)]+[(0,0,.004,2*X,.05,.006)],V2)
    boxes('beosztas',[(-X+i*.2,-Y+(.16 if i%5 else .24),.006,.035,.32 if i%5 else .48,.006) for i in range(1,10*X)]+[(-X+(.16 if i%5 else .24),-Y+i*.2,.006,.32 if i%5 else .48,.035,.006) for i in range(1,10*Y)],V2)
    for i in range(1,2*X): text(str(i),.34,V3,loc=(-X+i,-Y+.72,.008),font='tabla',ex=0)
    for i in range(1,2*Y): text(str(i),.34,V3,loc=(-X+.78,-Y+i,.008),font='tabla',ex=0)
def lepedo(P,w=84,d=56,z=ASZT):
    """Kivasalt műtőslepedő: a hajtogatás éles rácsa és lágy hullám. A háló csak a hajtásoknál sűrű."""
    m=mat('lepedo','#c8e9dc',.92); KX,KY=[-34.6,-24.9,-15.4,15.1,24.8,34.4],[-19.4,-9.3,9.0,19.2]
    def osztopont(L,K,ds):
        o={round(-L/2+i*ds,3) for i in range(int(L/ds)+1)}|{L/2}
        for k in K: o={v for v in o if abs(v-k)>.5}|{k+e for e in (-.5,-.3,-.16,-.07,0,.07,.16,.3,.5)}
        return sorted(o)
    X,Y=osztopont(w,KX,.9 if Q[0]>=1 else 2),osztopont(d,KY,.9 if Q[0]>=1 else 2); g=lambda v,K:max([0]+[1-(abs(v-k)/.3)**.8 for k in K if abs(v-k)<.3]); bm=bmesh.new()
    vs=[[bm.verts.new((x+.05*math.sin(y*.7),y+.05*math.sin(x*.5),z-.1+.07*noise.noise(Vector((x*.11,y*.11,3)))+.15*g(x,KX)+.15*g(y,KY))) for y in Y] for x in X]
    for a,b in zip(vs,vs[1:]):
        for i in range(len(Y)-1): bm.faces.new((a[i],b[i],b[i+1],a[i+1]))
    me=bpy.data.meshes.new('lepedo'); bm.to_mesh(me); bm.free(); finish(me,80); add('lepedo',me,m=m)
def eszkozok(P):
    """Rendben kirakott boncszerszámok a tálca körül."""
    z=ASZT+.03
    csipesz(P,9.5,loc=(-16.9,1.4,z),rot=(0,0,4)); szike(P,9,loc=(-18.9,1.0,z),rot=(0,0,-3))
    # jobb oldal, kifelé haladva (a széles ablakban a távolabbiak is látszanak)
    szike(P,9.5,loc=(16.9,3,z),rot=(0,0,180)); fecskendo(P,.35,6.4,loc=(17,-5.2,z),rot=(0,0,3),scale=.92); szemgolyo(P,.62,(-.5,-.4,.9),loc=(16.6,-8.75,z))
    csipesz(P,10.5,loc=(19.2,3.6,z),rot=(0,0,180)); ollo(P,11.5,loc=(22.2,3.4,z),rot=(0,0,180),erfogo=True,nyil=12); ollo(P,12,loc=(26,3.2,z),rot=(0,0,180),nyil=20); vattauveg(valt(P,B2='vanilia'),loc=(22.9,-7.5,z)); reagens(valt(P,LQ2='le_barack',B2='barack'),'ECET','(TALÁN)',loc=(28.4,-7,z)); erlenmeyer(valt(P,LQ='le_levendula',B2='levendula'),1,loc=(30.4,3,z))
    # hátul
    kemcso(valt(P,LQ='le_barack',B2='barack'),.55,'LQ',True,loc=(12.6,10.35,z+.5),rot=(0,-90,3),scale=.9); gumidugo(valt(P,B2='vanilia'),.55,loc=(4.9,10.4,z)); gumidugo(valt(P,B2='levendula'),.46,loc=(3.4,10.65,z+.45),rot=(90,0,35)); csipesz(P,8.4,5,loc=(-2.4,10.35,z),rot=(0,0,-88)); szemgolyo(P,.7,(.35,-.7,.7),loc=(-8.6,10.45,z)); gombostu(valt(P,B3='korall2'),'B3',2.4,loc=(-10.6,10.35,z),rot=(14,20,0),scale=.7); gombostu(P,'W',2.4,loc=(-11.5,10.55,z),rot=(10,-16,0),scale=.7); petriallo(valt(P,LQ='le_barack',LQ2='le_levendula',B1='barack1',B2='korall'),3,1.6,loc=(-14.2,11.25,z)); vesetal(P,'szemek',loc=(-22,9.35,z),rot=(0,0,60)); jegyzet(P,cim='BONCJEGYZÉK',loc=(-25,-4.65,z),rot=(0,0,10),scale=.9)
    # elöl
    barca(valt(P,B2='korall',B1='vanilia1'),'SELEJT 7','TRUTYI',loc=(-9.7,-10.01,z+1.0),rot=(55,0,0),scale=.74); gemkapocs(P,loc=(-3,-10.15,z),rot=(0,0,84),scale=.7); ceruza(valt(P,B3='vanilia2'),7.4,loc=(6.2,-10.17,z),rot=(0,0,1),scale=.88); tucerna(valt(P,B2='levendula',B1='levendula'),loc=(-14.4,-10.1,z),rot=(0,0,-16),scale=.56)
def allas(P):
    """A játékállás: csíkok, tócsák, figurák, pontosan úgy elforgatva, ahogy a view.ts teszi."""
    with grp('csik_allas'):
        for i,T_ in enumerate(CSIKOK):
            for k,s in enumerate(T_): trutyi(i,[(x,-z) for x,z in s],i*10+k)
    for i,(x,z,a,ki) in enumerate(HELYEK):
        yaw=(.35 if a>0 else -.35) if ki else a; t=-1.4 if ki else 1.4; lie=math.sin(t); f=1.14 if ki else 1
        if ki:
            with grp('csik_tocsa',loc=(x,-z,.012),rot=(0,0,i*75),scale=(1.5,1.5,.3)): tocsa_halo(szines(i),seed=i+1)
        character(i,'Hit' if ki else 'Dash',.55 if ki else (.2+.17*i)%1,(x-math.sin(yaw)*lie*1.1,-(z-math.cos(yaw)*lie*1.1),.55*abs(lie)),rotz=math.degrees(yaw),scale=(f,2-f,f),tilt=(math.degrees(t),0))
def epit(kep_=True):
    S=reset(); lib.S=S; P=hpal(); lepedo(P); bonctalca(P); eszkozok(P)
    if kep_: allas(P)
    return S,P
def nezet():
    laborfeny(); area((3,9,34),(0,0,0),9,3200,'#f4fbff'); jatekkamera(0,0,-.75,30.4,17.1,66,16,tavol=1.1)
if __name__=='__main__':
    mod=sys.argv[1] if len(sys.argv)>1 else 'proba'
    if mod=='jatek':
        w=int(sys.argv[2]) if len(sys.argv)>2 else 0; epit(False); nezet()
        # a szerszámok maguktól mozgo() részek, de itt egyik sem mozdul: mind a képbe kerül
        jatekba('csik',sut={e['mozgo'] for e in lib.S.objects if e.get('mozgo')},mit=('lap',),**(dict(szeles=w,spp=10) if w else {}))
    else:
        epit(); nezet(); kep('csik',kesz=mod=='kesz')
