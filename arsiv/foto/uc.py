import onnxruntime as o,numpy as np,cv2,glob,re,time
s=o.InferenceSession('isnet-general-use.onnx');inp=s.get_inputs()[0].name;T=[];tt=[]
def small(x):
    h,w=x.shape[:2];k=230/max(w,h);x=cv2.resize(x.clip(0,255).astype(np.uint8),(max(1,int(w*k)),max(1,int(h*k))),interpolation=cv2.INTER_AREA);c=np.zeros((230,230,3),np.uint8);c[:x.shape[0],:x.shape[1]]=x;return c
for f in sorted(glob.glob('raw/*.big')):
    if not glob.glob(f+'.bir.npy') or not glob.glob(f+'.out'):continue
    w,h=map(int,re.search(r'_(\d+)x(\d+)',f).groups());im=np.fromfile(f,np.uint8).reshape(h,w,4)[...,:3]
    x=cv2.resize(im,(1024,1024),interpolation=cv2.INTER_AREA).astype(np.float32)/255-.5;t=time.time();r=s.run(None,{inp:x.transpose(2,0,1)[None].astype(np.float32)})[0][0,0];tt.append(time.time()-t)
    r=(r-r.min())/(r.max()-r.min()+1e-6);i=cv2.resize(r,(w,h));np.save(f+'.is.npy',i.astype(np.float16))
    b=np.load(f+'.bir.npy').astype(np.float32);u=np.fromfile(f+'.out',np.uint8).reshape(h,w,4).astype(np.float32);ua=u[...,3]/255
    iou=lambda p,q:(np.minimum(p>.5,q>.5).sum()+1)/(np.maximum(p>.5,q>.5).sum()+1);A=(iou(ua,b),iou(ua,i),iou(b,i))
    bg=np.array([60,200,120.]);R=[im.astype(float)]+[c*a[...,None]+bg*(1-a[...,None]) for c,a in((u[...,:3],ua),(im,b),(im,i))]
    c=np.hstack([small(q) for q in R]);cv2.putText(c,re.search(r'raw/(\w+?)_',f)[1]+' %.2f %.2f %.2f'%A,(4,224),0,.5,(255,255,0),1);T.append(c)
if len(T)%2:T.append(np.zeros_like(T[0]))
G=[np.hstack([np.pad(x,((3,3),(3,3),(0,0))) for x in T[k:k+2]]) for k in range(0,len(T),2)]
n=(len(G)+2)//3
for k in range(3):
    if G[k*n:(k+1)*n]:cv2.imwrite(f'out/u{k+1}.jpg',cv2.cvtColor(np.vstack(G[k*n:(k+1)*n]),4))
print(len(tt),np.mean(tt))
