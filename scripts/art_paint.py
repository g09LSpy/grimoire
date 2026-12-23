"""How the pictures are made: cut a painting, set a cut-out creature on a painted stage, tint a print, build the hero.
Used by art.py. Every step here is a change to somebody's work, so art.py writes the changes down in the credits."""
from PIL import Image,ImageChops,ImageDraw,ImageFilter,ImageOps
import numpy as np
Image.MAX_IMAGE_PIXELS=None

def hexrgb(value): return tuple(int(value[i:i+2],16) for i in (1,3,5))
def pixels(im): return np.asarray(im.convert('RGB')).astype(float)
def image(a): return Image.fromarray(a.clip(0,255).astype('uint8'))
def screen(a,b): return 255-(255-a)*(255-b)/255

def crop(im,box):
    x,y,w,h=box; W,H=im.size
    return im.crop((round(x*W),round(y*H),round((x+w)*W),round((y+h)*H)))

def only(im,shape):
    """Keep one figure of a group: whatever lies inside the outline, whose corners are fractions of the picture. A hard outer edge would show, so it is softened."""
    mask=Image.new('L',im.size); ImageDraw.Draw(mask).polygon([(x*im.width,y*im.height) for x,y in shape],fill=255)
    im=im.convert('RGBA'); im.putalpha(ImageChops.multiply(im.getchannel('A'),mask.filter(ImageFilter.GaussianBlur(im.width/900)))); return im

def patches(mask,value,share,to):
    """Repaint the joined patches of one value in a mask: to(whether the patch is larger than this share of the mask)."""
    step=max(4,mask.width//150)
    for x,y in((x,y) for y in range(0,mask.height,step) for x in range(0,mask.width,step)):
        if mask.getpixel((x,y))!=value: continue
        ImageDraw.floodfill(mask,(x,y),64); new=to(mask.histogram()[64]>share*mask.width*mask.height)
        mask=mask.point(lambda v:new if v==64 else v)
    return mask

def unpaper(im,reach=38,holes=0):
    """Cut a figure from the plain page it was drawn on: whatever is near the page's colour and touches the edge goes,
    and so do specks. With holes, so does every enclosed patch of the page that is larger than that share of the picture."""
    im=im.convert('RGB'); a=pixels(im.filter(ImageFilter.GaussianBlur(1.2))); page=np.median(np.concatenate([a[:6].reshape(-1,3),a[-6:].reshape(-1,3),a[:,:6].reshape(-1,3),a[:,-6:].reshape(-1,3)]),0)
    near=Image.fromarray((np.abs(a-page).max(2)<reach).astype('uint8')*255); near=ImageOps.expand(near,1,255)
    ImageDraw.floodfill(near,(0,0),128)
    if holes: near=patches(near,255,holes,lambda big:128 if big else 254)
    keep=near.point(lambda v:0 if v==128 else 255).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.MinFilter(3))
    keep=patches(keep,255,.01,lambda big:254 if big else 0).point(lambda v:255 if v==254 else 0)
    return Image.merge('RGBA',(*im.split(),keep.crop((1,1,im.width+1,im.height+1)).filter(ImageFilter.GaussianBlur(1))))

def shrink(im,width):
    return im.resize((width,round(im.height*width/im.width)),Image.LANCZOS) if im.width>width else im

def cover(im,size,at=(.5,.5)): return ImageOps.fit(im,size,Image.LANCZOS,centering=at)

def lift(im,amount=1.,colour=1.,gamma=1.):
    """Brightness, saturation and gamma, for pictures photographed or painted too dark to read on a screen."""
    a=(pixels(im)/255)**gamma*255*amount
    grey=(a@[.3,.59,.11])[...,None]
    return image(grey+(a-grey)*colour)

def scales(im,ramp,hide='any'):
    """Give a painted dragon the colour of its kin. Light, shadow and every scale stay as the artist painted them.
    ramp runs from shadow to highlight. Greys, such as teeth and horns, keep their colour. With hide 'blue' only blue skin changes."""
    a=pixels(im); r,g,b=a[...,0],a[...,1],a[...,2]; high,low=a.max(2),a.min(2)
    skin=(b-r)/np.maximum(high,1)*4-.25 if hide=='blue' else (high-low)/np.maximum(high,1)*5-1
    skin=np.asarray(Image.fromarray((skin.clip(0,1)*255).astype('uint8')).filter(ImageFilter.GaussianBlur(1.4))).astype(float)[...,None]/255
    tone=high/255; stops=np.array([hexrgb(c) for c in ('#05070a',*ramp)],float); at=np.linspace(0,1,len(stops))
    new=np.stack([np.interp(tone,at,stops[:,i]) for i in range(3)],-1)
    out=image(a*(1-skin)+new*skin)
    return Image.merge('RGBA',(*out.split(),im.getchannel('A'))) if im.mode=='RGBA' else out

def dusk(im,light):
    """Bring a museum portrait to the hour of the painted scenes: the ground sinks into cold teal, the sitter keeps warm light and the corners go dark."""
    a=pixels(im); W,H=im.size; t=(a@[.3,.59,.11])[...,None]/255; r=radial((W,H),.5,.4,.62,.62)
    a=screen(a,np.array([14,40,54.])*(1-t)**3*(1-.55*r)); warm=np.array(hexrgb(light),float)/255
    return image(a*(1-.10*t*r+.10*t*r*warm*1.9)*(.58+.46*r))

def radial(size,cx,cy,rx,ry):
    W,H=size; Y,X=np.mgrid[:H,:W]
    return np.exp(-(((X-cx*W)/(rx*W))**2+((Y-cy*H)/(ry*H))**2))[...,None]

def stage(figure,ground,p):
    """A cut-out in front of a painted, softened place, lit from the same side as the place."""
    W,H=p.get('size',(600,750)); light=np.array(hexrgb(p['light']),float)
    side=p.get('side',1)
    a=pixels(cover(crop(ground,p['ground_crop']),(W,H)).filter(ImageFilter.GaussianBlur(p.get('blur',3.2))))
    grey=(a@[.3,.59,.11])[...,None]; a=(grey+(a-grey)*1.3).clip(0,255)*p.get('dim',.8)
    a=screen(a,light*radial((W,H),.5+.2*side,.36,.42,.36)*p.get('glow',.42))
    a*=1-.5*(1-radial((W,H),.5,.46,.75,.72))
    f=figure.convert('RGBA'); f=f.crop(f.getchannel('A').point(lambda v:255*(v>24)).getbbox())
    if p.get('mirror'): f=ImageOps.mirror(f)
    fw,fh=p.get('fit',(.94,.74)); scale=min(W*fw/f.width,H*fh/f.height)
    f=f.resize((round(f.width*scale),round(f.height*scale)),Image.LANCZOS)
    if scale>1: f=Image.merge('RGBA',(*f.convert('RGB').filter(ImageFilter.UnsharpMask(1.6,60,2)).split(),f.getchannel('A')))
    pose=p.get('pose','stand')
    x=round((W-f.width)*p.get('x',.5)); y={'bust':H-f.height,'fly':round((H-f.height)*.42),'stand':round(H*.9-f.height)}[pose]
    full=Image.new('RGBA',(W,H)); full.paste(f,(x,y))
    alpha=np.asarray(full.getchannel('A')).astype(float)/255
    soft=lambda radius,dx=0,dy=0:np.asarray(ImageChops.offset(full.getchannel('A'),dx,dy).filter(ImageFilter.GaussianBlur(radius))).astype(float)/255
    a*=1-.5*soft(16,-8*side,10)[...,None]
    if pose=='stand':
        Y,X=np.mgrid[:H,:W]; foot=y+f.height*.96
        a*=1-.62*np.exp(-(((X-x-f.width/2)/(f.width*.46))**2+((Y-foot)/(H*.035))**2))[...,None]
    c=pixels(full.convert('RGB')); air=a.mean((0,1))
    down=np.linspace(0,1,H)[:,None,None]
    c=c*(1.06-.30*down**2.2)*(.95+.05*light/255)+air*.05
    edge=np.clip(alpha-soft(1.5,-3*side,3),0,1)[...,None]
    c=screen(c,light*edge*p.get('rim',.6))
    a=a*(1-alpha[...,None])+c*alpha[...,None]
    mist=np.clip((down-.8)/.2,0,1)**1.5
    a=a*(1-mist*.62)+air*.35*mist*.62
    return image(a)

def tint(im,ground,p):
    """A black and white print laid as ink over a softened, coloured painting, with light in the middle."""
    g=ImageOps.autocontrast(im.convert('L'),cutoff=(1,18)); W,H=g.size
    t=np.asarray(g).astype(float)[...,None]/255; near,far=(np.array(hexrgb(c),float) for c in p['paper'])
    r=radial((W,H),.52,.42,.52,.55); wash=far*.8+(near-far*.8)*r
    under=pixels(cover(crop(ground,p['ground_crop']),(W,H)).filter(ImageFilter.GaussianBlur(9)))
    stroke=(under@[.3,.59,.11])[...,None]; stroke=.72+.56*(stroke-stroke.min())/max(np.ptp(stroke),1)
    paper=np.clip(wash*stroke*.82+under*.18,0,255); ink=np.array([8,16,22.])
    return image((ink+(paper-ink)*t)*(.62+.38*radial((W,H),.5,.5,.78,.78)**.8))

def moon(radius,seed=7):
    """Painted for this app: a red moon built up from overlapping dabs."""
    rng=np.random.default_rng(seed); s=2; m=Image.new('RGB',(2*radius*s,)*2,(232,146,102)); d=ImageDraw.Draw(m,'RGBA')
    layers=((70,.10,.30,((196,84,58),(214,108,74),(178,66,50))),(120,.04,.12,((242,172,124),(176,64,50),(224,130,92))),(140,.012,.035,((248,190,144),(190,80,60))))
    for count,least,most,colours in layers:
        for _ in range(count):
            turn,far=rng.random()*6.283,rng.random()**.5
            x,y=(1+far*np.cos(turn))*radius*s,(1+far*np.sin(turn))*radius*s
            w=rng.uniform(least,most)*radius*s; h=w*rng.uniform(.35,.8); c=colours[rng.integers(len(colours))]
            d.ellipse((x-w,y-h,x+w,y+h),fill=c+(int(rng.uniform(50,120)),))
    return m.resize((2*radius,)*2,Image.LANCZOS).filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.GaussianBlur(1))

def hero(valley,wyrm):
    """The campaign picture: LordBob's burning valley by night, a red moon behind the clouds and doofus-01's wyrm above the fires."""
    valley=ImageOps.mirror(valley.convert('RGB')); base=pixels(valley); H,W=base.shape[:2]; Y,X=np.mgrid[:H,:W]
    r,g=base[...,0],base[...,1]
    fire=(np.clip((r-g*1.55-60)/50,0,1)*(Y<520))[...,None]
    fire=np.maximum(fire,np.asarray(image(np.repeat(fire*255,3,2)).filter(ImageFilter.GaussianBlur(3))).astype(float)/255)
    a=base*[.70,.76,.90]*(1-fire)+base*1.1*fire
    glimmer=np.asarray(valley.convert('L').filter(ImageFilter.GaussianBlur(4))).astype(float)
    sky=(np.clip((glimmer-46)/16,0,1)*(Y<360))[...,None]
    cx,cy,R=1240,190,168; far=np.hypot(X-cx,Y-cy)/R; disc=np.clip((1-far)*R/2.5,0,1)[...,None]
    face=np.zeros_like(base); face[cy-R:cy+R,cx-R:cx+R]=pixels(moon(R)) if cy>=R else 0
    face*=np.clip(1.08-.45*np.clip(((X-cx)*.5+(Y-cy)*.85)/R+.1,0,1),0,1.08)[...,None]
    lit=screen(a,np.array([214,78,50.])*np.exp(-np.clip(far-1,0,9)*1.5)[...,None]*.62)
    cloud=np.clip((glimmer-72)/22,0,1)[...,None]*.6
    a=a*(1-sky)+(lit*(1-disc)+(face*(1-cloud)+lit*cloud)*disc)*sky
    a=screen(a,np.array([255,104,36.])*radial((W,H),860/W,450/H,420/W,170/H)*.36)
    # The wyrm is repainted as a dark shape lit from below, so it belongs to this night and not to its own white page.
    d=wyrm.convert('RGBA'); d=d.crop(d.getbbox()); d=d.resize((1280,round(d.height*1280/d.width)),Image.LANCZOS)
    flat=d.convert('RGB').filter(ImageFilter.MedianFilter(7)).filter(ImageFilter.ModeFilter(7))
    d=Image.merge('RGBA',(*flat.split(),d.getchannel('A'))).rotate(-6,expand=True,resample=Image.BICUBIC)
    d=d.resize((640,round(d.height*640/d.width*1.08)),Image.LANCZOS)
    c=np.asarray(d).astype(float); tone=np.clip((c[...,:3]@[.3,.59,.11]/255-.1)/.6,0,1)**1.25
    tone=np.clip(tone*(.42+.62*np.linspace(0,1,c.shape[0])[:,None]),0,1)
    ramp=np.array([[9,15,24],[58,14,22],[140,28,24],[226,96,44],[255,186,110]],float)
    skin=np.stack([np.interp(tone,[0,.2,.5,.82,1],ramp[:,i]) for i in range(3)],-1)*.93+np.array([24,56,72.])*.07
    edge=Image.fromarray(c[...,3].astype('uint8')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(.8))
    out=image(a); out.paste(image(skin),(860,0),edge)
    return out
