"""Az alanyok két bemutató képe. Futtatás: .venv-blender/bin/python art/labor/alanyok_kep.py csoport|elotte [kesz]

csoport  -> ki/alanyok.png               a hat új figura együtt, a laborasztalon
elotte   -> ki/alanyok-elotte-utana.png  figuránként a régi (public/models) és az új (ki), ugyanabból a szögből
"""
from lib import *; import lib
from hatter import *
CLR=['#e5231f','#1f62e8','#f0b41c','#1fae4b','#8a35e0','#f0701c']
REGI=os.path.join(GYOKER,'public','models',''); UJ=os.path.join(ITT,'ki','')

def lepcso(P,w,h,d,loc):
    """Zománcozott lépcsőfok, az elején világoskék csík és vonalzó-beosztás."""
    with grp('lepcso',loc=loc):
        slab('test',w,d,h,.55,.16,P['W']); slab('sav',w+.04,d+.04,.34,.57,.08,P['B2'],loc=(0,0,.32))
        items=[(-w/2+.8+i*.25,-d/2-.012,h-(.36 if i%4==0 else .27),.03,.03,.5 if i%4==0 else .3) for i in range(int((w-1.6)/.25)+1)]
        boxes('osztas',items,P['INK'])

def csoport(kesz):
    S=reset(); lib.S=S; P=hpal(); V=tavoli(P); terem(P,csat=False); lib.CH=UJ; K=1.6
    lap('alatet',19,11.5,.1,.5,.03,P['B1'],loc=(0,-2.2,0))
    H=3.35; lepcso(P,16.4,H,4.2,(0,1.0,.1))
    for i,a,f,x,rz,dz in ((1,'Idle',.2,-4.9,-6,0),(4,'Win',.3,.2,-4,0),(3,'Idle',.5,4.9,5,0)): character(i,a,f,(x,.35,H+.1+dz),rotz=rz,scale=K)
    for i,a,f,x,rz,dz in ((2,'Jump',1,-5.0,-6,0),(0,'Idle',.3,0,-6,0),(5,'Idle',.25,5.0,5,0)): character(i,a,f,(x,-3.7,.1+dz),rotz=rz,scale=K)
    # a hat kinyitott üveg: innen jöttek
    fedok=[((-1.95,-1.0,1.75),(0,-78,0)),((.55,-.1,5.35),(0,15,0)),((1.0,-.2,5.5),(0,33,0)),((-1.95,-1.0,1.75),(0,-78,0)),((-.4,-.1,5.3),(0,-11,0)),((1.95,-1.0,1.75),(0,78,0))]
    for i in range(6): befott(V,i+1,CLR[i],szint=(.3,.5,.2,.42,.33,.25)[i],fedohely=fedok[i],loc=((i-2.5)*4.9,16.5,0),scale=1.22)
    kemcsotarto(V,loc=(-17.6,9.5,0),rot=(0,0,14),scale=.95); erlenmeyer(P,s=1.05,loc=(-11.6,5.2,0)); fozopohar(P,r=1.7,h=4.4,loc=(11.4,4.6,0)); erlenmeyer(V,s=1.3,szint=.6,loc=(16.5,9.5,0))
    petri(P,1.5,tartalom='LQ2',loc=(9.6,-4.6,.0)); gemkapocs(P,loc=(-9.3,-5.4,.08),rot=(0,0,35))
    laborfeny(); camera((0,-33,9.6),(0,0,3.95),66,fstop=.2,focus=(0,-2.4,3)); kep('alanyok',kesz)

def elotte(kesz):
    """Vitrin hat rekesszel: egyforma polcok, párhuzamos vetítés, hogy minden figurát pontosan ugyanabból a szögből lássunk."""
    S=reset(); lib.S=S; P=hpal(); W,HH=6.9,4.35; K=1.18
    hatlap=mat('hatlap','#b9dcef',.6); slab('fal',60,.3,30,.1,.02,hatlap,loc=(0,2.2,-9))
    for r in range(2):
        z=(1-r)*HH; slab('polc',30,4.6,.34,.12,.1,P['W'],loc=(0,0,z-.34)); boxes('el',[(0,-2.31,z-.17,30,.02,.1)],P['B2'])
        for c in range(3):
            i=r*3+c; x=(c-1)*W
            if c: slab('valaszto',.22,3.4,HH-.34,.1,.06,P['W'],loc=(x-W/2,.45,z))
            for s,ut,cim in ((-1,REGI,'RÉGI'),(1,UJ,'ÚJ')):
                lib.CH=ut; a,f=(('Idle',.0),('Idle',.0),('Idle',.0),('Idle',.0),('Idle',.0),('Idle',.0))[i]; character(i,a,f,(x+s*1.62,-.35,z),rotz=-16,scale=K)
                with grp('cimke',loc=(x+s*1.62,-2.34,z-.17)):
                    lap('t',1.5,.42,.05,.1,.02,P['W'] if s<0 else P['INK'],rot=(90,0,0)); text(cim,.3,P['INK'] if s<0 else P['W'],loc=(0,-.06,-.005),rot=(90,0,0),font='tabla',ex=.004)
    world(.5,top='#f3faff',bot='#d8ebf6'); area((-20,-26,22),(0,0,3),7,11500,'#fff5e6'); area((26,-20,12),(2,0,3),16,2300,'#cfeaff')
    o=camera((0,-40,HH-.05+7.05),(0,0,HH-.05),50); o.data.type='ORTHO'; o.data.ortho_scale=3*W; kep('alanyok-elotte-utana',kesz)

if __name__=='__main__': dict(csoport=csoport,elotte=elotte)[sys.argv[1]]('kesz' in sys.argv)
