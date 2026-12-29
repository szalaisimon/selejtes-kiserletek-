"""A prémium laborpróbák háttérképei: Mutagén-terítés, Mutáns-kötélhúzás, Instabil lombik.

Futtatás (bpy kell hozzá): python3 art/labor/premium.py <mutagen|kabel|kapszula4|kapszula6> [szélesség] [minták] [kimenet.png]
A kész képek helye: public/premium/<nev>.webp. A kamerák ugyanazok, mint a src/minigames/<jatek>/premium.ts `shot` értékei.
Csak az álló berendezés van a képen. Ami él (figura, festék, kábel, sav, gömb, kijelző), azt a játék rajzolja rá.
"""
from lib import *; import lib
from props import *
from hatter import *
from szinek import *
ASZT=-1.9     # az asztal lapja; a játéktér padlója z=0
KAMERA=dict(mutagen=(0,0,-1.15,33,18.56,60,22),kabel=(0,.9,-1,31.5,17.72,33,23),kapszula4=(-5.45,0,-.35,35.91,20.2,62,20),kapszula6=(0,0,-.35,39.2,22.05,62,20))

def alap(P):
    P['SZONYEG']=mat('szonyeg','#17557d',.85); P['SZVON']=mat('szonyegvonal','#3a7fa8',.8); P['AGAR']=mat('agar','#d9ebea',.3,coat=.4); P['AGARV']=mat('agarvonal','#bcd8d8',.5)
    P['GOMBK']=mat('gombkek','#2f9be0',.28,coat=.5); P['TOLO']=mat('tolo','#2a3a42',.5); P['ALATET']=mat('alatet','#b4e0d2',.75); P['ALATV']=mat('alatetvonal','#e6f6ef',.75)
def alatet_(P,w=70,d=52):
    """Mentazöld vágóalátét az asztalon, fehér négyzethálóval."""
    boxes('alatet',[(0,4,ASZT-.2,w,d,.4)],P['ALATET'])
    boxes('racs',[(x*1.6,4,ASZT+.004,.035,d,.01) for x in range(-21,22)]+[(0,4+y*1.6,ASZT+.004,w,.035,.01) for y in range(-16,17)],P['ALATV'])
def nyilas(P,o,lyukak):
    """Lyukak a házon: (x, y, w, d, R)."""
    for x,y,w,d,R in lyukak:
        v=stack('vago',rr(w,d,R,14),[(0,-.6),(0,3)],P['W'],loc=(x,y,0)); v.hide_render=True; v.modifiers.clear()
        b=o.modifiers.new('ly','BOOLEAN'); b.object=v; b.operation='DIFFERENCE'; b.solver='EXACT'
def perem_(P,x,y,w,d,R,m,z=.5,k=.42):
    g=rr(w,d,R,14); loft('perem',[[(a,b,h) for a,b in g(i)] for i,h in fillet([(-k,z-.05),(-k,z+.12,.06),(-.03,z+.12,.1),(.05,-.02)],5)],m,cap=False,loc=(x,y,0))
def haz_(P,x,y,w,d,lyukak,R=2.2,top=.5):
    lap('talp',w-.1,d-.1,.7,R,.2,P['B3'],loc=(x,y,ASZT+.12))
    o=stack('haz',rr(w,d,R,16),[(.3,ASZT+.75),(0,ASZT+.9,.12),(0,top,.5),(.55,top)],P['W'],loc=(x,y,0),seg=8)
    nyilas(P,o,lyukak)
    for sx in (-1,1):
        for sy in (-1,1):
            a=x+sx*(w/2-1.05); b=y+sy*(d/2-1.05); cs('alatet',[(.2,top),(.46,top+.05,.03),(.46,top-.05)],P['ST2'],n=40,loc=(a,b,0)); screw(.34,P['ST'],P['INK'],loc=(a,b,top+.01),rot=(0,0,35*sx+20*sy))
def gomb_(P,x,y,z,r=1,jel=20):
    ticks('osztas',r*1.28,r*1.5,z+.02,15,.05,P['B3'],a0=-40,a1=220,loc=(x,y,0)); knob(P,r,.75,teeth=22,m=P['GOMBK'],cap=P['B2'],loc=(x,y,z),rot=(0,0,jel))
def kijelzo(P,x,y,z,w,d):
    lap('kijkeret',w+.6,d+.6,.22,.34,.1,P['TOLO'],loc=(x,y,z)); lap('kij',w,d,.06,.2,.02,P['LCD'],loc=(x,y,z+.2))
def szellozo_(P,x,y,z,w,d,n=9):
    lap('szell',w+.35,d+.35,.1,.25,.04,P['B1'],loc=(x,y,z)); boxes('res',[(x-w/2+w*(i+.5)/n,y,z+.1,w/n*.5,d,.03) for i in range(n)],P['TOLO'])
def fenyek(P,x,y,z,n,szinek):
    for i in range(n):
        lap('ledkeret',.62,.62,.12,.3,.04,P['ST2'],loc=(x+i*.95,y,z)); cs('led',[(0,z+.28),(.2,z+.2,.08),(.24,z+.1)],mat('led'+szinek[i%len(szinek)],szinek[i%len(szinek)],.3,emit=1.6),n=28,loc=(x+i*.95,y,0))
def megvilagit(kozep=(0,0,0),redony=True):
    """Reggeli laborfény: hűvös derítés, meleg főfény, balról redőnyön átsütő napcsík az asztalon."""
    world(.5,top='#fff8ee',bot='#d5e6f2')
    area((-20,-14,30),kozep,6,11500,'#ffeedb'); area((26,-16,18),(2,0,3),16,1700,'#cfeaff'); area((-6,18,30),(0,3,2),14,4300,'#fff3e2')
    if redony:
        l=bpy.data.lights.new('nap','SPOT'); l.energy=46000; l.color=lin('#ffb98a'); l.spot_size=math.radians(26); l.spot_blend=.35; l.shadow_soft_size=.12
        o=bpy.data.objects.new('nap',l); lib.S.collection.objects.link(o); o.location=(kozep[0]-46,20,30); cel=Vector((kozep[0]-15.5,8.5,0)); o.rotation_euler=(cel-o.location).to_track_quat('-Z','Y').to_euler()
        with grp('redony',loc=tuple(o.location.lerp(cel,.45)),rot=[math.degrees(a) for a in o.rotation_euler]): boxes('lamella',[(0,i*.95,0,16,.5,.04) for i in range(-9,10)],P0['W'])

def asztali(P,X0,X1,Y0,Y1,mi=0):
    """Laborholmik a műszer köré: X0..X1, Y0..Y1 a műszer befoglalója."""
    z=ASZT+.02; F=valt
    if mi==0:
        bogre(P,'NEM KÁVÉ',loc=(X0-3.0,Y1-3.2,z),rot=(0,0,-12)); kaktusz(F(P,LEVEL='#86c56f'),loc=(X1+2.6,Y1-1.5,z),scale=.95)
        petriallo(F(P,LQ='le_menta',LQ2='le_levendula',B1='menta1',B2='menta'),3,1.7,loc=(X0-2.7,1.5,z)); gemkapocs(P,P['B3'],loc=(X0-2.2,-3.4,z),rot=(0,0,30)); gemkapocs(P,loc=(X0-3.6,-4.9,z),rot=(0,0,-22))
        petri(P,2.1,tartalom='LQ2',loc=(X0-2.6,-8.2,z)); szemgolyo(P,.85,(.4,-.6,.8),loc=(X0-2.6,-8.2,z+.9))
        jegyzet(P,cim='KÍSÉRLETTERV',loc=(X1+3.5,1.5,z),rot=(0,0,-8),scale=.6); stopper(P,loc=(X1+2.7,-5.4,z),rot=(0,0,14)); cetli(F(P,B1='vanilia2'),'HAMI?',loc=(X1+2.9,-8.8,z),rot=(0,0,9),scale=1.15)
        for x,le,c,n in ((-10,'le_barack','barack','X'),(-6.2,'le_menta','menta','Y'),(6.4,'le_levendula','levendula','Z'),(10.2,'le_vanilia','vanilia','???')): reagens(F(P,LQ2=le,B2=c),n,'MUTAGÉN',loc=(x,Y1+2.7,z))
        ceruza(F(P,B3='vanilia2'),9,loc=(2,Y0-1.1,z),rot=(0,0,3))
    elif mi==1:
        csipesz(P,9,loc=(X0-1.7,-1,z),rot=(0,0,5)); szike(P,9,loc=(X0-3.6,-1.5,z),rot=(0,0,-3)); cetli(F(P,B1='vanilia2'),'RÁZD!',loc=(X0-2.8,Y0+1.2,z),rot=(0,0,-10),scale=1.15)
        tucerna(F(P,B2='levendula',B1='levendula'),loc=(X0-2.8,Y1-2.6,z)); bogre(P,'FŐNÖK',loc=(X1+3.0,Y1-3.2,z),rot=(0,0,20)); stopper(P,loc=(X1+2.6,1.0,z),rot=(0,0,-14)); fecskendo(P,.35,5.6,loc=(X1+3.4,-6.0,z),rot=(0,0,8)); gemkapocs(P,P['B3'],loc=(X1+5.6,-2.6,z),rot=(0,0,50))
        for x,le,c in ((-9,'le_menta','menta'),(-3,'le_barack','barack'),(4,'le_levendula','levendula')): erlenmeyer(F(P,LQ=le,B2=c),.9,loc=((X0+X1)/2+x,Y1+3.0,z))
        ceruza(F(P,B3='korall2'),9,loc=((X0+X1)/2-6,Y0-1.0,z),rot=(0,0,-3)); vonalzo(P,15,loc=((X0+X1)/2+7,Y0-1.3,z),rot=(0,0,1))

def mutagen(P):
    alatet_(P); X,Y0,Y1=14.2,-8.0,10.4; haz_(P,0,(Y0+Y1)/2,2*X,Y1-Y0,[(0,0,24.4,12.4,.9)])
    lap('agar',24.6,12.6,.4,.6,.05,P['AGAR'],loc=(0,0,-.4)); boxes('avon',[(x*1.5,0,.004,.035,12.2,.006) for x in range(-8,9)]+[(0,y*1.5,.004,24.2,.035,.006) for y in range(-4,5)],P['AGARV'])
    perem_(P,0,0,24.4,12.4,.9,P['B3'])
    kijelzo(P,0,8.55,.5,8,1.75); gomb_(P,-11.6,8.5,.5,1.05,30); gomb_(P,11.6,8.5,.5,1.05,-60); szellozo_(P,-7.2,8.5,.5,4.4,1.5); szellozo_(P,7.2,8.5,.5,4.4,1.5)
    text('MUTAGÉN-TERÍTŐ 3000',.62,P['B3'],loc=(-8.0,-7.3,.52),font='tabla',ex=.01); text('KÉZZEL NE!',.5,P['PEC'],loc=(9.6,-7.3,.52),font='tabla',ex=.01)
    asztali(P,-X,X,Y0,Y1,0)
def kapszula(P,n):
    # Halvány levendula asztal és palakék tálcák: a sav és az arany így is elválik, de a kép nem harsány. A méretek: src/minigames/kapszula/state.ts FALX, FALZ, KOZX, KOZZ.
    P['ALATET']=mat('alatetlev','#d3cbe6',.75); P['ALATV']=mat('alatetlevv','#ece8f6',.75); P['SZONYEG']=mat('szonyegpala','#5b83a6',.85); P['SZVON']=mat('szonyegpalav','#7fa1be',.8)
    k=(-1,0) if n==4 else (-1,0,1); c=-5.45 if n==4 else 0; X=(n/2)*5.45+.9; Y0,Y1=-10.25,10.65
    alatet_(P); helyek=[(10.9*a,4.7*b) for a in k for b in (-1,1)]
    haz_(P,c,(Y0+Y1)/2,2*X,Y1-Y0,[(x,y,10.35,8.85,1.0) for x,y in helyek],R=1.8)
    for x,y in helyek:
        lap('szonyeg',10.5,9.0,.4,.8,.04,P['SZONYEG'],loc=(x,y,-.4)); perem_(P,x,y,10.35,8.85,1.0,P['B1'],k=.2)
        boxes('szvon',[(x+i,y,.004,.03,8.5,.006) for i in range(-4,5)]+[(x,y+i,.004,10.0,.03,.006) for i in range(-3,4)],P['SZVON']); torus('kor',1.25,.035,P['SZVON'],loc=(x,y,.006))
    text(f'RÁZÓGÉP {n}X',.68,P['B3'],loc=(c-X+4.4,Y1-.78,.52),font='tabla',ex=.01); fenyek(P,c+X-5.4,Y1-.72,.45,3,['#7dff8a','#ffc94d','#ff6a5e'])
    asztali(P,c-X,c+X,Y0,Y1,1)
def kabel(P):
    global ASZT
    ASZT=-2.6; z=ASZT+.02; alatet_(P,80,50); F=valt
    csempefal(F(P,FAL='#f1f3ee',FUGA='#cfdcdd'),86,loc=(0,13,ASZT)); lap('hatperem',90,1,1.1,.2,.2,P['W'],loc=(0,12.4,ASZT)); csatorna(P,26,4,loc=(-7,12.6,ASZT+5.6))
    for s,szin,m2 in ((-1,'#35c3ee','jelbal'),(1,'#ff6fae','jeljobb')):
        J=mat(m2,szin,.4,coat=.3); L=mat(m2+'l',szin,.4,emit=1.5); x=s*7.75
        lap('talp',11.1,8.7,.5,1.1,.15,J,loc=(x,0,z)); stack('dobogo',rr(11.2,8.8,1.1,14),[(.3,z+.5),(0,z+.62,.1),(0,.16,.24),(.5,.16)],P['W'],loc=(x,0,0),seg=6)
        lap('szonyeg',10.1,7.7,.2,.6,.05,P['SZONYEG'],loc=(x,0,0)); boxes('szegely',[(x,e*3.62,.21,9.6,.09,.01) for e in (-1,1)],J)
        for dx in (1.6,-1.9): 
            for e in (-1,1):
                for q_ in (-1,1): boxes('nyil',[(x+s*(dx+.0),e*2.6-q_*.36,.21,1.15,.22,.012,q_*s*40)],J,bev=.004)
        for e in (-1,1): 
            cs('oszlop',[(0,.16),(.5,.16),(.5,.34,.05),(.2,.42,.05),(.2,2.5),(0,2.5)],P['ST'],n=36,loc=(s*2.75,e*3.45,0)); ball('kapulampa',.38,L,loc=(s*2.75,e*3.45,2.75))
        for dx in (-4.6,4.6): 
            for e in (-1,1): screw(.24,P['ST'],P['INK'],loc=(x+dx,e*4.12 if False else e*3.98,.17),rot=(0,0,30*e+dx))
    # savas üvegtál a két emelvény között
    G=P['G']; g=rr(4.1,10.4,.8,12); loft('savtal',[[(a,b,h) for a,b in g(i)] for i,h in fillet([(.12,z+.15),(.12,-.35,.03),(-.02,-.35,.06),(0,z,.2),(.6,z)],5)],G,cap=False)
    lap('savfenek',3.7,10,.2,.6,.05,mat('savalj','#a8d93a',.4),loc=(0,0,z)); sv=liquid('sav',(.93,1,.42),(.55,.86,.08),.75,emit=.5); lap('sav',3.8,10.1,1.35,.65,.12,sv,loc=(0,0,z+.12))
    boxes('savtabla',[(0,-5.28,-1.55,1.7,.06,1.0)],mat('sarga','#ffd84a',.5)); text('SAV',.72,P['INK'],loc=(0,-5.33,-1.56),rot=(90,0,0),font='tabla',ex=.01)
    # kijelző az emelvények mögött
    with grp('muszer',loc=(0,7.3,ASZT)):
        lap('mtalp',13.6,3.4,.8,.9,.2,P['B3']); 
        for s in (-1,1): lap('labszar',1.3,1.1,3.2,.3,.1,P['W'],loc=(s*4.6,.2,.7))
        with grp('fej',loc=(0,0,5.6),rot=(57,0,0)):
            lap('mhaz',14.2,4.7,1.5,.9,.25,P['W'],loc=(0,0,-1.5)); lap('mkeret',11.4,3.3,.16,.4,.06,P['TOLO'],loc=(0,0,0)); lap('mkij',11,2.9,.05,.25,.02,P['LCD'],loc=(0,0,.15))
            for s in (-1,1): 
                for e in (-1,1): screw(.24,P['ST'],P['INK'],loc=(s*6.45,e*1.75,0),rot=(0,0,20*s+e*30))
    # holmik
    kemcsotarto(F(P,LQ='le_barack',LQ2='le_levendula'),loc=(-12.8,9.4,z),rot=(0,0,8)); bogre(P,'NEM KÁVÉ',loc=(13.2,8.6,z),rot=(0,0,14)); kaktusz(F(P,LEVEL='#86c56f'),loc=(18.5,8.8,z)); erlenmeyer(F(P,LQ='le_menta',B2='menta'),1.0,loc=(-18.6,9,z)); reagens(F(P,LQ2='le_vanilia',B2='vanilia'),'SAV','99,9 %',loc=(9.3,10.4,z)); gomblombik(F(P,LQ='le_levendula'),2.0,2.5,loc=(-8.6,10.6,z))
    gemkapocs(P,P['B3'],loc=(-9,-7.0,z),rot=(0,0,70)); ceruza(F(P,B3='vanilia2'),9,loc=(6.2,-6.3,z),rot=(0,0,4)); cetli(F(P,B1='vanilia2'),'HOPPÁ!',loc=(-13.2,-7.0,z),rot=(0,0,8),scale=1.1); gumidugo(F(P,B2='korall'),.7,loc=(-4.6,-7.2,z)); szemgolyo(P,.7,(.2,-.8,.6),loc=(-1.2,-7.6,z)); stopper(P,loc=(14.9,-7.0,z),rot=(0,0,-20))

if __name__=='__main__':
    nev=sys.argv[1]; w=int(sys.argv[2]) if len(sys.argv)>2 else 2240; spp=int(sys.argv[3]) if len(sys.argv)>3 else 48
    S=reset(); lib.S=S; P=P0=hpal(); alap(P)
    dict(mutagen=mutagen,kabel=kabel,kapszula4=lambda P:kapszula(P,4),kapszula6=lambda P:kapszula(P,6))[nev](P)
    k=KAMERA[nev]; megvilagit((k[0],0,0)); jatekkamera(*k,tavol=1); c=S.camera.data; c.angle=2*math.atan(math.tan(c.angle/2)*lib.TULLOG)
    ut=os.path.join(lib.GYOKER,'public','premium',nev); ki=sys.argv[4] if len(sys.argv)>4 else '/tmp/'+nev+'.png'
    render(ki,w,int(w*9/16),spp,adaptive=.03 if spp>30 else .08)
    if len(sys.argv)<=4:
        import numpy as np; from PIL import Image
        i=np.asarray(Image.open(ki).convert('RGB')).astype(np.float32)/255; i=np.clip(i+.10*(i-.5)*4*i*(1-i),0,1); g=i.mean(2,keepdims=True); i=np.clip(g+(i-g)*1.1,0,1)
        Image.fromarray((i*255+.5).astype(np.uint8)).save(ut+'.webp',quality=92,method=6)
