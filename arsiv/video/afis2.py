import sys,os; os.environ["YUZDE"]="100"; exec(open("film.py").read().split('if __name__')[0])
clear(); setup(spp=64); world(0.); studio(1.1); floor(-1.3,.4); cam=camera(40); kb,ms,hs=keyboard(legends=False),mouse(),headset()
kb.location=(-.2,-.6,-1.03); kb.scale=(1.05,)*3; kb.rotation_euler=(0,0,.12); ms.location=(5.6,-.7,-1.28); ms.scale=(1.35,)*3; ms.rotation_euler=(0,0,2.7); hs.location=(-.2,3.0,.55); hs.scale=(1.75,)*3; hs.rotation_euler=(-.15,0,-.35)
for n_ in("arkaS","arkaD"): bpy.data.objects[n_].visible_glossy=False
for kn,gn,tn,x,y in KEYS[kb.name]: bpy.data.objects[gn].color=hsv(x*.09+y*.1,.85,1.)
aim(cam,(-1.6,-15.2,4.4),(.5,0,-.05)); s=C.scene; r=s.render; r.use_motion_blur=False; s.cycles.denoising_input_passes='RGB_ALBEDO_NORMAL'; s.cycles.denoising_quality='HIGH'; s.cycles.denoising_prefilter='ACCURATE'; r.image_settings.file_format='PNG'; r.image_settings.color_mode='RGB'; r.filepath=D+"store-afis.png"; bpy.ops.render.render(write_still=True)
