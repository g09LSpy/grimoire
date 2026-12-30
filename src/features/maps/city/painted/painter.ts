// Paints pieces of a town on the GPU, each piece on its own, at any scale.
import {dice} from '../plan.ts'
import {BALL_WORDS,FACE_WORDS,LEAN} from './mesh.ts'
import {buildTown,type Built} from './shapes.ts'
import {relief} from './survey.ts'
import {crops,fieldMap,type Town} from './town.ts'
import * as code from './shaders.ts'

/** The glow of a town by night is kept at this many pixels to a unit, and is softened twice, this many of its pixels wide. */
const GLOW=.25,SOFT=[2.6,11]
/** Samples across a pixel when small patterns are seen from far. Four look hardly better and take twice the time. */
const FAR=3
type Program={use:WebGLProgram,/** Compiled, and not yet asked whether that went well. */ raw?:WebGLShader[],at:(name:string)=>WebGLUniformLocation|null}
/** `x` and `y` are the top left corner on screen in town units, `scale` is in pixels to a unit. */
export type Piece={x:number,y:number,width:number,height:number,scale:number,style?:code.Style}
type Glow={near:WebGLTexture,wide:WebGLTexture,box:number[]}

export class TownPainter{
  readonly canvas:OffscreenCanvas|HTMLCanvasElement
  readonly gl:WebGL2RenderingContext
  private readonly async:{COMPLETION_STATUS_KHR:number}|null
  built?:Built;private town?:Town
  private programs=new Map<string,Program>()
  private owned:{textures:WebGLTexture[],buffers:WebGLBuffer[],arrays:WebGLVertexArrayObject[]}={textures:[],buffers:[],arrays:[]}
  private noise:WebGLTexture;private empty:WebGLVertexArrayObject
  private faces?:WebGLVertexArrayObject;private balls?:WebGLVertexArrayObject
  private ground?:WebGLTexture;private mask?:WebGLTexture;private height?:WebGLTexture;private sky?:WebGLTexture;private fields?:WebGLTexture;private crops?:WebGLTexture
  private lamps?:WebGLVertexArrayObject;private wisps?:WebGLVertexArrayObject;private glow?:Glow
  private world=[0,0,1,1];private low=0
  private sheet?:{w:number,h:number,frame:WebGLFramebuffer,textures:WebGLTexture[],depth:WebGLRenderbuffer,lit?:{frame:WebGLFramebuffer,texture:WebGLTexture}}

  constructor(canvas:OffscreenCanvas|HTMLCanvasElement){
    this.canvas=canvas
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,powerPreference:'high-performance',preserveDrawingBuffer:true,failIfMajorPerformanceCaveat:true}) as WebGL2RenderingContext|null
    if(!gl||!gl.getExtension('EXT_color_buffer_float'))throw Error('This device cannot paint towns')
    this.gl=gl;this.async=gl.getExtension('KHR_parallel_shader_compile')
    const r=dice('paper'),bytes=new Uint8Array(256*256).map(()=>r()*256)
    this.noise=this.texture(gl.R8,256,256,gl.RED,gl.UNSIGNED_BYTE,bytes,gl.LINEAR,gl.REPEAT);this.empty=gl.createVertexArray()!
  }
  private texture(inside:number,w:number,h:number,format:number,type:number,data:ArrayBufferView|null,filter:number,wrap:number=this.gl.CLAMP_TO_EDGE,levels=1){
    const gl=this.gl,t=gl.createTexture()!;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,levels,inside,w,h)
    if(data){gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,h,format,type,data)}
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,levels>1?gl.LINEAR_MIPMAP_NEAREST:filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap)
    return t
  }
  private begin(name:string,vertex:string,fragment:string){
    let made=this.programs.get(name)
    if(!made){
      const gl=this.gl,use=gl.createProgram()!
      const shaders=([[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const).map(([kind,text])=>{const s=gl.createShader(kind)!;gl.shaderSource(s,text);gl.compileShader(s);gl.attachShader(use,s);return s})
      gl.linkProgram(use)
      const places=new Map<string,WebGLUniformLocation|null>()
      this.programs.set(name,made={use,raw:shaders,at:n=>{if(!places.has(n))places.set(n,gl.getUniformLocation(use,n));return places.get(n)!}})
    }
    return made
  }
  private program(name:string,vertex:string,fragment:string){
    const gl=this.gl,made=this.begin(name,vertex,fragment)
    if(made.raw){
      // A lost context fails every question. It comes back by itself, so that is no reason to give up.
      if(!gl.getProgramParameter(made.use,gl.LINK_STATUS)&&!gl.isContextLost())throw Error(`${name}: ${made.raw.map(s=>gl.getShaderInfoLog(s)).join('')}${gl.getProgramInfoLog(made.use)}`)
      for(const s of made.raw)gl.deleteShader(s)
      made.raw=undefined
    }
    gl.useProgram(made.use)
    return made
  }
  /** Compiling takes seconds the first time. Ask until it says yes, and the page stays awake meanwhile. */
  warm(style:code.Style):boolean{
    const paper=style==='parchment',night=style==='night',kind=paper?' paper':'',list:[string,string,string][]=[
      ['faces height',code.faceVertex,code.faceHeight],['balls height',code.ballVertex,code.ballHeight],['ground height',code.groundVertex,code.groundHeight],['soften',code.sheetVertex,code.soften],
      ['faces'+kind,code.faceVertex,paper?code.facePaper:code.facePaint],['balls'+kind,code.ballVertex,code.ballPaint(paper)],['ground'+kind,code.groundVertex,paper?code.groundPaper:code.groundPaint],
      ...[2,FAR].map((n):[string,string,string]=>[`finish ${n} ${style}`,code.sheetVertex,code.finish(n,style)]),
      ...paper?[]:[[`smoke ${style}`,code.smokeVertex,code.smokePaint(night)] as [string,string,string]],...night?[['lamps',code.lampVertex,code.lampPaint],['shine',code.sheetVertex,code.shine]] as [string,string,string][]:[]]
    const made=list.map(o=>this.begin(...o))
    return !this.async||made.every(p=>!p.raw||this.gl.getProgramParameter(p.use,this.async!.COMPLETION_STATUS_KHR))
  }
  /** Gives back all that it holds. It cannot paint after this. */
  free(){this.gl.getExtension('WEBGL_lose_context')?.loseContext();this.canvas.width=this.canvas.height=1;this.built=undefined;this.town=undefined}
  private bind(p:Program,list:[string,WebGLTexture][]){
    const gl=this.gl;list.forEach(([name,t],i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(p.at(name),i)})
  }
  /** Without an index, each line of `data` is one copy of a square. */
  private array(data:Float32Array,index:Uint32Array|undefined,words:number,fields:[number,boolean|'color'][]){
    const gl=this.gl,a=gl.createVertexArray()!;gl.bindVertexArray(a)
    const corners=gl.createBuffer()!,order=gl.createBuffer()!,each=index?0:1
    gl.bindBuffer(gl.ARRAY_BUFFER,corners);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);if(index){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,order);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW)}
    let at=0
    fields.forEach(([n,kind],i)=>{
      gl.enableVertexAttribArray(i);gl.vertexAttribDivisor(i,each)
      if(kind==='color')gl.vertexAttribPointer(i,4,gl.UNSIGNED_BYTE,true,words*4,at*4);else if(kind)gl.vertexAttribIPointer(i,n,gl.UNSIGNED_INT,words*4,at*4);else gl.vertexAttribPointer(i,n,gl.FLOAT,false,words*4,at*4)
      at+=kind==='color'?1:n
    })
    gl.bindVertexArray(null);this.owned.arrays.push(a);this.owned.buffers.push(corners,order)
    return a
  }
  private drop(){
    const gl=this.gl;this.owned.textures.forEach(t=>gl.deleteTexture(t));this.owned.buffers.forEach(t=>gl.deleteBuffer(t));this.owned.arrays.forEach(t=>gl.deleteVertexArray(t));this.owned={textures:[],buffers:[],arrays:[]};this.glow=undefined
  }

  /** Takes in a town. Everything that is the same for all pieces is made here. */
  load(town:Town,built=buildTown(town)){
    const gl=this.gl,g=town.ground,m=built.mesh;this.built=built;this.town=town;this.drop()
    this.faces=this.array(m.faces.f.subarray(0,m.faces.n),m.index,FACE_WORDS,[[3,false],[3,false],[3,false],[2,false],[4,false],[4,'color'],[4,'color'],[4,true]])
    const squares=m.balls.n/BALL_WORDS/4,order=new Uint32Array(squares*6);for(let i=0;i<squares;i++)order.set([i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3],i*6)
    this.balls=this.array(m.balls.f.subarray(0,m.balls.n),order,BALL_WORDS,[[3,false],[3,false],[2,false],[4,'color'],[4,true]])
    const masks=new Uint8Array(g.cols*g.rows*2);{const {paving,grass}=g;for(let i=0;i<paving.length;i++){masks[i*2]=paving[i]*255;masks[i*2+1]=grass[i]*255}}
    this.ground=this.texture(gl.R32F,g.cols,g.rows,gl.RED,gl.FLOAT,g.z,gl.NEAREST);this.mask=this.texture(gl.RG8,g.cols,g.rows,gl.RG,gl.UNSIGNED_BYTE,masks,gl.LINEAR);this.owned.textures.push(this.ground,this.mask)
    const land=town.fields??[],about=new Float32Array(Math.max(1,land.length)*4);land.forEach((f,i)=>about.set([(crops as readonly string[]).indexOf(f.crop),Math.cos(f.turn),Math.sin(f.turn),f.seed%997],i*4))
    this.fields=this.texture(gl.R16UI,g.cols,g.rows,gl.RED_INTEGER,gl.UNSIGNED_SHORT,fieldMap(g,land),gl.NEAREST);this.crops=this.texture(gl.RGBA32F,about.length/4,1,gl.RGBA,gl.FLOAT,about,gl.NEAREST);this.owned.textures.push(this.fields,this.crops)
    this.lamps=this.array(Float32Array.from(built.lights.flatMap(l=>[l.x,l.y,l.z,l.reach,l.power])),undefined,5,[[4,false],[1,false]])
    this.wisps=this.array(Float32Array.from(built.smoke.flatMap(o=>[o.x,o.y-LEAN*o.z,o.seed%63/10,62+o.seed%56,o.seed%100])),undefined,5,[[4,false],[1,false]])
    const {low,high}=relief(g);this.low=low;m.top=Math.max(m.top,high)
    // shortcut: one height map for the whole town, two samples to a unit up to 2048 units wide, one up to 8192, coarser beyond; cut it in squares for bigger towns
    const w=(g.cols-1)*g.step,h=(g.rows-1)*g.step,long=Math.max(w,h),fit=Math.min(2,Math.max(4096/long,Math.min(1,8192/long))),W=Math.ceil(w*fit),H=Math.ceil(h*fit)
    this.world=[g.x,g.y,1/w,1/h]
    this.height=this.texture(gl.R16F,W,H,gl.RED,gl.FLOAT,null,gl.LINEAR,gl.CLAMP_TO_EDGE,4);this.owned.textures.push(this.height)
    const frame=gl.createFramebuffer()!,depth=gl.createRenderbuffer()!;gl.bindFramebuffer(gl.FRAMEBUFFER,frame);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.height,0)
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,W,H);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth)
    gl.viewport(0,0,W,H);this.lay([g.x,g.y,w,h],0,1,'day')
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,null);gl.deleteRenderbuffer(depth)
    gl.bindTexture(gl.TEXTURE_2D,this.height);gl.generateMipmap(gl.TEXTURE_2D)
    const level=fit>1?3:2,qw=Math.max(1,W>>level),qh=Math.max(1,H>>level),soft=[0,1].map(()=>this.texture(gl.R16F,qw,qh,gl.RED,gl.FLOAT,null,gl.LINEAR)),p=this.program('soften',code.sheetVertex,code.soften)
    gl.bindVertexArray(this.empty);gl.viewport(0,0,qw,qh)
    for(const i of [0,1]){
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,soft[i],0);this.bind(p,[['uFrom',i?soft[0]:this.height]])
      gl.uniform2f(p.at('uStep'),1-i,i);gl.uniform1f(p.at('uLod'),i?0:level);gl.drawArrays(gl.TRIANGLES,0,3)
    }
    this.sky=soft[1];this.owned.textures.push(this.sky);gl.deleteTexture(soft[0]);gl.deleteFramebuffer(frame);gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  }

  /** Draws what lies in the box into the bound frame: from straight above when `lean` is 0, and then only its height. */
  private lay(view:number[],lean:number,pixel:number,style:code.Style){
    const gl=this.gl,g=this.town!.ground,m=this.built!.mesh,plan=!lean,paper=style==='parchment',kind=plan?' height':paper?' paper':'',[x,y,w,h]=view
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(plan?-1000:0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    const start=(name:string,vertex:string,fragment:string,more:[string,WebGLTexture][]=[])=>{
      const p=this.program(name+kind,vertex,fragment);gl.uniform4f(p.at('uView'),x,y,w,h);gl.uniform1f(p.at('uLean'),lean);gl.uniform1f(p.at('uPixel'),pixel);this.bind(p,[['uNoise',this.noise],...more]);return p
    }
    const ranges=(pick:(i:number)=>[number,number],per:number)=>{
      let from=0,to=0;const flush=()=>{if(to>from)gl.drawElements(gl.TRIANGLES,(to-from)*per,gl.UNSIGNED_INT,from*per*4)}
      m.parts.forEach(({box:b},i)=>{
        if(!plan&&(b[2]<x||b[0]>x+w||b[3]<y||b[1]>y+h))return
        const [a,z]=pick(i);if(z===a)return
        if(a-to>3000/per){flush();from=a}else if(to===from)from=a
        to=z
      });flush()
    }
    let p=start('faces',code.faceVertex,plan?code.faceHeight:paper?code.facePaper:code.facePaint);gl.bindVertexArray(this.faces!);ranges(i=>m.parts[i].faces,1)
    p=start('balls',code.ballVertex,plan?code.ballHeight:code.ballPaint(paper));gl.bindVertexArray(this.balls!);ranges(i=>m.parts[i].balls,6)
    p=start('ground',code.groundVertex,plan?code.groundHeight:paper?code.groundPaper:code.groundPaint,[['uGround',this.ground!],['uMask',this.mask!],['uFields',this.fields!],['uCrops',this.crops!]])
    const cell=(v:number,n:number)=>Math.max(0,Math.min(n-1,v)),i0=cell(Math.floor((x-g.x)/g.step)-1,g.cols),i1=cell(Math.ceil((x+w-g.x)/g.step)+1,g.cols)
    const j0=cell(Math.floor((y+lean*this.low-g.y)/g.step)-1,g.rows),j1=cell(Math.ceil((y+h+lean*m.top-g.y)/g.step)+1,g.rows)
    gl.uniform4f(p.at('uGrid'),g.x,g.y,g.step,0);gl.uniform4i(p.at('uCells'),i0,j0,g.cols,g.rows);gl.bindVertexArray(this.empty)
    // From far away several steps of the grid fall in one pixel.
    const stride=plan?1:Math.max(1,Math.floor(pixel*2/g.step));gl.uniform1i(p.at('uStride'),stride)
    if(i1>i0&&j1>j0)gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,(Math.ceil((i1-i0)/stride)+1)*2,Math.ceil((j1-j0)/stride))
    gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null)
  }
  private paper(w:number,h:number){
    const gl=this.gl,old=this.sheet;if(old?.w===w&&old.h===h)return old
    if(old){old.textures.forEach(t=>gl.deleteTexture(t));gl.deleteFramebuffer(old.frame);gl.deleteRenderbuffer(old.depth);if(old.lit){gl.deleteTexture(old.lit.texture);gl.deleteFramebuffer(old.lit.frame)}}
    const textures=([[gl.RGBA8,gl.UNSIGNED_BYTE],[gl.RGBA16F,gl.FLOAT],[gl.RGBA32F,gl.FLOAT]] as const).map(([inside,type])=>this.texture(inside,w,h,gl.RGBA,type,null,gl.NEAREST)),frame=gl.createFramebuffer()!,depth=gl.createRenderbuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER,frame);textures.forEach((t,i)=>gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t,0));gl.drawBuffers([0,1,2].map(i=>gl.COLOR_ATTACHMENT0+i))
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth)
    return this.sheet={w,h,frame,textures,depth}
  }

  /** A frame that draws into one texture. */
  private onto(texture:WebGLTexture){
    const gl=this.gl,frame=gl.createFramebuffer()!;gl.bindFramebuffer(gl.FRAMEBUFFER,frame);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);return frame
  }
  /** Adds up the light of all lamps on the sheet. */
  private lamplight(view:number[]){
    const gl=this.gl,s=this.sheet!
    if(!s.lit){const texture=this.texture(gl.R16F,s.w,s.h,gl.RED,gl.FLOAT,null,gl.NEAREST);s.lit={texture,frame:this.onto(texture)}}
    gl.bindFramebuffer(gl.FRAMEBUFFER,s.lit.frame);gl.viewport(0,0,s.w,s.h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE)
    const p=this.program('lamps',code.lampVertex,code.lampPaint);this.bind(p,[['uNormal',s.textures[1]],['uPlace',s.textures[2]],['uHeight',this.height!]])
    gl.uniform4fv(p.at('uView'),view);gl.uniform1f(p.at('uLean'),LEAN);gl.uniform2f(p.at('uCell'),view[2]/s.w,view[3]/s.h);gl.uniform4fv(p.at('uWorld'),this.world)
    gl.bindVertexArray(this.lamps!);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,this.built!.lights.length);gl.disable(gl.BLEND)
  }
  /** Paints the whole town small and softens what shines, once for each town. */
  private glowing():Glow{
    if(this.glow)return this.glow
    const gl=this.gl,g=this.town!.ground,x=g.x,y=g.y-LEAN*this.built!.mesh.top,w=(g.cols-1)*g.step,h=(g.rows-1)*g.step+LEAN*(this.built!.mesh.top-this.low)
    const scale=Math.min(GLOW,4096/Math.max(w,h)),W=Math.ceil(w*scale),H=Math.ceil(h*scale),whole=this.texture(gl.RGBA8,W,H,gl.RGBA,gl.UNSIGNED_BYTE,null,gl.LINEAR),frame=this.onto(whole)
    for(let j=0;j<H;j+=512)for(let i=0;i<W;i+=512)this.draw({x:x+i/scale,y:y+j/scale,width:512,height:512,scale,style:'night'},2,{frame,at:[i,j]})
    const [near,wide]=SOFT.map(soft=>{
      const [half,done]=[0,1].map(()=>this.texture(gl.RGBA16F,W,H,gl.RGBA,gl.FLOAT,null,gl.LINEAR)),p=this.program('shine',code.sheetVertex,code.shine);gl.bindVertexArray(this.empty);gl.viewport(0,0,W,H)
      for(const [i,from,to] of [[0,whole,half],[1,half,done]] as const){
        const out=this.onto(to);this.bind(p,[['uFrom',from]]);gl.uniform2f(p.at('uStep'),1-i,i);gl.uniform1f(p.at('uWide'),soft*scale/GLOW);gl.uniform1i(p.at('uFirst'),1-i);gl.drawArrays(gl.TRIANGLES,0,3);gl.deleteFramebuffer(out)
      }
      gl.deleteTexture(half);return done
    })
    gl.deleteFramebuffer(frame);gl.deleteTexture(whole);this.owned.textures.push(near,wide)
    return this.glow={near,wide,box:[x,y,scale/W,scale/H]}
  }
  /** The picture is on `canvas` afterwards. */
  paint(o:Piece){
    if(!this.built)throw Error('No town to paint')
    const glow=o.style==='night'?this.glowing():undefined
    if(this.canvas.width!==o.width)this.canvas.width=o.width
    if(this.canvas.height!==o.height)this.canvas.height=o.height
    // Small patterns need more samples when they are seen from far.
    this.draw(o,o.scale<.4?FAR:2,undefined,glow)
  }
  private draw({x,y,width,height,scale,style='day'}:Piece,samples:number,small?:{frame:WebGLFramebuffer,at:number[]},glow?:Glow){
    const gl=this.gl,pad=Math.ceil(4*scale*samples)+1,w=width*samples+2*pad,h=height*samples+2*pad,S=scale*samples,s=this.paper(w,h),night=style==='night',view=[x-pad/S,y-pad/S,w/S,h/S]
    gl.bindFramebuffer(gl.FRAMEBUFFER,s.frame);gl.viewport(0,0,w,h);this.lay(view,LEAN,1/S,style);if(night)this.lamplight(view)
    const [i,j]=small?.at??[0,0];gl.bindFramebuffer(gl.FRAMEBUFFER,small?.frame??null);gl.viewport(i,j,width,height)
    const p=this.program(`finish ${samples} ${style}`,code.sheetVertex,code.finish(samples,style)),list:[string,WebGLTexture][]=[['uColor',s.textures[0]],['uNormal',s.textures[1]],['uPlace',s.textures[2]],['uHeight',this.height!],['uSky',this.sky!],['uNoise',this.noise]]
    // A texture that is only drawn to may not be bound for reading, so without a glow its places hold the paper.
    if(night)list.push(['uLamps',s.lit!.texture],['uNear',glow?.near??this.noise],['uWide',glow?.wide??this.noise]);this.bind(p,list)
    gl.uniform4f(p.at('uTile'),x,y,0,0);gl.uniform4fv(p.at('uWorld'),this.world);gl.uniform1f(p.at('uScale'),scale);gl.uniform1f(p.at('uPixel'),1/scale);gl.uniform1f(p.at('uTall'),this.built!.mesh.top+4)
    gl.uniform1i(p.at('uPad'),pad);gl.uniform3i(p.at('uAt'),i,j,small?0:height);gl.uniform1f(p.at('uShine'),glow?1:0);gl.uniform4fv(p.at('uGlow'),glow?.box??[0,0,1,1])
    gl.bindVertexArray(this.empty);gl.drawArrays(gl.TRIANGLES,0,3)
    if(small||style==='parchment')return
    const smoke=this.program(`smoke ${style}`,code.smokeVertex,code.smokePaint(night));this.bind(smoke,[['uNoise',this.noise]]);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA)
    gl.uniform4f(smoke.at('uView'),x,y,width/scale,height/scale);gl.uniform1f(smoke.at('uPixel'),1/scale);gl.uniform1f(smoke.at('uShare'),night?28:16)
    gl.bindVertexArray(this.wisps!);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,this.built!.smoke.length);gl.disable(gl.BLEND);gl.bindVertexArray(null)
  }
}
