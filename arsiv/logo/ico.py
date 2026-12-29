from PIL import Image
k=Image.open('/tmp/logo/k.png').convert('RGBA').crop((32,32,992,992)); s=Image.open('/tmp/logo/ks.png').convert('RGBA')
k.resize((512,512),Image.LANCZOS).save('build/icon.png'); k.resize((192,192),Image.LANCZOS).save('docs/gorsel/simge.png')
def at(n): return s.resize((n,n),Image.NEAREST if n in(16,32) else Image.LANCZOS) if n<=32 else k.resize((n,n),Image.LANCZOS)
im=[at(n) for n in(256,128,64,48,32,24,16)]; im[0].save('build/icon.ico',sizes=[(i.width,i.width) for i in im],append_images=im[1:]); at(32).save('build/tray.png')
p=Image.new('RGBA',(1100,560),(32,36,44,255)); p.alpha_composite(k.resize((480,480),Image.LANCZOS),(40,40)); x=560
for n in(128,64,48,32,24,16): p.alpha_composite(at(n),(x,60)); x+=n+20
for i,n in enumerate((32,24,16)): p.alpha_composite(at(n).resize((n*6,n*6),0),(560+i*180,300))
p.save('/tmp/logo/kk.png')
