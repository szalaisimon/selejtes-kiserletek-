"""Kiömlött! (`kiomlott`) = egy hosszú laborasztal a futók mögül nézve, a végén az egész labor.

A játék koordinátái: az asztal teteje z=0, a futók +y felé futnak (a játékban -z), a kamera mögöttük, alacsonyan jön. Futtatás a projekt gyökeréből:
.venv-blender/bin/python art/labor/kiomlott.py [proba|kesz] | jatek [lap|glb] [kicsi]
A képen csak az áll, ami a játékban sem mozdul: az asztal, a futósáv és a távoli terem. Minden más mozgó rész, amit a view.ts példányosít:
`a_*` alacsony, `m_*` magas akadály (a közepük az origó, a talpuk z=0), `*_sav`: egy egység széles, a játék nyújtja a sáv szélességére, `o_*`: az asztal szélén elsuhanó tárgyak, `lombik`: a felborult lombik.
"""
from lib import *; import lib
from props import *
import hatter as H; from szinek import *
FEL=6.5; VEG=118; ASZTAL_FEL=21
KAMERA=dict(x=0,y=1.3,z=-1.6,szeles=16,magas=13.6,dontes=17,latoszog=50,tavol=1)   # a view.ts `shot` számai

def elek(name,items,m,bev=.03,**k): return H.elek(name,items,m,bev,**k)

def asztal(P):
    with grp('asztal'):
        hossz=VEG+22; kozep=(VEG-22)/2
        stack('lap',rr(2*ASZTAL_FEL,hossz,1.6,8),[(.3,-1.6),(0,-1.5,.2),(0,0,.4),(.5,0)],P['PAD'],loc=(0,kozep,0))
        stack('el',rr(2*ASZTAL_FEL+.05,hossz+.05,1.62,8),[(0,-1.2),(0,-.8)],P['B2'],loc=(0,kozep,0))
        boxes('korpusz',[(0,kozep,-22,2*ASZTAL_FEL-3,hossz-4,41)],P['SZEK'])
        # a futósáv: hosszú szilikon alátét, kétoldalt vonalzóval; a rácsa a játékban fut
        m=mat('alatet','#a9d5ee',.55); m2=mat('alatetvonal','#eaf6fc',.6)
        slab('sav',2*FEL+1.7,hossz-9,.04,.7,.02,m,loc=(0,kozep+1,0))
        for s in (-1,1): boxes('savel',[(s*(FEL+.42),kozep+1,.045,.12,hossz-11,.008)],P['B3']); boxes('savel2',[(s*(FEL+.62),kozep+1,.045,.05,hossz-11,.008)],m2)

def szigetek(P,V):
    """Szomszéd laborasztalok a két oldalon, hogy látszódjon, milyen magasan futnak."""
    for s in (-1,1):
        for y,l in ((64,('SZEMEK','FOGAK','BAL KEZEK')),(124,('CSAVAROK','ZOKNI','SELEJT'))):
            with grp('sziget',loc=(s*(66 if y<100 else 74),y,-13),rot=(0,0,-90 if s>0 else 90)):
                H.pult(V,44,26,perem=False,loc=(0,26,0)); H.alsoszekreny(V,42,h=17,cimkek=l,loc=(0,1.2,-1.6))
                if s>0: H.allvany(P,15,9,loc=(-12,9,0)); H.konyvsor(P,6,seed=y,loc=(9,9,0),scale=1.3); H.kemcsotarto(P,6,loc=(0,7,0),scale=1.2)
                else: H.asztalilampa(P,be=False,loc=(-13,9,0),scale=1.3); H.gomblombik(P,3.4,4,loc=(1,8,0)); H.papirkupac(P,14,loc=(11,9,0)); H.fozopohar(P,3,7,loc=(-5,6,0))
        H.laborszek(P,loc=(s*36,86,-32),scale=1.5,rot=(0,0,s*30))

def terem(P):
    zoldit(); falszin(P,'levendula','#fff1ea'); V=H.tavoli(P,.30,'#e9f0f2')
    with grp('terem',loc=(4,140,-13.5),scale=1.75): H.nagyterem(P,V)
    szigetek(P,V)
    targyszin('laborszek',dict(B2='korall'),dict(B2='menta'),dict(B2='levendula')); targyszin('reagens',dict(LQ2='le_barack'),dict(LQ2='le_levendula'),dict(LQ2='le_vanilia')); targyszin('iratrendezo',dict(B2='korall'),{},dict(B1='vanilia'),dict(B2='levendula'))
    targyszin('gomblombik',dict(LQ='le_levendula',LQ2='le_levendula'),dict(LQ='le_barack',LQ2='le_barack')); targyszin('kemcsotarto',dict(LQ='le_barack',LQ2='le_levendula',B2='menta')); targyszin('asztalilampa',dict(B2='menta2')); targyszin('csavaros',dict(LQ2='le_vanilia',B2='korall'),dict(LQ2='le_barack',B2='levendula'))
    targyszin('konyvsor',dict(B2='korall',B3='levendula2',B1='vanilia',SZEK='menta')); targyszin('alsoszekreny',{},dict(W='menta1'),{},dict(W='barack1')); targyszin('telefon',dict(B2='vanilia')); targyszin('cetli',dict(B1='vanilia',B2='korall')); targyszin('szivacs',dict(B2='vanilia',B3='menta2')); targyszin('szappan',dict(B1='levendula',B2='levendula',LQ='le_levendula',LQ2='le_levendula')); targyszin('jegyzet',dict(B2='menta'))

# ------------------------------------------------------------------ akadályok
def labak(P,x,h):
    """Két talpas állvány a pálya szélén, ezek között feszül a magas akadály."""
    for s in (-1,1):
        slab('talp',1.0,1.5,.22,.25,.06,P['B3'],loc=(s*x,0,0)); cyl('oszlop',.15,h,P['B3'],loc=(s*x,0,.1),n=16); ball('gomb',.24,P['B2'],seg=14,loc=(s*x,0,h+.1))

def akadalyok(P,o):
    W=2*FEL+.8
    with mozgo('a_ceruza',loc=o(0)):
        R=.42; hx=[(R*math.cos(TAU*i/6),R*math.sin(TAU*i/6)) for i in range(6)]
        loft('test',[[(-W/2+1.5,a,b+.37) for a,b in hx],[(W/2-1.3,a,b+.37) for a,b in hx]],P['B3'])
        lathe('fa',[(.13,.36),(.4,1.52),(0,1.55)],P['FA'],n=18,rot=(0,90,0),loc=(-W/2,0,.37)); lathe('hegy',[(0,0),(.13,.36),(0,.38)],P['INK'],n=14,rot=(0,90,0),loc=(-W/2,0,.37))
        lathe('galler',[(0,0),(.43,0),(.43,.6),(0,.6)],P['CER'],n=18,rot=(0,90,0),loc=(W/2-1.32,0,.37)); lathe('radir',[(0,0),(.4,0),(.4,.6,.2),(0,.72)],P['INK'],n=18,rot=(0,90,0),loc=(W/2-.72,0,.37))
        boxes('sav',[(x,-.02,.745,.5,.36,.014) for x in (-3.6,0,3.6)],P['CER'])
    with mozgo('a_kemcso',loc=o(1)):
        r=.4; lathe('test',[(0,0),(r*.7,.1),(r,.4),(r,W-1.6),(0,W-1.6)],mat('csofal','#a5dbf6',.12,coat=.8),n=20,rot=(0,90,0),loc=(-W/2,0,r))
        lathe('le',[(r+.012,1.0),(r+.012,W*.55)],mat('csole','#2f9fdc',.12,coat=.8),n=20,rot=(0,90,0),loc=(-W/2,0,r))
        lathe('perem',[(r-.1,0),(r+.06,0,.03),(r+.06,.3,.03),(r-.1,.3)],P['CER'],n=20,rot=(0,90,0),loc=(W/2-1.75,0,r)); lathe('dugo',[(0,0),(r-.08,0),(r,1.0,.1),(0,1.0)],P['INK'],n=18,rot=(0,90,0),loc=(W/2-1.45,0,r))
    with mozgo('a_sav',loc=o(2)):
        # radír: kék és fehér fele
        elek('r1',[(-.225,0,.39,.45,.95,.78)],P['B3'],.07); elek('r2',[(.225,0,.39,.45,.95,.78)],P['CER'],.07); boxes('r3',[(0,0,.39,.07,.97,.8)],P['INK'])
    with mozgo('m_vonalzo',loc=o(3)):
        labak(P,W/2+.15,2.9); lib_b=1.42
        elek('lap',[(0,0,lib_b+.62,W+.1,.16,1.24)],P['CER'],.05)
        n=60; boxes('oszt',[(-W/2+.4+(W-.8)*i/n,-.09,lib_b+(.26 if i%5==0 else .17),.045,.02,.44 if i%5==0 else .24) for i in range(n+1)],P['INK'])
        for i in range(0,13): text(str(i),.5,P['INK'],loc=(-W/2+.4+(W-.8)*i/12,-.09,lib_b+.82),rot=(90,0,0),font='tabla',ex=.004)
        boxes('also',[(0,-.02,lib_b+.02,W,.2,.07)],P['INK'])
    with mozgo('m_polc',loc=o(4)):
        labak(P,W/2+.15,1.7); b=1.42
        elek('lap',[(0,.1,b+.14,W+.1,1.5,.28)],P['CER'],.06); boxes('el',[(0,-.67,b+.14,W-.1,.05,.12)],P['INK'])
        rnd=random.Random(4); x=-W/2+.5
        while x<W/2-.9:
            w=rnd.uniform(.3,.55); h=rnd.uniform(.95,1.5)
            if rnd.random()<.2: x+=.7; continue
            elek('konyv',[(x+w/2,.1,b+.28+h/2,w-.03,1.0,h)],P[rnd.choice(['B2','B3','CER','INK','B1'])],.03); x+=w
    with mozgo('m_sav',loc=o(5)):
        b=1.42
        for s in (-1,1): boxes('lab',[(s*.465,0,.8,.05,.3,1.6)],P['B3'])
        elek('tabla',[(0,0,b+.55,.98,.24,1.1)],P['CER'],.05)
        # tintacsíkok
        for i in range(3): boxes('cs',[(-.31+i*.31,-.13,b+.55,.13,.02,1.0)],P['INK'])

# ------------------------------------------------------------------ az asztal szélén elsuhanó tárgyak
SZEL=dict(
    kemcsotarto=lambda P:H.kemcsotarto(valt(P,LQ='le_barack',LQ2='le_levendula',B2='levendula'),5,rot=(0,0,90),scale=1.0), bogre=lambda P:H.bogre(valt(P,B2='korall',B3='vanilia2'),'FŐNÖK',rot=(0,0,25),scale=1.15), kaktusz=lambda P:H.kaktusz(P,scale=1.25),
    gomblombik=lambda P:H.gomblombik(valt(P,LQ='le_levendula',LQ2='le_levendula'),2.2,2.6,scale=1.1), konyvek=lambda P:H.konyvsor(valt(P,B2='korall',B3='levendula2',B1='vanilia',SZEK='barack1'),5,seed=3,rot=(0,0,-12),scale=.85), reagens=lambda P:H.reagens(valt(P,LQ2='le_barack',B2='barack'),'TRUTYI','NE RÁZD',scale=1.05),
    szem=lambda P:H.preparatum(valt(P,B2='vanilia'),'szem',scale=1.0), papir=lambda P:H.papirtorlo(P,scale=.8), iratok=lambda P:H.iratrendezo(valt(P,B2='korall',B3='korall2'),'HIBÁK',w=3,h=9,d=7,rot=(0,0,-20)), telefon=lambda P:H.telefon(valt(P,B2='vanilia'),rot=(0,0,-20),scale=1.0),
)
def szelek(P,o):
    zoldit()
    for i,(n,f) in enumerate(SZEL.items()):
        r=lib.Q[0]; lib.Q[0]=min(r,.7 if r>.5 else .16)   # a szélen elsuhanó tárgyakhoz kevés háromszög is elég
        with mozgo('o_'+n,loc=o(8+i)): f(P)
        lib.Q[0]=r
def lombik(P,o):
    """A felborult óriáslombik szája és nyaka, ahogy a hullám magával viszi."""
    with mozgo('lombik',loc=o(20)):
        with grp('b',scale=1.0):
            lathe('fal',[(0,-3.4),(1.9,-3.4,.5),(2.4,-2.6,.6),(.95,1.0,.8),(.95,2.3),(1.25,2.45,.08),(1.15,2.6,.05),(.85,2.5)],P['G2'],n=40); lathe('le',[(0,-3.2),(1.8,-3.2,.4),(2.25,-2.5,.5),(1.35,-.35),(0,-.35)],mat('trutyi','#5cc4b4',.12,coat=.8),n=32)
            lathe('gyuru',[(1.0,1.2),(1.06,1.2),(1.06,1.5),(1.0,1.5)],P['B2'],n=32)

def nezet(fstop=.13): jatekkamera(fstop=fstop,**KAMERA)
def feny():
    world(.4,top='#f3faff',bot='#d8ebf6')
    area((-26,-22,40),(0,10,3),9,19000,'#fff5e6'); area((30,-10,24),(4,20,0),18,2600,'#cfeaff'); area((0,60,60),(0,60,0),50,13000,'#f1f9ff')
    area((-60,20,90),(0,170,0),40,170000,'#fff8ee'); area((90,60,60),(20,180,0),50,34000,'#dff0ff')

def epit(q=1):
    lib.Q[0]=q; S=reset(); lib.S=S; P=H.hpal(); asztal(P); return P
def mozgok(P,o=lambda i:(i*20,0,200)): akadalyok(P,o); szelek(P,o); lombik(P,o)

if __name__=='__main__':
    mit=sys.argv[1] if len(sys.argv)>1 else 'proba'
    if mit=='jatek':
        r=dict(szeles=1000,spp=12) if 'kicsi' in sys.argv else {}
        if 'lap' in sys.argv or 'glb' not in sys.argv:
            P=epit(.7); terem(P); nezet(); feny(); jatekba('kiomlott',sut={o['mozgo'] for o in lib.S.objects if o.get('mozgo')},mit=('lap',),**r)
        if 'glb' in sys.argv or 'lap' not in sys.argv:
            P=epit(.3); mozgok(P); nezet(); jatekba('kiomlott',mit=('glb',))
    else:
        P=epit(.7); terem(P); hely={0:(0,14,0),3:(0,26,0),1:(0,40,0),4:(0,54,0),2:(-3,5,0),5:(3,5,0)}
        for i in range(8,18): hely[i]=((-1)**i*(11.5+(i%3)),8+(i-8)*9,0)
        hely[20]=(9,-4,0); mozgok(P,lambda i:hely.get(i,(0,0,300)))
        for i in range(6): character(i,'Run',.15*i,((i-2.5)*2.17,(.8,3.5,-1.6)[i%3],0),rotz=180)
        nezet(); feny(); kep('kiomlott',kesz=mit=='kesz')
