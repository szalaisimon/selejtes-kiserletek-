"""blender -b -t 6 -P art/labor/probak.py -- beka (játékonként külön folyamat)"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from szoba import *
from szinek import falszin, szinben
import lib

# Szélesség, kameraközép, dőlés, fal. Lásd a színpadok shot értékeit.
rooms = {
    'beka': (21, 2.3, 19, 'zsalya'),
    'kerek': (29, 0.8, 41, 'vanilia'),
    'karate': (21, 1.8, 18, 'feher'),
    'csirke': (32, 1.7, 32, 'barack'),
    'mosoda': (23, 1, 33, 'menta'),
    'vagas': (21, 3, 11, 'levendula'),
}
name = sys.argv[-1]
w, y, pitch, color = rooms[name]
reset()
os.makedirs('/tmp/selejtes/labor', exist_ok=True)
for font in ('inter','semi'):
    lib.FONTS[font] = bpy.data.fonts.load(os.path.join(ITT,'tabla.ttf'))
P, Q = palette(), palyaszin()
falszin(Q, color)
edge = 14 if pitch > 25 else 10
side = -1 if name in ('karate','vagas','kerek') else 1
fal(P,Q,y=edge)
with grp("asztal",loc=(0,0,-.81)): pult(P,Q,front=-28,back=edge-.2)
polc(P,side*w*.39,edge-.3,5.3,10)
with szinben(LQ='le_'+('menta' if color=='feher' else color)):
    kemcsotarto(P,n=4,loc=(-side*w*.39,edge-2.6,.02),rot=(0,0,side*12))
    erlenmeyer(P,s=.85,loc=(side*w*.4,edge-2.5,5.8))
    fozopohar(P,1.42,3.8,.52,loc=(side*(w*.4-3.5),edge-2.6,5.8))
    spricni(P,loc=(side*w*.46,edge-3,.04),rot=(0,0,side*22))
    fozopohar(P,1.6,4.6,.63,loc=(side*(w*.46-3.4),edge-3,.02))
    if pitch>25:
        ceruza(P,loc=(-w*.47,1,.28),rot=(0,0,92))
        gemkapocs(P,loc=(w*.45,-5,.18),rot=(0,0,-18))
        gemkapocs(P,loc=(w*.46,-2,.18),rot=(0,0,25))
if name == 'mosoda':
    tube('csap',path3([(-7,7,.1),(-7,7,5),(-7,4,5),(-7,4,4)],1),.43,P['ST'],smooth=False)
    cyl('talp',.94,.55,P['W'],loc=(-7,7,0))
if name in ('vagas','karate'):
    for x in (-5.8,5.8):
        for z in (4.6,5.1,5.6,6.1):
            slab('rács',3,.25,.26,.1,.07,P['ST2'],loc=(x,edge-.6,z))
# A szörnyek talpa a munkalap síkján van.
with grp('tálca',loc=(0,0,-.8)):
    depth = {'beka':12,'karate':10,'vagas':10,'kerek':19,'csirke':19,'mosoda':16}[name]
    slab('perem',w*.9,depth,.63,1.3,.19,P['B2'])
    slab('zománc',w*.9-.32,depth-.32,.8,1.2,.22,P['W'])
    slab('betét',w*.9-1,depth-1,.81,1,.1,P['B1'])
    for s in (-1,1):
        for t in (-1,1):
            cyl('csavar',.15,.06,P['ST2'],loc=(s*(w*.45-.75),t*(depth/2-.75),.79))
jatekkamera(0,y,0,w,w*.5,pitch,21,tavol=1)
laborfeny()
jatekba(name,mit=('lap',),szeles=1920,spp=12)
