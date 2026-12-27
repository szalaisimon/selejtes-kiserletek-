"""Modellező készlet a laborasztal-világhoz. Blender-koordináták: x jobbra, -y a néző felé, z felfelé. 1 egység = 1 játékegység, egy alany kb. 2,3 magas.

A játékbeli hely (x, y, z) itt (x, -z, y). Futtatás a projekt gyökeréből: .venv-blender/bin/python art/labor/<fájl>.py
"""
import bpy, bmesh, math, random, os, sys, fcntl, time, json
ITT=os.path.dirname(os.path.abspath(__file__)); GYOKER=os.path.dirname(os.path.dirname(ITT))
from mathutils import Vector, Matrix, Euler
from contextlib import contextmanager
TAU=math.tau
# Részletesség: 1 a képekhez, kisebb a játékba szánt modellhez (az íves részek szeletszámát szorozza).
Q=[1.0]
def q(n,lo=10): return max(lo,int(round(n*Q[0]))) if Q[0]<1 else n
S=None
def reset():
    global S
    bpy.ops.wm.read_factory_settings(use_empty=True)
    S=bpy.context.scene
    MATS.clear()
    return S
def lin(h):
    if isinstance(h,(tuple,list)): return tuple(h)[:3]
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]
    return tuple(x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in c)
MATS={}
def mat(name,color='#ffffff',rough=.35,metal=0,coat=0,emit=0,sss=0,bump=None,alpha=1):
    if name in MATS: return MATS[name]
    m=bpy.data.materials.new(name); m.use_nodes=True
    b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*lin(color),1)
    b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    b.inputs['Coat Weight'].default_value=coat; b.inputs['Coat Roughness'].default_value=.08
    b.inputs['Alpha'].default_value=alpha
    if emit: b.inputs['Emission Color'].default_value=(*lin(color),1); b.inputs['Emission Strength'].default_value=emit
    if sss: b.inputs['Subsurface Weight'].default_value=sss; b.inputs['Subsurface Radius'].default_value=(.25,.3,.35); b.inputs['Subsurface Scale'].default_value=1
    MATS[name]=m; return m
def glass(name,tint=(.965,.985,.995),edge=(.42,.74,.9),body=.02,gloss=1.0,rough=.02):
    """Vékony falú 'rajzolt' üveg: középen átlátszó, a szélén kékül, tükröz."""
    if name in MATS: return MATS[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; n=t.nodes; n.clear(); L=t.links.new
    out=n.new('ShaderNodeOutputMaterial')
    lw=n.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value=.35
    pw=n.new('ShaderNodeMath'); pw.operation='POWER'; pw.inputs[1].default_value=2.2; L(lw.outputs['Facing'],pw.inputs[0])
    tr=n.new('ShaderNodeBsdfTransparent'); mixc=n.new('ShaderNodeMix'); mixc.data_type='RGBA'
    mixc.inputs[6].default_value=(*lin(tint),1); mixc.inputs[7].default_value=(*lin(edge),1)
    L(pw.outputs[0],mixc.inputs[0]); L(mixc.outputs[2],tr.inputs[0])
    df=n.new('ShaderNodeBsdfDiffuse'); df.inputs[0].default_value=(*lin(edge),1)
    m1=n.new('ShaderNodeMixShader'); 
    ad=n.new('ShaderNodeMath'); ad.operation='MULTIPLY_ADD'; ad.inputs[1].default_value=.28; ad.inputs[2].default_value=body; L(pw.outputs[0],ad.inputs[0])
    L(ad.outputs[0],m1.inputs[0]); L(tr.outputs[0],m1.inputs[1]); L(df.outputs[0],m1.inputs[2])
    gl=n.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value=rough
    fr=n.new('ShaderNodeFresnel'); fr.inputs[0].default_value=1.45
    fm=n.new('ShaderNodeMath'); fm.operation='MINIMUM'; fm.inputs[1].default_value=.3*gloss; L(fr.outputs[0],fm.inputs[0])
    m2=n.new('ShaderNodeMixShader'); L(fm.outputs[0],m2.inputs[0]); L(m1.outputs[0],m2.inputs[1]); L(gl.outputs[0],m2.inputs[2])
    L(m2.outputs[0],out.inputs[0]); m['ki']='uveg'; m['ki_szin']=lin(edge); m['ki_alfa']=.2; MATS[name]=m; return m
def liquid(name,c1=(.50,.95,1.0),c2=(.04,.60,.86),body=.64,rough=.08,emit=.45):
    """Zselés folyadék: színnel szűr, belül világos, a szélén telített."""
    if name in MATS: return MATS[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; t=m.node_tree; n=t.nodes; n.clear(); L=t.links.new
    out=n.new('ShaderNodeOutputMaterial'); lw=n.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value=.5
    mc=n.new('ShaderNodeMix'); mc.data_type='RGBA'; mc.inputs[6].default_value=(*lin(c1),1); mc.inputs[7].default_value=(*lin(c2),1); L(lw.outputs['Facing'],mc.inputs[0])
    tr=n.new('ShaderNodeBsdfTransparent'); L(mc.outputs[2],tr.inputs[0])
    p=n.new('ShaderNodeBsdfPrincipled'); L(mc.outputs[2],p.inputs['Base Color']); p.inputs['Roughness'].default_value=rough
    L(mc.outputs[2],p.inputs['Emission Color']); p.inputs['Emission Strength'].default_value=emit
    p.inputs['Coat Weight'].default_value=.6
    mx=n.new('ShaderNodeMixShader'); mx.inputs[0].default_value=body; L(tr.outputs[0],mx.inputs[1]); L(p.outputs[0],mx.inputs[2]); L(mx.outputs[0],out.inputs[0])
    m['ki']='folyadek'; m['ki_szin']=[(a+b)/2 for a,b in zip(lin(c1),lin(c2))]; m['ki_alfa']=min(.95,body+.12); MATS[name]=m; return m

PARENT=[None]
@contextmanager
def grp(name,loc=(0,0,0),rot=(0,0,0),scale=1):
    e=bpy.data.objects.new(name,None); S.collection.objects.link(e)
    e.parent=PARENT[-1]; e.location=loc; e.rotation_euler=[math.radians(a) for a in rot]
    e.scale=(scale,)*3 if not isinstance(scale,(tuple,list)) else scale
    PARENT.append(e)
    try: yield e
    finally: PARENT.pop()
def add(name,data,loc=(0,0,0),rot=(0,0,0),scale=1,m=None):
    o=bpy.data.objects.new(name,data); S.collection.objects.link(o); o.parent=PARENT[-1]
    o.location=loc; o.rotation_euler=[math.radians(a) for a in rot]; o.scale=(scale,)*3 if not isinstance(scale,(tuple,list)) else scale
    if m is not None: data.materials.clear(); data.materials.append(m)
    return o
def finish(me,ang=38):
    for p in me.polygons: p.use_smooth=True
    me.set_sharp_from_angle(angle=math.radians(ang))
def wn(o):
    w=o.modifiers.new('wn','WEIGHTED_NORMAL'); w.keep_sharp=True; w.weight=100; return o

def fillet(pts,seg=6,closed=False):
    """pts: (x,y) vagy (x,y,r). A sarkokat r sugárral lekerekíti."""
    out=[]; n=len(pts)
    for i,p in enumerate(pts):
        r=p[2] if len(p)>2 else 0
        if r<=0 or (not closed and i in (0,n-1)): out.append((p[0],p[1])); continue
        a=Vector(pts[i-1][:2]); b=Vector(p[:2]); c=Vector(pts[(i+1)%n][:2])
        u=(a-b); v=(c-b); lu,lv=u.length,v.length
        if lu<1e-6 or lv<1e-6: out.append(tuple(b)); continue
        u/=lu; v/=lv; ang=u.angle(v)
        if ang>math.pi-1e-3: out.append(tuple(b)); continue
        d=min(r/math.tan(ang/2),lu*.499,lv*.499); r2=d*math.tan(ang/2)
        bis=(u+v).normalized(); ctr=b+bis*(r2/math.sin(ang/2))
        s=b+u*d-ctr; e=b+v*d-ctr; tot=s.angle(e); sg=1 if s.cross(e)>0 else -1
        k=max(2,int(math.ceil(seg*tot/(math.pi/2))))
        for j in range(k+1):
            t=sg*tot*j/k; q=Vector((s.x*math.cos(t)-s.y*math.sin(t),s.x*math.sin(t)+s.y*math.cos(t)))+ctr; out.append(tuple(q))
    return out
def loft(name,rings,m,cap=True,ang=38,**k):
    """rings: azonos hosszú pontgyűrűk listája."""
    bm=bmesh.new(); vs=[[bm.verts.new(p) for p in r] for r in rings]; n=len(rings[0])
    for a,b in zip(vs,vs[1:]):
        for i in range(n):
            j=(i+1)%n
            try: bm.faces.new((a[i],a[j],b[j],b[i]))
            except ValueError: pass
    if cap:
        bm.faces.new(list(reversed(vs[0]))); bm.faces.new(vs[-1])
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); finish(me,ang)
    return wn(add(name,me,m=m,**k))
def lathe(name,prof,m,n=96,seg=6,ang=38,**k):
    """prof: (r,z[,lekerekítés])"""
    n=q(n); seg=q(seg,2); p=fillet(prof,seg); bm=bmesh.new(); rings=[]
    for r,z in p:
        if r<1e-5: rings.append([bm.verts.new((0,0,z))])
        else: rings.append([bm.verts.new((r*math.cos(TAU*i/n),r*math.sin(TAU*i/n),z)) for i in range(n)])
    for a,b in zip(rings,rings[1:]):
        if len(a)==1 and len(b)==1: continue
        for i in range(n):
            j=(i+1)%n
            f=(a[0],b[j],b[i]) if len(a)==1 else (a[i],a[j],b[0]) if len(b)==1 else (a[i],a[j],b[j],b[i])
            try: bm.faces.new(f)
            except ValueError: pass
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); finish(me,ang)
    return wn(add(name,me,m=m,**k))
def rr(w,d,R,n=10):
    """lekerekített téglalap körvonala; inset függvényt ad vissza"""
    def f(ins):
        W,D=w/2-ins,d/2-ins; r=max(R-ins,.0005); out=[]
        for cx,cy,a0 in ((W-r,D-r,0),(-W+r,D-r,90),(-W+r,-D+r,180),(W-r,-D+r,270)):
            for i in range(n+1):
                a=math.radians(a0+90*i/n); out.append((cx+r*math.cos(a),cy+r*math.sin(a)))
        return out
    return f
def knurl(R,teeth,depth,n=None,p=1):
    n=n or teeth*8
    def f(ins):
        return [((R-ins-depth*(.5-.5*math.cos(teeth*TAU*i/n))**p)*math.cos(TAU*i/n),(R-ins-depth*(.5-.5*math.cos(teeth*TAU*i/n))**p)*math.sin(TAU*i/n)) for i in range(n)]
    return f
def stack(name,outline,prof,m,seg=5,ang=38,**k):
    """prof: (inset,z[,r]) alulról felfelé"""
    return loft(name,[[(x,y,z) for x,y in outline(ins)] for ins,z in fillet(prof,seg)],m,ang=ang,**k)
def slab(name,w,d,h,R,r,m,r0=None,**k):
    r0=r if r0 is None else r0
    return stack(name,rr(w,d,R),[(max(r0,.01),0),(0,0,r0),(0,h,r),(max(r,.01),h)],m,**k)
def cyl(name,r,h,m,b=.05,n=64,**k):
    return lathe(name,[(0,0),(r,0,b),(r,h,b),(0,h)],m,n=n,seg=4,**k)
def ball(name,r,m,seg=48,**k):
    seg=q(seg)//2*2; bm=bmesh.new(); bmesh.ops.create_uvsphere(bm,u_segments=seg,v_segments=seg//2,radius=r); me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth=True
    return add(name,me,m=m,**k)
def torus(name,R,r,m,n=96,k2=16,arc=TAU,**k):
    pts=[(R*math.cos(arc*i/n),R*math.sin(arc*i/n),0) for i in range(n+ (0 if arc>=TAU-1e-4 else 1))]
    return tube(name,pts,r,m,cyclic=arc>=TAU-1e-4,smooth=False,**k)
def tube(name,pts,r,m,cyclic=False,smooth=True,res=8,bres=6,radii=None,**k):
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=r; cu.bevel_resolution=q(bres,1); cu.use_fill_caps=True
    if smooth:
        sp=cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts)-1); cu.resolution_u=q(res,2)
        for i,(q_,p) in enumerate(zip(sp.bezier_points,pts)):
            q_.co=p; q_.handle_left_type=q_.handle_right_type='AUTO'
            if radii: q_.radius=radii[i]
    else:
        sp=cu.splines.new('POLY'); sp.points.add(len(pts)-1)
        for i,(q_,p) in enumerate(zip(sp.points,pts)):
            q_.co=(*p,1)
            if radii: q_.radius=radii[i]
    for sp in cu.splines: sp.use_cyclic_u=cyclic; sp.use_smooth=True
    return add(name,cu,m=m,**k)
def path3(pts,r,seg=6):
    """3D töröttvonal lekerekített sarkokkal"""
    out=[]
    for i,p in enumerate(pts):
        b=Vector(p)
        if i in (0,len(pts)-1): out.append(tuple(b)); continue
        a=Vector(pts[i-1]); c=Vector(pts[i+1]); u=(a-b); v=(c-b); d=min(r,u.length*.49,v.length*.49); u.normalize(); v.normalize()
        p0=b+u*d; p1=b+v*d
        for j in range(seg+1):
            t=j/seg; out.append(tuple(p0*(1-t)**2+b*2*t*(1-t)+p1*t*t))
    return out
def sil(name,polys,thick,bev,m,res=16,**k):
    """2D sziluett (xy), z irányban kihúzva, lekerekített éllel. polys: [(pontok, simított?)], a további körvonalak lyukak."""
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='2D'; cu.fill_mode='BOTH'; cu.extrude=thick/2-bev; cu.bevel_depth=bev; cu.bevel_resolution=4; cu.offset=-bev; cu.resolution_u=res
    for pts,sm in polys:
        if sm:
            sp=cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts)-1)
            for q,p in zip(sp.bezier_points,pts): q.co=(*p[:2],0); q.handle_left_type=q.handle_right_type='AUTO'
        else:
            pp=fillet(pts,8,closed=True); sp=cu.splines.new('POLY'); sp.points.add(len(pp)-1)
            for q,p in zip(sp.points,pp): q.co=(*p,0,1)
        sp.use_cyclic_u=True
    # hálóvá alakítva, rendes normálokkal
    tmp=bpy.data.objects.new('tmp',cu); S.collection.objects.link(tmp); dg=bpy.context.evaluated_depsgraph_get(); dg.update()
    me=bpy.data.meshes.new_from_object(tmp.evaluated_get(dg)); bpy.data.objects.remove(tmp); bpy.data.curves.remove(cu)
    bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-4); bm.to_mesh(me); bm.free()
    finish(me,38); me.name=name
    return wn(add(name,me,m=m,**k))
def circ(cx,cy,r,n=40): return [(cx+r*math.cos(TAU*i/n),cy+r*math.sin(TAU*i/n)) for i in range(n)]
FONTS={}
def text(s,size,m,loc=(0,0,0),rot=(0,0,0),font='inter',ex=.012,align='CENTER',space=1,**k):
    F={'inter':'/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf','semi':'/usr/share/fonts/opentype/inter/Inter-SemiBold.otf','tabla':os.path.join(ITT,'tabla.ttf')}[font]
    if font not in FONTS or FONTS[font].name not in bpy.data.fonts: FONTS[font]=bpy.data.fonts.load(F)
    cu=bpy.data.curves.new('t','FONT'); cu.body=s; cu.font=FONTS[font]; cu.size=size; cu.extrude=ex; cu.align_x=align; cu.align_y='CENTER'; cu.space_character=space; cu.resolution_u=q(6,2)
    return add('t_'+s[:8],cu,loc=loc,rot=rot,m=m,**k)
def join_mesh(name,build,m,ang=38,**k):
    bm=bmesh.new(); build(bm); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); finish(me,ang); return add(name,me,m=m,**k)
def boxes(name,items,m,bev=0,**k):
    """items: (cx,cy,cz,w,d,h[,rotz fok])"""
    def b(bm):
        for it in items:
            c=it[:3]; s=it[3:6]; a=math.radians(it[6]) if len(it)>6 else 0
            M=Matrix.Translation(c)@Matrix.Rotation(a,4,'Z')@Matrix.Diagonal((*s,1)); bmesh.ops.create_cube(bm,size=1,matrix=M)
    o=join_mesh(name,b,m,**k)
    if bev:
        q=o.modifiers.new('b','BEVEL'); q.width=bev; q.segments=3; q.harden_normals=True
    return o

# Az átdolgozott figurák, ha már megvannak, különben a játék mostani modelljei.
CH=os.path.join(ITT,'ki','') if all(os.path.exists(os.path.join(ITT,'ki',f'alany-{i}.glb')) for i in range(6)) else os.path.join(GYOKER,'public','models','')
def character(i,action,frame,loc,rotz=0,scale=1.0,tilt=(0,0),bones=None,name=None):
    before=set(bpy.data.objects); ba=set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=CH+f'alany-{i}.glb')
    new=[o for o in bpy.data.objects if o not in before]; rig=[o for o in new if o.type=='ARMATURE'][0]; body=[o for o in new if o.type=='MESH' and o.name.startswith('Alany')][0]
    acts={a.name.split('.')[0]:a for a in bpy.data.actions if a not in ba}
    ad=rig.animation_data
    for t in list(ad.nla_tracks): ad.nla_tracks.remove(t)
    ad.action=acts[action]
    if hasattr(ad,'action_slot') and ad.action.slots: ad.action_slot=ad.action.slots[0]
    a=ad.action; f0,f1=a.frame_range; f=f0+(f1-f0)*frame
    S.frame_set(int(f),subframe=f-int(f)); 
    if bones:
        ad.action=None
        for b,e in bones.items():
            pb=rig.pose.bones.get(b)
            if pb: pb.rotation_mode='QUATERNION'; pb.rotation_quaternion=pb.rotation_quaternion@Euler([math.radians(x) for x in e]).to_quaternion()
    dg=bpy.context.evaluated_depsgraph_get(); dg.update()
    ev=body.evaluated_get(dg); me=bpy.data.meshes.new_from_object(ev,preserve_all_data_layers=True,depsgraph=dg); M=ev.matrix_world.copy()
    for o in new: bpy.data.objects.remove(o)
    for a in list(bpy.data.actions):
        if a not in ba: bpy.data.actions.remove(a)
    me.transform(M)
    o=bpy.data.objects.new(name or f'alany{i}',me); S.collection.objects.link(o); o.parent=PARENT[-1]
    o.location=loc; o.rotation_euler=(math.radians(tilt[0]),math.radians(tilt[1]),math.radians(rotz)); o.scale=(scale,)*3 if not isinstance(scale,tuple) else scale
    return o
def world(strength=1.0,top='#ffffff',bot='#cfe3f0'):
    w=bpy.data.worlds.new('w'); S.world=w; w.use_nodes=True; t=w.node_tree; n=t.nodes; L=t.links.new
    bg=n['Background']; g=n.new('ShaderNodeTexGradient'); tc=n.new('ShaderNodeTexCoord'); mp=n.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,math.radians(90),0); mp.inputs['Location'].default_value=(.5,0,0); mp.inputs['Scale'].default_value=(.5,.5,.5)
    r=n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color=(*lin(bot),1); r.color_ramp.elements[1].color=(*lin(top),1)
    sx=n.new('ShaderNodeSeparateXYZ'); L(tc.outputs['Generated'],sx.inputs[0]); ma=n.new('ShaderNodeMath'); ma.operation='MULTIPLY_ADD'; ma.inputs[1].default_value=.5; ma.inputs[2].default_value=.5; L(sx.outputs['Z'],ma.inputs[0]); L(ma.outputs[0],r.inputs[0]); L(r.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=strength
def area(loc,target,size,power,color='#ffffff',sy=None,spread=180,vis=False):
    l=bpy.data.lights.new('a','AREA'); l.energy=power; l.color=lin(color); l.size=size; l.shape='RECTANGLE' if sy else 'SQUARE'
    if sy: l.size_y=sy
    l.spread=math.radians(spread)
    o=bpy.data.objects.new('a',l); S.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); o.visible_camera=vis; return o
def camera(loc,target,lens,fstop=None,focus=None,shift=(0,0)):
    c=bpy.data.cameras.new('c'); o=bpy.data.objects.new('c',c); S.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); c.lens=lens; S.camera=o; c.clip_end=500; c.shift_x,c.shift_y=shift
    if fstop: c.dof.use_dof=True; c.dof.aperture_fstop=fstop; c.dof.focus_distance=focus if isinstance(focus,(int,float)) else (Vector(focus)-Vector(loc)).dot((Vector(target)-Vector(loc)).normalized())
    return o
def render(path,w,h,spp,view='Khronos PBR Neutral',look='None',exposure=0,threads=0,limit=None,adaptive=.02):
    S.render.engine='CYCLES'; c=S.cycles; c.samples=spp; c.use_denoising=True
    try:
        c.denoiser='OPENIMAGEDENOISE'; c.denoising_input_passes='RGB_ALBEDO_NORMAL'; c.denoising_prefilter='ACCURATE'
    except TypeError:  # Egyes Linux-csomagokban nincs zajszűrő.
        c.use_denoising=False; c.samples=max(spp,24)
    c.use_adaptive_sampling=True; c.adaptive_threshold=adaptive
    c.max_bounces=8; c.diffuse_bounces=3; c.glossy_bounces=5; c.transmission_bounces=4; c.transparent_max_bounces=40; c.caustics_reflective=False; c.caustics_refractive=False; c.sample_clamp_indirect=4; c.sample_clamp_direct=0; c.blur_glossy=.5
    if limit: c.time_limit=limit
    S.render.resolution_x=w; S.render.resolution_y=h; S.render.resolution_percentage=100; S.view_settings.view_transform=view; S.view_settings.look=look; S.view_settings.exposure=exposure
    S.render.use_persistent_data=False; S.render.filepath=path; S.render.image_settings.file_format='PNG'
    if threads: S.render.threads_mode='FIXED'; S.render.threads=threads
    bpy.ops.render.render(write_still=True)


# ------------------------------------------------------------------ mozgó részek, játékkamera, próbakép, export
@contextmanager
def mozgo(name,loc=(0,0,0),rot=(0,0,0),scale=1):
    """Mint a `grp`, de az exportban külön, ilyen nevű csomópont marad. Az origója a forgáspont, amit a játék mozgat."""
    with grp(name,loc=loc,rot=rot,scale=scale) as e:
        e['mozgo']=name; yield e

def jatekkamera(x,y,z,szeles,magas,dontes,latoszog,fstop=None,tavol=1.3,fordul=0):
    """Pontosan a játék kamerája (`Shot` a view.ts-ben), a játék koordinátáival: a szeles x magas kivágás biztosan látszik, dontes fokkal felülről.
    `tavol`: ennyiszer nagyobb kivágás a mostani játékénál, a megrendelő kérése, hogy a műszer környezete is látszódjon. A beépítéskor a játék kamerája is ezt kapja.
    `fordul`: a `Shot.yaw`, fokban a célpont körül: 0 szemből, 45 jobb elölről, -45 bal elölről, 180 hátulról. A `dontes` lehet negatív is (alulról)."""
    szeles*=tavol; magas*=tavol
    tan,p=math.tan(math.radians(latoszog)/2),math.radians(dontes); far=max(magas,szeles/(16/9))/(2*tan)
    c=bpy.data.cameras.new('kamera'); c.sensor_fit='VERTICAL'; c.angle=math.radians(latoszog); c.clip_end=far+400
    o=bpy.data.objects.new('kamera',c); S.collection.objects.link(o); f=math.radians(fordul); o.location=(x+far*math.cos(p)*math.sin(f),-(z+far*math.cos(p)*math.cos(f)),y+far*math.sin(p)); o.rotation_euler=(math.pi/2-p,0,f); S.camera=o
    if fstop: c.dof.use_dof=True; c.dof.aperture_fstop=fstop; c.dof.focus_distance=far
    return o

def laborfeny():
    """A kiválasztott kép világítása."""
    world(.38,top='#f3faff',bot='#d8ebf6')
    area((-20,-20,30),(0,0,3),7,12500,'#fff5e6'); area((26,-16,18),(2,0,5),16,1700,'#cfeaff'); area((-8,18,30),(0,4,4),16,3600,'#eaf7ff')

def kep(nev,kesz=False):
    """Próbakép (800x450, pár mp) vagy kész kép (1920x1080) ide: art/labor/ki/<nev>.png. Zárral megy, egyszerre egy kép készül a gépen."""
    ut=os.path.join(ITT,'ki',nev+('' if kesz else '-proba')+'.png')
    with open('/tmp/selejtes/labor/zar','w') as f:
        fcntl.flock(f,fcntl.LOCK_EX); t=time.time()
        render(ut,*((1920,1080,64) if kesz else (800,450,20)),adaptive=.03 if kesz else .08)
        print(f'KEP {ut} {time.time()-t:.0f}s',flush=True)

def _kianyag(m,tar):
    """glTF-be is átvihető megfelelő: az üveg és a folyadék sima áttetsző anyag lesz."""
    if m is None or 'ki' not in m: return m
    if m.name in tar: return tar[m.name]
    e=bpy.data.materials.new(m.name+'_ki'); e.use_nodes=True; b=e.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*m['ki_szin'],1); b.inputs['Alpha'].default_value=m['ki_alfa']; b.inputs['Roughness'].default_value=.05
    e.surface_render_method='BLENDED'; tar[m.name]=e; return e

def kiir(nev,kihagy=('alany',)):
    """A jelenet kiírása ide: art/labor/ki/<nev>.glb. Mozgó részenként és anyagonként egy háló lesz belőle, a kamera, a fény és az alanyok kimaradnak.
    A `kihagy` névkezdetei nem kerülnek bele. Kiírja a háromszögek számát részenként."""
    dg=bpy.context.evaluated_depsgraph_get(); dg.update(); csop={}; tar={}; mozgok=[o for o in S.objects if o.get('mozgo')]
    def gazda(o):
        while o:
            if o.get('mozgo'): return o
            o=o.parent
        return None
    def kimarad(o):
        while o:
            if o.name.startswith(tuple(kihagy)): return True
            o=o.parent
        return False
    for o in list(S.objects):
        if o.type not in ('MESH','CURVE','FONT') or o.hide_render or kimarad(o): continue
        g=gazda(o); me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=True,depsgraph=dg)
        me.transform((g.matrix_world.inverted() if g else Matrix())@o.matrix_world)
        if o.matrix_world.determinant()<0: me.flip_normals()
        csop.setdefault(g,[]).append((o.name,me))
    for o in mozgok:
        if o.name!=o['mozgo']: raise Exception(f"két mozgó rész neve ugyanaz: {o['mozgo']}")
    gyok=bpy.data.objects.new(nev,None); S.collection.objects.link(gyok); uj={}; ossz=0
    for g in mozgok:
        e=bpy.data.objects.new('ki_'+g.name,None); S.collection.objects.link(e); uj[g]=e
    for g,e in uj.items():
        p=gazda(g.parent); e.parent=uj.get(p,gyok); e.matrix_local=(p.matrix_world.inverted() if p else Matrix())@g.matrix_world
    ki=[gyok,*uj.values()]
    for g,lista in csop.items():
        obs=[]
        for n,me in lista:
            for i,m in enumerate(me.materials): me.materials[i]=_kianyag(m,tar)
            o=bpy.data.objects.new(n,me); S.collection.objects.link(o); obs.append(o)
        with bpy.context.temp_override(active_object=obs[0],selected_editable_objects=obs,selected_objects=obs): bpy.ops.object.join()
        o=obs[0]; o.name=(g.name if g else nev)+'_halo'; o.parent=uj.get(g,gyok); o.matrix_parent_inverse=Matrix(); o.data.calc_loop_triangles()
        t=len(o.data.loop_triangles); ossz+=t; ki.append(o); print(f"  {g.name if g else 'álló rész'}: {t} háromszög, {len(o.data.materials)} anyag",flush=True)
    regi={g:g.name for g in uj}
    for g,e in uj.items(): g.name='x_'+regi[g]; e.name=regi[g]
    for o in S.objects: o.select_set(o in ki)
    ut=os.path.join(ITT,'ki',nev+'.glb')
    bpy.ops.export_scene.gltf(filepath=ut,export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_cameras=False,export_lights=False,export_apply=False,export_texcoords=False,export_vertex_color='NONE')
    print(f'GLB {ut} {os.path.getsize(ut)//1024} kB, összesen {ossz} háromszög, {len(mozgok)} mozgó rész',flush=True)


# ------------------------------------------------------------------ beépítés a játékba: kirenderelt háttér + csak a mozgó részek modellje
TULLOG=1.25   # Ennyivel nagyobb a háttérkép a 16:9-es kivágásnál: szélesebb ablakban és a próba távolabbi nézetében is kitart. Ugyanez a szám: src/display/stage.ts
JATEK=os.path.join(GYOKER,'public','models','labor')
def _osok(o):
    while o: yield o; o=o.parent
def jatekba(nev,sut=(),takaro=(),kihagy=('alany','kepi'),mit=('lap','glb'),spp=16,szeles=2240):
    """A jelenetből (a kamera és a fény már áll) a játék két fájlja, ide: public/models/labor/.
    <nev>.webp: minden álló dolog kirenderelve, a mozgó részek és az alanyok nélkül.
    <nev>.glb: csak a mozgo() részek. `sut`: mozgo() nevek, amelyek a játékban sosem mozdulnak, ezek is a képbe kerülnek.
    `takaro`: álló tárgyak névkezdetei, amelyek a figurák ELŐTT vannak: a glb-be is bekerülnek 'takaro' csomópontként, a játék láthatatlan takarásnak használja."""
    os.makedirs(JATEK,exist_ok=True); sut=set(sut)
    def mozog(o): 
        m=[e.get('mozgo') for e in _osok(o) if e.get('mozgo')]
        return bool(m) and not all(x in sut for x in m)
    ki=[o for o in S.objects if o.type in('MESH','CURVE','FONT') and not o.hide_render]
    alany={o for o in ki if any(e.name.startswith(tuple(kihagy)) for e in _osok(o))}
    mozgok={o for o in ki if mozog(o)}-alany
    if 'lap' in mit:
        for o in alany|mozgok: o.hide_render=True
        cam=S.camera.data; a0=cam.angle; cam.angle=2*math.atan(math.tan(a0/2)*TULLOG)
        ut=os.path.join(JATEK,nev+'.png')
        with open('/tmp/selejtes/labor/zar','w') as f:
            fcntl.flock(f,fcntl.LOCK_EX); t=time.time(); render(ut,szeles,int(szeles*9/16),spp,adaptive=.06); print(f'LAP {time.time()-t:.0f}s',flush=True)
        import subprocess
        subprocess.run([shutil_which(),'-loglevel','error','-y','-i',ut,*([] if S.cycles.use_denoising else ['-vf','bilateral=sigmaS=2.2:sigmaR=0.09:planes=7']),'-quality','90',ut[:-4]+'.webp'],check=True) if shutil_which() else _webp(ut)
        os.remove(ut)
        cam.angle=a0
        for o in alany|mozgok: o.hide_render=False
    if 'glb' in mit:
        elol={o for o in ki if takaro and any(e.name.startswith(tuple(takaro)) for e in _osok(o))}-alany-mozgok
        for o in ki:
            if o not in mozgok and o not in elol: o.hide_render=True
        for e in S.objects:
            if e.get('mozgo') in sut: del e['mozgo']
        if elol:
            t=bpy.data.materials.new('takaro')
            for o in elol:
                if o.data.materials:
                    for i in range(len(o.data.materials)): o.data.materials[i]=t
                else: o.data.materials.append(t)
        global ITT
        regi=ITT
        try:
            ITT=os.path.join(regi,'ki','_jatek'); os.makedirs(os.path.join(ITT,'ki'),exist_ok=True); kiir(nev,kihagy)
            os.replace(os.path.join(ITT,'ki',nev+'.glb'),os.path.join(JATEK,nev+'.glb'))
        finally: ITT=regi
def shutil_which():
    import shutil
    return shutil.which('ffmpeg')
def _webp(ut):
    i=bpy.data.images.load(ut); i.file_format='WEBP'; i.save(filepath=ut[:-4]+'.webp',quality=90)
