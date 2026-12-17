from PIL import Image, ImageDraw, ImageFont
import os, subprocess
W,H=1280,720
def font(s):
    for p in ["/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf","/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]:
        if os.path.exists(p): return ImageFont.truetype(p,s)
    return ImageFont.load_default()
slides=[
 ("MemeVeil","Private launch plans. Public memes.","BNB Privacy Hackathon - Four.meme track"),
 ("The problem","Team allocation is hidden until the dump.","Communities learn the plan too late."),
 ("The fix","Seal allocation + unlocks in a commitment.","Public sees hash and milestone dates only."),
 ("Selective reveal","One-time code at each milestone.","Community sees the plan, verifies the hash."),
 ("Cannot rewrite","Tampered allocation fails verification.","The commitment binds the creator."),
 ("Verified 13/13","Public hides allocation. Code one-time.","Live Four.meme data, read-only."),
]
os.makedirs("video",exist_ok=True)
for i,(t,a,b) in enumerate(slides):
    im=Image.new("RGB",(W,H),(11,18,32)); d=ImageDraw.Draw(im)
    d.rectangle([0,0,W,14],fill=(240,185,11))
    d.text((80,180),t,font=font(72),fill=(240,185,11))
    d.text((80,300),a,font=font(40),fill=(230,237,243))
    d.text((80,370),b,font=font(34),fill=(148,163,184))
    d.text((80,640),f"MemeVeil  {i+1}/6",font=font(26),fill=(100,116,139))
    im.save(f"video/slide{i}.png")
# logo: veil over a coin
im=Image.new("RGB",(1024,1024),(11,18,32)); d=ImageDraw.Draw(im)
d.rounded_rectangle([212,150,812,730],60,fill=(17,26,46),outline=(240,185,11),width=14)
d.ellipse([362,260,662,560],fill=(240,185,11))
d.text((512,410),"?",font=font(200),fill=(11,18,32),anchor="mm")
d.rectangle([312,560,712,640],fill=(11,18,32))
d.text((512,600),"SEALED",font=font(52),fill=(240,185,11),anchor="mm")
d.text((512,810),"MemeVeil",font=font(76),fill=(230,237,243),anchor="mm")
d.text((512,895),"PRIVATE LAUNCH PLANS",font=font(38),fill=(240,185,11),anchor="mm")
im.save("logo.png"); im.save("public/logo.png")
with open("video/list.txt","w") as f:
    for i in range(6): f.write(f"file 'slide{i}.png'\nduration 4.5\n")
    f.write("file 'slide5.png'\n")
subprocess.run(["ffmpeg","-y","-f","concat","-safe","0","-i","video/list.txt","-vf","fps=30,format=yuv420p","-c:v","libx264","video/memeveil-pitch.mp4"],check=True,capture_output=True)
subprocess.run(["cp","video/memeveil-pitch.mp4","public/memeveil-pitch.mp4"],check=True)
print("video+logo ok")
