# Blender kareleri + keskin yazı katmanı -> sahne dosyaları
import sys,json,subprocess,os
from PIL import Image,ImageDraw,ImageFont
import numpy as np, cv2
D="/home/claude/film/"; W,H=1920,1080
def scene(n,only=None):
    hud=json.load(open(D+f"yazi_{n}.json")); F=len(hud[0]["x"]); cache={}
    def glyph(h):
        k=(h["s"],h["size"])
        if k not in cache:
            P=int(h["size"]*h["px"]*2*KS); f=ImageFont.truetype(D+h["k"]+".ttf",P); l,t,r,b=f.getbbox(h["s"],anchor="ls"); cap=-f.getbbox("H",anchor="ls")[1]
            im=Image.new("L",(int(r-l)+40,int(P*1.7)),0); ImageDraw.Draw(im).text((20-l,int(P*1.1)),h["s"],font=f,fill=255,anchor="ls"); cache[k]=(np.asarray(im).copy(),int(P*1.1)-cap/2)
        return cache[k]
    def frame(f):
        im=cv2.imread(D+f"kare/{n}/{f+1:04d}.jpg")
        if im.shape[1]!=W: im=cv2.resize(im,(W,H),interpolation=cv2.INTER_LANCZOS4)
        for h in hud:
            s,v=h["sc"][f],h["v"][f]
            if h["kara"]: v=min(1,max(0,(s-.82)/.12)) if s>.5 else 0
            if s<.01 or v<.004: continue
            g,cy=glyph(h); a=1/2*s; cx=W/2+h["x"][f]*h["px"]; y=H/2-h["y"][f]*h["px"]
            # alan örneklemesiyle küçült, alt piksele yerleştir
            M=np.float32([[a,0,cx-a*g.shape[1]/2],[0,a,y-a*cy]]); m=cv2.warpAffine(cv2.GaussianBlur(g,(3,3),0),M,(W,H),flags=cv2.INTER_LINEAR)
            m=cv2.merge([m]*3).astype(np.uint16); col=8 if h["kara"] else 250; al=(m*int(256*min(1,v)))>>8
            im=((im.astype(np.uint16)*(255-al)+col*al)//255).astype(np.uint8)
        return im
    if only: return frame(only-1)
    o=D+f"sahne_{n}.tmp.mp4"; p=subprocess.Popen(["ffmpeg","-y","-v","error","-f","rawvideo","-pix_fmt","bgr24","-s","1920x1080","-r","24","-i","-","-vf","scale=out_color_matrix=bt709:out_range=tv:flags=lanczos+accurate_rnd+full_chroma_int+full_chroma_inp,format=yuv420p","-c:v","libx264","-crf","16","-preset","medium","-colorspace","bt709","-color_primaries","bt709","-color_trc","bt709",o],stdin=subprocess.PIPE)
    for f in range(F): p.stdin.write(frame(f).tobytes())
    p.stdin.close(); assert p.wait()==0; os.replace(o,D+f"sahne_{n}.mp4")
KS=0.713
if __name__=="__main__":
    if len(sys.argv)>2: cv2.imwrite("/tmp/y.png",scene(sys.argv[1],int(sys.argv[2])))
    else: scene(sys.argv[1])
