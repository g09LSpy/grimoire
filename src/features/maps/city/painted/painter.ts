// Paints pieces of a town on the GPU, each piece on its own, at any scale.
import {dice} from '../plan.ts'
import {BALL_WORDS,FACE_WORDS,LEAN} from './mesh.ts'
import {buildTown,type Built} from './shapes.ts'
import type {Town} from './town.ts'
import * as code from './shaders.ts'

/** Lines inside a pixel come from this many samples each way. */
const SAMPLES=2,WISPS=48
type Program={use:WebGLProgram,at:(name:string)=>WebGLUniformLocation|null}
/** `x` and `y` are the top left corner on screen in town units, `scale` is in pixels to a unit. */
export type Piece={x:number,y:number,width:number,height:number,scale:number,night?:boolean}

export class TownPainter{
  readonly canvas:OffscreenCanvas|HTMLCanvasElement
  readonly gl:WebGL2RenderingContext
  private built?:Built;private town?:Town
  private programs=new Map<string,Program>()
  private owned:{textures:WebGLTexture[],buffers:WebGLBuffer[],arrays:WebGLVertexArrayObject[]}={textures:[],buffers:[],arrays:[]}
  private noise:WebGLTexture;private empty:WebGLVertexArrayObject
  private faces?:WebGLVertexArrayObject;private balls?:WebGLVertexArrayObject
  private ground?:WebGLTexture;private mask?:WebGLTexture;private height?:WebGLTexture;private sky?:WebGLTexture;private lamps:WebGLTexture
  private world=[0,0,1,1];private low=0
  private sheet?:{w:number,h:number,frame:WebGLFramebuffer,textures:WebGLTexture[],depth:WebGLRenderbuffer}

  constructor(canvas:OffscreenCanvas|HTMLCanvasElement){
    this.canvas=canvas
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,powerPreference:'high-performance',preserveDrawingBuffer:true}) as WebGL2RenderingContext|null
    if(!gl||!gl.getExtension('EXT_color_buffer_float'))throw Error('This device cannot paint towns')
    this.gl=gl
    const r=dice('paper'),bytes=new Uint8Array(256*256).map(()=>r()*256)
    this.noise=this.texture(gl.R8,256,256,gl.RED,gl.UNSIGNED_BYTE,bytes,gl.LINEAR,gl.REPEAT);this.lamps=gl.createTexture()!;this.empty=gl.createVertexArray()!
  }
  private texture(inside:number,w:number,h:number,format:number,type:number,data:ArrayBufferView|null,filter:number,wrap:number=this.gl.CLAMP_TO_EDGE,levels=1){
    const gl=this.gl,t=gl.createTexture()!;gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t);gl.texStorage2D(gl.TEXTURE_2D,levels,inside,w,h)
    if(data){gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,w,h,format,type,data)}
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,levels>1?gl.LINEAR_MIPMAP_NEAREST:filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap)
    return t
  }
  private program(name:string,vertex:string,fragment:string){
    let made=this.programs.get(name)
    if(!made){
      const gl=this.gl,use=gl.createProgram()!
      const shaders=([[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]] as const).map(([kind,text])=>{const s=gl.createShader(kind)!;gl.shaderSource(s,text);gl.compileShader(s);gl.attachShader(use,s);return s})
      gl.linkProgram(use)
      if(!gl.getProgramParameter(use,gl.LINK_STATUS))throw Error(`${name}: ${shaders.map(s=>gl.getShaderInfoLog(s)).join('')}${gl.getProgramInfoLog(use)}`)
      for(const s of shaders)gl.deleteShader(s)
      const places=new Map<string,WebGLUniformLocation|null>()
      this.programs.set(name,made={use,at:n=>{if(!places.has(n))places.set(n,gl.getUniformLocation(use,n));return places.get(n)!}})
    }
    this.gl.useProgram(made.use)
    return made
  }
  private bind(p:Program,list:[string,WebGLTexture][]){
    const gl=this.gl;list.forEach(([name,t],i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,t);gl.uniform1i(p.at(name),i)})
  }
  private array(data:Float32Array,index:Uint32Array,words:number,fields:[number,boolean|'color'][]){
    const gl=this.gl,a=gl.createVertexArray()!;gl.bindVertexArray(a)
    const corners=gl.createBuffer()!,order=gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER,corners);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,order);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW)
    let at=0
    fields.forEach(([n,kind],i)=>{
      gl.enableVertexAttribArray(i)
      if(kind==='color')gl.vertexAttribPointer(i,4,gl.UNSIGNED_BYTE,true,words*4,at*4);else if(kind)gl.vertexAttribIPointer(i,n,gl.UNSIGNED_INT,words*4,at*4);else gl.vertexAttribPointer(i,n,gl.FLOAT,false,words*4,at*4)
      at+=kind==='color'?1:n
    })
    gl.bindVertexArray(null);this.owned.arrays.push(a);this.owned.buffers.push(corners,order)
    return a
  }
  private drop(){
    const gl=this.gl;this.owned.textures.forEach(t=>gl.deleteTexture(t));this.owned.buffers.forEach(t=>gl.deleteBuffer(t));this.owned.arrays.forEach(t=>gl.deleteVertexArray(t));this.owned={textures:[],buffers:[],arrays:[]}
  }

  /** Takes in a town. Everything that is the same for all pieces is made here. */
  load(town:Town){
    const gl=this.gl,g=town.ground,built=this.built=buildTown(town),m=built.mesh;this.town=town;this.drop()
    this.faces=this.array(m.faces.f.subarray(0,m.faces.n),Uint32Array.from(m.index),FACE_WORDS,[[3,false],[3,false],[3,false],[2,false],[4,false],[4,'color'],[4,'color'],[4,true]])
    const squares=m.balls.n/BALL_WORDS/4,order=new Uint32Array(squares*6);for(let i=0;i<squares;i++)order.set([i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3],i*6)
    this.balls=this.array(m.balls.f.subarray(0,m.balls.n),order,BALL_WORDS,[[3,false],[3,false],[2,false],[4,'color'],[4,true]])
    const masks=new Uint8Array(g.cols*g.rows*2);for(let i=0;i<g.cols*g.rows;i++){masks[i*2]=g.paving[i]*255;masks[i*2+1]=g.grass[i]*255}
    this.ground=this.texture(gl.R32F,g.cols,g.rows,gl.RED,gl.FLOAT,g.z,gl.NEAREST);this.mask=this.texture(gl.RG8,g.cols,g.rows,gl.RG,gl.UNSIGNED_BYTE,masks,gl.LINEAR);this.owned.textures.push(this.ground,this.mask)
    let top=m.top;this.low=Infinity;for(const z of g.z){if(z>top)top=z;if(z<this.low)this.low=z}
    m.top=top
    // shortcut: one height map for the whole town, two samples to a unit up to 2048 units wide and coarser beyond; cut it in squares for bigger towns
    const w=(g.cols-1)*g.step,h=(g.rows-1)*g.step,fit=Math.min(2,4096/Math.max(w,h)),W=Math.ceil(w*fit),H=Math.ceil(h*fit)
    this.world=[g.x,g.y,1/w,1/h]
    this.height=this.texture(gl.R16F,W,H,gl.RED,gl.FLOAT,null,gl.LINEAR,gl.CLAMP_TO_EDGE,4);this.owned.textures.push(this.height)
    const frame=gl.createFramebuffer()!,depth=gl.createRenderbuffer()!;gl.bindFramebuffer(gl.FRAMEBUFFER,frame);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.height,0)
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,W,H);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth)
    gl.viewport(0,0,W,H);this.lay([g.x,g.y,w,h],0,1)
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
  private lay(view:number[],lean:number,pixel:number){
    const gl=this.gl,g=this.town!.ground,m=this.built!.mesh,plan=!lean,[x,y,w,h]=view
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(plan?-1000:0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    const start=(name:string,vertex:string,fragment:string,more:[string,WebGLTexture][]=[])=>{
      const p=this.program(name+(plan?' height':''),vertex,fragment);gl.uniform4f(p.at('uView'),x,y,w,h);gl.uniform1f(p.at('uLean'),lean);gl.uniform1f(p.at('uPixel'),pixel);this.bind(p,[['uNoise',this.noise],...more]);return p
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
    let p=start('faces',code.faceVertex,plan?code.faceHeight:code.facePaint);gl.bindVertexArray(this.faces!);ranges(i=>m.parts[i].faces,1)
    p=start('balls',code.ballVertex,plan?code.ballHeight:code.ballPaint);gl.bindVertexArray(this.balls!);ranges(i=>m.parts[i].balls,6)
    p=start('ground',code.groundVertex,plan?code.groundHeight:code.groundPaint,[['uGround',this.ground!],['uMask',this.mask!]])
    const cell=(v:number,n:number)=>Math.max(0,Math.min(n-1,v)),i0=cell(Math.floor((x-g.x)/g.step)-1,g.cols),i1=cell(Math.ceil((x+w-g.x)/g.step)+1,g.cols)
    const j0=cell(Math.floor((y+lean*this.low-g.y)/g.step)-1,g.rows),j1=cell(Math.ceil((y+h+lean*m.top-g.y)/g.step)+1,g.rows)
    gl.uniform4f(p.at('uGrid'),g.x,g.y,g.step,0);gl.uniform4i(p.at('uCells'),i0,j0,g.cols,g.rows);gl.bindVertexArray(this.empty)
    if(i1>i0&&j1>j0)gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,(i1-i0+1)*2,j1-j0)
    gl.disable(gl.DEPTH_TEST);gl.bindVertexArray(null)
  }
  private paper(w:number,h:number){
    const gl=this.gl,old=this.sheet;if(old?.w===w&&old.h===h)return old
    if(old){old.textures.forEach(t=>gl.deleteTexture(t));gl.deleteFramebuffer(old.frame);gl.deleteRenderbuffer(old.depth)}
    const textures=([[gl.RGBA8,gl.UNSIGNED_BYTE],[gl.RGBA16F,gl.FLOAT],[gl.RGBA32F,gl.FLOAT]] as const).map(([inside,type])=>this.texture(inside,w,h,gl.RGBA,type,null,gl.NEAREST)),frame=gl.createFramebuffer()!,depth=gl.createRenderbuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER,frame);textures.forEach((t,i)=>gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0+i,gl.TEXTURE_2D,t,0));gl.drawBuffers([0,1,2].map(i=>gl.COLOR_ATTACHMENT0+i))
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,w,h);gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth)
    return this.sheet={w,h,frame,textures,depth}
  }

  /** The picture is on `canvas` afterwards. */
  paint({x,y,width,height,scale,night=false}:Piece){
    if(!this.built)throw Error('No town to paint')
    const gl=this.gl,pad=Math.ceil(4*scale*SAMPLES)+1,w=width*SAMPLES+2*pad,h=height*SAMPLES+2*pad,S=scale*SAMPLES,s=this.paper(w,h)
    if(this.canvas.width!==width)this.canvas.width=width
    if(this.canvas.height!==height)this.canvas.height=height
    gl.bindFramebuffer(gl.FRAMEBUFFER,s.frame);gl.viewport(0,0,w,h);this.lay([x-pad/S,y-pad/S,w/S,h/S],LEAN,1/S)
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,width,height)
    const r=x+width/scale,b=y+height/scale,near=night?this.built.lights.filter(l=>{const v=l.y-LEAN*l.z;return l.x+l.reach>x&&l.x-l.reach<r&&v+l.reach*1.1>y&&v-l.reach*1.1<b}):[]
    const wisps=this.built.smoke.map(o=>({x:o.x,y:o.y-LEAN*o.z,turn:o.seed%63/10,long:62+o.seed%56,seed:o.seed})).filter(o=>o.seed%100<(night?28:16)&&o.x+o.long+30>x&&o.x-30<r&&o.y>y&&o.y-o.long<b).slice(0,WISPS)
    const p=this.program('finish',code.sheetVertex,code.finish(SAMPLES,WISPS)),n=Math.max(1,near.length),lamps=new Float32Array(n*8);near.forEach((l,i)=>{lamps.set([l.x,l.y,l.z,l.reach],i*4);lamps[(n+i)*4]=l.power})
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.lamps);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,n,2,0,gl.RGBA,gl.FLOAT,lamps);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
    this.bind(p,[['uColor',s.textures[0]],['uNormal',s.textures[1]],['uPlace',s.textures[2]],['uHeight',this.height!],['uSky',this.sky!],['uLamps',this.lamps],['uNoise',this.noise]])
    gl.uniform4f(p.at('uTile'),x,y,0,0);gl.uniform4fv(p.at('uWorld'),this.world);gl.uniform1f(p.at('uScale'),scale);gl.uniform1f(p.at('uPixel'),1/scale);gl.uniform1f(p.at('uTall'),this.built.mesh.top+4)
    gl.uniform1i(p.at('uPad'),pad);gl.uniform1i(p.at('uCount'),near.length);gl.uniform1i(p.at('uWisps'),wisps.length);gl.uniform1i(p.at('uTop'),height);gl.uniform1i(p.at('uNight'),night?1:0)
    if(wisps.length)gl.uniform4fv(p.at('uSmoke[0]'),wisps.flatMap(o=>[o.x,o.y,o.turn,o.long]))
    gl.bindVertexArray(this.empty);gl.drawArrays(gl.TRIANGLES,0,3)
  }
}
