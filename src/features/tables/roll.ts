// Random tables made of plain lines. A line may name another table, [[Tavern name]], or hold dice, {2d6}, and both are
// rolled where they stand. Tables with dice of their own, from homebrew and the rule book, take part in the same way.
import {parseDice,rollDice,rollTable} from '../../homebrew/calc.ts'
import type {Table} from '../../homebrew/schema.ts'

export type Origin='Yours'|'Homebrew'|'Starter'|'Rule book'
export type Source={id:string,title:string,origin:Origin,/** One of the two. */ body?:string,table?:Table,/** What it is good for. */ about?:string}
export type Library={title:(name:string)=>Source|undefined,id:(id:string)=>Table|undefined,
  /** Lower-case titles of entries that are no tables. */ taken?:Set<string>}
export type Step={title:string,/** "7 of 20", or what the dice showed. */ roll:string,text:string}
export type Rolled={title:string,text:string,steps:Step[],warnings:string[]}
type Line={text:string,weight:number,roll:string}

const range=/^\s*\|?\s*(\d{1,4})(?:\s*[-–—]\s*(\d{1,4}))?\s*(?:[.:)|]|\t)\s*(\S.*?)\s*\|?\s*$/
const number=(s:string)=>/^0+$/.test(s)?10**s.length:Number(s)
/** The choices of a table. When every line starts with a number or a range that rises, that says how likely it is. */
export function readLines(body:string):Line[]{
  let lines=body.split(/\r?\n/).filter(s=>s.trim()&&!/^\s*#{1,6}\s/.test(s))
  // Of a Markdown table the ruler and the line above it say nothing that can be rolled.
  const ruler=lines.findIndex(s=>/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*(?::?-{2,}:?\s*)?$/.test(s))
  if(ruler>=0)lines=lines.filter((_,i)=>i!==ruler&&i!==ruler-1)
  const parts=lines.map(s=>range.exec(s))
  let end=-1
  const ranged=parts.map(p=>{
    if(!p)return
    const from=number(p[1]),to=p[2]===undefined?from:number(p[2])
    if(from<=end||to<from)return
    end=to
    return {text:p[3],weight:to-from+1,roll:p[2]===undefined?p[1]:p[1]+'–'+p[2]}
  })
  if(lines.length&&ranged.every(x=>x!==undefined))return ranged
  return lines.map((s,i)=>({text:s.replace(/^\s*[-*•]\s+/,'').trim(),weight:1,roll:i+1+' of '+lines.length}))
}

const mostDepth=8,mostRolls=150
/** Titles match without regard to case. The DM's own table wins over homebrew, a starter and the rule book. */
export function libraryOf(sources:Source[],id:(id:string)=>Table|undefined=()=>undefined,taken?:Set<string>):Library{
  const rank:Origin[]=['Yours','Homebrew','Starter','Rule book'],named=new Map<string,Source>()
  for(const s of [...sources].sort((a,b)=>rank.indexOf(a.origin)-rank.indexOf(b.origin))){
    const key=s.title.trim().toLowerCase()
    if(!named.has(key))named.set(key,s)
  }
  return {title:name=>named.get(name.trim().toLowerCase()),id,taken}
}

type Run={library:Library,rng:()=>number,rolls:number,steps:Step[],warnings:Set<string>}
function fill(run:Run,text:string,depth:number,from?:Origin):string{
  return text.replace(/\[\[([^[\]\n]+)\]\]|\{([^{}\n]{1,100})\}/g,(whole,name?:string,dice?:string)=>{
    if(dice!==undefined)return parseDice(dice)?String(rollDice(dice,run.rng)):whole
    const source=run.library.title(name!)
    // A name that is no table is a link to an entry of the journal. So is one that the DM gave to an entry, unless the
    // table is the DM's own too, or the line came with the app.
    if(!source||from!=='Starter'&&['Starter','Rule book'].includes(source.origin)&&run.library.taken?.has(name!.trim().toLowerCase()))return whole
    if(depth>=mostDepth||run.rolls>=mostRolls){
      run.warnings.add('Stopped at “'+source.title+'”: these tables lead back to each other, or to too many others.')
      return source.title
    }
    return draw(run,source,depth+1)
  })
}
function draw(run:Run,source:Source,depth:number):string{
  run.rolls++
  // The place is taken now, so that a table stands above the ones it leads to.
  const step:Step={title:source.title,roll:'',text:''}
  run.steps.push(step)
  if(source.table){
    const parts:string[]=[],rolls:string[]=[]
    try{
      for(let r:ReturnType<typeof rollTable>|undefined=rollTable(source.table,run.rng,run.library.id);r;r=r.next){
        parts.push(fill(run,r.text,depth,source.origin).split(' | ').join(' · '))
        rolls.push(String(r.roll))
        if(r.warning)run.warnings.add(r.warning)
      }
    }catch(err){run.warnings.add('“'+source.title+'”: '+(err instanceof Error?err.message:String(err)))}
    step.roll=rolls.join(', ')
    return step.text=parts.join(' ')
  }
  const lines=readLines(source.body??'')
  if(!lines.length){run.warnings.add('“'+source.title+'” is empty.');return ''}
  let at=run.rng()*lines.reduce((n,l)=>n+l.weight,0)
  const line=lines.find(l=>(at-=l.weight)<0)??lines.at(-1)!
  step.roll=line.roll
  return step.text=fill(run,line.text,depth,source.origin)
}
const starting=(library:Library,rng:()=>number):Run=>({library,rng,rolls:0,steps:[],warnings:new Set()})
export function roll(source:Source,library:Library,rng:()=>number=Math.random):Rolled{
  const run=starting(library,rng),text=draw(run,source,0)
  return {title:source.title,text,steps:run.steps,warnings:[...run.warnings]}
}
/** One line with its tables and dice rolled, for the older way of drawing in turn. */
export const resolve=(line:string,library:Library,rng:()=>number=Math.random)=>fill(starting(library,rng),line,0)
