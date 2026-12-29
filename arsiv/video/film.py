import bpy, sys, math, os, random, colorsys, time
from mathutils import Vector, Euler
D="/home/claude/film/"; FPS=24
C=bpy.context
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    C.preferences.edit.keyframe_new_interpolation_type='LINEAR'
# ---------- hareket
def cl(x,a=0.,b=1.): return max(a,min(b,x))
def pr(t,a,b): return cl((t-a)/(b-a))
def eo(x): return 1-(1-x)**4
def ei(x): return x**3
def eio(x): return 4*x**3 if x<.5 else 1-(-2*x+2)**3/2
def back(x): c=1.9; return 0 if x<=0 else 1+(c+1)*(x-1)**3+c*(x-1)**2
def mix(a,b,x): return a+(b-a)*x
# ---------- malzeme
def mat(n,col=(.05,.05,.05),rough=.35,metal=0,spec=.5,coat=0):
    m=bpy.data.materials.get(n)
    if m: return m
    m=bpy.data.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value=(*col,1); b.inputs["Roughness"].default_value=rough; b.inputs["Metallic"].default_value=metal; b.inputs["Specular IOR Level"].default_value=spec; b.inputs["Coat Weight"].default_value=coat
    return m
def emit(n,strength=1,objcol=False,img=None,col=(1,1,1)):
    m=bpy.data.materials.get(n)
    if m: return m
    m=bpy.data.materials.new(n); m.use_nodes=True; t=m.node_tree; t.nodes.clear(); o=t.nodes.new("ShaderNodeOutputMaterial"); e=t.nodes.new("ShaderNodeEmission"); e.inputs[1].default_value=strength; e.inputs[0].default_value=(*col,1); t.links.new(e.outputs[0],o.inputs[0])
    if objcol: i=t.nodes.new("ShaderNodeObjectInfo"); t.links.new(i.outputs["Color"],e.inputs[0])
    if img:
        x=t.nodes.new("ShaderNodeTexImage"); x.image=bpy.data.images.load(D+"ui/"+img,check_existing=True); x.interpolation='Cubic'
        if objcol: 
            mx=t.nodes.new("ShaderNodeMix"); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; t.links.new(x.outputs[0],mx.inputs[6]); t.links.new(t.nodes["Object Info"].outputs["Color"],mx.inputs[7]); t.links.new(mx.outputs[2],e.inputs[0])
        else: t.links.new(x.outputs[0],e.inputs[0])
    return m
# ---------- nesne
def add(n,data,m=None,par=None,loc=(0,0,0),rot=(0,0,0)):
    o=bpy.data.objects.new(n,data); C.scene.collection.objects.link(o); o.location=loc; o.rotation_euler=rot
    if m and data: data.materials.append(m)
    if par: o.parent=par
    return o
def empty(n,par=None,loc=(0,0,0)): return add(n,None,None,par,loc)
def bevel(o,w,s=3,smooth=True):
    b=o.modifiers.new("b",'BEVEL'); b.width=w; b.segments=s; b.limit_method='ANGLE'
    if smooth: o.data.polygons.foreach_set("use_smooth",[True]*len(o.data.polygons)); b.harden_normals=True
def box(n,x,y,z,m,par=None,loc=(0,0,0),bv=.05,top=1.,s=3):
    v=[(sx*x/2*(top if sz>0 else 1),sy*y/2*(top if sz>0 else 1),sz*z/2) for sz in(-1,1) for sy in(-1,1) for sx in(-1,1)]
    f=[(0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5)]
    me=bpy.data.meshes.new(n); me.from_pydata(v,[],f); o=add(n,me,m,par,loc); 
    if bv: bevel(o,bv,s)
    return o
def rrect(w,h,r,seg=10):
    p=[]
    for cx,cy,a in((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        for i in range(seg+1): q=math.radians(a+90*i/seg); p.append((cx+r*math.cos(q),cy+r*math.sin(q)))
    return p
def panel(n,w,h,img,par=None,r=.22,depth=.14,backimg=None,dim=False):
    """Dik duran pencere: ön yüz -Y'ye bakar."""
    root=empty(n,par); p=rrect(w,h,r); N=len(p)
    me=bpy.data.meshes.new(n+"g"); v=[(x,y0,z) for y0 in(-depth/2,depth/2) for x,z in p]; f=[tuple(range(N)),tuple(range(2*N-1,N-1,-1))]+[(i,i+N,(i+1)%N+N,(i+1)%N) for i in range(N)]
    me.from_pydata(v,[],f); g=add(n+"g",me,mat("govde",(.09,.09,.09),.25,.6),root); bevel(g,.025,2)
    for s,im in((-1,img),(1,backimg)):
        if not im: continue
        k=.985; me=bpy.data.meshes.new(n+"e"); q=[(x*k,z*k) for x,z in p]; me.from_pydata([(x*(1 if s<0 else -1),s*(depth/2+.004),z) for x,z in q],[],[tuple(range(N))]); u=me.uv_layers.new()
        for l in me.loops: x,z=q[l.vertex_index]; u.data[l.index].uv=(x/(w*k)+.5,z/(h*k)+.5)
        e=add(n+"e",me,emit("ui_"+im+("d" if dim else ""),1,dim,im),root); e.color=(1,1,1,1); root["yuz"+("" if s<0 else "2")]=e.name
    return root
FONT={}
def font(k):
    if k not in FONT or FONT[k].name not in bpy.data.fonts: FONT[k]=bpy.data.fonts.load(D+k+".ttf")
    return FONT[k]
def text(n,s,size,par=None,loc=(0,0,0),k="kalin",al='CENTER',m=None,rot=(math.pi/2,0,0),ext=0):
    c=bpy.data.curves.new(n,'FONT'); c.body=s; c.font=font(k); c.size=size; c.align_x=al; c.align_y='CENTER'; c.extrude=ext; c.space_character=.98
    o=add(n,c,m or emit("yazi",1,True),par,loc,rot); o.color=(1,1,1,1); return o
# ---------- ekipman
ROWS=[[1]*13+[1,1],[1]*13+[2],[1.5]+[1]*12+[1.5],[1.75]+[1]*11+[2.25],[2.25]+[1]*10+[1.75,1],[1.25]*3+[6.25]+[1,1,1,1,1]]
CAP=["Esc|F1|F2|F3|F4|F5|F6|F7|F8|F9|F10|F11|F12|Ins|Del","~|1|2|3|4|5|6|7|8|9|0|-|=|Back","Tab|Q|W|E|R|T|Y|U|I|O|P|[|]|\\","Caps|A|S|D|F|G|H|J|K|L|;|'|Enter","Shift|Z|X|C|V|B|N|M|,|.|/|Shift|↑","Ctrl|Win|Alt||Fn|Alt|Ctrl|<|>"]
def keyboard(par=None,legends=True):
    r=empty("klavye",par); r["tus"]=[]
    box("kasa",16.1*.5,6.5*.5,.34,mat("kasa",(.035,.035,.035),.3,.7),r,(0,0,-.1),.09,.985,4)
    box("plaka",15.5*.5,6.15*.5,.05,mat("plaka",(.01,.01,.01),.6),r,(0,0,.09),0)
    names=[]
    for ri,row in enumerate(ROWS):
        x=-7.6*.5; tot=sum(row); sc=15.2/tot
        for ki,w in enumerate(row):
            w*=sc*.5; y=(2.6-ri)*.5*1.0; cx=x+w/2; x+=w; cap=CAP[ri].split("|")[ki]; acc=cap in("Esc","Enter")
            k=box("tus",w-.05,.45,.24,mat("tusA",(.75,.75,.75),.42) if acc else mat("tus",(.055,.055,.058),.42),r,(cx,y,.26),.045,.84,3)
            g=box("isik",w-.01,.49,.03,emit("rgb",3.2,True),r,(cx,y,.125),0); g.color=(.5,.5,.5,1)
            t=None
            if legends and cap and cap!="↑": t=text("harf",cap,.17 if len(cap)<2 else .1,k,(0,0,.124),"orta",rot=(0,0,0),m=emit("harfK",.9,False,None,(.02,.02,.02)) if acc else emit("harf",1.4,True))
            names.append((k.name,g.name,t.name if t else "",cx,y))
    r["n"]=len(names); KEYS[r.name]=names; return r
KEYS={}
def mouse(par=None):
    r=empty("mouse",par); N,M=40,28; v=[];f=[]
    def prof(t):
        w=mix(.60,.66,t)-.09*math.exp(-((t-.45)/.2)**2); h=.52+.32*math.sin(math.pi*cl((t+.12)/1.25))
        e=1-cl((.13-t)/.13)**3*.6 if t<.13 else 1; q=cl((t-.72)/.28); e2=math.sqrt(max(0,1-q**2.4))
        return w*(e*.98)*max(e2,.02),h*(1-cl((.12-t)/.12)**2.2*.75)*max(e2,.02)
    for i in range(N+1):
        t=i/N; w,h=prof(t); y=1.18-t*2.36
        for j in range(M+1):
            a=math.pi*j/M; c,s=math.cos(a),math.sin(a); v.append((w*math.copysign(abs(c)**.72,c),y,h*abs(s)**.62))
    for i in range(N):
        for j in range(M): a=i*(M+1)+j; f.append((a,a+1,a+M+2,a+M+1))
    f.append(tuple(range(M+1))); me=bpy.data.meshes.new("m"); me.from_pydata(v,[],f); me.polygons.foreach_set("use_smooth",[True]*(len(f)-1)+[False]); o=add("mgovde",me,mat("mouse",(.06,.06,.062),.38,0,.5,.25),r); 
    s=o.modifiers.new("s",'SUBSURF'); s.levels=1; s.render_levels=1
    def line(pts,rad,m,n):
        c=bpy.data.curves.new(n,'CURVE'); c.dimensions='3D'; c.bevel_depth=rad; c.bevel_resolution=3; c.use_fill_caps=True; sp=c.splines.new('POLY'); sp.points.add(len(pts)-1)
        for p,q in zip(sp.points,pts): p.co=(*q,1)
        return add(n,c,m,r)
    def top(t): return prof(t)[1]
    line([(0,1.18-t*2.36,top(t)+.0) for t in [i/30*.5+.03 for i in range(31)]],.013,mat("cizgi",(.004,.004,.004),.8),"orta")
    ty=.5; pts=[]
    for j in range(25):
        a=math.pi*(j+.0)/24; w,h=prof(ty); c,s=math.cos(a),math.sin(a); pts.append((w*math.copysign(abs(c)**.72,c)*1.002,1.18-ty*2.36,h*abs(s)**.62*1.002))
    line(pts,.011,mat("cizgi"),"yan")
    bpy.ops.mesh.primitive_torus_add(major_radius=.15,minor_radius=.07,major_segments=40,minor_segments=14); w=C.object; w.name="teker"; w.parent=r; w.rotation_euler=(0,math.pi/2,0); w.location=(0,.68,top(.21)-.03); w.data.materials.append(mat("lastik",(.02,.02,.02),.7)); w.data.polygons.foreach_set("use_smooth",[True]*len(w.data.polygons))
    bpy.ops.mesh.primitive_torus_add(major_radius=.17,minor_radius=.057,major_segments=40,minor_segments=10); w2=C.object; w2.name="tekerisik"; w2.parent=r; w2.rotation_euler=(0,math.pi/2,0); w2.location=(0,.68,top(.21)-.02); w2.scale=(1,1,.6); w2.data.materials.append(emit("rgb2",2.5,True)); w2.color=(1,1,1,1); r["isik"]=w2.name
    for y in(.16,-.24):
        b=box("yantus",.05,.34,.12,mat("yantus",(.7,.7,.7),.35),r,(-.555,y,.42),.024); b.rotation_euler=(0,.25,0)
    return r
def headset(par=None):
    r=empty("kulaklik",par)
    def arc(R,rad,a0,a1,m,sy=1,rx=1.):
        c=bpy.data.curves.new("bant",'CURVE'); c.dimensions='3D'; c.bevel_depth=rad; c.bevel_resolution=6; c.use_fill_caps=True; s=c.splines.new('POLY'); s.points.add(48)
        for i,p in enumerate(s.points): a=math.radians(mix(a0,a1,i/48)); p.co=(R*rx*math.cos(a),0,R*math.sin(a),1)
        o=add("bant",c,m,r); o.scale=(1,sy,1); return o
    arc(1.28,.1,-2,182,mat("hbant",(.05,.05,.05),.3,.6),2.1); arc(1.12,.09,18,162,mat("yastik",(.02,.02,.02),.85),2.6)
    for s in(-1,1):
        bpy.ops.mesh.primitive_cylinder_add(radius=.56,depth=.34,vertices=64); c=C.object; c.parent=r; c.location=(s*1.27,0,-.42); c.rotation_euler=(0,math.pi/2,0); c.scale=(1.18,1,1); c.data.materials.append(mat("fincan",(.055,.055,.055),.3,.3,.5,.3)); bevel(c,.09,5)
        bpy.ops.mesh.primitive_torus_add(major_radius=.42,minor_radius=.15,major_segments=48,minor_segments=14); c=C.object; c.parent=r; c.location=(s*1.03,0,-.42); c.rotation_euler=(0,math.pi/2,0); c.scale=(1.2,1,1); c.data.materials.append(mat("yastik")); c.data.polygons.foreach_set("use_smooth",[True]*len(c.data.polygons))
        bpy.ops.mesh.primitive_torus_add(major_radius=.3,minor_radius=.025,major_segments=64,minor_segments=8); c=C.object; c.parent=r; c.location=(s*1.445,0,-.42); c.rotation_euler=(0,math.pi/2,0); c.data.materials.append(emit("rgb2",2.5,True)); c.color=(1,1,1,1)
    return r
def icon(par=None):
    """Uygulama simgesi, üç boyutlu gösterge."""
    r=empty("simge",par); p=rrect(4,4,1.05,16); N=len(p); d=.5
    me=bpy.data.meshes.new("ik"); me.from_pydata([(x,y,z) for y in(-d/2,d/2) for x,z in p],[],[tuple(range(N)),tuple(range(2*N-1,N-1,-1))]+[(i,i+N,(i+1)%N+N,(i+1)%N) for i in range(N)]); o=add("ik",me,mat("simge",(.028,.034,.045),.28,.2,.5,.4),r); bevel(o,.09,4)
    cz=-.16
    for i in range(11):
        a=math.radians(210-24*i); big=i in(0,5,10); L=.46 if big else .27; R=1.36
        b=box("cizik",L,.1,.15 if big else .1,emit("krem" if i<9 else "amber",1.15,False,None,(.86,.81,.72) if i<9 else (.83,.46,.11)),r,(R*math.cos(a),-d/2-.03,cz+R*math.sin(a)),.045,1,4); b.rotation_euler=(0,-a,0)
    n=empty("ibre",r,(0,-d/2-.1,cz)); teal=emit("teal",1.1,False,None,(.15,.55,.475))
    me=bpy.data.meshes.new("ig"); me.from_pydata([(0,-.05,-.29),(0,-.05,.29),(1.08,-.05,.045),(1.08,-.05,-.045),(0,.05,-.29),(0,.05,.29),(1.08,.05,.045),(1.08,.05,-.045)],[],[(0,3,2,1),(4,5,6,7),(1,2,6,5),(0,4,7,3),(2,3,7,6)]); add("ig",me,teal,n)
    for rad,dep,m,y in((.34,.12,teal,0),(.135,.14,mat("delik",(.01,.012,.016),.5),-.01)):
        bpy.ops.mesh.primitive_cylinder_add(radius=rad,depth=dep,vertices=48); c=C.object; c.parent=n; c.rotation_euler=(math.pi/2,0,0); c.location=(0,y,0); c.data.materials.append(m)
    return r,n
# ---------- sahne
def area(n,loc,look,e,sx,sy=None,col=(1,1,1),par=None):
    l=bpy.data.lights.new(n,'AREA'); l.energy=e; l.shape='RECTANGLE'; l.size=sx; l.size_y=sy or sx; l.color=col; o=add(n,l,None,par,loc); o.rotation_euler=(Vector(look)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
def world(c=0.):
    w=bpy.data.worlds.new("w"); C.scene.world=w; w.use_nodes=True; w.node_tree.nodes["Background"].inputs[0].default_value=(c,c,c,1); return w.node_tree.nodes["Background"]
def camera(lens=35):
    c=bpy.data.cameras.new("cam"); c.lens=lens; o=add("cam",c); C.scene.camera=o; return o
def aim(cam,loc,look,roll=0):
    cam.location=loc; cam.rotation_euler=(Vector(look)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); cam.rotation_euler.rotate_axis('Z',roll)
def hud(cam,s,size,y,k="kalin",x=0,al='CENTER',d=10):
    return text("hud",s,size,cam,(x,y,-d),k,al,rot=(0,0,0))
def pop(o,t,a,b,y,rise=.35):
    """Yazı girişi ve çıkışı: hafif büyüyerek gelir, yukarı kaçar."""
    i=eo(pr(t,a,a+.32)); q=ei(pr(t,b-.18,b)); s=max(.0001,(.82+.18*i)*(1 if a<=t<b else .0001)); o.scale=(s,)*3; o.location.y=y-rise*(1-i)+rise*q; v=min(i*1.4,1)*(1-q); o.color=(v,v,v,1)
def setup(w=1920,h=1080,spp=6):
    s=C.scene; r=s.render; r.engine='CYCLES'; c=s.cycles; c.device='CPU'; c.samples=spp; c.use_adaptive_sampling=False; c.adaptive_threshold=.06; c.adaptive_min_samples=4; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.denoising_input_passes='RGB'; c.denoising_quality='FAST'
    c.max_bounces=3; c.diffuse_bounces=1; c.glossy_bounces=2; c.transmission_bounces=0; c.transparent_max_bounces=2; c.caustics_reflective=False; c.caustics_refractive=False; c.sample_clamp_indirect=3; c.use_light_tree=True
    r.use_persistent_data=True; r.resolution_x=w; r.resolution_y=h; r.fps=FPS; r.use_motion_blur=True; r.motion_blur_shutter=.45; r.image_settings.file_format='JPEG'; r.image_settings.quality=96; s.view_settings.view_transform='Standard'; r.threads_mode='AUTO'
def studio(k=1.):
    area("ust",(-3,-3,9),(0,0,0),700*k,7,3); area("arkaS",(-9,7,4),(0,0,0),900*k,2,8); area("arkaD",(9,7,3),(0,0,0),700*k,2,8); area("on",(5,-11,3),(0,0,0),160*k,6,3)
def floor(z,rough=.22):
    me=bpy.data.meshes.new("zemin"); me.from_pydata([(-60,-60,z),(60,-60,z),(60,60,z),(-60,60,z)],[],[(0,1,2,3)]); return add("zemin",me,mat("zemin",(.01,.01,.01),rough,0,.28))
def hsv(h,s=.85,v=1.): return (*colorsys.hsv_to_rgb(h%1,s,v),1)

# ---------- planlar: kur() güncelleyiciyi döndürür
def s1():
    world(.0022); studio(1.15); cam=camera(35); R=random.Random(5)
    dev=[]
    for i,mk in enumerate((keyboard,mouse,headset)): dev.append(mk())
    base=[(1.0,0),(2.1,0),(1.45,.15)]
    lines=["Klavyeye bir program.","Mouse'a bir program.","Kulaklığa bir program."]; tx=[hud(cam,l,.78,-2.05) for l in lines]
    ps=[]; spots=[(-5.6,2.6,2.7),(5.5,2.2,2.3),(-6.4,1.2,-.6),(6.3,1.4,-.4),(-2.6,4.2,3.6),(2.7,4.6,3.8),(-4.4,-.9,1.15),(4.5,-1.1,1.5),(-7.6,3.5,1.6),(7.8,3.8,1.4),(-.2,5.5,4.4),(-5.2,.2,-2.0),(5.4,.0,-2.0)]
    for i,s in enumerate(spots):
        p=panel(f"p{i}",3.3,2.13,f"p{i%8}.png",None,.1,.08); ps.append((p,s,0.12+i*.2,R.uniform(-.5,.5),R.uniform(-.25,.25),R.uniform(0,6)))
    def up(t):
        S=1.0
        for i,o in enumerate(dev):
            a,b=i*S,(i+1)*S; q=back(pr(t,a-.05,a+.4)); z=ei(pr(t,b-.16,b)) if i<2 else 0; on=a-.05<=t<b+.02 or i==2 and t>=a-.05
            s=base[i][0]*q*(1-z) if on else 0; o.scale=(max(s,.0001),)*3; l=t-a
            o.location=(0,0,base[i][1]+.35); o.rotation_euler=[(.95,0,-.35+l*.42),(-.85,0,2.6+l*.5),(.12,0,-.75+l*.75)][i]
        for i,x in enumerate(tx): pop(x,t,i*S+.04,(i+1)*S-(0 if i<2 else -.1),-2.05)
        for p,(x,y,z),a,rz,rx,ph in ps:
            q=back(pr(t,a,a+.35)); p.scale=(max(q,.0001),)*3; g=1-.10*pr(t,0,3)
            p.location=(x*g,y-1.2*pr(t,a,3),z*g+.12*math.sin(t*1.7+ph)); p.rotation_euler=(rx+.05*math.sin(t+ph),0,rz*.8+.08*math.sin(t*1.3+ph))
        k=eio(pr(t,0,3)); aim(cam,(mix(-1.2,1.2,k),-12.2+.9*k,1.3),(0,0,.25),.02*math.sin(t*2))
    return up,3
def s2():
    world(.0022); studio(1.15); cam=camera(35); R=random.Random(9); ic,nd=icon(); ps=[]
    for i in range(18):
        a=i/18*math.tau+R.uniform(-.15,.15); rad=R.uniform(4.6,6.6); ps.append((panel(f"p{i}",3.3,2.13,f"p{i%8}.png",None,.1,.08),a,rad,R.uniform(-1,3),R.uniform(-.5,.5)))
    y=hud(cam,"Yeter.",1.9,0); ti=hud(cam,"EkipmanHub",1.25,-1.95); 
    ring=None; bpy.ops.mesh.primitive_torus_add(major_radius=1,minor_radius=.02,major_segments=96,minor_segments=6); ring=C.object; ring.rotation_euler=(math.pi/2,0,0); ring.data.materials.append(emit("halka",3,True))
    fl=area("cakma",(0,-4,0),(0,0,0),0,3); HIT=2.0
    def up(t):
        pop(y,t,.0,1.12,0,.2); c=ei(pr(t,1.0,HIT)); sp=t*.35+c*3.2
        for p,a,rad,yy,rz in ps:
            r=rad*(1-c); s=(1-c**2)*(1 if t<HIT else 0); p.scale=(max(s,.0001),)*3; p.location=(r*math.cos(a+sp)*1.15,mix(yy,0,c),r*math.sin(a+sp)*.72); p.rotation_euler=(c*5*rz,c*6,rz+c*7*rz)
        h=t-HIT; q=back(cl(h/.42)) if h>0 else 0; s=mix(0,.78,q); ic.scale=(max(s,.0001),)*3; ic.location=(0,0,.75*eio(pr(t,2.35,2.85))); ic.rotation_euler=(.0,0,(1-eo(cl(h/.9)))*-3.6+.16*math.sin(max(h-.5,0)*1.1)+.12)
        w=eio(pr(t,2.3,2.95)); b=eio(pr(t,2.95,3.45)); nd.rotation_euler=(0,-math.radians(mix(mix(210,-30,w),42,b)),0)
        pop(ti,t,2.75,9,-1.95)
        k=cl(h/.7); ring.scale=(max(.0001,eo(k)*9) if h>0 else .0001,)*3; v=(1-k)**2 if h>0 else 0; ring.color=(v,v,v,1)
        fl.data.energy=2600*max(0,1-cl(h/.35)) if h>0 else 0; fl.data.keyframe_insert("energy")
        sh=.16*math.exp(-h*7) if h>0 else 0; aim(cam,(sh*math.sin(t*90),-12.4+1.3*c-.2*pr(t,2,4),sh*math.cos(t*77)),(0,0,0))
    return up,4
def s3():
    world(0.); studio(.9); floor(-2.62,.4); cam=camera(35)
    a=panel("app",9.4,6.02,"ana-dark.png",None,.2,.16); b=panel("app2",9.4,6.02,"klavye-dark.png",None,.2,.16); c=panel("app3",9.4,6.02,"dpi-dark.png",None,.2,.16)
    kb,ms,hs=keyboard(),mouse(),headset(); area("ekran",(0,-1,1),(0,-6,-2),90,8,4)
    w=[hud(cam,s,1.05,2.2,al='CENTER',x=x) for s,x in(("Tak.",-3.492),("Tanısın.",-0.572),("Ayarla.",2.921))]
    def up(t):
        r=eo(pr(t,0,.8)); z=.1+(-7)*(1-r)
        f1=eio(pr(t,2.2,2.75)); f2=eio(pr(t,3.45,4.0))
        for o,ang,on in((a,f1*math.pi,f1<.5),(b,(f1-1)*math.pi+f2*math.pi,f1>=.5 and f2<.5),(c,(f2-1)*math.pi,f2>=.5)):
            o.location=(0,1.6,z-.5); o.rotation_euler=(-.05,0,ang); o.scale=((.92 if on else .0001),)*3
        def land(o,t0,fx,to,rot,s):
            q=eo(pr(t,t0,t0+.55)); o.scale=(s*max(q,.0001),)*3; o.location=[mix(p,g,q) for p,g in zip(fx,to)]; o.rotation_euler=(rot[0],rot[1],rot[2]+(1-q)*2.2)
        land(kb,.75,(-9,-9,3),(-1.7,-2.3,-2.36),(0,0,.16),.86); land(ms,1.25,(9,-9,3),(2.6,-2.5,-2.6),(0,0,-.22),1.05); land(hs,1.75,(10,-3,6),(5.0,-.6,-1.75),(-.22,0,-.5),1.0)
        for i,(kn,gn,tn,x,y) in enumerate(KEYS[kb.name]):
            v=pr(t,1.3+.03*(x+4),1.7+.03*(x+4))*.55; 
            for n in(gn,tn):
                if n: bpy.data.objects[n].color=(v,v,v,1)
        for i,x in enumerate(w): pop(x,t,[1.0,2.2,3.45][i],9,2.2)
        k=eio(pr(t,0,5)); aim(cam,(mix(-3.2,2.6,k),mix(-16.4,-15.4,k),mix(1.8,2.5,k)),(0.2,0,-.05))
    return up,5
def s4():
    world(0.); studio(.55); floor(-.32,.42); cam=camera(38); kb,ms=keyboard(),mouse(); kb.scale=(1.5,)*3
    p=panel("isik",9.4,6.02,"isik-dark.png",None,.2,.16,None,True); q=panel("dpi",9.4,6.02,"dpi-dark.png",None,.2,.16,None,True)
    for x in(p,q): bpy.data.objects[x["yuz"]].color=(.3,.3,.3,1)
    w=[hud(cam,"Işığını seç.",1.0,2.0),hud(cam,"Tuş hassasiyetini ayarla.",.82,2.0),hud(cam,"DPI, Hz ve sensör tek yerde.",.72,2.0)]
    K=KEYS[kb.name]; pw=[i for i,x in enumerate(K) if x[0]]; R=random.Random(3); hits=[(.25+i*.25,R.choice(K[16:60])) for i in range(9)]; cols=[(.83,.12,.09),(.12,.55,.42),(.2,.36,.85),(.86,.5,.07),(.55,.25,.75),(.9,.88,.8)]
    def up(t):
        A=t<2.5
        kb.location=(0,0,0) if A else (0,60,0); p.location=(0,5.2,3.0) if A else (0,90,0); p.rotation_euler=(-.12,0,0)
        for kn,gn,tn,x,y in K:
            h=(x*.09+y*.12-t*.55); v=.16+.84*pr(t,0,.5); rip=0; dn=0
            for ht,hk in hits:
                d=math.hypot(x-hk[3],y-hk[4]); a=t-ht
                if 0<=a<1.1: rip+=max(0,1-abs(d-a*6)/.55)*(1-a/1.1)
                if d<.05 and 0<=a<.24: dn=max(dn,math.sin(math.pi*a/.24))
            c=hsv(h,.88*(1-.8*cl(rip)),min(1.7,v*(.55+1.3*rip)))
            bpy.data.objects[gn].color=c
            if tn: bpy.data.objects[tn].color=tuple(min(1,z*.9+.1) for z in c)
            bpy.data.objects[kn].location.z=.26-.1*dn
        B=t-2.5; ms.location=(0,-.6,-.3) if not A else (0,60,0); ms.scale=(2.2,)*3; ms.rotation_euler=(0,0,2.45+B*.35) ; q.location=(0,4.9,2.9) if not A else (0,90,0); q.rotation_euler=(-.12,0,0)
        i=int(max(B,0)/.25)%6; bpy.data.objects[ms["isik"]].color=(*cols[i],1)
        pop(w[0],t,.05,1.25,2.0); pop(w[1],t,1.25,2.5,2.0); pop(w[2],t,2.55,9,2.0)
        if A: k=eio(t/2.5); aim(cam,(mix(-4.6,3.4,k),mix(-8.2,-9.2,k),mix(3.0,4.4,k)),(mix(-.6,.2,k),.6,.9),mix(-.05,.03,k))
        else: k=eo(cl(B/1.5)); aim(cam,(mix(4.2,1.8,k),mix(-9.6,-10.4,k),mix(4.4,5.6,k)),(0,.2,.85))
    return up,4
def s5():
    bg=world(0); studio(.8); cam=camera(35); p=panel("app",9.4,6.02,"klavye-dark.png",None,.2,.16,"klavye-light.png"); a=hud(cam,"Siyah.",1.05,2.2); b=hud(cam,"Beyaz.",1.05,2.2)
    def up(t):
        f=eio(pr(t,.55,1.25)); p.rotation_euler=(-.04,0,-.22+f*(math.pi+.44-.0)+.1*(t-1)); p.location=(0,.8-1.2*math.sin(math.pi*f),-.68); p.scale=(.88,)*3
        c=eio(pr(t,.8,1.05)); v=c*.93; bg.inputs[0].default_value=(v,v,v,1); bg.inputs[0].keyframe_insert("default_value")
        pop(a,t,.02,.82,2.2); pop(b,t,1.0,9,2.2); s=b.scale[0]; b.color=(.004,.004,.004,1)
        aim(cam,(0,-12.6-.3*t,.2),(0,0,.1))
    return up,2
def s6():
    world(0.); studio(1.0); cam=camera(35); ic,nd=icon(); kb,ms,hs=keyboard(legends=True),mouse(),headset(); floor(-3.8,.4)
    a=hud(cam,"Bütün ekipmanın",.9,1.12); a2=hud(cam,"tek uygulamada.",.9,.24); b=hud(cam,"249 marka tanıyor. Ücretsiz.",.4,-.55,"orta"); u=hud(cam,"keroosetup.github.io/EkipmanHub",.38,-1.08,"kalin")
    for x in(a,a2,b,u): x.location.z=-9
    def up(t):
        q=back(pr(t,0,.45)); ic.scale=(max(.3*q,.0001),)*3; ic.location=(0,.0,2.62); ic.rotation_euler=(0,0,.12*math.sin(t*1.2)); nd.rotation_euler=(0,-math.radians(mix(210,42,back(pr(t,.2,.95)))),0)
        for o,x,y,z,s,r,d in((kb,0,5.2,-3.52,1.15,(.0,0,0),.1),(ms,6.1,4.2,-3.78,1.5,(0,0,2.6),.2),(hs,-5.9,4.4,-2.88,1.3,(-.2,0,.45),.2)):
            e=eo(pr(t,d,d+.7)); o.location=(x,y+6*(1-e),z); o.scale=(s,)*3; o.rotation_euler=(r[0],r[1],r[2]+.08*t)
        for kn,gn,tn,x,y in KEYS[kb.name]:
            c=hsv(x*.09-t*.4,.85,.6)
            bpy.data.objects[gn].color=c
            if tn: bpy.data.objects[tn].color=c
        pop(a,t,.3,9,1.12); pop(a2,t,.5,9,.3); pop(b,t,1.0,9,-.42); pop(u,t,1.4,9,-.92)
        aim(cam,(0,-12.6+.5*eo(t/4),.5),(0,0,.0))
    return up,4
SH=dict(s1=s1,s2=s2,s3=s3,s4=s4,s5=s5,s6=s6)
def build(n):
    clear(); setup(); C.scene.name=n; KEYS.clear(); up,dur=SH[n](); F=int(dur*FPS); C.scene.frame_start=1; C.scene.frame_end=F
    obs=[o for o in bpy.data.objects if o.type!='LIGHT']; P=("location","rotation_euler","scale","color"); val={(o.name,p):[] for o in obs for p in P}
    for f in range(1,F+1):
        C.scene.frame_current=f; up((f-1)/FPS)
        for o in obs:
            for p in P: val[(o.name,p)].append(tuple(getattr(o,p)))
    L=C.scene.camera.data.lens; hud=[]
    for o in obs:
        if o.name.startswith("hud"):
            hud.append(dict(s=o.data.body,size=o.data.size,k="kalin" if "kalin" in o.data.font.filepath else "orta",px=1920*L/360,x=[v[0] for v in val[(o.name,"location")]],y=[v[1] for v in val[(o.name,"location")]],sc=[v[0] for v in val[(o.name,"scale")]],v=[v[0] for v in val[(o.name,"color")]],kara=n=="s5" and o.data.body=="Beyaz."))
            o.hide_render=os.environ.get("YAZI")!="1"
    import json; json.dump(hud,open(D+f"yazi_{n}.json","w"))
    ed=C.preferences.edit
    for o in obs:
        for p in P:
            v=val[(o.name,p)]
            if all(x==v[0] for x in v): setattr(o,p,v[0]); continue
            for i,x in enumerate(v):
                nx=v[i+1] if i+1<F else x; pv=v[i-1] if i else None
                if x==pv and x==nx: continue
                # sahneye giriş, çıkış ve ışınlanma: iki kare arasında bulanıklık oluşmasın
                j=(p=="scale" and min(x[0],nx[0])<.001 and abs(x[0]-nx[0])>.12) or (p=="location" and max(abs(c-d) for c,d in zip(x,nx))>12) or (p=="rotation_euler" and max(abs(c-d) for c,d in zip(x,nx))>2)
                ed.keyframe_new_interpolation_type='CONSTANT' if j else 'LINEAR'; setattr(o,p,x); o.keyframe_insert(p,frame=i+1)
    ed.keyframe_new_interpolation_type='LINEAR'
    return F
if __name__=="__main__":
    n=sys.argv[1]; F=build(n); s=C.scene; s.cycles.samples={"s5":20,"s3":8}.get(n,6); s.render.resolution_percentage=int(os.environ.get("YUZDE") or {"s5":100,"s3":85}.get(n,75))
    if sys.argv[2]=="blend": bpy.ops.file.pack_all(); bpy.ops.wm.save_as_mainfile(filepath=D+f"blend/{n}.blend",compress=True); sys.exit()
    fr=[int(x) for x in sys.argv[3].split(",")] if sys.argv[2]=="kare" else range(int(sys.argv[3]),min(int(sys.argv[4]),F)+1); os.makedirs(D+"kare/"+n,exist_ok=True)
    for f in fr:
        out=D+(f"kare/{n}/{f:04d}.jpg" if sys.argv[2]!="kare" else f"test/{n}_{f:03d}.jpg")
        if sys.argv[2]!="kare" and os.path.exists(out): continue
        t=time.time(); s.frame_set(f); s.render.filepath=out+".tmp.jpg"; bpy.ops.render.render(write_still=True); os.replace(out+".tmp.jpg",out); print("KARE",n,f,round(time.time()-t,1),flush=True)
