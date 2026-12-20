import {render,isPublic,publicShapes} from './render.ts'
import type {Chart} from './model.ts'

function save(blob:Blob,name:string){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob)
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}

async function raster(svg:Blob){
  const img=new Image()
  img.src=URL.createObjectURL(svg)
  try {
    await img.decode()
    const canvas=document.createElement('canvas')
    canvas.width=img.naturalWidth
    canvas.height=img.naturalHeight
    canvas.getContext('2d')!.drawImage(img,0,0)
    return canvas
  }finally{URL.revokeObjectURL(img.src)}
}

// Trace the union of transformed floors at eighth-cell resolution. Door gaps
// are cut before tracing so that the importer can open and close each portal.
export function universal(chart:Chart,image:string){
  const canvas=document.createElement('canvas'),res=8
  const w=canvas.width=chart.cols*res,h=canvas.height=chart.rows*res
  const ctx=canvas.getContext('2d')!
  const point=(x:number,y:number)=>({x,y})
  const portals=[], lights=[]
  ctx.scale(res,res)
  ctx.lineCap=ctx.lineJoin='round'
  for(const s of publicShapes(chart.shapes,chart.sheets)){
    const [[x,y]]=s.points, angle=(s.angle||0)*Math.PI/180, size=s.size??1
    if(s.kind==='light')lights.push({position:point(x,y),range:4*size,intensity:1,color:'ffffd887',shadows:true})
    if(s.kind==='door'){
      const dx=Math.cos(angle)*size/2,dy=Math.sin(angle)*size/2
      portals.push({position:point(x,y),bounds:[point(x-dx,y-dy),point(x+dx,y+dy)],rotation:angle,closed:true,freestanding:false})
    }
    if(s.kind!=='room'&&s.kind!=='corridor')continue
    ctx.save()
    ctx.translate(x,y)
    ctx.rotate(angle)
    ctx.scale(size,size)
    if(s.kind==='room'){
      const [u,v]=s.points.at(-1)!
      ctx.fillRect(0,0,u-x,v-y)
    }else{
      ctx.beginPath()
      for(const [u,v] of s.points)ctx.lineTo(u-x,v-y)
      ctx.stroke()
    }
    ctx.restore()
  }
  const pixels=ctx.getImageData(0,0,w,h).data
  const inside=(x:number,y:number)=>x>=0&&y>=0&&x<w&&y<h&&pixels[(y*w+x)*4+3]>127
  const los=[]
  for(const horizontal of [true,false]){
    const across=horizontal?w:h,down=horizontal?h:w
    const at=(a:number,b:number)=>horizontal?point(a/res,b/res):point(b/res,a/res)
    for(let b=0;b<=down;b++){
      let start=-1
      for(let a=0;a<=across;a++){
        let edge=horizontal?inside(a,b)!==inside(a,b-1):inside(b,a)!==inside(b-1,a)
        if(edge){
          const {x,y}=at(a+.5,b)
          edge=!portals.some(({bounds:[p,q]})=>{
            const dx=q.x-p.x,dy=q.y-p.y
            const t=((x-p.x)*dx+(y-p.y)*dy)/(dx*dx+dy*dy)
            return t>=0&&t<=1&&Math.hypot(x-p.x-t*dx,y-p.y-t*dy)<.1
          })
        }
        if(edge&&start<0)start=a
        if(!edge&&start>=0){los.push([at(start,b),at(a,b)]); start=-1}
      }
    }
  }
  return {format:0.2,resolution:{map_origin:point(0,0),map_size:point(chart.cols,chart.rows),pixels_per_grid:32},
    line_of_sight:los,objects_line_of_sight:[],portals,lights,environment:{baked_lighting:false,ambient_light:'ffffffff'},image}
}

// Share one JPEG across all PDF pages. One inch is exactly 72 PDF points.
// Tiled pages fit both A4 and US Letter printable areas at actual size.
export function pdf(canvas:HTMLCanvasElement,tiles:boolean){
  const data=canvas.toDataURL('image/jpeg',.97)
  if(!data.startsWith('data:image/jpeg;base64,'))throw Error('Map too large to encode')
  const jpeg=Uint8Array.from(atob(data.split(',')[1]),c=>c.charCodeAt(0))
  const parts:BlobPart[]=[],offsets:number[]=[0]
  let length=0
  function write(part:string|Uint8Array<ArrayBuffer>){parts.push(part);length+=part.length}
  function object(id:number,content:string){
    offsets[id]=length
    write(id+' 0 obj\n'+content)
  }
  write('%PDF-1.4\n')
  object(1,'<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
  object(3,`<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`)
  write(jpeg)
  write('\nendstream\nendobj\n')
  const w=canvas.width*72/32,h=canvas.height*72/32
  const tw=tiles?504:w,th=tiles?720:h
  const pages=[]
  for(let y=0;y<h;y+=th)for(let x=0;x<w;x+=tw){
    const id=4+pages.length*2
    pages.push(id+' 0 R')
    object(id,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${tw+72} ${th+72}] /Resources << /XObject << /Map 3 0 R >> >> /Contents ${id+1} 0 R >>\nendobj\n`)
    const content=`q 36 36 ${tw} ${th} re W n ${w} 0 0 ${h} ${36-x} ${36+th-h+y} cm /Map Do Q\n`
    object(id+1,`<< /Length ${content.length} >>\nstream\n${content}endstream\nendobj\n`)
  }
  object(2,`<< /Type /Pages /Count ${pages.length} /Kids [${pages.join(' ')}] >>\nendobj\n`)
  const start=length
  write('xref\n0 '+offsets.length+'\n0000000000 65535 f \n')
  for(const offset of offsets.slice(1))write(String(offset).padStart(10,'0')+' 00000 n \n')
  write(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF\n`)
  return new Blob(parts,{type:'application/pdf'})
}

export async function download(chart:Chart,format:string,density=1,transparent=false,width=0){
  if(width&&['png','jpeg','webp'].includes(format)){
    if(!Number.isInteger(width)||width<1||width>8192||width*chart.rows/chart.cols>8192||width**2*chart.rows/chart.cols>32000000)
      throw Error('Choose a width within 8,192 px per side and 32 megapixels.')
    density=width/(32*chart.cols)
  }
  if(transparent&&!['png','webp','svg'].includes(format))throw Error('Use PNG, WebP or SVG for transparent paper.')
  const scale=['png','jpeg','webp'].includes(format)?Math.min(density,8192/(32*Math.max(chart.cols,chart.rows)),Math.sqrt(32000000/(1024*chart.rows*chart.cols))):1
  const markup=render(chart,false,undefined,1,transparent).replace(/width="\d+" height="\d+"/,'width="'+Math.round(chart.cols*32*scale)+'" height="'+Math.max(1,Math.round(chart.rows*32*scale))+'"')
  const svg=new Blob([markup],{type:'image/svg+xml'})
  if(format==='svg')return save(svg,'atlas.svg')
  const canvas=await raster(svg)
  if(format==='print'||format==='pdf')return save(pdf(canvas,format==='print'),format==='print'?'tiles-actual-size.pdf':'atlas.pdf')
  if(['png','jpeg','webp'].includes(format)){
    const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/'+format,.95))
    if(!blob||blob.type!=='image/'+format)throw Error('Encoder unavailable. Try PNG.')
    return save(blob,'atlas.'+(format==='jpeg'?'jpg':format))
  }
  if(format==='dvtt'||format==='uvtt'){
    const image=canvas.toDataURL().split(',')[1]
    if(!image)throw Error('Could not encode VTT image')
    return save(new Blob([JSON.stringify(universal(chart,image))],{type:'application/json'}),'atlas.'+format)
  }
  throw Error('Unsupported map format')
}
