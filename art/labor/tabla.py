"""A közös tábla, a Csőposta: a laborfalon három üvegcső, a felső végükön egy-egy üvegbúra, benne a zsákmány. Alul a polc, ahol a kapszulák várnak, alatta fehér szekrény, amire a játékosok kártyái kerülnek.
A csövek helye (x: -11, 0, 11) és a magasságok a src/display/tabla.ts elején vannak. Futtatás: .venv-blender/bin/python art/labor/tabla.py proba|jatek [proba|lap|glb]
A glb-ben: a kilenc zsákmány (`agy`...`kompresszor`, a src/shared/ikonok.ts rajzaiból: tabla_ikonok.json), a kapszula részei és a csőszájak takarása.
"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *; import lib; import hatter as h; from hatter import *; from props import eyeball
CSO=(-11,0,11); SZAJ=4.4; NYAK=10.2; BURA=11.6; TETO=15.7; R=1.8; FAL=3.6
IKON=json.load(open(os.path.join(ITT,'tabla_ikonok.json')))

# ------------------------------------------------------------------ zsákmány: a felület ikonjainak térbeli párja
def zsakmany(P,mi,meret=3.1):
    k=meret/64; X=lambda p:((p[0]-32)*k,(32-p[1])*k); W,B,I=P['CER'],P['B3'],P['INK']
    def folt(pts,v=.62,m=W,z=0,bev=.2): sil('folt',[([X(p) for p in pts],False)],v,bev,m,loc=(0,0,z))
    def kor(c,v,m,z=0,bev=.08): r=c[2]*k; lathe('kor',[(0,-v/2),(r,-v/2,bev),(r,v/2,bev),(0,v/2)],m,n=56,loc=(*X(c),z))
    def vonal(l,m,z,sz=1): pts=[(*X(p),z) for p in l['pts']]; tube('vonal',pts if len(pts)>1 and math.dist(pts[0],pts[-1])+len(pts)>2.02 else [pts[0],(pts[0][0]+.02,pts[0][1],z)],l['vonal']*k/2*sz,m,smooth=False,bres=3)
    L=IKON[mi]
    with grp('z',rot=(90,0,0)):
        if mi=='szem': eyeball(P,meret*.44,look=(.12,.1,1)); return
        if mi=='kompresszor':
            _,ka,talp,*jel,kozep=L; kor(ka['kor'],.6,W,bev=.16); folt(talp['pts'],.4,B,bev=.08); kor((32,28,19),.1,P['B1'],z=.3,bev=.03)
            for j in jel: vonal(j,I,.38,.8)
            kor(kozep['kor'],.24,I,z=.38,bev=.06); return
        if mi=='fogo':
            folt(L[0]['pts'],.5,B,bev=.1); kor(L[1]['kor'],.7,W,bev=.2)
            for l in L[2:]: vonal(l,P['ST'],0,1.1)
            return
        if mi=='klonozo':
            for l in L[:2]: vonal(l,B,-.35,1.2)
            c=L[2]['kor']; ball('fej',c[2]*k,W,seg=40,loc=(*X(c),0)); folt(L[3]['pts'],.8,W,bev=.3); return
        for l in L:
            if not l['cut']: folt(l['pts'],.8,W,bev=.3)
        for l in L:
            if l['cut']: vonal(l,B,.37,.95)
def kapszula(P):
    """Az alany üvegkapszulája: talp, üveg, fedél. A talp és a fedél csíkja a játékban a gazdája színét kapja."""
    m=mat('sav','#ffffff',.4,coat=.2); g=glass('kapszulauveg')
    with mozgo('talp'): lathe('talp',[(0,0),(1.36,0,.06),(1.42,.1,.05),(1.42,.3,.08),(1.3,.36),(0,.36)],P['W'],n=56); lathe('sav',[(1.42,.09),(1.47,.1,.02),(1.47,.27,.02),(1.42,.28)],m,n=56)
    with mozgo('uveg'): lathe('fal',[(1.32,.34),(1.32,2.86)],g,n=56)
    with mozgo('fedel'): lathe('fedel',[(0,.36),(.7,.36,.06),(1.36,.2,.12),(1.42,0,.04),(1.3,-.04),(0,-.04)],P['W'],n=56); lathe('savf',[(1.40,.02),(1.45,.03,.02),(1.43,.12,.02),(1.38,.13)],m,n=56); lathe('gomb',[(0,.34),(.36,.34),(.36,.5,.07),(0,.52)],P['B2'],n=32)

# ------------------------------------------------------------------ csövek
def cso(P,x):
    hat=mat('bura_hatter','#2a78b0',.5)
    e=x*.042   # a hátrébb lévő részek ennyivel kijjebb kerülnek, hogy a kamerából a cső közepére essenek
    with grp('cso',loc=(x,0,0)):
        lathe('uvegcso',[(R,SZAJ-.1),(R,NYAK+.2)],P['G'],n=96)
        # mögötte halvány fehér sín, hogy a cső elváljon a csempétől
        boxes('sin',[(e,2.6,(SZAJ+NYAK)/2,1.7,.5,NYAK-SZAJ+1.4)],P['W2'],bev=.12); boxes('sinjel',[(e,2.33,SZAJ+.8+i*.62,.95 if i%3==0 else .5,.05,.06) for i in range(9)],P['B2'])
        for z in (6.6,8.9): torus('abroncs',R+.03,.07,P['ST'],n=96,loc=(0,0,z)); boxes('bilincs',[(0,R+.7,z,.5,1.5,.26)],P['ST2'],bev=.05)
        # nyak, búra, tető
        lathe('nyak',[(R-.05,NYAK),(R+.3,NYAK,.1),(R+.3,NYAK+.55,.12),(R+.75,NYAK+1.0,.2),(R+.75,BURA+.1,.1),(R+.5,BURA+.1),(R-.05,NYAK+.5)],P['W'],n=96); lathe('nyaksav',[(R+.76,BURA-.34),(R+.8,BURA-.33,.02),(R+.8,BURA-.12,.02),(R+.76,BURA-.11)],P['B2'],n=96)
        lathe('bura',[(R+.55,BURA),(R+.62,BURA+.4,.3),(R+.62,TETO-1.1,.9),(R-.1,TETO-.2,.4),(R-.4,TETO)],P['G'],n=96)
        lathe('sapka',[(0,TETO-.1),(R-.25,TETO-.1,.08),(R-.25,TETO+.4,.1),(1.05,TETO+.75,.15),(1.05,TETO+1.1),(0,TETO+1.1)],P['W'],n=96); lathe('sapkasav',[(R-.24,TETO+.05),(R-.2,TETO+.06,.02),(R-.2,TETO+.26,.02),(R-.24,TETO+.27)],P['B2'],n=96)
        with grp('hatlap',loc=(e,2.5,(BURA+TETO)/2-.05),rot=(90,0,0)): lathe('keret',[(0,0),(2.75,0,.05),(2.75,.3,.12),(2.45,.36),(2.4,.12),(0,.12)],P['W'],n=80); lathe('melyseg',[(0,.13),(2.42,.13),(2.42,.15),(0,.15)],hat,n=80)
        cyl('felszallo',.95,14,P['W'],loc=(0,0,TETO+1.0),n=64); torus('karima',.98,.12,P['ST'],loc=(0,0,TETO+1.9),n=64)
def szaj(P,x):
    """A cső szája: ez takarja el a belépő kapszulát."""
    with grp('szaj',loc=(x,0,0)): lathe('szaj',[(R-.04,SZAJ+.5),(R+.14,SZAJ+.5,.05),(R+.2,SZAJ+.1,.1),(R+.55,SZAJ-.45,.1),(R+.55,SZAJ-.6,.05),(R+.4,SZAJ-.62),(R-.04,SZAJ+.05)],P['W'],n=96)
def hely(P):
    csempefal(P,w=92,h=27,loc=(0,FAL,-10.0)); parkany(P,w=92,loc=(0,FAL,17.6)); festettfal(P,w=92,loc=(0,FAL+.1,17.6))
    for x in CSO: cso(P,x)
    # vízszintes gyűjtőcső a csövek mögött, a két szélen kifut a képből
    with grp('gyujto'):
        tube('fo',[(-46,2.7,9.55),(46,2.7,9.55)],.3,P['W'],smooth=False); tube('fo2',[(-46,2.9,8.85),(46,2.9,8.85)],.13,P['B2'],smooth=False)
        for x in (-19.6,-14.6,-7.4,-3.6,3.6,7.4,14.6,19.6): torus('gy',.33,.08,P['ST'],n=32,loc=(x,2.7,9.55),rot=(0,90,0))
    # polc és alatta a szekrény
    lap('polclap',60,5.4,.55,.2,.12,P['W'],loc=(0,.9,-.55)); boxes('polcsav',[(0,-1.83,-.42,60,.05,.16)],P['B2'])
    boxes('szekreny',[(0,1.6,-6.6,60,3.6,12)],P['W2'],bev=.1); boxes('szekrenyel',[(i*6.1,-.22,-6.4,5.9,.1,11.2) for i in range(-4,5)],P['B1'],bev=.06)
    # a csövek közti fal: kevés, nagy tárgy
    falora(P,loc=(5.5,FAL,13.7),scale=.47); dicsoseg(P)
    # a polc két vége
    reagens(P,'TRUTYI','friss',loc=(-21.2,1.4,0),scale=.62); kemcsotarto(P,n=3,szintek=(.7,.4,.8),dugok=(1,),loc=(21.6,1.6,0),scale=.52)
def dicsoseg(P):
    from pres import honapselejtje
    honapselejtje(P,loc=(-5.5,FAL-.05,13.6),scale=.44)
def jelenet(proba=False,csak_glb=False):
    S=reset(); lib.S=S; P=hpal()
    if not csak_glb: hely(P)
    for x in CSO: szaj(P,x)
    if csak_glb or proba:
        for i,mi in enumerate(IKON):
            with mozgo(mi,loc=(CSO[i%3],0,(BURA+TETO)/2+.05) if proba and i in PROBA else (-16+i*4,-3 if proba else 0,1.6 if proba else 0)): zsakmany(P,mi)
        with grp('k',loc=(11,0,5) if proba else (0,0,0)): kapszula(P)
    laborfeny(); area((-6,-18,14),(0,3,9),18,2600,'#f2fbff'); jatekkamera(0,5.4,0,38.4,21.6,5,20,tavol=1); return S
PROBA=(3,1,8)
if __name__=='__main__':
    mod=sys.argv[1] if len(sys.argv)>1 else 'proba'; m=sys.argv[2] if len(sys.argv)>2 else 'mind'
    if mod=='jatek':
        r=dict(szeles=1000,spp=12) if m=='proba' else {}
        if m!='glb': S=jelenet(); jatekba('tabla',mit=('lap',),kihagy=('kepi',),sut={o['mozgo'] for o in S.objects if o.get('mozgo')},**r)
        if m!='lap': lib.Q[0]=.4; jelenet(csak_glb=True); jatekba('tabla',mit=('glb',),takaro=('szaj',),kihagy=('kepi',))
    else: jelenet(proba=True); render(os.path.join(ITT,'ki','tabla-proba.png'),1200,675,12,adaptive=.1)
