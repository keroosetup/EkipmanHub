import numpy as np
T="/tmp/sanalses/"; SR=48000
def oku(a): x=np.fromfile(T+a+".raw",dtype="<f4"); return x[:len(x)//2*2].reshape(-1,2)
for a in ["sol","sag","iki"]:
    x=oku("ton-"+a); r=np.sqrt((x**2).mean(0)); i=int(r.argmax()); s=np.abs(np.fft.rfft(x[:,i])); print("ton",a,"sol %.3f sağ %.3f, frekans %.0f Hz"%(r[0],r[1],s.argmax()*SR/len(x)))
B=[31,62,125,250,500,1000,2000,4000,8000,16000]
M={"game":[-6,-5,-3,-1,0,1,4,5,2,0],"film":[5,4,2,0,1,2,3,2,1,1],"music":[3,2,1,0,-1,0,1,2,3,3]}
def psd(a): # on tonun her birinin gücü
    x=oku(a)[SR//2:-SR//4,0]; n=SR*5//1; x=x[:n]; w=np.hanning(len(x)); t=np.arange(len(x))/SR
    return np.array([abs((x*w*np.exp(-2j*np.pi*b*t)).sum())**2 for b in B])
def H(g,fr):
    h=np.full(len(fr),10**(-max(0,*g)/20),complex); z=np.exp(-2j*np.pi*fr/SR)
    for b,db in zip(B,g):
        A=10**(db/40); w0=2*np.pi*b/SR; al=np.sin(w0)/2/1.41
        h*=((1+al*A)-2*np.cos(w0)*z+(1-al*A)*z*z)/((1+al/A)-2*np.cos(w0)*z+(1-al/A)*z*z)
    return 20*np.log10(np.abs(h))
ref=psd("mod-off"); hata=0
for m,g in M.items():
    o=10*np.log10(psd("mod-"+m)/ref); d=[]
    d=list(zip(o.tolist(),H(g,np.array(B,float)).tolist()))
    k=max(abs(a-b) for a,b in d); hata=max(hata,k); print(m,"ölçülen",[round(a,1) for a,_ in d],"beklenen",[round(b,1) for _,b in d],"en büyük fark %.2f dB"%k)
for m in ["off","game","film","music"]: print("hoparlör sızıntısı",m,float(np.abs(oku("bos-"+m)).max()))
print("SONUÇ","PASS" if hata<1 else "FAIL")
