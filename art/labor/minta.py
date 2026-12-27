"""A kiválasztott koncepciókép (minta.png) jelenete. Futtatás: .venv-blender/bin/python art/labor/minta.py 960 24 minta"""
from lib import *; import lib, props, szoba
from props import *; from szoba import *
def build():
    S=reset(); lib.S=S; P=palette(); Q=palyaszin()
    CLR=['#e5231f','#1f62e8','#f0b41c','#1fae4b','#8a35e0','#f0701c']
    pult(P,Q); fal(P,Q); alatet(P,.6,-3.5,31,19.5)
    # állomások
    AX,AY=.75,-4.4; BL,BR=(-13.2,1.8,.17),(0,0,-15); RX,RY,JH=1.5,11.0,2.6; EX,EY=-6.35,6.6
    with grp('A',loc=(AX,AY,.17)): kevero(P,bar=24)
    with grp('B',loc=BL,rot=BR): mikroszkop(P,down=-.3)
    with grp('C',loc=(13.0,1.6,.17),rot=(0,0,7),scale=.97):
        info,(H,half,hang,a)=merleg(P,tilt=13)
    emelo(P,8.2,7.6,JH,loc=(RX,RY,0))
    with grp('D',loc=(RX,RY,JH)):
        reaktor(P); felho(P,2,8,.7,loc=(1.9,0,13.7)); felho(P,5,6,.5,loc=(3.7,.4,15.4))
    csoszem(P,n=5,loc=(EX,EY,10.4)); dobogo(P,1.9,2.7,loc=(EX,EY,0)); eyeball(P,1.0,look=(.35,-1,.2),loc=(EX+.05,EY-.15,8.0))
    # alanyok
    z=3.0+.17; K=1.27
    with grp('A2',loc=(AX,AY,0)):
        character(2,'Jump',.75,(-2.7,-1.7,z+1.15),rotz=-4,scale=K)
        character(3,'Hit',.5,(3.3,1.6,z+1.0),rotz=-18,scale=K,tilt=(-8,20))
    character(0,'Jump',.75,(EX,EY-.1,3.0),rotz=6,scale=1.42)
    with grp('B2',loc=BL,rot=BR):
        character(1,'Carry',.3,(1.7,-.1,4.77),rotz=16,scale=(1.29,1.29,1.29))
    for l,i,ac,f,rz,x,dz in (('BAL',4,'Jump',.75,10,0,.12),('JOBB',5,'Hit',.5,-10,-.55,0)):
        PARENT.append(info[l]); character(i,ac,f,(x,-.35,-4.7-.5+dz),rotz=rz,scale=K)
        if l=='JOBB': suly(P,loc=(1.25,-.6,-4.7-.5),scale=1.1)
        PARENT.pop()
    # háttér
    polc(P,17.0,22.6,13.3,24.5); ablak(P,-16.5,23,15.0,21,18)
    lids=[((-1.95,-1.0,1.75),(0,-78,0)),((.55,-.1,5.35),(0,15,0)),((1.0,-.2,5.5),(0,33,0)),((-1.95,-1.0,1.75),(0,-78,0)),((-.4,-.1,5.3),(0,-11,0)),((1.95,-1.0,1.75),(0,78,0))]
    for i in range(6): befott(P,i+1,CLR[i],fill=(.3,.5,.2,.42,.33,.25)[i],loc=(8.2+i*3.55,20.1,13.8),lidpose=lids[i],scale=.86)
    # gemkapocslánc: itt szöktek meg
    zc=17.7; x0=6.55
    gemkapocs(P,loc=(x0+.3,19.6,zc+.1),rot=(90,0,20),scale=.7)
    for i in range(9): gemkapocs(P,P['ST'] if i%2 else P['W'],loc=(x0+.12*math.sin(i*.9),17.9-.04*i,zc-1.1-1.72*i),rot=(90,7*math.sin(i*1.7),(18 if i%2 else -38)),scale=.72)
    kemcsotarto(P,loc=(-23.4,13.5,0),rot=(0,0,8)); 
    # előtér
    with grp('J',loc=(13.0,-6.4,0),rot=(0,0,-13),scale=.62): jegyzet(P)
    with grp('CER',loc=(15.9,-3.6,.62),rot=(0,2,-52),scale=.78): ceruza(P,L=9.5,rot=(0,90,0))
    petri(P,2.1,content='LQ2',loc=(-11.6,-7.2,.17)); eyeball(P,.9,look=(.7,-1,.55),loc=(-11.9,-7.4,1.27)); gemkapocs(P,loc=(-7.4,-8.3,.24),rot=(0,0,50)); gemkapocs(P,P['B3'],loc=(-16.9,-5.4,.09),rot=(0,0,-20))
    # fény
    world(.38,top='#f3faff',bot='#d8ebf6')
    area((-20,-20,30),(0,0,3),7,12500,'#fff5e6'); area((26,-16,18),(2,0,5),16,1700,'#cfeaff'); area((-8,18,30),(0,4,4),16,3600,'#eaf7ff')
    return S
if __name__=='__main__':
    w=int(sys.argv[1]); spp=int(sys.argv[2]); out=sys.argv[3]
    build(); camera((0,-41,15.5),(0,0,6.9),36.5,fstop=.12,focus=(0,-2,4))
    if len(sys.argv)>5:
        S=lib.S; b=[float(x) for x in sys.argv[5].split(',')]; S.render.use_border=True; S.render.use_crop_to_border=True; S.render.border_min_x,S.render.border_min_y,S.render.border_max_x,S.render.border_max_y=b
    render(f'{lib.ITT}/ki/{out}.png',w,w*9//16,spp)
