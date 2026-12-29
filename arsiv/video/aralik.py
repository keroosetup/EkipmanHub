import json
from PIL import ImageFont
f=ImageFont.truetype("kalin.ttf",1000); h=json.load(open("yazi_s3.json")); KS=.713
w=[f.getlength(x["s"])/1000*x["size"]*KS for x in h]; gap=.42; x=-(sum(w)+2*gap)/2
c=[]
for q,a in zip(h,w): q["x"]=[x+a/2]*len(q["x"]); c.append(round(x+a/2,3)); x+=a+gap
json.dump(h,open("yazi_s3.json","w")); print(c)
