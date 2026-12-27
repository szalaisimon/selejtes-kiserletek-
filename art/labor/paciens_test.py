"""A Páciens teste: távolságmezőből (SDF) összeolvasztott izmos test, külön bőrszínekkel, rongyokkal, varratokkal. Alaprajz: hanyatt fekszik, fej jobbra, láb balra, z felfelé. A paciens_modell.py ebből készíti a játék modelljét.
Kell hozzá scikit-image és scipy: PACIENS_PYLIB=<mappa>."""
import sys,math,os; sys.path.insert(0,os.environ.get('PACIENS_PYLIB',''))
import bpy
import numpy as np
from skimage.measure import marching_cubes
from scipy.ndimage import map_coordinates,gaussian_filter
ITT=os.path.dirname(os.path.abspath(__file__))
A_=np.array; LO=A_([-47.,-29.,-6.]); HI=A_([41.,27.,17.])
def V(*a): return np.array(a,float)
# --- fej helyi rendszere: X az arc jobb oldala (a kép alja felé), Y a fejtető, Z kifelé az arcból
TH=math.radians(52); FK=V(21.6,9.4,6.4); DOL=math.radians(16)
UPv=V(math.cos(TH),math.sin(TH),0); XV=V(math.sin(TH),-math.cos(TH),0); ZV=V(0,0,1)
def _forg(v,a): # az arcot kicsit a néző felé billenti (a kép alja felé)
    c,s=math.cos(a),math.sin(a); return V(v[0],v[1]*c-v[2]*s*1,v[1]*s+v[2]*c)
R=np.stack([_forg(v,DOL) for v in (XV,UPv,ZV)],1)   # oszlopok: helyi tengelyek a világban
def H(x,y,z): return FK+R@V(x,y,z)
def smin(a,b,k): h=np.maximum(k-np.abs(a-b),0)/k; return np.minimum(a,b)-h*h*k/4
def smax(a,b,k): return -smin(-a,-b,k)
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
class Racs:
    def __init__(s,h,lo=LO,hi=HI):
        s.h=h; s.lo=A_(lo,float); s.n=np.ceil((A_(hi,float)-s.lo)/h).astype(int); s.ax=[(s.lo[i]+np.arange(s.n[i])*h).astype(np.float32) for i in range(3)]; s.d=np.full(s.n,50.,np.float32)
    def blokk(s,lo,hi):
        a=np.clip(((V(*lo)-s.lo)/s.h).astype(int),0,s.n-1); b=np.clip(((V(*hi)-s.lo)/s.h).astype(int)+2,1,s.n); sl=tuple(slice(i,j) for i,j in zip(a,b))
        P=np.meshgrid(*[s.ax[i][sl[i]] for i in range(3)],indexing='ij'); return sl,np.stack(P,-1)
    def _tesz(s,lo,hi,f,k,op='+'):
        pad=k+1.2; sl,P=s.blokk(A_(lo)-pad,A_(hi)+pad); d=f(P).astype(np.float32); s.d[sl]=smin(s.d[sl],d,k) if op=='+' else smax(s.d[sl],-d,k)
    def kup(s,a,b,ra,rb,k=1.2,op='+',lap=1.0):
        a,b=A_(a,float),A_(b,float); ab=b-a; L=ab@ab; r=max(ra,rb)
        def f(P):
            q=P-a; t=np.clip(q@ab/L,0,1); w=q-t[...,None]*ab; w[...,2]/=lap; return (np.sqrt((w*w).sum(-1))-(ra+(rb-ra)*t))*min(1,lap)
        s._tesz(np.minimum(a,b)-r,np.maximum(a,b)+r,f,k,op)
    def ell(s,c,r,k=1.2,op='+',M=None):
        c,r=A_(c,float),A_(r,float); M=np.eye(3) if M is None else M; m=max(r)
        def f(P): q=(P-c)@M; l=np.sqrt(((q/r)**2).sum(-1)); return l*(l-1)/np.maximum(np.sqrt(((q/r**2)**2).sum(-1)),1e-6)
        s._tesz(c-m,c+m,f,k,op)
    def dob(s,c,h,r,k=1.2,op='+',M=None):
        c,h=A_(c,float),A_(h,float); M=np.eye(3) if M is None else M; m=np.linalg.norm(h)
        def f(P): q=np.abs((P-c)@M)-(h-r); return np.sqrt((np.maximum(q,0)**2).sum(-1))+np.minimum(q.max(-1),0)-r
        s._tesz(c-m,c+m,f,k,op)
# --- csontváz (közös a pályával)
VALL_K,KONY_K,CSUK_K=V(11,-9.6,4.2),V(15.4,-17.6,3.6),V(26.0,-20.6,3.3)      # közeli kar
VALL_T,KONY_T,CSUK_T=V(9.4,9.8,4.2),V(3.4,17.8,3.6),V(-8.0,20.4,3.3)         # távoli kar
CSIP_K,TERD_K,BOKA_K=V(-14,-5.4,3.6),V(-25,-8.6,3.7),V(-36,-7.0,3.2)
CSIP_T,TERD_T,BOKA_T=V(-14,5.4,3.6),V(-25,7.4,3.7),V(-35,9.8,3.2)
def ujjak(g,cs,ir,s,hossz=6.2,elo=1):
    """kéz: tenyér, négy hosszú bütykös ujj, hüvelykujj; ir: egységvektor, elo: merre van a hüvelykujj"""
    ir=ir/np.linalg.norm(ir); o=V(-ir[1],ir[0],0); c=cs+ir*4.0; ki=[]
    g.ell(c+V(0,0,-.5),(3.9,3.7,2.1),1.6,M=np.stack([ir,o,V(0,0,1)],1))
    for i,(e,l) in enumerate(((-2.7,.86),(-.95,1.0),(.85,.96),(2.6,.8))):
        a=c+ir*2.6+o*e; sz=ir+o*e*.09; b=a+sz*hossz*.45*l+V(0,0,1.1); d=b+sz*hossz*.36*l+V(0,0,-.9); f=d+sz*hossz*.24*l+V(0,0,-.9)
        g.kup(a,b,1.15,.98,.7); g.ell(b,(1.12,1.12,1.12),.5); g.kup(b,d,.92,.84,.4); g.ell(d,(.98,.98,.98),.4); g.kup(d,f,.8,.62,.4); ki.append((f,(f-d)/np.linalg.norm(f-d),.62))
    a=c+o*elo*2.6-ir*1.0; b=a+o*elo*2.3+ir*1.6+V(0,0,.5); f=b+o*elo*.8+ir*2.3+V(0,0,-.6)
    g.kup(a,b,1.3,1.05,.9); g.kup(b,f,1.0,.72,.4); ki.append((f,(f-b)/np.linalg.norm(f-b),.72)); return ki
def test(h=.2):
    g=Racs(h); K={}
    # törzs
    g.ell((-10.5,0,2.6),(7.4,9.0,4.6)); g.ell((-3.5,0,2.4),(9.5,9.6,5.6),2.5); g.dob((6.6,0,3.0),(8.6,10.2,4.4),3.6,3); 
    for s in (-1,1):
        g.ell((8.6,s*5.0,4.9),(5.0,4.8,3.0),1.6)                                    # mellizom
        g.kup((13.6,s*1.6,7.0),(12.6,s*8.6,6.4),.75,.95,1.0)                          # kulcscsont
        for i in range(3): g.ell((-7.6+i*3.6,s*2.6,6.9-abs(i-1)*.25),(1.75,2.2,1.0),1.1)       # hasizom
        for i in range(4): g.kup((-.5+i*2.2,s*9.0,6.0),(1.4+i*2.2,s*10.2,2.8),.55,.45,.9)     # bordák oldalt
        g.kup((12.5,s*5.5,5.2),(16.5,s*2.2+.8,5.0),2.8,2.4,2.0)                        # csuklyásizom
    # karok
    for va,ko,cs,e in ((VALL_K,KONY_K,CSUK_K,1),(VALL_T,KONY_T,CSUK_T,-1)):
        g.ell(va+V(0,0,.2),(4.7,4.7,4.3),1.8); g.kup(va,ko,4.0,3.3,1.4); d=(ko-va); g.ell(va+d*.5+V(0,0,.9),(4.3,3.6,3.2),1.2,M=np.stack([d/np.linalg.norm(d),np.cross((0,0,1),d/np.linalg.norm(d)),V(0,0,1)],1))
        g.kup(ko,cs,3.35,2.75,1.2); d=(cs-ko); u=d/np.linalg.norm(d); g.ell(ko+d*.32+V(0,0,.5),(5.0,3.8,3.2),1.4,M=np.stack([u,np.cross((0,0,1),u),V(0,0,1)],1)); g.ell(ko+V(0,0,.3),(3.4,3.4,3.3),1)
    K['ujj_k']=ujjak(g,CSUK_K,CSUK_K-KONY_K,1); K['ujj_t']=ujjak(g,CSUK_T,(CSUK_T-KONY_T)*V(1,.4,1),1,elo=1)
    # lábak
    for cs,te,bo in ((CSIP_K,TERD_K,BOKA_K),(CSIP_T,TERD_T,BOKA_T)):
        g.kup(cs,te,4.7,3.6,2); g.ell(te+V(0,0,.9),(2.7,2.7,3.0),1.0); g.kup(te,bo,3.6,2.7,1.5); d=bo-te; u=d/np.linalg.norm(d); g.ell(te+d*.36,(5.0,4.0,3.6),1.5,M=np.stack([u,np.cross((0,0,1),u),V(0,0,1)],1))
    # mezítláb: kifelé dőlő, hatalmas talp öt ujjal
    b=BOKA_K; K['ujj_l']=[]; t=V(-.60,-.38,.70); t/=np.linalg.norm(t); w=np.cross(t,V(-1,-.1,-.3)); w/=np.linalg.norm(w); w=w if w[1]>0 else -w; s_=np.cross(w,t); s_=s_ if s_[0]<0 else -s_; Mf=np.stack([t,w,s_],1); o=b+V(-1.5,-.1,0)
    g.ell(o+V(.2,0,-.5),(2.9,2.8,2.9),1); g.dob(o+t*2.4+s_*.1,(3.6,2.5,1.9),1.6,1.6,M=Mf); g.dob(o+t*4.9+s_*.15,(2.0,3.5,1.55),1.4,1.4,M=Mf); g.ell(o+t*4.4+w*2.4+s_*1.0,(1.9,1.4,1.1),.8,M=Mf)
    for i,(e,l,r) in enumerate(((2.75,2.5,1.38),(.95,2.35,.98),(-.75,2.05,.92),(-2.2,1.6,.86),(-3.35,1.0,.82))):
        v=t+w*e*.045-s_*.12; v/=np.linalg.norm(v); a=o+t*6.1+w*e; f=a+v*l; g.kup(a,f,r*.92,r*.95,.35); g.ell(f,(r*1.1,)*3,.25); K['ujj_l'].append((f,v,r))
    # nyak
    g.kup((13.5,.6,4.6),H(0,-6.5,-1.5),4.4,4.2,2.2)
    for s in (-1,1): g.kup((14.5,.8+s*1.6,7.2),H(s*4.2,-6.0,-.2),.8,.8,1.0)
    # --- fej
    M=R
    g.dob(H(0,2.2,-.4),(7.5,7.4,6.2),3.0,2.4,M=M); g.dob(H(0,-4.6,.2),(6.6,4.4,5.4),2.6,2.4,M=M); g.dob(H(0,-7.4,2.6),(4.6,2.1,2.9),1.6,1.6,M=M)   # koponya, állkapocs, áll
    g.dob(H(0,5.6,3.2),(6.7,2.9,2.7),1.8,1.4,M=M)                                                                                              # homlok
    g.kup(H(-6.2,2.0,4.9),H(-1.2,3.0,6.5),1.35,1.5,1.0); g.kup(H(6.2,2.9,4.9),H(1.2,2.6,6.5),1.3,1.6,1.0)                                        # szemöldökcsont, ferde
    for s in (-1,1): g.ell(H(s*5.0,-2.2,4.6),(2.5,1.7,1.9),1.4,M=M); g.ell(H(s*6.3,-5.6,2.4),(1.5,2.2,2.6),1.6,M=M)
    g.ell(H(-3.2,.1,6.7),(2.25,1.9,1.9),.6,'-',M=M); g.ell(H(3.2,.1,6.7),(2.25,1.9,1.9),.6,'-',M=M)
    g.kup(H(.1,1.6,6.2),H(-.2,-1.7,7.4),.95,1.3,.8); g.ell(H(-.25,-1.9,7.7),(1.45,1.2,1.2),.5,M=M)
    for s in (-1,1): g.ell(H(-.25+s*1.25,-2.0,7.0),(.85,.8,.8),.4,M=M); g.ell(H(-.25+s*.75,-2.75,7.9),(.42,.5,.5),.2,'-',M=M)
    # száj: ferde, félig nyitva
    pts=[(-4.4,-4.6),(-2.4,-5.4),(0,-5.5),(2.4,-5.0),(4.3,-3.9)]
    for (a,b_),(c,d) in zip(pts,pts[1:]): g.kup(H(a,b_-.1,5.2),H(c,d-.1,5.2),1.75,1.75,.8)
    for (a,b_),(c,d) in zip(pts,pts[1:]): g.kup(H(a,b_,6.9),H(c,d,6.9),.86,.86,.35,'-')
    # fülek
    for s in (-1,1):
        g.ell(H(s*8.0,-.6,1.0),(1.25,2.5,1.9),.7,M=M); g.ell(H(s*8.9,-.4,1.5),(.8,1.6,1.1),.4,'-',M=M)
    g.ell(H(-8.4,2.0,1.6),(1.0,.9,1.4),.3,'-',M=M)       # kiharapott fül
    # nyitott fejtető: a koponya felső része levágva, üreg az agynak
    g.dob(H(0,12.0,3.2),(9.5,4.6,9),.6,.3,'-',M=M); g.ell(H(0,7.8,1.2),(6.2,2.6,4.9),.3,'-',M=M)
    # mellkasi nyílás
    g.ell((6.3,.2,7.6),(4.7,4.6,3.9),.5,'-')
    # hátoldal: lapockák, gerinc csigolyái, fenék, tarkó
    for s in (-1,1):
        g.ell((7.2,s*4.6,-.6),(3.6,2.6,1.5),1.0,M=np.stack([V(.94,s*.34,0),V(-s*.34,.94,0),V(0,0,1)],1)); g.ell((-14.2,s*3.9,.2),(4.4,4.0,3.6),1.4)
    g.kup((-9,0,-2.1),(11,0,-1.6),.9,.9,1.6,'-')
    for i in range(11): g.ell((-8.6+i*1.9,0,-1.7+.02*i),(.62,.78,.62),.5)
    g.ell(H(0,-3.5,-5.2),(5.0,3.4,2.4),1.6,M=M)
    return g,K
def zaj(P,f,seed=0,okt=3):
    from mathutils import noise,Vector
    o=V(seed*13.7,seed*7.1,seed*3.3); return np.array([noise.fractal(Vector((p*f+o).tolist()),.8,2.,okt) for p in P])
def halo(g,d=None):
    d=g.d if d is None else d; W,F,_,_=marching_cubes(d,0,spacing=(g.h,)*3); W=W+g.lo; G=np.stack([map_coordinates(gaussian_filter(d,.8),((W-g.lo)/g.h+0).T+A_([[.5 if j==i else 0 for j in range(3)] for i in [ax]]).T,order=1)-map_coordinates(gaussian_filter(d,.8),((W-g.lo)/g.h).T-A_([[.5 if j==i else 0 for j in range(3)] for i in [ax]]).T,order=1) for ax in range(3)],1)
    return W,F,G/np.maximum(np.linalg.norm(G,axis=1,keepdims=True),1e-9)
def mezo(g,P): return map_coordinates(g.d,((P-g.lo)/g.h).T,order=1,mode='nearest')
def menten(P,a,b): d=b-a; L=np.linalg.norm(d); return (P-a)@d/L,L
def hc(h): c=A_([int(h[i:i+2],16) for i in (1,3,5)])/255; return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
SZIN=dict(torzs='#73a04c',fej='#69a052',folt='#8a5fa6',kar_k='#c58a68',kar_t='#5680b4',lab='#3c9a8c',has='#93b05a')   # összevarrt test: minden darab más színű, így a pálya szakaszai is elválnak
def terulet(P):
    """bőrfolt sorszáma minden ponthoz"""
    x,y,z=P.T; r=np.zeros(len(P),int); Lh=(P-FK)@R
    fej=(Lh[:,1]>-7.6-.0*Lh[:,0])&(x>13)&(y>-6); r[fej]=1; r[fej&(Lh[:,0]<-.9*(Lh[:,1]-3.4)*.35-1.7)&(Lh[:,1]>-2.8)]=2
    t,L=menten(P,VALL_K,KONY_K); r[(t>1.2)&(y<-9)&(x>5)]=3
    t,L=menten(P,VALL_T,KONY_T); r[(t>1.2)&(y>9)&(x<14)&(x>-25)&~fej]=4
    r[(x<-15.5)&(y<0)]=5
    return r
def epit(h=.2,ujra=False):
    f=os.path.join(ITT,'ki',f'_paciens-{h}.npz')
    if os.path.exists(f) and not ujra: return np.load(f,allow_pickle=True)
    g,K=test(h); W,F,N=halo(g); ter=terulet(W)
    # ráncok, erek, pórusok
    z1=zaj(W,.35,1); z2=zaj(W,1.3,2,2); W2=W+N*(z1*.10+z2*.05)[:,None]
    kul=['torzs','fej','folt','kar_k','kar_t','lab','has']; C=A_([hc(SZIN[k]) for k in kul])[ter]
    C=C*(1+.22*z1+.16*z2)[:,None]; Lh=(W-FK)@R
    ERD=np.clip(.56+.10*z2-.06*z1,.35,.8)   # az árnyékot NEM festjük a színbe (de-lit): az AO külön térkép
    for s in (-1,1): # karikás szem
        d=np.linalg.norm((Lh-V(s*3.2,.1,6))/V(1.25,1,1.6),axis=1); m=(ss(3.2,1.6,d)*.5)[:,None]; C=C*(1-m)+hc('#5c4358')*m
    # --- élet a bőrön: véraláfutás a varratoknál, erek a szívtől kifelé (külön maszk, a játékban ez lüktet), szemölcsök
    from scipy.spatial import cKDTree
    hat=np.full(len(W),9.)
    for r in np.unique(ter):
        m_=ter==r; hat[m_]=cKDTree(W[~m_][::2]).query(W[m_],distance_upper_bound=4)[0]
    hat=np.minimum(hat,9.); se=(ss(2.6,.1,hat)*(.55+.35*z1))[:,None]; C=C*(1-.55*se)+hc('#7a2f4a')*.55*se
    fol=(ss(.25,.75,zaj(W,.22,21,2))*.45)[:,None]; C=C*(1-fol)+C[:,[1,2,0]]*fol*.35+C*fol*.65
    q=W+np.stack([zaj(W,.35,31,2),zaj(W,.35,32,2),zaj(W,.35,33,2)],1)*1.3; e1=1-np.abs(zaj(q,.13,41,1))*9; e2=1-np.abs(zaj(q,.27,42,1))*11
    ER=np.maximum(np.clip(e1,0,1),.72*np.clip(e2,0,1)); ER=ss(.25,.95,ER)*(N[:,2]>-.35)*ss(.0,1.2,hat); C=C*(1-.42*ER[:,None])+hc('#1f6b52')*.42*ER[:,None]
    W2=W2+N*(ER*.10)[:,None]
    vel=np.random.default_rng(7); jo=np.nonzero((N[:,2]>.25)&(hat>1.2))[0]; SZEM=[]
    for i in vel.choice(jo,46,False): r_=vel.uniform(.28,.62); d=np.linalg.norm(W-W[i],axis=1); du=np.exp(-(d/r_)**2); W2=W2+N*(du*r_*.55)[:,None]; g_=np.clip(du*1.2,0,1)[:,None]; C=C*(1-.6*g_)+hc('#c9736a')*.6*g_; g_=np.clip((du-.72)*4,0,1)[:,None]; C=C*(1-g_)+hc('#f1e3a0')*g_
    hus=np.linalg.norm((W-V(6.3,.2,7.6))/V(4.95,4.85,4.3),axis=1)<1.0; C[hus]=hc('#8f1f30')*(1+.4*z2[hus])[:,None]
    ag=(Lh[:,1]>7.0)&(np.abs(Lh[:,0])<6.4)&(Lh[:,2]<5.6)&(Lh[:,2]>-5)&(W[:,0]>14)&(W[:,1]>4); C[ag]=hc('#6b2b36')
    szaj=np.zeros(len(W),bool)
    for a,b_ in ((-4.4,-4.6),(-2.4,-5.4),(0,-5.5),(2.4,-5.),(4.3,-3.9),(-3.4,-5),(-1.2,-5.45),(1.2,-5.25),(3.4,-4.45)): szaj|=np.linalg.norm((Lh-V(a,b_,6.6))/V(1.25,1,1.7),axis=1)<.9
    C[szaj]=hc('#3a1420')
    nedves=hus|ag|szaj; ERD[nedves]=.2; ER[nedves]=0
    ki=dict(W=W2,F=F,N=N,C=np.clip(C,0,1),E=ERD,T=ter,ER=ER); 
    # --- ruha: a testnél kicsit kövérebb héj, rongyos széllel
    ro=lambda P,f=.55,a=1.5,s=5: zaj(P,f,s,2)*a
    def hej(vastag,ter_f,nev,lo,hi):
        a=np.clip(((V(*lo)-LO)/h).astype(int),0,g.n-1); b=np.clip(((V(*hi)-LO)/h).astype(int),1,g.n); sl=tuple(slice(i,j) for i,j in zip(a,b)); P=np.stack(np.meshgrid(*[g.ax[i][sl[i]] for i in range(3)],indexing='ij'),-1); sh=P.shape[:3]
        d=g.d[sl]; m=np.abs(d-vastag*.2)<1.2; reg=np.full(sh,9.,np.float32); reg[m]=ter_f(P[m]); q=np.maximum(np.maximum(d-vastag,-(d+.35)),reg).astype(np.float32); q=np.pad(gaussian_filter(q,.7),1,constant_values=5)
        Vv,Ff,nn,_=marching_cubes(q,0,spacing=(h,)*3); Vv=Vv+LO+(a-1)*h; ki['W_'+nev]=Vv; ki['F_'+nev]=Ff
    def nadrag(P):
        x,y,z=P.T; r=ro(P); fel=x+13.0+.5*r; tav=-(x+33.6+r); koz=-(x+19.6+1.5*r); return np.maximum(fel,np.where(y>0,tav,koz))
    hej(.42,nadrag,'nadrag',(-37,-14,-5.5),(-8,16,11))
    def mellény(P):
        x,y,z=P.T; r=ro(P,.5,1.5,8); nyit=(8.0-.10*(x-5)+.5*r)-np.abs(y); a=np.maximum(-(x+1.0+1.1*r),x-13.2-.3*r); tk,_=menten(P,VALL_K,KONY_K); tt,_=menten(P,VALL_T,KONY_T); t=np.where(y<0,tk,tt); return np.maximum.reduce([np.where(z<1.2,-9,nyit),a,t-2.9-1.1*r])
    hej(.45,mellény,'melleny',(-4,-20,-5.5),(19,20,11))
    def kotes(P):
        t,L=menten(P,KONY_K,CSUK_K); u=(CSUK_K-KONY_K)/L; o=np.cross((0,0,1),u); q=(P-KONY_K)@o; s=t+q*.35; return np.maximum(np.abs(t-7.4)-3.0,np.abs((s%1.55)-.775)-.62)
    hej(.30,kotes,'kotes',(14,-27,-5.5),(32,-12,9))
    def szij(P):
        t1,_=menten(P,KONY_T,CSUK_T); t2,_=menten(P,TERD_K,BOKA_K); x,y,z=P.T; a=np.where(y>13,np.abs(t1-10.6)-.8,np.where((y<0)&(x<-24),np.abs(t2-8.6)-.8,9)); return np.minimum(a,np.where((np.abs(y)<12)&(x>-19)&(x<-10),np.abs(x+14.6+.02*y*y*0)-.75,9))
    hej(.62,szij,'szij',(-40,-15,-5.5),(-2,25,11))
    # bakancs: külön tömb, a talpa balra-lefelé néz, az orra felfelé
    b=Racs(h,(-46,2,-5),(-24,21,17)); t=V(-.50,.34,.80); t/=np.linalg.norm(t); w=np.cross(t,V(-1,.1,0)); w/=np.linalg.norm(w); s_=np.cross(w,t); s_=s_ if s_[0]<0 else -s_; M=np.stack([t,w,s_],1); o=BOKA_T+V(-2.2,.2,.3)
    b.kup(BOKA_T+V(4.2,-1.0,.2),BOKA_T+V(-1.4,.2,0),3.7,3.3,1); b.kup(BOKA_T+V(4.6,-1.1,.2),BOKA_T+V(3.8,-.9,.2),4.1,4.0,.3); b.ell(o+V(-.3,0,-.2),(3.3,3.4,3.3),1); b.dob(o+t*2.6,(4.6,2.9,2.4),2.0,1.6,M=M); b.ell(o+t*5.0-s_*.1,(3.1,3.35,2.7),1.0,M=M)
    ki['W_bak'],ki['F_bak'],_=halo(b)
    c=Racs(h,(-46,2,-5),(-24,21,17)); c.dob(o+t*2.3+s_*2.75,(6.1,3.5,.62),.45,.2,M=M); c.dob(o-t*2.0+s_*3.6,(1.8,3.3,.9),.35,.2,M=M); c.dob(o+t*4.6+s_*3.3,(3.2,3.4,.45),.3,.2,M=M)
    for i in range(5): c.dob(o+t*(2.4+i*1.35)+s_*3.95,(.3,3.6,.4),.1,.1,'-',M=M)
    ki['W_talp'],ki['F_talp'],_=halo(c); ki['bak']=np.array([o,t,w,s_])
    # szív
    q=Racs(h*.6,(1,-5,1),(12,6,11)); fi=math.radians(-50); M=np.stack([V(math.cos(fi),math.sin(fi),0),V(-math.sin(fi),math.cos(fi),0),V(0,0,1)],1); o=V(6.5,.3,6.1); q.ell(o+M@V(-.85,.6,0),(1.75,1.75,1.7),.8,M=M); q.ell(o+M@V(.95,.7,.1),(1.6,1.6,1.6),.8,M=M); q.kup(o+M@V(0,.2,0),o+M@V(.15,-2.5,.1),1.9,.55,.9); ki['W_sziv'],ki['F_sziv'],_=halo(q)
    # agy: két félteke, tekervényekkel
    q=Racs(h*.6,(17,8,-2),(36,26,17)); 
    for s in (-1,1): q.ell(H(s*2.35,8.9,1.5),(2.9,3.5,3.5),.25,M=R)
    from mathutils import noise,Vector
    va,fa,na=halo(q); Lh=(va-FK)@R; w=A_([noise.noise(Vector((p*.62).tolist()))+.45*noise.noise(Vector((p*1.25+3).tolist())) for p in Lh+V(1,1,1)*A_([np.sin(Lh[:,1]*.8),np.sin(Lh[:,2]*.8),np.sin(Lh[:,0]*.8)]).T*.5]); ar=np.clip(1-np.abs(w)*5.5,0,1); va=va-na*(ar*.42)[:,None]; ki['W_agy'],ki['F_agy'],ki['A_agy']=va,fa,ar
    ki['ujj']=np.array([(*p,*v,r) for k in ('ujj_k','ujj_t','ujj_l') for p,v,r in K[k]]); np.savez(f,**ki); return ki
if __name__=='__main__':
    import time; t=time.time(); k=epit(float(sys.argv[1]),True); print({a:k[a].shape for a in k},round(time.time()-t,1))
