from PIL import Image, ImageDraw, ImageFont
import random
F=lambda s,b=True: ImageFont.truetype("kalin.ttf" if b else "orta.ttf",s)
W,H=960,620
T=[("Klavye Programı v3.1","Güncelleme gerekiyor","bar"),("Mouse Sürücüsü","Cihaz bulunamadı","x"),("Kulaklık Merkezi","Oturum aç","form"),("RGB Kontrol","Yeniden başlat","bar"),("Mikrofon Ayarı","Lisansı kabul et","list"),("Klavye Programı 2","Eski sürümü kaldır","x"),("Makro Aracı","İndiriliyor %12","bar"),("Sürücü Kurulumu","Yükleme başarısız","x")]
for i,(a,b,k) in enumerate(T):
    im=Image.new("RGB",(W,H),(34,34,36)); d=ImageDraw.Draw(im)
    d.rectangle((0,0,W,74),fill=(58,58,62)); d.text((28,18),a,font=F(32),fill=(235,235,235))
    for j,c in enumerate([(120,120,124)]*2+[(214,84,74)]): d.ellipse((W-150+j*44,25,W-126+j*44,49),fill=c)
    d.text((W/2,210),b,font=F(56),fill=(245,245,245),anchor="mm")
    if k=="bar":
        d.rounded_rectangle((130,320,830,356),18,fill=(70,70,74)); d.rounded_rectangle((130,320,130+[90,300][i%2],356),18,fill=(234,179,92))
    elif k=="x":
        d.ellipse((430,290,530,390),fill=(214,84,74)); d.line((460,320,500,360),fill="white",width=11); d.line((500,320,460,360),fill="white",width=11)
    elif k=="form":
        for y in (300,374): d.rounded_rectangle((230,y,730,y+54),8,fill=(20,20,22),outline=(110,110,114),width=2)
    else:
        for y in range(290,420,34): d.rounded_rectangle((180,y,180+random.Random(y).randint(380,600),y+14),7,fill=(96,96,100))
    for x,t,c in ((250,"İptal",(80,80,84)),(530,"Tamam",(120,120,126))):
        d.rounded_rectangle((x,480,x+180,546),10,fill=c); d.text((x+90,512),t,font=F(30),fill="white",anchor="mm")
    im.save(f"ui/p{i}.png")
