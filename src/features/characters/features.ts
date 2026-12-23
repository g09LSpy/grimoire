// What a character has gained so far: features of class, subclass and species, with their rules text. No DOM.
import {countLevels,subclassIn} from './engine.ts'
import type {Hero} from './draft.ts'
import {optionBrew,type Catalog} from './lists.ts'

export type Gained={source:string,level:number,name:string,text:string}
/** Everything a class and its subclass gave up to its level, or only what one level gave. */
export function featuresOf(c:Hero,data:Catalog,klass:string,only?:number):Gained[]{
  const n=countLevels(c.levels)[klass]??0,sub=subclassIn(c,klass)
  const brew=optionBrew(data,c,'classes',klass,'class'),own=sub?optionBrew(data,c,'subclasses',sub,'subclass'):undefined
  const from=(source:string,list:{level:number,name:string,text?:string}[]=[])=>list.filter(f=>only===undefined?f.level<=n:f.level===only).map(f=>{
    // A later "Expertise" or "Metamagic" repeats the feature, so its text is that of the first one.
    const text=f.text??list.find(x=>x.name===f.name&&x.text)?.text??''
    return {source,level:f.level,name:f.name,text}
  })
  const subclassText=brew?.features?.length?/ Subclass$/:undefined
  return [...from(klass,brew?.features).filter(f=>!(sub&&subclassText?.test(f.name))),...from(sub,own?.features)].sort((a,b)=>a.level-b.level)
}
export const traitsOf=(c:Hero,data:Catalog):Gained[]=>
  (optionBrew(data,c,'species',c.species,'species')?.traits??[]).map(t=>({source:c.species,level:1,name:t.name,text:t.text}))

const counted=/cantrip|prepared|^(?:rages|focus points|sorcery points|channel divinity|wild shape|second wind|favored enemy|weapon mastery|eldritch invocations|unarmored movement)$/i
/** Figures of the class table that are neither spells nor uses: Sneak Attack 3d6, Rage Damage +2. */
export function dials(c:Hero,data:Catalog):[string,string][]{
  return Object.entries(countLevels(c.levels)).flatMap(([k,n])=>
    (optionBrew(data,c,'classes',k,'class')?.resources??[]).filter(r=>!counted.test(r.name)&&!/^(?:\d+|—|-)?$/.test(r.values[n-1]??'')).map((r):[string,string]=>[r.name,r.values[n-1].replace(/^D/,'d')]))
}
