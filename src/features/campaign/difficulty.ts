// A second opinion on an encounter, beside the XP budget. The budget of the 2024 rules counts no extra danger for groups.
import {xpByCR} from '../../homebrew/schema.ts'
import {challenge} from '../../homebrew/calc.ts'

type Group={name:string,xp:number,count:number}
const steps=Object.entries(xpByCR).map(([cr,xp])=>({xp,cr:challenge(cr)})).sort((a,b)=>b.xp-a.xp)
/** An encounter keeps the XP of a creature, and that tells its Challenge Rating. In between counts as the lower one. */
export const ratingOf=(xp:number)=>!Number.isFinite(xp)||xp<25?0:steps.find(s=>xp>=s.xp)!.cr
const levelsIn=(party:string)=>party.split(',').map(s=>Number(s)).filter(n=>Number.isInteger(n)&&n>=1&&n<=20)
const figure=(n:number)=>String(Math.round(n*100)/100)

export type SecondLook={deadly:boolean,sum:number,limit:number,/** Whole sentences, the gravest first. */ notes:string[]}
/** The benchmark is Michael E. Shea's: together the creatures should stay under a quarter of all character levels, or half
 * of them from level 5, and one creature under the average level, or one and a half times that. The other two remarks are
 * the troubleshooting advice of SRD 5.2.1. Undefined without foes or levels. */
export function secondLook(foes:Group[],party:string):SecondLook|undefined{
  const levels=levelsIn(party),here=foes.filter(f=>f.count>0)
  if(!levels.length||!here.length)return
  const total=levels.reduce((a,b)=>a+b,0),average=total/levels.length,seasoned=average>=5
  const sum=here.reduce((n,f)=>n+ratingOf(f.xp)*f.count,0),limit=total/(seasoned?2:4),single=average*(seasoned?1.5:1)
  const strong=here.filter(f=>ratingOf(f.xp)>single),many=here.reduce((n,f)=>n+f.count,0)
  const notes:string[]=[]
  if(sum>limit)notes.push(`Challenge Ratings add up to ${figure(sum)}, and this party's line is ${figure(limit)}. This can kill.`)
  if(strong.length)notes.push(`${strong.map(f=>f.name).join(' and ')} alone can take someone out in one turn.`)
  if(many>levels.length*2)notes.push(`${many} foes against ${levels.length}: more than two for each character. Make some of them easy to fell.`)
  if(new Set(here.map(f=>f.name)).size>3)notes.push('More than three different stat blocks to run.')
  return {deadly:sum>limit||strong.length>0,sum,limit,notes}
}
/** One line for places without room for more. */
export function secondLookText(foes:Group[],party:string){
  const look=secondLook(foes,party)
  if(!look)return ''
  return 'Second look: '+(look.notes.join(' ')||`no warning. Challenge Ratings add up to ${figure(look.sum)}, and this party's line is ${figure(look.limit)}.`)
}
