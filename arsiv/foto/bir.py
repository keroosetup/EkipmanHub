import onnxruntime as o,numpy as np,cv2,glob,re,time,resource
so=o.SessionOptions();so.enable_cpu_mem_arena=False;so.enable_mem_pattern=False;so.intra_op_num_threads=2
s=o.InferenceSession('birefnet-lite.onnx',so);T=[]
for f in sorted(glob.glob('raw/*.big')):
    if glob.glob(f+'.bir.npy'):continue
    w,h=map(int,re.search(r'_(\d+)x(\d+)',f).groups());im=np.fromfile(f,np.uint8).reshape(h,w,4)[...,:3]
    x=cv2.resize(im,(1024,1024),interpolation=cv2.INTER_LINEAR if w<1024 else cv2.INTER_AREA).astype(np.float32)/255;x=((x-[.485,.456,.406])/[.229,.224,.225]).astype(np.float32).transpose(2,0,1)[None]
    t=time.time();r=s.run(None,{'input_image':x})[0][0,0];T.append(time.time()-t)
    r=1/(1+np.exp(-r)) if r.min()<-.01 or r.max()>1.01 else r
    np.save(f+'.bir.npy',cv2.resize(r,(w,h)).astype(np.float16));print(f,round(T[-1],1),float(r.min()),float(r.max()),flush=True)
print('ort',np.mean(T),'GB',resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/1e6)
