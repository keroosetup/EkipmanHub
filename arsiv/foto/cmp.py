import onnxruntime as o,numpy as np,cv2,glob,time
S={m:o.InferenceSession(m+'.onnx') for m in ['u2netp','silueta','isnet-general-use']}
rows=[]
def mask(m,im):
    n=1024 if 'isnet' in m else 320
    x=cv2.resize(im,(n,n),interpolation=cv2.INTER_AREA)[:,:,::-1].astype(np.float32)
    if n==1024: x=x/255-.5
    else: x=(x/max(x.max(),1)-[.485,.456,.406])/[.229,.224,.225]
    t=time.time(); r=S[m].run(None,{S[m].get_inputs()[0].name:x.transpose(2,0,1)[None].astype(np.float32)})[0][0,0]; T[m].append(time.time()-t)
    r=(r-r.min())/(r.max()-r.min()+1e-6); return cv2.resize(r,(im.shape[1],im.shape[0]))
T={m:[] for m in S}
for f in sorted(glob.glob('in/*.jpg')):
    im=cv2.imread(f); 
    b=np.abs(im.astype(int)-14).max(2)>4; ys=np.where(b.mean(1)>.3)[0]; xs=np.where(b.mean(0)>.3)[0]
    if len(ys)>50 and len(xs)>50: im=im[ys[0]:ys[-1]+1,xs[0]:xs[-1]+1]
    cv2.imwrite('out/crop_'+f[3:],im)
    r=[im]
    for m in S:
        a=mask(m,im)[...,None]; np.save(f'out/{m}_{f[3:5]}.npy',a[...,0].astype(np.float16)); r.append((im*a+np.array([90,60,190])*(1-a)).astype(np.uint8))
    rows.append(np.hstack([cv2.resize(q,(210,210)) for q in r]))
print({m:round(np.median(t),2) for m,t in T.items()})
h=(len(rows)+1)//2; L=np.vstack(rows[:h]); R=np.vstack(rows[h:]+[np.zeros_like(rows[0])]*(2*h-len(rows))); cv2.imwrite('out/cmp.jpg',np.hstack([L,R]))
