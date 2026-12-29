import sys,time; sys.argv=["film","s1"]; exec(open("film.py").read().split('if __name__')[0]); t=time.time(); build("s1"); print("kur",time.time()-t); s=C.scene; r=s.render; r.filepath="/tmp/pp.jpg"
def go(n,k=3):
    a=[]
    for f in (98,99,100)[:k]:
        s.frame_set(f); t=time.time(); bpy.ops.render.render(write_still=True); a.append(round(time.time()-t,1))
    print("SURE",n,a,flush=True)
go("10spp mb"); s.cycles.samples=4; go("4spp"); s.cycles.use_denoising=False; go("4spp denoisesiz"); r.use_motion_blur=False; go("mbsiz"); s.cycles.use_denoising=True; s.cycles.samples=10; go("10spp mbsiz"); r.resolution_percentage=67; go("720p 10spp")
