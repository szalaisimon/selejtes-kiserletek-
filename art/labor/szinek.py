"""Kiegészítő színek a fehér és világoskék laborhoz. Halvány, tiszta pasztellek: a telített szín csak a játékosoké.

A meglévő kellékeket nem kell átírni: amit a `with szinben(B2='menta', LQ='le_barack'):` blokkban építesz, annak az anyagai cserélődnek.
Kulcs: a `palette()` kulcsa (B1, B2, B3, W, LQ, FAL...) vagy az anyag neve. Érték: egy itteni szín neve, '#rrggbb', vagy kész anyag.
Próbához: LABOR_KI=<mappa> ide ír a játék mappája helyett, LABOR_SZEL=<képszélesség> kicsi és gyors képet ad.
"""
import lib, os, colorsys
from lib import mat, liquid, lin, bpy, contextmanager
SZIN=dict(     # a render telítettebbet ad ennél: a képen mérve ezekből lesz a kért pasztell
    menta='#b9ead9',menta1='#dcf4ec',menta2='#86d3b9', zsalya='#c0dcc4',zsalya1='#e2efe3',zsalya2='#97c4a0',
    vanilia='#ffecc0',vanilia1='#fff6e2',vanilia2='#f8dc9c', barack='#ffd5c0',barack1='#ffece1',barack2='#f8b99c',
    korall='#fac3b8',korall1='#fde5e0',korall2='#ef9f90', levendula='#dad3f5',levendula1='#eeebfb',levendula2='#bbb0e8',
    fa_='#ecd5b3',fa1='#f6ead6',fa2='#d9b88d')
FALAK=dict(menta=('#cdeee3','#f3fbf8'),zsalya=('#d5e8d7','#f5faf5'),vanilia=('#fff0cf','#fffaf0'),barack=('#ffe9e0','#fffaf7'),levendula=('#dfdaf5','#f7f6fd'),feher=('#eef3f4','#cfe5ee'))
def falszin(P,nev,festek=None):
    """A csempefal színe ebben a helyszínben: csempe, fuga, és ha kell, a fölötte lévő festett fal."""
    c,f=FALAK[nev]; P['FAL']=mat('csempe_'+nev,c,.22,coat=.5); P['FUGA']=mat('fuga_'+nev,f,.8)
    if festek: P['FALF']=mat('falfestek_'+festek.strip('#'),SZIN.get(festek,festek),.7)
LE=dict(le_menta=((.86,1,.95),(.42,.84,.70)),le_barack=((1,.93,.86),(.98,.64,.44)),le_levendula=((.95,.93,1),(.66,.58,.92)),le_vanilia=((1,.98,.86),(.99,.82,.46)),le_korall=((1,.92,.90),(.95,.52,.46)),le_zsalya=((.93,1,.93),(.50,.76,.54)))
NEV=dict(W='zomanc',W2='mattfeher',CER='keramia',B1='halvany',B2='vilagoskek',B3='kek',INK='tinta',RUB='gumi',LQ='folyadek',LQ2='folyadek2',FAL='csempe',FUGA='fuga',FALF='falfesték',PAD='pult',SZEK='szekreny',RONGY='rongy',LEVEL='level',FA='fa',HUS='hus',LDPE='ldpe',SZIL='szilikon',VIZ='viz',FORM='formalin',PEC='pecset',ST2='acel2')
def szin(n,rough=.36,coat=.3):
    """Anyag név vagy színkód szerint."""
    if not isinstance(n,str): return n
    if n in LE: return liquid(n,*LE[n],.55,emit=.38)
    return mat('szin_'+n.strip('#')+('' if (rough,coat)==(.36,.3) else f'_{rough}_{coat}'),SZIN.get(n,n),rough,coat=coat)
def valt(P,**cs):
    """A paletta másolata néhány kicserélt kulccsal: valt(P,B2='menta')."""
    return {**P,**{k:szin(v) for k,v in cs.items()}}
def _tav(m):
    """Távoli változat, mint a hatter.tavoli(): lágyabb, világosabb."""
    if 'ki' in m: return m
    n=m.name+'_tav'
    if n not in lib.MATS:
        u=m.copy(); u.name=n; b=u.node_tree.nodes['Principled BSDF']; c=b.inputs['Base Color'].default_value; kod=lin('#eaf1f3')
        b.inputs['Base Color'].default_value=(*[a*.68+z*.32 for a,z in zip(c[:3],kod)],1); b.inputs['Coat Weight'].default_value*=.35; b.inputs['Roughness'].default_value=.5; lib.MATS[n]=u
    return lib.MATS[n]
def atszinez(obs,**cs):
    cs={NEV.get(k,k):szin(v) for k,v in cs.items()}
    for o in obs:
        if o.type not in ('MESH','CURVE','FONT'): continue
        ms=o.data.materials
        for i,m in enumerate(ms):
            if m is None: continue
            n=m.name.rsplit('.',1)[0] if m.name[-4:-3]=='.' else m.name
            if n in cs: ms[i]=cs[n]
            elif n.endswith('_tav') and n[:-4] in cs: ms[i]=_tav(cs[n[:-4]])
@contextmanager
def szinben(**cs):
    """Amit a blokk létrehoz, annak az anyagait cseréli."""
    elott=set(bpy.data.objects); yield
    atszinez([o for o in bpy.data.objects if o not in elott],**cs)
def utodok(e):
    for o in e.children: yield o; yield from utodok(o)
def targyszin(nev,*valtozatok,ben=None):
    """A kész jelenetben a `nev` kezdetű csoportok (sorban, körbejárva) kapják a változatokat: targyszin('reagens',dict(LQ='le_barack'),dict(LQ='le_menta')). `ben`: csak az ilyen nevű ős alatt."""
    k=0
    for e in list(bpy.data.objects):
        if e.type!='EMPTY' or e.name.split('.')[0].rstrip('_0123456789')!=nev: continue
        if ben and not any(a.name.startswith(ben) for a in lib._osok(e)): continue
        atszinez(utodok(e),**valtozatok[k%len(valtozatok)]); k+=1
def atfest(nev,szinkod):
    """Egy már létező, csak ebben a helyszínben használt anyag színét írja át."""
    m=lib.MATS.get(nev)
    if m: m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(*lin(SZIN.get(szinkod,szinkod)),1)

if os.environ.get('LABOR_KI'): lib.JATEK=os.environ['LABOR_KI']
if os.environ.get('LABOR_SZEL'):
    _r=lib.render; _w=int(os.environ['LABOR_SZEL'])
    lib.render=lambda ut,w,h,spp,**k: _r(ut,_w,int(_w*h/w),10,**{**k,'adaptive':.1})

def zoldit(): atfest('level','#a3cfa4')      # a növény legyen növényzöld
