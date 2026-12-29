"""Sugármosoda: utcai autómosó pasztell kisvárosi házak előtt. python art/labor/helyszin_mosoda.py
A kamera párja a src/minigames/mosoda/view.ts `shot` értéke. A hat mosóállás a játékban él: x=-9,5..9,5, z=-5,7..5,9. A két forgó kefe (x=±4,9, y=9,2) és a galamb is a játék része."""
from kulter import *
import lib
from szinek import szinben
def halv(n,k=.42):
    c=SZIN.get(n,n); return '#'+''.join('%02x'%int(int(c[i:i+2],16)*(1-k)+255*k) for i in (1,3,5))
def haz(P,x,y,w,h,szin,teto,mag=0,bolt=False,ny='feher'):
    r=random.Random(mag); f=mat('haz_'+szin,halv(szin),.5,coat=.12); t=mat('teto_'+teto,halv(teto,.4),.45,coat=.2); uveg=mat('ablakuveg','#c5e2ef',.2,coat=.5)
    with grp('haz',loc=(x,y,0)):
        slab('test',w,4,h,.18,.1,f,loc=(0,2,0)); slab('labazat',w+.12,4.1,.4,.18,.06,P['ko1'],loc=(0,2,0)); slab('parkany',w+.3,4.3,.22,.18,.08,P['feher'],loc=(0,2,h))
        sil('teto',[([(-w/2-.15,0,.1),(w/2+.15,0,.1),(w/2-.7,1.5,.25),(-w/2+.7,1.5,.25)],False)],3.6,.08,t,loc=(0,2,h+.2),rot=(90,0,0))
        slab('kemeny',.6,.6,1.6,.1,.06,f,loc=(w*.28,2,h+.8))
        slab('ajto',1.0,1.9,.14,.16,.05,t,loc=(-w*.28,-.0,1.1),rot=(90,0,0)); ball('kilincs',.07,P['feher'],seg=14,loc=(-w*.28+.32,-.17,1.05))
        ax=w*.2
        slab('keret',w*.46+.2,1.4,.14,.14,.05,P['feher'],loc=(ax,-.0,1.45),rot=(90,0,0)); slab('uveg',w*.46,1.2,.14,.1,.03,uveg,loc=(ax,-.05,1.45),rot=(90,0,0)); slab('oszto',.09,1.2,.1,.03,.02,P['feher'],loc=(ax,-.14,1.45),rot=(90,0,0))
        if bolt:
            n=7; W=w*.94
            for i in range(n): slab('ponyva',W/n+.01,1.15,.12,.05,.04,t if i%2 else P['feher'],loc=(-W/2+(i+.5)*W/n,-.45,2.45),rot=(24,0,0))
        else:
            slab('lada',w*.46,.42,.32,.1,.06,P['deszka'],loc=(ax,-.28,.5)); [ball('virag',.15,mat('v%d'%i,SZIN[('korall','vanilia','levendula')[i%3]],.5),seg=14,loc=(ax-w*.19+i*w*.095,-.3,.92)) for i in range(5)]
        for s in (-1,1):
            if h>4: slab('keret',1.1,1.1,.12,.12,.05,P['feher'],loc=(s*w*.24,-.0,3.55),rot=(90,0,0)); slab('uveg',.92,.92,.12,.08,.03,uveg,loc=(s*w*.24,-.05,3.55),rot=(90,0,0))
def jelenet():
    reset(); lib.S=bpy.context.scene; P=kpal(); eg('#bfe0f2','#f7fbff')
    asz=mat('aszfalt','#aebccd',.7); asz2=mat('aszfalt2','#c6d1de',.7)
    talaj(asz,hatul=60); slab('jarda',80,8,.4,.2,.06,mat('jarda','#d9cdd2',.6),loc=(0,14.4,-.2)); slab('szegely',80,.4,.5,.12,.08,P['feher'],loc=(0,10.35,-.22))
    for i in range(27): boxes('fuga',[(-39+i*3,12.4,.21,.05,4,.012)],mat('fuga','#c0b2ba',.7))
    boxes('savok',[(x,-.1,.006,.16,12.6,.012) for x in (-3.22,3.22)]+[(-9.68,-.1,.006,.16,12.6,.012),(9.68,-.1,.006,.16,12.6,.012)],P['feher'])
    # A kihajtó nyilai a kép elején.
    for x in (-6.45,0,6.45): sil('nyil',[([(-.28,0),(.28,0),(.28,.9),(.65,.9),(0,1.6),(-.65,.9),(-.28,.9)],False)],.02,.004,asz2,loc=(x,-8.2,.012))
    # Házsor.
    for a in ((-21.5,5,3.4,'levendula','levendula2',1,False),(-16.6,4.5,4.7,'vanilia','korall2',2,True),(-11.7,4.8,3.5,'barack1','barack2',3,False),(-6.8,4.6,4.9,'menta','zsalya2',4,True),(6.8,4.6,4.6,'korall1','korall2',5,False),(11.8,4.9,3.4,'levendula1','levendula2',6,True),(16.8,4.6,4.8,'zsalya','menta2',7,False),(21.7,4.8,3.5,'vanilia1','barack2',8,True)):
        x,w,h,c,t,m,b=a; haz(P,x,14.2,w,h,c,t,m,b)
    haz(P,0,16.5,7.4,6,'vanilia1','korall2',9)
    # Mosóalagút: fehér kapu, függönnyel. A kijelző és a galamb a tetején él.
    kek=mat('kapu','#cfe6f1',.35,coat=.3); kek2=mat('kapu2','#a9d3e6',.35,coat=.3)
    with grp('alagut',loc=(0,10.2,0)):
        slab('padlo',7.4,5,.12,.3,.05,kek2,loc=(0,1.2,0)); slab('hat',6.6,.3,4,.1,.05,mat('melye','#c3dbe8',.6),loc=(0,3.4,0))
        for s in (-1,1): slab('fal',.8,5,4.1,.28,.14,P['feher'],loc=(s*3.35,1.2,0)); slab('csik',.86,.3,.5,.1,.05,kek2,loc=(s*3.35,-1.25,1.1)); slab('csik',.86,.3,.5,.1,.05,kek2,loc=(s*3.35,-1.25,2.2))
        slab('tetej',8.0,5.4,.9,.4,.2,P['feher'],loc=(0,1.2,3.9)); slab('teteje2',7.4,4.8,.2,.35,.1,kek,loc=(0,1.2,4.75))
        for i in range(8): slab('fuggony',.7,.12,2.5+.25*(i%3),.1,.05,kek if i%2 else P['feher'],loc=(-2.45+i*.7,.1,3.95-2.5-.25*(i%3)))
    # Sampon helyett elszabadult spriccflakon, mellette kemcsövek a szappannak.
    with szinben(B2='korall',LDPE='menta1'): spricni(P,loc=(9.0,9.3,0),scale=.52,rot=(0,0,-14))
    hordo(P,mat('hordo','#cfe3ec',.4,coat=.2),loc=(-8.6,9.0,0),scale=.8); hordo(P,mat('hordo2',SZIN['korall1'],.4,coat=.2),loc=(-10.0,9.3,0),scale=.8); selejt(P,.42,loc=(-10.0,8.62,.82),rot=(90,0,0))
    def lampa(x,y):
        with grp('lampa',loc=(x,y,.2)): cyl('rud',.11,4.6,P['ko2'],n=24); slab('talp',.6,.6,.3,.1,.06,P['ko2']); ball('bura',.42,mat('bura','#fff6dc',.4,emit=.25),loc=(0,0,4.9)); cyl('sapka',.3,.16,P['ko2'],loc=(0,0,5.22),n=32)
    lampa(-13.2,10.9); lampa(13.6,10.9)
    def dezsa(x,y,s,mg):
        with grp('dezsa',loc=(x,y,.2),scale=s): lathe('cserep',[(0,0),(.6,0,.1),(.8,1,.1),(.7,1),(0,.95)],P['homok2'],n=40); lombkorona(P,P['lomb1'],mg,loc=(0,0,1.9),scale=.55)
    dezsa(14.6,8.6,1.1,3); dezsa(-14.3,8.2,1.1,4)
    # Tűzcsap és bólyák az elején, a sarkokban.
    with grp('tuzcsap',loc=(-12.2,-5.4,0),scale=.9):
        k=mat('csap',halv('korall2',.3),.35,coat=.4); lathe('test',[(0,0),(.62,0,.08),(.62,.25,.06),(.42,.3,.05),(.42,1.5,.1),(.55,1.6,.05),(.5,1.85,.2),(0,2.15)],k,n=48); [cyl('csonk',.2,.35,P['ko1'],loc=(s*.35,0,1.1),rot=(0,s*90,0),n=28) for s in (-1,1)]
    for x,y in ((12.4,-5.8),(13.4,-4.6),(-13.4,-1.0)):
        with grp('bolya',loc=(x,y,0)): slab('talp',1,1,.14,.15,.05,mat('bolya',halv('barack2',.35),.4,coat=.2)); lathe('kup',[(0,.1),(.38,.1,.04),(.09,1.35,.05),(0,1.4)],mat('bolya',halv('barack2',.35),.4,coat=.2),n=36); lathe('gyuru',[(.3,.5),(.315,.5),(.225,.85),(.2,.85)],P['feher'],n=36)
    jatekkamera(0,2.9,0,23,11.5,30,21,tavol=1); nappal(.98,(0,2,2)); area((-10,0,34),(0,14,3),20,5000,'#fff6e8')
if __name__=='__main__':
    jelenet(); jatekba('mosoda',mit=('lap',),szeles=1920,spp=16)
