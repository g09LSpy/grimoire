// What the painted look needs to know about a town. Lengths are in one unit of the caller's choice, about a third of a foot;
// x runs east, y south and z up. Angles are in radians.
export type V3=[number,number,number]
export type V2=[number,number]
export const coverings=['slate','clay','shingle','copper','wood'] as const
export type Cover=typeof coverings[number]
export const facings=['stone','plaster','wood'] as const
export type Facing=typeof facings[number]

/** Heights and what covers the soil, on a grid of `step` units. `paving` and `grass` run from 0 to 1. */
export type Ground={x:number,y:number,step:number,cols:number,rows:number,z:Float32Array,paving:Float32Array,grass:Float32Array}

/** One roof with the walls under it, placed in the frame of its house. The ridge follows `w`; `h` is the height of the eaves. */
export type Bay={x:number,y:number,turn?:number,w:number,d:number,h:number,pitch:number,hip?:boolean,cover?:Cover,wall?:Facing,
  /** Where the walls begin. Above zero the bay spans a passage. */
  foot?:number,
  /** A roof without walls, on posts of its own or on columns that the house brings. */
  open?:'posts'|'bare',
  dormers?:number,chimneys?:number,
  /** Stone copings on the gables, timber framing on the front gable, a patch of newer tiles. */
  coping?:boolean,timber?:boolean,patch?:boolean,
  /** The place of a front door along the ridge, or across it when the door is in the gable. */
  door?:number,gableDoor?:number}
export type Tower={x:number,y:number,r:number,h:number,cap:number,cover?:Cover,lean?:V2,flag?:boolean,
  /** The radius at the foot, for a tower that gets narrower. */
  foot?:number,
  /** Four sides, turned with the house. Battlements around the top; a cap of 0 leaves the top open. A bell behind arches. */
  square?:boolean,crown?:boolean,bell?:boolean}
export type Awning={x:number,y:number,w:number,d:number,h:number,cloth:number}
/** A roof against a wall, sloping from its back edge (+y) to its front. */
export type LeanTo={x:number,y:number,turn?:number,w:number,d:number,h:number,cover:Cover}
/** Masonry on open arches, with a paved top at `h`. `foot` is where its piers begin, `hump` how far the ends lie lower. */
export type Arches={x:number,y:number,turn?:number,w:number,d:number,h:number,n:number,foot?:number,hump?:number,parapet?:boolean}
export type House={id:string,x:number,y:number,z:number,turn:number,seed:number,cover:Cover,wall:Facing,
  /** 0 clean, 1 overgrown; and how many windows have a light behind them. */
  moss:number,lit:number,
  /** The colour of the roof. Without it the covering has colours of its own. */
  roof?:V3,
  bays:Bay[],towers?:Tower[],awnings?:Awning[],leanTos?:LeanTo[],
  /** Blocks of masonry: buttresses, and the feet of a house over a passage. */
  piers?:{x:number,y:number,w:number,d:number,h:number}[],
  /** A row of `n` round columns along `w`, on their own plinths. */
  columns?:{x:number,y:number,turn?:number,w:number,n:number,r:number,h:number}[],
  /** Broad steps that go down toward +y, `n` of them: from the floor of the house to `h` below it. */
  steps?:{x:number,y:number,turn?:number,w:number,n:number,h:number}[],
  arches?:Arches[],
  /** Two high leaves of wood with iron bands, turned open by an angle. With `wall` it is dark behind them. */
  doors?:{x:number,y:number,turn?:number,w:number,h:number,open:number,wall?:boolean}[],
  /** A few colours that belong together. They show on shutters, door, awnings and flag, and one shutter is closed. */
  accent?:V3[],
  /** One window has a candle that burns by day too. */
  candle?:boolean}

/** A terrace wall takes its height from the ground on both sides; one with `rise` stands free on the ground. */
export type WallLine=Owned&{line:V2[],rise?:number,
  /** The part of a high terrace, 0 to 1, where living rock takes the place of masonry. */
  rock?:number}
export type Stair={from:V3,to:V3,w:number,
  /** The part of the way that has steps, in units from the start. */
  steps:V2}
/** A steep lane with shallow treads. */
export type Treads={line:V3[],w:number}
/** Paving or a garden bed: a flat piece on the ground. */
export type Slab=Owned&{x:number,y:number,turn:number,w:number,d:number,kind:'flag'|'soil'}
/** Water and snow lie flat like a field, so that they can have any outline. */
export const crops=['plough','corn','greens','meadow','flowers','water','snow'] as const
/** Worked land. The rows follow `turn`. `none` takes away the field under it. */
export type Field={shape:V2[],turn:number,crop:typeof crops[number]|'none',seed:number}
/** A stream or river. It lies on the ground along its middle, so the land should be level across it. */
export type Water=Owned&{line:V2[],w:number}
/** A crack in the ground, widest in the middle. */
export type Crack=Owned&{line:V2[],w:number,flowers?:V3}
/** `glow` is only a light: `size` is how far it reaches. */
export const thingKinds=['barrel','sack','basket','crate','pot','planter','bench','table','logs','cart','stall','coop','sign','washing','bunting','lamp','well','tree','bush',
  'rock','vine','hay','sheep','chair','cats','chalk','curve','crane','ring','oven','hearth','stack','sails','wheel','barrier','target','glow','boat','statue','anvil'] as const
export type ThingKind=typeof thingKinds[number]
export const landmarks=['hall','court','guard','gate','toll','watchtower','healers','forge','workshop','ring','arched','well','market','bakehouse','crack','bridge','river','windmill','watermill','farm'] as const
export type Landmark=typeof landmarks[number]
/** What belongs to a house or a landmark carries its id, so that a click on it finds the owner. */
type Owned={of?:string}
export type Thing=Owned&{kind:ThingKind,x:number,y:number,turn?:number,
  /** The radius of a tree, bush, rock or ring, the length of a line, the height of a stack or crane, the number of cats, the size of a sign (1 is a shop board). */
  size?:number,cloth?:number,
  /** How far above the ground it hangs or stands. */
  up?:number,
  /** The colours of washing and bunting, and the first of them for the leaves of a tree. */
  colors?:V3[],
  /** Flat shapes without hollows, painted on a sign from -1 to 1 across and 0 to 1 down. Neighbours with one colour object join. */
  picture?:{color:V3,shape:V2[]}[]}
export type Light={x:number,y:number,z:number,reach:number,power:number}
export type Town={ground:Ground,houses:House[],walls:WallLine[],stairs:Stair[],treads:Treads[],slabs:Slab[],things:Thing[],lights:Light[],
  fields?:Field[],waters?:Water[],cracks?:Crack[]}

/** The ground height at a place on even land, between the points of the grid. */
export function levelAt(g:Ground,x:number,y:number){
  const u=Math.max(0,Math.min(g.cols-1.001,(x-g.x)/g.step)),v=Math.max(0,Math.min(g.rows-1.001,(y-g.y)/g.step)),i=Math.floor(u),j=Math.floor(v),k=j*g.cols+i,a=u-i,b=v-j
  return (g.z[k]*(1-a)+g.z[k+1]*a)*(1-b)+(g.z[k+g.cols]*(1-a)+g.z[k+g.cols+1]*a)*b
}
/** The ground height at a place, without smoothing over the edge of a terrace. */
export function groundAt(g:Ground,x:number,y:number){
  const i=Math.max(0,Math.min(g.cols-1,Math.round((x-g.x)/g.step))),j=Math.max(0,Math.min(g.rows-1,Math.round((y-g.y)/g.step)))
  return g.z[j*g.cols+i]
}
/** For every place of the grid the number of its field, counted from 1. */
export function fieldMap(g:Ground,fields:Field[]){
  const map=new Uint16Array(g.cols*g.rows)
  fields.forEach(({shape:p},n)=>{
    const ys=p.map(q=>q[1]),j1=Math.min(g.rows-1,Math.floor((Math.max(...ys)-g.y)/g.step))
    for(let j=Math.max(0,Math.ceil((Math.min(...ys)-g.y)/g.step));j<=j1;j++){
      const y=g.y+j*g.step,cuts:number[]=[]
      p.forEach((a,k)=>{const b=p[(k+1)%p.length];if(a[1]>y!==b[1]>y)cuts.push(a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]))})
      cuts.sort((a,b)=>a-b)
      for(let k=0;k+1<cuts.length;k+=2)for(let i=Math.max(0,Math.ceil((cuts[k]-g.x)/g.step));i<=Math.min(g.cols-1,Math.floor((cuts[k+1]-g.x)/g.step));i++)map[j*g.cols+i]=n+1
    }
  })
  return map
}
