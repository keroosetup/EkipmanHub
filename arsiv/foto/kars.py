import numpy as np,glob,re,cv2
T=[]
for f in sorted(glob.glob('raw/*.big')):
    if not glob.glob(f+'.bir.npy'):continue
    w,h=map(int,re.search(r'_(\d+)x(\d+)',f).groups());im=np.fromfile(f,np.uint8).reshape(h,w,4)[...,:3].astype(float);bg=np.array([60,200,120])
    u=np.fromfile(f+'.out',np.uint8).reshape(h,w,4).astype(float);ua=u[...,3:]/255;b=np.load(f+'.bir.npy').astype(float)[...,None]
    r=[]
    for x in(im,u[...,:3]*ua+bg*(1-ua),im*b+bg*(1-b)):
        s=230/max(w,h);x=cv2.resize(x.clip(0,255).astype(np.uint8),(max(1,int(w*s)),max(1,int(h*s))),interpolation=cv2.INTER_AREA);c=np.zeros((230,230,3),np.uint8);c[:x.shape[0],:x.shape[1]]=x;r.append(c)
    c=np.hstack(r);cv2.putText(c,re.search(r'raw/(\w+?)_',f)[1],(4,224),0,.5,(255,255,0),1);T.append(c)
while len(T)%3:T.append(np.zeros_like(T[0]))
G=np.vstack([np.hstack([np.pad(x,((3,3),(3,3),(0,0))) for x in T[i:i+3]]) for i in range(0,len(T),3)]);n=len(T)//3;k=(n+1)//2*236
cv2.imwrite('out/k1.jpg',cv2.cvtColor(G[:k],4));cv2.imwrite('out/k2.jpg',cv2.cvtColor(G[k:],4))
