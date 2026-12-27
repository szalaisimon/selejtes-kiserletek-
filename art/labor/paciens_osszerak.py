"""A tábla fájljai: public/models/labor/paciens.glb (test csontvázzal, mozgásokkal), paciens-asztal.glb (a terem és a kellékek) és paciens-bor.webp (a bőr domborzata és erei).
A paciens_palya.py sütött fényét teszi a modellekre: a fény a képben van, ezért gyenge gépen is gyors. Az élő fényeket a src/display/elobor.ts adja hozzá.
Futtatás: .venv-blender/bin/python art/labor/paciens_osszerak.py"""
import json,struct,io,os
import numpy as np
from PIL import Image,ImageDraw,ImageFilter
ITT=os.path.dirname(os.path.abspath(__file__)); KI=os.path.join(ITT,'ki','paciens'); HOVA=os.path.join(ITT,'..','..','public','models','labor')
def olvas(ut):
    b=open(ut,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; return json.loads(b[20:20+n]),b[20+n+8:]
def webp(kep,q=84): f=io.BytesIO(); kep.convert('RGB').save(f,'WEBP',quality=q,method=6); return f.getvalue()
#          fényerő, színerő
KIDOLGOZ=dict(bor=(1.45,1.16),ruha=(1.6,1.15),reszlet=(1.35,1.1),agy=(1.5,1.12),terem=(1.55,1.1),kellek=(1.45,1.12))
def kidolgoz(nev):
    """a nyers sütött fényből (ki/paciens/jatek_*.npy) kép: fényerő, színerő, és a legfényesebb részek lágyan telnek be, nem égnek ki"""
    v=np.load(os.path.join(KI,'jatek_'+nev+'.npy')).astype(np.float32); f,s=KIDOLGOZ[nev]; v=v*f; l=(v@np.float32([.2126,.7152,.0722]))[...,None]; v=np.clip(l+(v-l)*s,0,None)
    k=.76; c=v.max(2,keepdims=True); u=np.where(c>k,1-(1-k)**2/np.maximum(c-k+1-k,1e-6),c); v=v*(u/np.maximum(c,1e-6)); g=np.clip((c-1)*.18,0,.5); v=np.clip(v*(1-g)+u*g,0,1)
    return Image.fromarray((np.where(v<=.0031308,v*12.92,1.055*np.maximum(v,1e-9)**(1/2.4)-.055)*255+.5).astype(np.uint8))
def szemek(j,adat,anyag,kep):
    """a szemgolyó sütéskor a szemhéj alatt volt, ezért fekete lett. Ahol a szemcsontokhoz tartozik a felület, oda az eredeti festés kerül."""
    def szam(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]; t={5121:np.uint8,5123:np.uint16,5125:np.uint32,5126:np.float32}[a['componentType']]
        return np.frombuffer(adat,t,a['count']*n,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n)
    nev=[j['nodes'][i]['name'] for i in j['skins'][0]['joints']]; szem=[i for i,n in enumerate(nev) if n in('szem_b','szem_j')]; W,H_=kep.size; maszk=Image.new('L',kep.size,0); raj=ImageDraw.Draw(maszk); db=0
    for me in j['meshes']:
        for p in me['primitives']:
            if j['materials'][p['material']]['name']!=anyag: continue
            at=p['attributes']; jo=szam(at['JOINTS_0']); wo=szam(at['WEIGHTS_0']); uv=szam(at['TEXCOORD_0']); fo=jo[np.arange(len(jo)),wo.argmax(1)]; jel=np.isin(fo,szem)
            for h in szam(p['indices']).reshape(-1,3):
                if jel[h].all(): db+=1; raj.polygon([(uv[k][0]*W,uv[k][1]*H_) for k in h],fill=255,outline=255)
    t=next(m for m in j['materials'] if m['name']==anyag)['pbrMetallicRoughness']['baseColorTexture']['index']; T=j['textures'][t]; v=j['bufferViews'][j['images'][T.get('source',T.get('extensions',{}).get('EXT_texture_webp',{}).get('source'))]['bufferView']]; o=v.get('byteOffset',0)
    # ami sütéskor takarásban volt, mozgás közben előbukkanhat: korom helyett ott is a festés sötétebb árnyalata legyen
    fest=Image.open(io.BytesIO(adat[o:o+v['byteLength']])).convert('RGB').resize(kep.size,Image.LANCZOS); kep=Image.fromarray(np.maximum(np.asarray(kep.convert('RGB')),(np.asarray(fest)*.4).astype(np.uint8)))
    if db: kep.paste(fest,mask=maszk.filter(ImageFilter.MaxFilter(3)))
    print(anyag,'szem-háromszög',db); return kep
def ir(be,ki,kepek):
    """kepek: anyagnév kezdete -> sütött kép. A régi képek kimaradnak, a többi anyag (üveg) marad."""
    j,adat=olvas(be); eredeti=json.loads(json.dumps(j)); nez=[]; uj=bytearray(); hol={}
    def tesz(b,m=None):
        while len(uj)%4: uj.append(0)
        v=dict(m or {}); v.update(buffer=0,byteOffset=len(uj),byteLength=len(b)); uj.extend(b); nez.append(v); return len(nez)-1
    def at(i):
        if i not in hol: v=j['bufferViews'][i]; o=v.get('byteOffset',0); hol[i]=tesz(adat[o:o+v['byteLength']],{k:x for k,x in v.items() if k in('byteStride','target')})
        return hol[i]
    for a in j['accessors']:
        if 'bufferView' in a: a['bufferView']=at(a['bufferView'])
    j['images']=[]; j['textures']=[]; j['samplers']=[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}]; ext={'KHR_materials_unlit','EXT_texture_webp'}
    for m in j['materials']:
        k=next((k for k in kepek if m['name'].lower().removeprefix('paciens_').startswith(k)),None)
        if k is None: continue
        j['images'].append({'bufferView':tesz(webp(szemek(eredeti,adat,m['name'],kidolgoz(kepek[k])) if 'skins' in j else kidolgoz(kepek[k]))),'mimeType':'image/webp','name':k}); j['textures'].append({'sampler':0,'extensions':{'EXT_texture_webp':{'source':len(j['images'])-1}}})
        for x in list(m): 
            if x not in('name','doubleSided'): del m[x]
        m['doubleSided']=False; m['pbrMetallicRoughness']={'baseColorTexture':{'index':len(j['textures'])-1},'metallicFactor':0}; m['extensions']={'KHR_materials_unlit':{}}
    # a színtér csak a megmaradt képeket használja, a normál és az érintő nem kell a kész fényhez
    j['bufferViews']=nez; j['extensionsUsed']=sorted(ext|{e for e in j.get('extensionsUsed',[]) if 'webp' not in e}); j.pop('extensionsRequired',None)
    while len(uj)%4: uj.append(0)
    j['buffers']=[{'byteLength':len(uj)}]; t=json.dumps(j,separators=(',',':')).encode(); t+=b' '*(-len(t)%4)
    with open(ki,'wb') as f: f.write(struct.pack('<4sII',b'glTF',2,12+8+len(t)+8+len(uj))+struct.pack('<I4s',len(t),b'JSON')+t+struct.pack('<I4s',len(uj),b'BIN\0')+uj)
    print(ki,os.path.getsize(ki)//1024,'kB',[m['name'] for m in j['materials']])
ir(os.path.join(KI,'paciens_lod1.glb'),os.path.join(HOVA,'paciens.glb'),{'bor':'bor','ruha':'ruha','reszlet':'reszlet'})
ir(os.path.join(KI,'jatek_asztal.glb'),os.path.join(HOVA,'paciens-asztal.glb'),{'agy':'agy','terem':'terem','kellek':'kellek'})
# a bőr élő csillanásához: piros-zöld a domborzat, kék az erek helye
n_=Image.open(os.path.join(KI,'paciens_bor_normal.png')).convert('RGB').split(); e_=Image.open(os.path.join(KI,'paciens_bor_orm.png')).convert('RGB').split()[2].resize(n_[0].size,Image.LANCZOS); b_=os.path.join(HOVA,'paciens-bor.webp')
Image.merge('RGB',(n_[0],n_[1],e_)).resize((2048,2048),Image.LANCZOS).save(b_,'WEBP',quality=80,method=6); print(b_,os.path.getsize(b_)//1024,'kB')
def reszek(be,ki,nevek):
    """csak a megadott csomópontok maradnak; a forrás a tabla.py glb kimenete"""
    j,adat=olvas(be); N=j['nodes']; kell=[]
    def le(i): kell.append(i); [le(c) for c in N[i].get('children',[])]
    fo=[i for i,n in enumerate(N) if n.get('name') in nevek]; [le(i) for i in fo]; uj=bytearray(); nez=[]; acc=[]; ha={}
    def a_(i):
        if i not in ha:
            a=dict(j['accessors'][i]); v=j['bufferViews'][a['bufferView']]; o=v.get('byteOffset',0)
            while len(uj)%4: uj.append(0)
            w={k:x for k,x in v.items() if k!='byteOffset'}; w['byteOffset']=len(uj); uj.extend(adat[o:o+v['byteLength']]); nez.append(w); a['bufferView']=len(nez)-1; acc.append(a); ha[i]=len(acc)-1
        return ha[i]
    ms={}; hal=[]
    for i in kell:
        m=N[i].get('mesh')
        if m is None: continue
        if m not in ms:
            q=json.loads(json.dumps(j['meshes'][m]))
            for p in q['primitives']: p['attributes']={k:a_(x) for k,x in p['attributes'].items() if k in('POSITION','NORMAL')}; p['indices']=a_(p['indices'])
            hal.append(q); ms[m]=len(hal)-1
        N[i]['mesh']=ms[m]
    uk={i:k for k,i in enumerate(kell)}
    for i in kell:
        if 'children' in N[i]: N[i]['children']=[uk[c] for c in N[i]['children']]
    j.update(nodes=[N[i] for i in kell],meshes=hal,accessors=acc,bufferViews=nez,buffers=[{'byteLength':len(uj)}],scenes=[{'nodes':[uk[i] for i in fo]}],scene=0); [j.pop(k,None) for k in('images','textures','samplers','extensionsUsed','extensionsRequired')]
    while len(uj)%4: uj.append(0)
    j['buffers'][0]['byteLength']=len(uj); [m.pop('extensions',None) for m in j['materials']]; t=json.dumps(j,separators=(',',':')).encode(); t+=b' '*(-len(t)%4)
    with open(ki,'wb') as f: f.write(struct.pack('<4sII',b'glTF',2,12+8+len(t)+8+len(uj))+struct.pack('<I4s',len(t),b'JSON')+t+struct.pack('<I4s',len(uj),b'BIN\0')+uj)
    print(ki,os.path.getsize(ki)//1024,'kB')
# a testrészek forrása a tabla.py kimenete: ha az most nem készült el, a meglévő testresz.glb marad
if os.path.exists(os.path.join(ITT,'ki','testresz_forras.glb')): reszek(os.path.join(ITT,'ki','testresz_forras.glb'),os.path.join(HOVA,'testresz.glb'),['agy','sziv','szem','ful','kar','lab'])
