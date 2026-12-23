"""Render six original, silent motion-design concepts using geometric artwork; no external media."""
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
import subprocess, math, json
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public/universe/commercial-samples';OUT.mkdir(exist_ok=True)
W,H,FPS,DURATION=1920,1080,24,9
fontdir=Path('/usr/share/fonts/truetype/artifacts')
serif=lambda n:ImageFont.truetype(str(fontdir/'playfair-display/PlayfairDisplay_400Regular.ttf'),n)
sans=lambda n:ImageFont.truetype(str(fontdir/'raleway/Raleway_700Bold.ttf'),n)
small=sans(24); label=sans(31); title=serif(100); mid=serif(82); footer=sans(25)
DATA=[
('hospitality','HOSPITALITY','#102A2B','#D0B489','#D5EEE6',['Leave the noise.','Find your quiet.','Make space for rest.'],'Stay concept / no real hotel','Arrival, sunset retreat, invitation'),
('publishing','PUBLISHING','#1B172C','#F4CC80','#EEDEF5',['Open a world.','Turn the next page.','Let the story stay.'],'Book launch concept / no real title','Book opens, pages reveal, invitation'),
('retail','RETAIL','#251B29','#E8ACD7','#F7E4C6',['Made to stand out.','Details make the difference.','Discover your style.'],'Product concept / no real product','Packaging reveal, detail, campaign line'),
('education','EDUCATION','#10243B','#B3D9EA','#FFE4A4',['Start with curiosity.','Build one skill at a time.','Keep learning.'],'Learning concept / no real school','Question, progress, invitation'),
('technology','TECHNOLOGY','#121B38','#97C5FF','#C8F7DE',['Clarity in motion.','From idea to action.','Make the next move.'],'Software concept / no real service','Signal, connected workflow, call to action'),
('property','REAL ESTATE','#221D1A','#E4C99C','#F3E8D4',['A place to imagine.','Room for what comes next.','Picture your future.'],'Property concept / no real listing','Architectural reveal, interior frame, invitation'),
]
def color(hex):return tuple(bytes.fromhex(hex.lstrip('#')))
def blend(a,b,t):return tuple(round(x+(y-x)*t) for x,y in zip(a,b))
def ease(t):return max(0,min(1,t))**2*(3-2*max(0,min(1,t)))
def render(d,slug,t,accent,light,stage):
    a=color(accent);l=color(light); cx=1395;cy=515
    # Layered iconographic composition with distinct sector vocabulary.
    scale=0.97+0.03*math.sin(t*1.6); w=380*scale
    shift=math.sin(t*0.8)*22
    def line(points,fill=a,width=5):d.line(points,fill=fill,width=width,joint='curve')
    def rect(box,fill=None,outline=a,width=5,radius=24):d.rounded_rectangle(box,radius=radius,fill=fill,outline=outline,width=width)
    def ellipse(box,fill=None,outline=a,width=5):d.ellipse(box,fill=fill,outline=outline,width=width)
    if slug=='hospitality':
      # Abstract geometric sunset and arch: deliberate, minimalist resort scene.
      d.rounded_rectangle((cx-325,cy-340,cx+325,cy+335),radius=320,outline=a,width=5)
      ellipse((cx-130,cy-175+shift,cx+130,cy+85+shift),fill=a)
      for i in range(5):
       yy=cy+45+i*51
       d.arc((cx-320,yy-30,cx+320,yy+70),0,180,fill=l,width=5)
      line([(cx-327,cy+10),(cx+327,cy+10)],width=3)
    elif slug=='publishing':
      opening=110+75*ease((t%3)/1.6)
      for k in range(5):
       offset=k*13
       left=[(cx,cy+192+offset),(cx-opening*1.6,cy+115+offset),(cx-opening*1.6,cy-160+offset),(cx,cy-95+offset),(cx,cy+192+offset)]
       right=[(cx,cy+192+offset),(cx+opening*1.6,cy+115+offset),(cx+opening*1.6,cy-160+offset),(cx,cy-95+offset),(cx,cy+192+offset)]
       line(left,a,5);line(right,l,5)
      for i in range(3):
       yy=cy-15+i*60;line([(cx+45,yy),(cx+opening*1.4,yy-45)],width=4)
    elif slug=='retail':
      for i in range(3):
       xx=cx+(i-1)*185;yy=cy+math.sin(t*1.6+i)*24
       d.rounded_rectangle((xx-110,yy-170,xx+110,yy+180),radius=30,fill=blend(a,l,i*.32),outline=l,width=5)
       line([(xx-70,yy-120),(xx+70,yy-120)],fill=(35,24,38),width=3)
       ellipse((xx-32,yy-30,xx+32,yy+34),outline=(35,24,38),width=4)
       line([(xx-54,yy+110),(xx+54,yy+110)],fill=(35,24,38),width=4)
    elif slug=='education':
      for i in range(4):
       xx=cx-265+i*151; height=70+i*76 + 30*ease((t%3)-i*.15)
       rect((xx,cy+185-height,xx+123,cy+185),fill=blend(a,l,i/5),outline=l,width=2,radius=12)
       ellipse((xx+45,cy+185-height-55,xx+75,cy+185-height-25),fill=a)
      line([(cx-310,cy+225),(cx+310,cy+225)],width=5)
      line([(cx-220,cy-110),(cx-120,cy-180),(cx+2,cy-150),(cx+155,cy-284),(cx+250,cy-260)],l,5)
    elif slug=='technology':
      nodes=[(cx-260,cy-220),(cx+235,cy-210),(cx-245,cy+230),(cx+240,cy+218),(cx,cy)]
      for n in nodes[:-1]:
       line([n,(cx,cy)],l,5)
       phase=(t*.6+nodes.index(n)*.21)%1
       xx=n[0]+(cx-n[0])*phase;yy=n[1]+(cy-n[1])*phase
       ellipse((xx-13,yy-13,xx+13,yy+13),fill=l,outline=l)
      for i,(xx,yy) in enumerate(nodes):
       r=65 if i==4 else 37
       ellipse((xx-r,yy-r,xx+r,yy+r),fill=a,outline=l,width=3)
      for radius in [133,166,205]:ellipse((cx-radius,cy-radius,cx+radius,cy+radius),outline=blend(a,l,.35),width=2)
    else:
      # Architecture cutaway and angular façade; no real address or building.
      pts=[(cx-310,cy+205),(cx-310,cy-65),(cx,cy-295),(cx+310,cy-65),(cx+310,cy+205),(cx-310,cy+205)]
      line(pts,l,7)
      rect((cx-240,cy-75,cx-22,cy+125),outline=a,width=5,radius=8)
      rect((cx+25,cy-75,cx+240,cy+125),outline=a,width=5,radius=8)
      line([(cx-130,cy-75),(cx-130,cy+125)],l,4);line([(cx+130,cy-75),(cx+130,cy+125)],l,4)
      rect((cx-40,cy+40,cx+40,cy+205),fill=a,outline=a,radius=4)
      line([(cx-360,cy+243),(cx+360,cy+243)],l,4)
def generate(row):
 slug,sector,bg,accent,light,beats,concept,story=row
 base=Image.new('RGB',(W,H),color(bg));d=ImageDraw.Draw(base);a=color(accent);l=color(light);b=color(bg)
 for i in range(10):
  d.line((0,100+i*108,W,100+i*108),fill=blend(b,a,.075),width=1)
 for i in range(15):
  d.line((i*145,0,i*145,H),fill=blend(b,a,.06),width=1)
 d.rounded_rectangle((1010,144,1780,936),radius=34,fill=blend(b,a,.07),outline=blend(b,a,.30),width=2)
 d.line((100,108,1820,108),fill=a,width=3);d.line((100,970,1820,970),fill=a,width=3)
 d.text((100,45),'LITYFIED / COMMERCIAL MOTION',font=small,fill=l);d.text((1520,45),'STUDIO SAMPLE',font=small,fill=l)
 d.text((100,1001),'FICTIONAL CONCEPT  •  '+sector,font=footer,fill=l)
 d.text((1470,1001),'ORIGINAL DESIGN',font=footer,fill=l)
 cmd=['ffmpeg','-hide_banner','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','pipe:0','-an','-c:v','libx264','-threads','2','-preset','fast','-crf','27','-pix_fmt','yuv420p','-movflags','+faststart',str(OUT/(slug+'.mp4'))]
 proc=subprocess.Popen(cmd,stdin=subprocess.PIPE)
 for i in range(FPS*DURATION):
  t=i/FPS;stage=min(2,int(t/3));frac=t%3
  im=base.copy();d=ImageDraw.Draw(im)
  render(d,slug,t,accent,light,stage)
  # Text enters via restrained eased vertical reveal; each beat is held readable.
  f=ease(frac/.48);offset=round((1-f)*28)
  d.text((100,268+offset),sector+' / CONCEPT '+str(stage+1).zfill(2),font=label,fill=blend(b,a,f))
  words=beats[stage].split(); rows=[];line=''
  for word in words:
   n=(line+' '+word).strip()
   if d.textlength(n,font=title)>830:rows.append(line);line=word
   else:line=n
  if line:rows.append(line)
  for j,s in enumerate(rows):
   d.text((96,347+j*114+offset),s,font=title,fill=blend(b,l,f))
  d.text((100,725),concept,font=label,fill=a)
  for k in range(3):
   d.rounded_rectangle((100+k*105,795,188+k*105,805),radius=4,fill=a if k<=stage else blend(b,a,.28))
  d.rectangle((100,843,100+int(815*(t/DURATION)),847),fill=l)
  if i==30:im.resize((960,540),Image.Resampling.LANCZOS).save(OUT/(slug+'.webp'),quality=80)
  proc.stdin.write(im.tobytes())
 proc.stdin.close()
 if proc.wait():raise RuntimeError(slug)
 print(slug,(OUT/(slug+'.mp4')).stat().st_size,flush=True)
if __name__=='__main__':
 for row in DATA:generate(row)
