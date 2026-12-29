import numpy as np,glob,re,cv2,sys
suf=sys.argv[1]; out=sys.argv[2]; T=[]; S=int(sys.argv[3]) if len(sys.argv)>3 else 330
for f in sorted(glob.glob('yr/*.big')):
    if not glob.glob(f+suf): continue
    w,h=map(int,re.search(r'_(\d+)x(\d+)',f).groups()); q=np.fromfile(f+suf,np.uint8).reshape(h,w,4).astype(np.float32); a=q[...,3:]/255; r=[]
    ys,xs=np.where(q[...,3]>12); 
    if len(ys)==0: continue
    y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    for bg in((20,20,20),(60,200,120)):
        o=(q[...,:3]*a+np.array(bg,np.float32)*(1-a))[y0:y1,x0:x1]; s=S/max(o.shape[:2]); o=cv2.resize(o.astype(np.uint8),None,fx=s,fy=s,interpolation=cv2.INTER_AREA if s<1 else cv2.INTER_CUBIC); c=np.full((S,S,3),bg,np.uint8); c[:o.shape[0],:o.shape[1]]=o; r.append(c)
    c=np.hstack(r); cv2.putText(c,re.search(r'yr/(\w+?)_',f)[1],(4,S-6),0,.5,(255,255,0),1); T.append(c)
n=3
while len(T)%n:T.append(np.zeros_like(T[0]))
cv2.imwrite(out,cv2.cvtColor(np.vstack([np.hstack(T[i:i+n]) for i in range(0,len(T),n)]),4))
