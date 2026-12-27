"""A váró: két fehér laborpolc a csempefalon. Minden helyen egy befőttesüveg: amíg nincs gazdája, benne úszik az alany (varo-teli), utána üres, a fedele mellette (varo).
A helyek (x: -4.4, 0, 4.4; z: 0 és -4.7) a stage.ts `shelfSpot` függvényében vannak. Bal oldalt a QR-tábla takar, felül a cím, alul a gombok.
Futtatás: .venv-blender/bin/python art/labor/varo.py proba|jatek [ures|teli]
"""
import sys; sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *; import lib; import hatter as h, szem; from hatter import *; from szinek import *
R,H,K=2.15,4.2,.64
POZ=(('Idle',.0,-14,7),('Jump',.6,12,-8),('Fall',.3,-8,10),('Idle',.5,10,9),('Win',.35,-10,-7),('Jump',.4,14,8))   # mozdulat, pillanat, elfordulás, dőlés
def fedo(P,**k):
    with grp('fedo',**k): stack('teto',knurl(R*.97,40,.05,n=320),[(.08,0),(0,.06,.04),(0,.77,.14),(.24,.87)],P['W'],ang=50); lathe('fedobetet',[(0,.86),(R*.62,.86),(R*.6,.94,.04),(0,.94)],P['B2'],n=64)
def jelenet(teli):
    S=reset(); lib.S=S; P=hpal(); falszin(P,'feher','vanilia1'); PF=[valt(P,B2=c) for c in ('vanilia','levendula','barack','barack','vanilia','levendula')]
    P['LE']=liquid('varole',(.97,1,1),(.72,.95,1.0),.10,emit=.55)
    csempefal(P,w=70,h=22,loc=(-5,4.6,-14)); SA,SM=P['FAL'],mat('csempe_menta','#cdeee3',.22,coat=.5); multimat(bpy.data.objects['csempek'],[SA,SM],lambda c:int(c.z<9.2))   # az alsó két csempesor menta
    parkany(P,w=70,loc=(-5,4.6,8)); festettfal(P,w=70,loc=(-5,4.6,8))
    for r,z in enumerate((0,-4.7)):
        slab('polclap',13.9,6.2,.92,.16,.08,P['W'],loc=(0,1.45,z-.94)); boxes('polcsav',[(0,-1.66,z-.80,13.2,.05,.10)],P['B2'])
        for s in (-1,1): slab('konzol',.4,5.4,1.1,.12,.08,P['B2'],loc=(s*5.9,1.9,z-2.0))
        for i in range(3):
            n=r*3+i; x=(i-1)*4.4; y=2.3
            szem.uveg(P,R,H,.95 if teli else .30,None,'LE',loc=(x,y,z),scale=K)
            if teli:
                fedo(PF[n],loc=(x,y,z+(H+.08)*K),scale=K); a,f,rz,d=POZ[n]
                character(n,a,f,(x,y,z+(.30,.36,.30,.34,.30,.30)[n]),rotz=rz,scale=(.93,.86,.86,.93,.82,.93)[n],tilt=(0,d))
            else: d=(1,-1,1,-1,1,-1)[n]; fedo(PF[n],loc=(x+d*.62,y,z+(H+.52)*K),rot=(0,d*(20+3*(n%3)),0),scale=K)
    reagens(valt(P,LQ2='le_barack',B2='barack'),'TRUTYI','friss',loc=(2.2,3.6,0),scale=.42); kemcsotarto(valt(P,LQ='le_levendula',LQ2='le_vanilia',B2='levendula'),n=3,szintek=(.7,.4,.8),dugok=(1,),loc=(-2.2,3.7,-4.7),scale=.36); cseppentos(P,loc=(2.2,3.6,-4.7),scale=.46)
    laborfeny(); area((-6,-16,8),(-4,4,0),16,2600,'#f2fbff'); jatekkamera(-4.9,-.8,0,24.7,13.9,7,20,tavol=1); return S
if __name__=='__main__':
    for v in sys.argv[2:] or ('ures','teli'):
        S=jelenet(v=='teli')
        if sys.argv[1]=='jatek': jatekba('varo-teli' if v=='teli' else 'varo',mit=('lap',),kihagy=('kepi',),sut={o['mozgo'] for o in S.objects if o.get('mozgo')})
        else: render(os.path.join(ITT,'ki',f'varo-{v}.png'),960,540,10,adaptive=.1)
