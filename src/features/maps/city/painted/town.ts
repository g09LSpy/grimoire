// What the painted look needs to know about a town. Lengths are in one unit of the caller's choice, about a third of a foot;
// x runs east, y south and z up. Angles are in radians.
export type V3=[number,number,number]
export type Cover='slate'|'clay'|'shingle'|'copper'|'wood'
export type Facing='stone'|'plaster'|'wood'

/** Heights and what covers the soil, on a grid of `step` units. `paving` and `grass` run from 0 to 1. */
export type Ground={x:number,y:number,step:number,cols:number,rows:number,z:Float32Array,paving:Float32Array,grass:Float32Array}

/** One roof with the walls under it, placed in the frame of its house. The ridge follows `w`; `h` is the height of the eaves. */
export type Bay={x:number,y:number,turn?:number,w:number,d:number,h:number,pitch:number,hip?:boolean,cover?:Cover,wall?:Facing,
  /** Where the walls begin. Above zero the bay spans a passage. */
  foot?:number,
  dormers?:number,chimneys?:number,
  /** Stone copings on the gables, timber framing on the front gable, a patch of newer tiles. */
  coping?:boolean,timber?:boolean,patch?:boolean,
  /** The place of a front door along the ridge, or across it when the door is in the gable. */
  door?:number,gableDoor?:number}
export type Tower={x:number,y:number,r:number,h:number,cap:number,cover?:Cover,lean?:[number,number],flag?:boolean}
export type Awning={x:number,y:number,w:number,d:number,h:number,cloth:number}
/** A roof against a wall, sloping from its back edge (+y) to its front. */
export type LeanTo={x:number,y:number,turn?:number,w:number,d:number,h:number,cover:Cover}
export type House={id:string,x:number,y:number,z:number,turn:number,seed:number,cover:Cover,wall:Facing,
  /** 0 clean, 1 overgrown; and how many windows have a light behind them. */
  moss:number,lit:number,bays:Bay[],towers?:Tower[],awnings?:Awning[],leanTos?:LeanTo[],
  /** Blocks of masonry: buttresses, and the feet of a house over a passage. */
  piers?:{x:number,y:number,w:number,d:number,h:number}[]}

/** A terrace wall takes its height from the ground on both sides; one with `rise` stands free on the ground. */
export type WallLine={line:[number,number][],rise?:number}
export type Stair={from:V3,to:V3,w:number,
  /** The part of the way that has steps, in units from the start. */
  steps:[number,number]}
/** A steep lane with shallow treads. */
export type Treads={line:V3[],w:number}
/** Paving or a garden bed: a flat piece on the ground. */
export type Slab={x:number,y:number,turn:number,w:number,d:number,kind:'flag'|'soil'}
export type ThingKind='barrel'|'sack'|'basket'|'crate'|'pot'|'planter'|'bench'|'table'|'logs'|'cart'|'stall'|'coop'|'sign'|'washing'|'bunting'|'lamp'|'well'|'tree'|'bush'
export type Thing={kind:ThingKind,x:number,y:number,turn?:number,
  /** The radius of a tree or bush, the length of a line, the size of a sign (1 is a shop board). */
  size?:number,cloth?:number,
  /** Flat shapes without hollows, painted on a sign from -1 to 1 across and 0 to 1 down. Neighbours with one colour object join. */
  picture?:{color:V3,shape:[number,number][]}[]}
export type Light={x:number,y:number,z:number,reach:number,power:number}
export type Town={ground:Ground,houses:House[],walls:WallLine[],stairs:Stair[],treads:Treads[],slabs:Slab[],things:Thing[],lights:Light[]}

/** The ground height at a place, without smoothing over the edge of a terrace. */
export function groundAt(g:Ground,x:number,y:number){
  const i=Math.max(0,Math.min(g.cols-1,Math.round((x-g.x)/g.step))),j=Math.max(0,Math.min(g.rows-1,Math.round((y-g.y)/g.step)))
  return g.z[j*g.cols+i]
}
