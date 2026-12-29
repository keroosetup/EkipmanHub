import sys,time; sys.argv=["film","s1"]; exec(open("film.py").read().split('if __name__')[0]); build("s1"); s=C.scene; r=s.render; r.filepath="/tmp/pp.jpg"
def go(n):
    a=[]
    for f in (98,99,100):
        s.frame_set(f); t=time.time(); r.filepath=f"/tmp/pp_{n}.jpg"; bpy.ops.render.render(write_still=True); a.append(round(time.time()-t,1))
    print("SURE",n,a,flush=True)
c=s.cycles
c.denoising_input_passes='RGB'; c.samples=8; go("rgb8")
c.denoising_input_passes='RGB_ALBEDO'; go("alb8")
c.use_auto_tile=False; c.denoising_input_passes='RGB'; go("notile")
c.use_adaptive_sampling=False; c.samples=6; go("sabit6")
r.resolution_percentage=75; go("sabit6_810")
c.use_denoising=False; r.resolution_percentage=100; c.samples=16; go("ham16")
