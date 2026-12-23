"""How the item pictures are made: cut a museum piece from its plain studio ground, light it again and lay it on cloth, wood, stone or before a painting.
Used by art.py. No model draws anything here: every object is a photographed or painted thing, and the cloth, planks, stone, sparks and flames are noise shaped by hand."""
from PIL import Image,ImageChops,ImageDraw,ImageFilter,ImageOps
import numpy as np
import art_paint as paint
from art_paint import hexrgb,screen,radial

def soft(a,r):
    """Blur an array of 0 to 1. Wide blurs are done at a quarter of the size."""
    im=Image.fromarray((a.clip(0,1)*255).astype('uint8')); W,H=im.size
    if r>8: im=im.resize((max(1,W//4),max(1,H//4)),Image.BILINEAR).filter(ImageFilter.GaussianBlur(r/4)).resize((W,H),Image.BICUBIC)
    else: im=im.filter(ImageFilter.GaussianBlur(r))
    return np.asarray(im).astype('float32')/255
def grown(m,r): return np.asarray(Image.fromarray((m*255).astype('uint8')).filter((ImageFilter.MaxFilter if r>0 else ImageFilter.MinFilter)(2*abs(r)+1)))>0

def runs(open_):
    """The number of the unbroken run that each pixel of a row belongs to."""
    starts=~open_; starts=starts.copy(); starts[:,0]=True
    return np.cumsum(starts.ravel()).reshape(open_.shape)
def flood(seed,open_):
    """Everything in the open mask that touches the seed."""
    seen=seed&open_; across,down=runs(open_),runs(open_.T); count=-1
    while (n:=int(seen.sum()))!=count:
        count=n
        for ids,turned in((across,False),(down,True)):
            s=seen.T if turned else seen; o=open_.T if turned else open_
            hit=np.bincount(ids[s],minlength=ids.max()+1)>0; s=hit[ids]&o; seen=s.T if turned else s
    return seen

def spread(rgb,mask,r):
    """The colours inside a mask, carried smoothly out over its edge."""
    out=np.zeros_like(rgb); done=np.zeros(mask.shape,'float32')
    for radius in(r,r*3,r*10,r*40):
        w=soft(mask.astype('float32'),radius)
        c=np.stack([soft(rgb[...,i]/255*mask,radius) for i in range(3)],-1)*255/np.maximum(w,1/255)[...,None]
        take=(done<.5)&(w>.06); out[take]=c[take]; done[take]=1
    out[done<.5]=np.median(rgb[mask],0) if mask.any() else 0
    return out

def straight(solid,top,end):
    """A straight blade that the photograph lost in places against the bright ground: two straight lines along what is left of its edges."""
    H,W=solid.shape; rows=np.arange(int(top*H),int(end*H)); rows=rows[solid[rows].any(1)]; ends=[]
    for sign,at in((1,solid[rows].argmax(1)),(-1,W-1-solid[rows,::-1].argmax(1))):
        use=np.ones(len(rows),bool)
        for _ in range(14):
            k=np.polyfit(rows[use],at[use],1); off=(np.polyval(k,rows)-at)*sign # above 0 where the edge lies outside the line
            use=(off>-max(1.5,np.abs(off[use]).mean()))&(off<max(4,3*np.abs(off[use]).mean()))
        ends.append(np.polyval(k,np.arange(H)))
    X=np.arange(W)[None]; m=(X>=ends[0][:,None])&(X<=ends[1][:,None]); m[:rows[0]]=False; m[rows[-1]+1:]=False
    return m

def painted(im,p):
    """A thing painted on a clear ground is cut already. Loose washes of colour round it are fainter than the thing, so they go."""
    im.thumbnail((1500,1500),Image.LANCZOS); a=np.asarray(im.getchannel('A')).astype('float32')/255; low=p.get('faint',.5); W,H=im.size
    a=((a-low)/(.97-low)).clip(0,1)
    m=Image.new('L',(W,H),0 if 'only' in p else 255); d=ImageDraw.Draw(m)
    if 'only' in p: d.polygon([(x*W,y*H) for x,y in p['only']],fill=255)
    for s in p.get('drop',[]): d.polygon([(x*W,y*H) for x,y in s],fill=0)
    a*=np.asarray(m.filter(ImageFilter.GaussianBlur(1.2))).astype('float32')/255
    if p.get('one'):
        solid=a>.3; core=grown(solid,-3); y,x=np.unravel_index(np.argmax(soft(core.astype('float32'),30)*core),core.shape); s=np.zeros_like(core); s[y,x]=True
        a*=soft(flood(s,solid).astype('float32'),1)
    im.putalpha(Image.fromarray((a*255).astype('uint8'))); return im

def cutout(im,p):
    """Cut one object from a studio photograph. The ground is whatever can be reached from the edge without crossing an outline:
    it may be grey or white, shaded or in soft shadow, but it has no detail and hardly any colour of its own."""
    if 'crop' in p: im=paint.crop(im,p['crop'])
    if im.mode=='RGBA': return painted(im,p)
    im=im.convert('RGB')
    if max(im.size)>1500: k=1500/max(im.size); im=im.resize((round(im.width*k),round(im.height*k)),Image.LANCZOS)
    a=np.asarray(im).astype('float32'); H,W=a.shape[:2]; smooth=np.asarray(im.filter(ImageFilter.GaussianBlur(1))).astype('float32')
    lum=smooth@np.array([.3,.59,.11],'float32'); chroma=smooth-lum[...,None]
    gx=np.abs(np.roll(smooth,-1,1)-np.roll(smooth,1,1)).max(2); gy=np.abs(np.roll(smooth,-1,0)-np.roll(smooth,1,0)).max(2); gx[:,[0,-1]]=0; gy[[0,-1]]=0
    rim=np.zeros((H,W),bool); b=max(3,W//90); rim[:b]=rim[-b:]=True; rim[:,:b]=rim[:,-b:]=True
    if (e:=p.get('edges')): # the sides on which the object leaves the photograph are no ground
        rim[:]=False
        if 't' in e: rim[:b]=True
        if 'b' in e: rim[-b:]=True
        if 'l' in e: rim[:,:b]=True
        if 'r' in e: rim[:,-b:]=True
    tint=np.median(chroma[rim],0); tone=np.median(lum[rim])
    plain=(np.maximum(gx,gy)<p.get('fine',7))&(np.abs(chroma-tint).max(2)<p.get('tint',13))&(lum>tone-p.get('dark',90))&(lum<tone+p.get('bright',70))
    keep=np.zeros((H,W),bool)
    def drawn(shapes):
        m=Image.new('L',(W,H)); d=ImageDraw.Draw(m)
        for s in shapes: d.polygon([(x*W,y*H) for x,y in s],fill=255)
        return np.asarray(m)>0
    if 'keep' in p: keep=drawn(p['keep']); plain&=~keep
    r=p.get('gap',2); inner=grown(plain,-r) if r else plain
    ground=flood(rim&inner,inner); ground=grown(ground,r+1)&(plain|grown(plain,1))&~keep if r else ground
    if 'light' in p: # a dark thing: every pale, colourless pixel beside the ground is its shadow or a shine on the table
        pale=(np.abs(chroma-tint).max(2)<p.get('pale',12))&(lum>p['light'])&~keep; ground=flood(ground,ground|pale)
    if p.get('holes'):
        # Daylight between the bars of a hilt: flat, and of the colour that the ground has just beside it.
        near=spread(smooth,ground,12); same=(np.abs(smooth-near).max(2)<p['holes'])&plain&~keep; same=flood(grown(same,-p.get('hole_core',4)),same)
        ground|=grown(same,1)&~keep&(np.abs(smooth-near).max(2)<p['holes']*1.6)
    if 'drop' in p: ground|=drawn(p['drop'])
    for x,y in p.get('clear',[]): # ground shut in by the object, named by a point
        y,x=min(H-1,round(y*H)),min(W-1,round(x*W)); near=np.abs(smooth-smooth[y,x]).max(2)<p.get('clearing',26); s=np.zeros_like(near); s[y,x]=True; ground|=grown(flood(s,near),1)&~keep
    if 'round' in p: # a ball
        x,y,r=p['round']; Y,X=np.mgrid[:H,:W]; ground=(X-x*W)**2+(Y-y*H)**2>(r*W)**2
    if 'strip' in p: # a red stand under steel feet
        x,y,w,h=p['strip']; box=np.zeros((H,W),bool); box[round(y*H):round((y+h)*H),round(x*W):round((x+w)*W)]=True
        ground|=grown(box&(smooth[...,0]-smooth[...,1]>22)&(smooth[...,0]>smooth[...,1]*1.45),1)
    solid=~ground; core=grown(solid,-p.get('speck',3)); solid=flood(core,solid) # specks are too small to have a core
    if p.get('one',True):
        # Only the largest thing stays: grow it from the middle of the biggest patch.
        rest=core.copy(); best=None; size=0
        for _ in range(12):
            if not rest.any(): break
            y,x=np.unravel_index(np.argmax(soft(rest.astype('float32'),30)*rest),rest.shape); s=np.zeros_like(rest); s[y,x]=True
            part=flood(s,solid); rest&=~part
            if part.sum()>size: best,size=part,part.sum()
        solid=best if best is not None else solid
    if 'blade' in p: solid|=straight(solid,*p['blade'])
    if (n:=p.get('smooth',1)): solid=soft(solid.astype('float32'),n)>.5 # a blade has a clean outline, whatever the photograph lost
    # The edge: how much of each pixel belongs to the object, and the object's own colour without the light ground mixed in.
    sure=grown(solid,-2); away=~grown(solid,2); band=~sure&~away
    F,B=spread(a,sure,3),spread(a,away,3); d=F-B; q=(d*d).sum(2)
    share=np.where(q>300,((a-B)*d).sum(2)/np.maximum(q,1),soft(solid.astype('float32'),1)).clip(0,1)
    share=np.where(q>300,((share-.12)/.8).clip(0,1),share)
    alpha=np.where(sure,1,np.where(band,np.minimum(share,soft(grown(solid,1).astype('float32'),1.2)),0)).astype('float32')
    rgb=np.where((band|(alpha<1))[...,None],F,a)
    out=np.dstack([rgb,alpha*255]).clip(0,255).astype('uint8')
    return Image.fromarray(out,'RGBA')

def noise(W,H,cell,rng,sx=1.,sy=1.):
    w,h=max(2,round(W/cell/sx)+2),max(2,round(H/cell/sy)+2)
    n=Image.fromarray((rng.random((h,w))*255).astype('uint8')).resize((W,H),Image.BICUBIC); return np.asarray(n).astype('float32')/255
def cloud(W,H,cell,rng,octaves=4,sx=1.,sy=1.):
    s=sum(noise(W,H,cell/2**i,rng,sx,sy)/2**i for i in range(octaves)); return (s-s.min())/np.ptp(s)

def folds(W,H,rng,turn=.5,cell=230):
    """The light on loosely laid cloth: a few long soft ridges, some of them creased, whose slopes face the lamp or turn from it."""
    Y,X=np.mgrid[:H,:W].astype('float32'); h=np.zeros((H,W),'float32')
    for n in range(3):
        t=turn+rng.uniform(-.55,.55); u=X*np.cos(t)+Y*np.sin(t); u=u+cloud(W,H,300,rng,2)*190+cloud(W,H,120,rng,2)*34
        w=1-np.abs(np.sin(u/(cell*rng.uniform(.8,1.5))*np.pi+n*2)); h+=w**rng.uniform(1.6,3.2)*cloud(W,H,240,rng,2)
    h=soft(h/h.max(),4)*150; h=soft(h/150,2)*150; gy,gx=np.gradient(h)
    return soft(((.5-(gx*.8+gy*.6)*.34)/1.6).clip(.03,1),3)*1.6

def bed(kind,W,H,p,cloth=None):
    rng=np.random.default_rng(p.get('seed',3)); colour=np.array(hexrgb(p.get('colour','#5a1420')),'float32')
    if kind=='cloth':
        l=folds(W,H,rng,p.get('turn_cloth',.6)); nap=.92+.16*rng.random((H,W)).astype('float32')
        base=np.broadcast_to(colour,(H,W,3)).copy()
        if cloth is not None:
            t=np.asarray(paint.cover(cloth,(W,H))).astype('float32'); t=t/max(1,t.mean())*colour.mean(); base=t*.85+base*.35
        a=base*(l*nap)[...,None]*1.25+(np.clip(l-.75,0,1)[...,None]**1.5)*(colour*.9+40)
    elif kind=='wood':
        a=np.zeros((H,W,3),'float32'); n=p.get('planks',3); cuts=[0]+[round(W*(i+1)/n+rng.uniform(-18,18)) for i in range(n-1)]+[W]
        for x0,x1 in zip(cuts,cuts[1:]):
            w=x1-x0; grain=cloud(w,H,46,rng,5,.35,9); rings=np.sin((grain*9+np.linspace(0,2,w)[None])*4)*.5+.5
            t=.62+.5*grain+.12*rings; t*=rng.uniform(.8,1.1); t[:,:3]*=.35; t[:,-4:]*=.25; t[:,3:5]*=1.25
            a[:,x0:x1]=colour*t[...,None]
        a*=(.75+.4*cloud(W,H,180,rng,3))[...,None]
    else:
        n=cloud(W,H,150,rng,6); fine=cloud(W,H,14,rng,3); gy,gx=np.gradient(soft(n,2)); l=.75+(-gx-gy)*14+.35*(fine-.5)
        a=colour*(l*(.7+.5*n))[...,None]
    return a.clip(0,255)

def dabs(a,r=2,mix=.6):
    """Lay the picture down in small flat strokes: every pixel takes the calmest of the four patches around it."""
    H,W=a.shape[:2]; k=2*r+1; P=np.pad(a,((r,r),(r,r),(0,0)),'edge'); g=P@np.array([.3,.59,.11],'float32')
    def box(x):
        c=np.cumsum(np.cumsum(np.pad(x,((1,0),(1,0))+((0,0),)*(x.ndim-2)),0,dtype='float64'),1); s=r+1
        return ((c[s:,s:]-c[:-s,s:]-c[s:,:-s]+c[:-s,:-s])/s**2).astype('float32')
    m,v,v2=box(P),box(g),box(g*g); v2=v2-v*v; best=None
    for dy in(0,r):
        for dx in(0,r):
            vv=v2[dy:dy+H,dx:dx+W]; mm=m[dy:dy+H,dx:dx+W]
            if best is None: best,out=vv.copy(),mm.copy()
            else: t=vv<best; best[t]=vv[t]; out[t]=mm[t]
    return a*(1-mix)+out*mix

def graded(f,p):
    """Bring the photograph's flat studio light to the vault: deep shadows, one warm lamp, cool shade."""
    c=np.asarray(f.convert('RGB')).astype('float32')/255; w=np.asarray(f.getchannel('A'))>200
    l=c@np.array([.3,.59,.11],'float32'); lo,hi=np.percentile(l[w],[1.5,98.5]); lo=min(lo,.32)*p.get('black',1)
    c=((c-lo*.9)/max(hi-lo*.9,.12)).clip(0,1.25)**p.get('gamma',1.25); l=(c@np.array([.3,.59,.11],'float32'))[...,None]
    c=l+(c-l)*p.get('chroma',1.25)
    if 'dye' in p: d=np.array(hexrgb(p['dye']),'float32')/255; m=p.get('dyed',.6); c=c*(1-m)+(l*d*1.9+np.clip(l-.75,0,1)*.9)*m
    warm=np.array(hexrgb(p.get('light','#ffd9a0')),'float32')/255; warm/=warm.max(); cool=np.array(hexrgb(p.get('shade','#2c5a70')),'float32')/255; cool/=cool.max()
    t=np.clip(l*1.25,0,1); s=p.get('toning',.5)
    return (c*((1-s)+s*(cool*(1-t)+warm*t)*1.12)).clip(0,1.2)*255

def sparks(a,rng,colour,where,count,size=1.6):
    """Motes of light, thickest where the mask is bright."""
    H,W=a.shape[:2]; m=Image.new('L',(W*2,H*2)); d=ImageDraw.Draw(m); w=where.ravel()/where.sum()
    for i in rng.choice(W*H,count,p=w):
        y,x=divmod(int(i),W); r=size*rng.uniform(.4,1.5)*2; d.ellipse((2*x-r,2*y-r,2*x+r,2*y+r),fill=int(rng.uniform(110,255)))
    m=np.asarray(m.resize((W,H),Image.LANCZOS)).astype('float32')/255
    return screen(screen(a,colour*np.minimum(1,soft(m,5)*3)[...,None]*.8),(colour*.4+150)*m[...,None])

def fire(alpha,rng,height=120,up=(0,-1)):
    """Flames that rise from a shape: the shape is dragged upwards through turbulence, thinning as it goes."""
    H,W=alpha.shape; Y,X=np.mgrid[:H,:W].astype('float32'); out=np.zeros((H,W),'float32'); src=soft(alpha,3); n1=cloud(W,H,70,rng,4,.7,1.5)-.5; n2=cloud(W,H,34,rng,3,.6,1.6)-.5
    steps=26
    for i in range(steps):
        t=i/steps; d=height*t
        x=(X-up[0]*d+(n1*60+n2*26)*t).clip(0,W-1).astype(int); y=(Y-up[1]*d+n2*20*t).clip(0,H-1).astype(int)
        out=np.maximum(out,src[y,x]*(1-t)**1.1*(.65+.9*(n1+.5*n2)))
    return soft(out.clip(0,1),1.2)

def ramp(t,stops):
    s=np.array([hexrgb(c) for c in stops],'float32'); at=np.linspace(0,1,len(s)); return np.stack([np.interp(t,at,s[:,i]) for i in range(3)],-1).astype('float32')
FLAME={'fire':('#000000','#7a1404','#e2560e','#ffb040','#fff2c4'),'frost':('#000000','#0c3a66','#2f8fd0','#9fe0ff','#f2fdff'),'holy':('#000000','#6a4a10','#d8a53a','#ffe49a','#fffdf0'),
    'venom':('#000000','#0f3d12','#3f9a2a','#b4ee5a','#f8ffd8'),'arcane':('#000000','#2d1470','#7a48e0','#c9a4ff','#fbf2ff'),'blood':('#000000','#4a0410','#a3121e','#f0584a','#ffd9c8'),'storm':('#000000','#12307a','#3f78ff','#b4d4ff','#ffffff')}

def item(figures,ground,p):
    """The finished card: one or more cut-out things on their bed. figures holds pairs of a cut-out and its own settings."""
    W,H=p.get('size',(480,600)); rng=np.random.default_rng(p.get('seed',3)); side=p.get('side',-1); lamp=np.array(hexrgb(p.get('light','#ffd9a0')),'float32')
    kind=p.get('bed','painted'); lie=p.get('pose','lie')
    if kind=='painted':
        g=paint.cover(paint.crop(ground.convert('RGB'),p.get('ground_crop',(0,0,1,1))),(W,H)).filter(ImageFilter.GaussianBlur(p.get('blur',4)))
        a=dabs(np.asarray(g).astype('float32'),4,.8); l=(a@np.array([.3,.59,.11],'float32'))[...,None]; a=l+(a-l)*1.25; a*=p.get('dim',.6)*95/max(45,a.mean())
        if 'wash' in p: a=a*.45+(l/255)*np.array(hexrgb(p['wash']),'float32')*1.1*p.get('dim',.6)*2
    else:
        cloth=ground.convert('RGB') if ground is not None else None
        if cloth is not None and 'ground_crop' in p: cloth=paint.crop(cloth,p['ground_crop'])
        a=dabs(bed(kind,W,H,p,cloth).astype('float32'),3,.75)*p.get('dim',.8)
    cx,cy=p.get('lamp',(.5+.12*side,.42))
    pool=radial((W,H),cx,cy,.62,.55).astype('float32'); a*=.26+.95*pool; a=screen(a,lamp*pool**2*p.get('haze',.10))
    # Standing things get a table edge to stand on.
    foot=p.get('foot',.86)
    if lie=='stand' and p.get('table',True):
        t=bed(p.get('top','wood'),W,H,{'colour':p.get('top_colour','#4a2c18'),'seed':p.get('seed',3)+9,'planks':1})
        t=np.asarray(Image.fromarray(t.clip(0,255).astype('uint8')).rotate(90,expand=True).resize((W,H),Image.BICUBIC)).astype('float32')
        y=foot-.085; line=np.clip((np.linspace(0,1,H)-y)*H/3,0,1)[:,None,None]; depth=np.clip((np.linspace(0,1,H)-y)/(1-y),0,1)[:,None,None]
        t=t*(.22+.75*radial((W,H),cx,foot,.55,.2))*(1.05-.55*depth)*p.get('table_light',.8); a=a*(1-line)+t.astype('float32')*line
    if 'glow' in p: a=screen(a,np.array(hexrgb(p['glow']),'float32')*radial((W,H),p.get('glow_at',(.5,.46))[0],p.get('glow_at',(.5,.46))[1],*p.get('glow_size',(.46,.40))).astype('float32')*p.get('glowing',.55))
    everything=np.zeros((H,W),'float32')
    for n,(f,q) in enumerate(figures):
        q={**p,**q}; f=f.crop(f.getchannel('A').point(lambda v:255*(v>24)).getbbox())
        if q.get('mirror'): f=ImageOps.mirror(f)
        if 'turn' in q: f=f.rotate(q['turn'],expand=True,resample=Image.BICUBIC); f=f.crop(f.getchannel('A').point(lambda v:255*(v>8)).getbbox())
        fw,fh=q.get('fit',(.84,.84)); k=min(W*fw/f.width,H*fh/f.height); f=f.resize((max(1,round(f.width*k)),max(1,round(f.height*k))),Image.LANCZOS)
        x,y=q.get('at',(.5,.5)); x=round(W*x-f.width/2); y=round(H*foot-f.height) if lie=='stand' and 'at' not in q else round(H*y-f.height/2)
        c=graded(f,q); full=Image.new('RGBA',(W,H)); f2=Image.merge('RGBA',(*Image.fromarray(c.clip(0,255).astype('uint8')).split(),f.getchannel('A')))
        full.paste(f2,(x,y)); alpha=np.asarray(full.getchannel('A')).astype('float32')/255; c=np.asarray(full.convert('RGB')).astype('float32')
        c=dabs(c,2,q.get('dabs',.55))
        solid=alpha>.02 # colour under the soft edge
        A=full.getchannel('A'); shadow=lambda r,dx=0,dy=0:np.asarray(ImageChops.offset(A,round(dx),round(dy)).filter(ImageFilter.GaussianBlur(r))).astype('float32')/255
        if lie=='lie': s=q.get('height',1.); a*=(1-.62*shadow(9*s,-9*side*s,12*s))[...,None]; a*=(1-.55*shadow(3,-3*side,4))[...,None]
        elif lie=='stand':
            Y,X=np.mgrid[:H,:W]; low=alpha[max(0,y+f.height-max(6,f.height//14)):y+f.height]; cols=np.where(low.max(0)>.5)[0] if low.size else []; l,r=(cols[0],cols[-1]) if len(cols) else (x,x+f.width)
            base=y+f.height-2; a*=1-(.8*np.exp(-(((X-(l+r)/2+side*-6)/((r-l)*.56+8))**2+((Y-base)/(H*.018))**2)))[...,None]
            a*=1-(.5*np.exp(-(((X-(l+r)/2-side*30)/((r-l)*.8+16))**2+((Y-base-4)/(H*.045))**2)))[...,None]
        elif lie=='float': a*=(1-.45*shadow(20,-6*side,14))[...,None]
        if 'flame' in q:
            burn=q.get('burn',(0,0,1,1)); m=np.zeros((H,W),'float32'); m[round(burn[1]*H):round((burn[1]+burn[3])*H),round(burn[0]*W):round((burn[0]+burn[2])*W)]=1
            v=alpha*soft(m,10); heat=fire(v,rng,q.get('flames',110)); a=screen(a,ramp(soft(v,26)*1.5,FLAME[q['flame']])*q.get('flame_glow',.8)); a=screen(a,ramp(heat,FLAME[q['flame']]))
        # Light falls from the lamp's side; the far side sinks into shade; a thin bright line runs along the lit edge.
        down=np.linspace(0,1,H,dtype='float32')[:,None]; across=np.linspace(0,1,W,dtype='float32')[None]
        light=(1.12-.30*down-.22*(across if side<0 else 1-across))*q.get('bright',1.)*(.62+.55*pool[...,0])
        c=c*light[...,None]
        edge=np.clip(alpha-shadow(1.6,2.2*-side,2.6),0,1); c=screen(c.clip(0,255),lamp*edge[...,None]*q.get('rim',.55))
        if 'sheen' in q: t=c@np.array([.3,.59,.11],'float32')/255; c=screen(c,np.array(hexrgb(q['sheen']),'float32')*(q.get('sheen_at',.35)*alpha*(.35+t))[...,None])
        if 'flame' in q: c=screen(c,ramp((v*(.28+.9*soft(heat,4)*.6)).clip(0,1),FLAME[q['flame']])*q.get('lick',.8))
        a=a*(1-alpha[...,None])+c*alpha[...,None]; everything=np.maximum(everything,alpha)
    if 'aura' in p:
        ring=np.clip(soft(everything,p.get('aura_size',14))-.85*everything,0,1); a=screen(a,np.array(hexrgb(p['aura']),'float32')*ring[...,None]*p.get('aura_at',.8))
    if 'motes' in p:
        around=soft(everything,30)*(.3+cloud(W,H,90,rng,3))+.004; a=sparks(a,rng,np.array(hexrgb(p['motes']),'float32'),around.astype('float64'),p.get('mote_count',60),p.get('mote_size',1.3))
    a*=(.55+.45*radial((W,H),.5,.48,.78,.78).astype('float32')**.7)
    a=dabs(a,1,.35)
    return Image.fromarray((a+rng.normal(0,1.6,(H,W,1))).clip(0,255).astype('uint8'))
