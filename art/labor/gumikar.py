"""A Gumikar tenyésztőgépe. A két kijelzőt és a lényeket a játék rajzolja.
blender -b -t 6 --factory-startup --python art/labor/gumikar.py [-- szélesség minták]
"""
import os
import sys
import math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import premium as lab
from lib import reset, mat, boxes, tube, torus, grp, text, jatekkamera, TULLOG, GYOKER
from hatter import hpal, lap, szemgolyo, petri, gemkapocs, kaktusz, kemcsotarto, fecskendo, ceruza
from props import screw
from szinek import valt


def chamber():
    """A közös medence dupla tömítéssel, alul négy kifolyóval."""
    lab.haz_(P, 0, 0, 23.45, 23.45, [(0, 0, 20.48, 20.48, 1.65)], R=2.85)
    lab.perem_(P, 0, 0, 20.48, 20.48, 1.65, navy, k=.31)
    lap('tömítés', 20.54, 20.54, .12, 1.68, .042, light, loc=(0, 0, -.19))
    lap('zománc', 20.18, 20.18, .16, 1.5, .065, floor, loc=(0, 0, -.16))
    # A körbefutó minták közül csak a középső jel mutatja a repülés útvonalát.
    for r in (1.42, 1.6, 6.32, 6.4):
        torus('préselés', r, .029, mark, loc=(0, 0, -.008))
    for k in range(4):
        with grp('oldal', rot=(0, 0, k*90)):
            boxes('mérce', [(i*.4, 9.71, .002, .055, .38 if i%5==0 else .19, .006) for i in range(-20,21)], edge)
            boxes('irány', [(0, i*.45, .002, .056, .17, .01) for i in range(5,21)], mark)
            for x in (-5.65, 5.65):
                lap('foglalat', 5.6, .46, .06, .22, .02, navy, loc=(x, 11.08, .5))
                lap('cső', 5.28, .23, .12, .11, .047, light, loc=(x, 11.08, .53))
            for x in (-9.3, 9.3):
                screw(.245, P['ST'], P['INK'], loc=(x, 11, .49), rot=(0, 0, 24+x*5))
            for x in (-.38, .38):
                boxes('nyíl', [(x*.55, 1.0, .003, .55, .12, .006, x*83)], mark)
            for x in range(-2,3):
                for y in range(-2,3):
                    if x*x+y*y <= 5:
                        torus('lefolyó', .082, .023, mark, n=20, k2=6, loc=(8.78+x*.28,8.78+y*.28,0))
            with grp('sarok', loc=(10.14, 10.14, .504), rot=(0, 0, -45)):
                lap('jel',1.64,.52,.035,.23,.015,navy)
                boxes('csík',[(x*.33,0,.04,.16,.41,.018,29) for x in range(-1,2)],orange)


def panel(side):
    """Egy-egy oldalsó műszer, az egyik az állást, a másik a zsákmány értékét mutatja."""
    x = 15.85*side
    for y in (-7.1, 0, 7.1):
        lap('híd', 4, 2.45, 1.05, .6, .26, navy, loc=(12*side, y, -1.35))
        for i in (-1, 0, 1):
            lap('borda', 3, .27, .32, .13, .1, P['ST'], loc=(12*side, y+i*.55, -.34))
    for i, cable in enumerate((orange, navy)):
        tube('vezeték', [(x+side, 7, -1.05), (x+side, 10+i*.85, -.8),
                        (x-side*1.25, 11+i*.84, -1), (12.74*side, 11.7+i*.82, -1.4),
                        (9*side, 14+i, -1.4), (7*side, 19, -1)], .32, cable)
    lab.haz_(P, x, 0, 7.32, 18.45, [], R=1.16)
    lap('gumi', 6.61, 13.42, .24, .73, .1, navy, loc=(x, 0, .49))
    lap('kijelző', 6.23, 13.04, .065, .54, .03, screen, loc=(x, 0, .725))
    text('PONTSZÁM' if side<0 else 'ZSÁKMÁNY', .94, navy, loc=(x, 7.58, .51), font='tabla', ex=.016)
    lab.gomb_(P,x-1.42*side,-7.95,.5,.75,side*27)
    lab.szellozo_(P,x+side*1.1,-7.86,.5,1.98,.83,6)
    lab.fenyek(P,x-1.12,-7.11,.51,3,['#58d4bd','#ffd367','#ff694f'])


def desk():
    """Apró kellékek a szélesebb képernyőn látható asztalrészen."""
    z = lab.ASZT+.02
    lab.alatet_(P)
    for s in (-1,1):
        tube('tápkábel', [(14*s,-8,-1),(14*s,-10.65,-1.34),(16*s,-11.2,-1.57),
                       (21*s,-12,-1.56),(24*s,-16,-1.48)], .24, navy)
    kemcsotarto(valt(P,LQ='le_barack',LQ2='le_levendula'),loc=(-22.15,3.8,z),rot=(0,0,-80))
    kaktusz(valt(P,LEVEL='#87cf86'),loc=(-22,10,z),scale=1.22)
    for x,y,r in [(-21.7,-5.6,1.97),(21.72,4.6,1.94),(22.55,9.1,1.85)]:
        petri(valt(P,LQ2='le_menta'),r,tartalom='LQ2',loc=(x,y,z))
        szemgolyo(P,.83,(.5 if x<0 else -.42,-.45,.88),loc=(x,y,z+.9))
    fecskendo(P,.45,6.3,loc=(21.74,-4,z),rot=(0,0,-6))
    ceruza(valt(P,B3='korall2'),8,loc=(-22.1,-10.05,z),rot=(0,0,16))
    for x,y,r in [(19.65,-10,-15),(21.7,-9.6,31),(-21.2,-1.8,-7),(-22.4,-2.05,45)]:
        gemkapocs(P,loc=(x,y,z),rot=(0,0,r))


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    width, samples = map(int,args or [2880,96])
    scene = reset()
    P = lab.P0 = hpal()
    lab.alap(P)
    navy = mat('mélykék','#173858',.31,coat=.35)
    screen = mat('monitor','#102942',.46,emit=.1)
    orange = mat('narancs','#ffa12a',.28,coat=.5)
    floor = mat('medence','#18516c',.68)
    mark = mat('minta','#316e87',.64)
    edge = mat('osztás','#48a9b5',.48)
    light = mat('világítás','#53ffed',.24,emit=1.35)
    desk()
    chamber()
    panel(-1)
    panel(1)
    lab.megvilagit(redony=False)
    jatekkamera(0,.4,0,39.6,25.3,81,16,tavol=1)
    camera = scene.camera.data
    camera.angle = 2*math.atan(math.tan(camera.angle/2)*TULLOG)
    scene.render.engine='CYCLES'
    scene.cycles.samples=samples
    scene.cycles.use_denoising=False
    scene.cycles.max_bounces=6
    scene.cycles.sample_clamp_indirect=3
    scene.view_settings.view_transform='Khronos PBR Neutral'
    scene.render.resolution_x=width
    scene.render.resolution_y=width*9//16
    scene.render.resolution_percentage=100
    scene.render.image_settings.file_format='WEBP'
    scene.render.image_settings.quality=94
    scene.render.filepath=os.path.join(GYOKER,'public','premium','gumikar.webp')
    lab.bpy.ops.render.render(write_still=True)
