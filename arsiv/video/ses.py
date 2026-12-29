import numpy as np
from scipy.signal import butter,sosfilt,fftconvolve
from scipy.io import wavfile
SR=48000; T=22.0; N=int(SR*T); R=np.random.default_rng(4); mix=np.zeros((N+SR*3,2)); send=np.zeros_like(mix)
def tt(d): return np.arange(int(SR*d))/SR
def filt(x,f,k,o=2): return sosfilt(butter(o,np.array(f)/(SR/2),k,output='sos'),x)
def put(x,t,g=1.,pan=0.,rev=0.,duck=False):
    i=int(t*SR)
    if i<0: x=x[-i:]; i=0
    x=x[:len(mix)-i]; st=np.stack([x*np.cos((pan+1)*np.pi/4),x*np.sin((pan+1)*np.pi/4)],1)*1.414*g; mix[i:i+len(x)]+=st; send[i:i+len(x)]+=st*rev
def kick(): t=tt(.4); return np.sin(2*np.pi*(45*t+ 95*(1-np.exp(-t*32))/32))*np.exp(-t*8)+.25*filt(R.normal(size=len(t)),3000,'high')*np.exp(-t*300)
def clap(): t=tt(.25); n=filt(R.normal(size=len(t)),[900,5200],'band'); e=sum(np.where(t>=d,np.exp(-(t-d)*k),0) for d,k in((0,160),(.011,160),(.023,22))); return n*e*.8
def hat(d=.05): t=tt(d+.05); return filt(R.normal(size=len(t)),8000,'high')*np.exp(-t/d*3)*.5
def saw(f,t,n=14): return sum(np.sin(2*np.pi*f*k*t+k)/k for k in range(1,n+1))
def pluck(f,d=.35): t=tt(d); return filt(saw(f,t)+saw(f*1.004,t),[120,3600],'band')*np.exp(-t*11)*.5
def bass(f,d): t=tt(d); return np.tanh(1.6*(np.sin(2*np.pi*f*t)+.35*saw(f,t,6)))*np.minimum(1,t*200)*np.minimum(1,(d-t)*60)*.6
def pad(fs,d,a=.1,cut=2200): t=tt(d); x=sum(saw(f*(1+q),t,10) for f in fs for q in(-.003,.0,.0035))/len(fs)/3; return filt(x,cut,'low')*np.minimum(1,t/a)*np.minimum(1,(d-t)/.25)
def whoosh(d,up=True,peak=.7): t=tt(d); n=R.normal(size=len(t)); out=np.zeros_like(t); 
def sweep(d,f0,f1,pk=.6):
    n=int(SR*d); x=R.normal(size=n+4096); B=2048; o=np.zeros(n+8192); w=np.hanning(B)
    for i in range(0,n,B//2):
        p=i/n; f=f0*(f1/f0)**p; seg=filt(x[i:i+B] if len(x[i:i+B])==B else np.zeros(B),[f*.7,min(f*1.5,22000)],'band'); a=(p/pk)**2 if p<pk else max(0,(1-p)/(1-pk))**1.5; o[i:i+B]+=seg*w*a
    return o[:n]
def click(p=1.): t=tt(.07); return (filt(R.normal(size=len(t)),[1500*p,6500*p],'band')*np.exp(-t*130)+.5*np.sin(2*np.pi*210*p*t)*np.exp(-t*70))*.9
def blip(a,b): t=tt(.16); return (np.sin(2*np.pi*a*t)*(t<.07)+np.sin(2*np.pi*b*t)*(t>=.07))*np.exp(-((t%.07))*18)*.35
A,F_,C_,G=55.,43.65,65.41,49.
# 1: gerginlik
t=tt(4.98); d=(np.sin(2*np.pi*55*t)+.5*saw(55.3,t,5))*np.linspace(.25,.9,len(t)); put(filt(d,420,'low'),0,.32,0,.1)
for i in range(13): put(blip(*[(660,520),(740,494),(588,440),(880,622)][i%4]),.12+i*.2,.55,[-.7,.7,-.5,.6][i%4],.35)
for i in range(3): put(kick(),i,.95); put(sweep(.45,500,3500,.75),i-.3,.35,0,.2)
for i in range(16): put(hat(.03),i*.25,.14+.02*i,.3)
put(kick(),3.0,1.1); put(clap(),3.0,.6,0,.5)
put(sweep(1.1,250,9000,.96),3.92,1.0,0,.15); 
tr=tt(1.05); put(np.sin(2*np.pi*(110*tr+ 330*tr**3))*(tr/1.05)**2*.35,3.95,.7,0,.2)
# 2: vuruş
t=tt(2.6); put(np.sin(2*np.pi*(34*t+70*(1-np.exp(-t*9))/9))*np.exp(-t*2.0),5.0,1.25); put(filt(R.normal(size=int(SR*1.6)),5000,'low')*np.exp(-tt(1.6)*5),5.0,.4,0,.8); put(clap(),5.0,.9,0,.8)
put(pad([110,164.8,220,277.2 if False else 261.6,329.6],2.0,.02,3200),5.0,.55,0,.5)
rv=tt(.65); put(filt(saw(1,rv,1)*0+np.sin(2*np.pi*np.cumsum(180+900*np.sin(np.pi*rv/.65)**2)/SR),[150,4000],'band')*.3*np.sin(np.pi*rv/.65),5.3,.55,.2,.3)
put(click(1.2),5.95,.8,.2,.3); put(click(1.5),6.45,.8,.2,.3)
for i in range(4): put(clap(),6.5+i*.125,.18+.1*i)
# 3-4-6: ritim
pr=[(A,[220,261.6,329.6]),(F_,[174.6,220,261.6]),(C_,[196,261.6,329.6]),(G,[196,246.9,293.7])]
def groove(a,b,full=True):
    n=int((b-a)*2)
    for i in range(n):
        s=a+i*.5; put(kick(),s,1.0)
        if i%2: put(clap(),s,.55,0,.25)
        for j,g in((.125,.16),(.25,.42),(.375,.2)): put(hat(.045 if j==.25 else .03),s+j,g,.25)
    for k in range(int(b-a)):
        r,ch=pr[k%4]; s=a+k
        for j in(0,.25,.375,.625,.75): put(bass(r*(2 if j==.375 else 1),.115),s+j+.0,.62)
        put(pad(ch,1.02,.02,1700),s,.30,0,.35)
        if full:
            for j,q in enumerate([0,2,1,2,0,2,1,2]): put(pluck(ch[q]*2*(2 if j in(3,6) else 1)),s+j*.125,.30,(-.45 if j%2 else .45),.4)
groove(7,12); groove(12,16)
for s in(7.75,8.25,8.75): put(sweep(.4,900,4000,.6),s-.1,.35,0,.2); put(filt(kick(),900,'low'),s+.32,.5)
for s in(9.2,10.45): put(sweep(.5,400,5000,.5),s,.55,0,.3)
for i in range(9): put(click([1,1.12,.94][i%3]),12.25+i*.25,.75,[-.4,.1,.4][i%3],.15)
put(sweep(.45,500,6000,.7),14.15,.5,0,.2)
for i in range(6): put(click(1.6),14.5+i*.25,.35,.2,.2)
# 5: tema dönüşü
put(pad([220,261.6,329.6],1.0,.02,700),16,.42,0,.4); put(kick(),16,1.0); put(sweep(.95,300,9000,.75),16.2,.95,0,.3)
put(kick(),17.0,1.15); put(clap(),17.0,.8,0,.6); put(pad([261.6,329.6,392,523.3],1.0,.01,5200),17.0,.55,0,.5)
for i in range(4): put(clap(),17.5+i*.125,.2+.1*i)
# 6: kapanış
groove(18,20)
put(kick(),20,1.15); put(clap(),20,.7,0,.8); t=tt(2.4); put(np.sin(2*np.pi*(36*t+60*(1-np.exp(-t*9))/9))*np.exp(-t*1.8),20,1.0); put(pad([110,220,261.6,329.6,440],2.0,.02,3000),20,.6,0,.6)
for i,f in enumerate([880,1318.5,1760]): put(np.sin(2*np.pi*f*tt(1.4))*np.exp(-tt(1.4)*4),20+i*.12,.16,.3*(i-1),.7)
# yankı, birleştirme
n=int(SR*1.8); ir=R.normal(size=(n,2))*np.exp(-np.arange(n)/SR*3.4)[:,None]; ir[:400]*=np.linspace(0,1,400)[:,None]
rev=np.stack([filt(fftconvolve(send[:,c],ir[:,c])[:len(mix)],[220,7000],'band') for c in(0,1)],1); rev/=np.abs(rev).max()
o=mix*.42+rev*.17; o=np.tanh(o*1.25); o=o[:N]; o[-int(.35*SR):]*=np.linspace(1,0,int(.35*SR))[:,None]; o*=.89/np.abs(o).max(); wavfile.write("ses.wav",SR,(o*32767).astype(np.int16))
for a,b in((0,3),(3,5),(5,7),(7,12),(12,16),(16,18),(18,22)): x=o[int(a*SR):int(b*SR)]; print(a,b,"rms dB",round(20*np.log10(np.sqrt((x**2).mean())),1))
