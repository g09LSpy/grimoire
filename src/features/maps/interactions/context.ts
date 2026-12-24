import type {Chart,Point,Shape} from '../model.ts'

// What the canvas interactions may ask of the editor.
export type Context={
  root:HTMLElement,stage:HTMLElement,tool:{value:string},
  point:(ev:PointerEvent)=>Point,rawPoint:(x:number,y:number)=>Point,onMap:(ev:MouseEvent)=>boolean,
  pickAt:(ev:MouseEvent)=>string,
  // The mouse rests here, or nowhere on the map: show whether a click opens another map.
  cue:(ev?:PointerEvent)=>void,chosen:()=>Shape[],selected:Set<string>,
  step:()=>number,pen:()=>number,stamp:(kind:string)=>boolean,brush:()=>boolean,
  pick:(id:string)=>void,usePen:(kind:string)=>void,
  move:(x:number,y:number)=>void,panBy:(x:number,y:number)=>void,
  run:(action:string)=>Promise<unknown>,fail:(reason:unknown)=>void,
  edit:(change:(s:Shape)=>Shape)=>void,inspect:()=>void,highlight:()=>void,
  adjust:(key:string,d:number)=>void,message:(text:string)=>void,chart:()=>Chart,
  asset:()=>string,setAsset:(id:string)=>void,image:()=>string,
  busy:()=>boolean,canPaste:()=>boolean,addPath:(points:Point[],kind:string)=>void
}

export type Frame={cx:number,cy:number,rx:number,ry:number,min:number,max:number}
export type Drag={mode:string,id:number,start:Point,last:Point,angle:number,scale:number}

export const ns='http://www.w3.org/2000/svg'

// State shared by the cursor, the transform handles and the plotted path.
export type Desk={
  c:Context,svg:SVGSVGElement,cursor:SVGGElement,transform:SVGGElement,path:SVGGElement,plot:HTMLInputElement,
  field:(id:string)=>HTMLInputElement,
  // One screen pixel in map units.
  px:()=>number,
  frame?:Frame,drag?:Drag,hover?:PointerEvent,holdSpace:boolean,
  // Shift or Alt is down, so a click does something else than usual.
  modified:boolean,rightMoved:boolean,lastStamp:string,
  // The path being plotted: its kind, its nodes and the chart it began on.
  draft:string,knots:Point[],source:Chart,
  // Redraw the cursor and the plotted path in the next frame.
  queue:()=>void
}

export function createDesk(c:Context):Desk{
  const svg=c.stage.querySelector<SVGSVGElement>('svg.atlas-overlay')!
  const group=(name:string)=>{
    const g=document.createElementNS(ns,'g')
    g.setAttribute('class',name);g.setAttribute('pointer-events','none')
    svg.append(g)
    return g
  }
  return {
    c,svg,cursor:group('atlas-cursor'),transform:group('atlas-transform'),path:group('atlas-path'),
    plot:document.createElement('input'),field:id=>c.root.querySelector<HTMLInputElement>('#'+id)!,
    px:()=>svg.viewBox.baseVal.width/Math.max(1,svg.getBoundingClientRect().width),
    holdSpace:false,modified:false,rightMoved:false,lastStamp:'motif',draft:'',knots:[],source:c.chart(),queue(){}
  }
}

export function suppress(ev:Event){ev.preventDefault();ev.stopImmediatePropagation()}
export function execute(c:Context,key:string){
  if(key==='duplicate'){
    if(c.selected.size)c.run('copy').then(()=>c.run('paste')).catch(c.fail)
  }else c.run(key).catch(c.fail)
}
