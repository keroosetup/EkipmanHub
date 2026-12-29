cd /home/claude/bg; rm -rf raw; mkdir raw; python3 - <<'P'
import cv2,glob
for f in sorted(glob.glob('out/crop_*.jpg')):
    im=cv2.cvtColor(cv2.imread(f),cv2.COLOR_BGR2RGBA); h,w=im.shape[:2]; n='raw/'+f[9:11]+f'_{w}x{h}'
    im.tofile(n+'.big'); cv2.resize(im,(320,320),interpolation=cv2.INTER_AREA).tofile(n+'.net')
P
cd /home/claude/uph && npx esbuild /home/claude/bg/dene.ts --bundle --platform=node --format=cjs --outfile=/tmp/dene.cjs --alias:onnxruntime-web/wasm=/home/claude/uph/node_modules/onnxruntime-web/dist/ort.wasm.bundle.min.mjs --log-level=error --define:import.meta.url=\"file:///x\" && node /tmp/dene.cjs
cd /home/claude/bg; python3 - <<'P'
import numpy as np,glob,re,cv2
t=[]
for f in sorted(glob.glob('raw/*.out')):
    w,h=map(int,re.search(r'_(\d+)x(\d+)',f).groups()); q=np.fromfile(f,np.uint8).reshape(h,w,4).astype(float); a=q[...,3:]/255
    o=q[...,:3]*a+np.array([60,200,120])*(1-a); s=420/max(w,h); o=cv2.resize(o.astype(np.uint8),(int(w*s),int(h*s)),interpolation=cv2.INTER_AREA); c=np.zeros((420,420,3),np.uint8); c[:o.shape[0],:o.shape[1]]=o; t.append(c)
cv2.imwrite('out/ts.jpg',cv2.cvtColor(np.vstack([np.hstack(t[i:i+4]) for i in range(0,12,4)]),cv2.COLOR_RGB2BGR))
P
