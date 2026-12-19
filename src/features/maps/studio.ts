import type {Shape,Point} from './model.ts'

export const brushes=['paint','erase','coast','cutout']
export const repeatable='tree pine rock camp statue barrel bed table rug chest roof house tower temple stall well bridge ship shrine ruin gate forest hill mountain city door stairs light custom'.split(' ')

// Resample by arc length so placement doesn't depend on pointer event frequency.
export function distribute(points:Point[],mode:string,spacing:number,limit=500):Point[]{
  const [x,y]=points[0],[u,v]=points.at(-1)!
  if(mode==='Single'||points.length===1)return [points[0]]
  const out:Point[]=[]
  if(mode==='Area'){
    for(let b=Math.min(y,v);b<=Math.max(y,v)&&out.length<limit;b+=spacing)
      for(let a=Math.min(x,u);a<=Math.max(x,u)&&out.length<limit;a+=spacing)out.push([a,b])
    return out
  }
  out.push(points[0])
  let next=spacing
  for(let i=1;i<points.length&&out.length<limit;i++){
    const [a,b]=points[i-1],[c,d]=points[i],len=Math.hypot(c-a,d-b)
    for(;next<=len&&out.length<limit;next+=spacing)out.push([a+(c-a)*next/len,b+(d-b)*next/len])
    next-=len
  }
  return out
}

export function scatter(mark:Shape,points:Point[],variation:number,seed:string,uuid:()=>string):Shape[]{
  let n=17
  for(const c of seed)n=(Math.imul(n,31)+c.charCodeAt(0))>>>0
  const vary=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/2147483648-1)*variation
  return points.map(([x,y])=>{
    const size=mark.size??1,r=(mark.detail??1)*size*.36
    return {...mark,id:uuid(),points:[[x+vary()*r,y+vary()*r] as Point],angle:(mark.angle??0)+vary()*22,size:size*(1+vary()*.35)}
  })
}

// A site's children can appear before their parent after a stacking edit.
export function descendants(shapes:Shape[],selected:Set<string>){
  const tree=new Map<string,string[]>(),ids=new Set(selected)
  for(const {site,id} of shapes)if(site){
    if(!tree.has(site))tree.set(site,[])
    tree.get(site)!.push(id)
  }
  for(const id of ids)for(const child of tree.get(id)??[])ids.add(child)
  return ids
}
