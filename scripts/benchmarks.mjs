// Measures the SRD 5.2.1 monsters and spells for src/homebrew/estimate.ts. The SRD has no table for building
// monsters, so typical values are derived here from its 330 stat blocks and from nothing else.
// Run `node scripts/benchmarks.mjs` after changing the rules data or how estimate.ts reads a monster. A change to the
// spells needs a second run, because the damage of spellcasters is read through the file this writes.
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {average} from '../src/homebrew/calc.ts'
import {parseSpell} from '../src/homebrew/spell-text.ts'
import {fromOfficial} from '../src/homebrew/convert.ts'
import {challenges} from '../src/homebrew/schema.ts'
import {facts,flags,place} from '../src/homebrew/estimate.ts'

const rules=name=>JSON.parse(readFileSync(new URL('../src/data/rules/'+name+'.json',import.meta.url)))
const target=new URL('../src/homebrew/benchmarks.ts',import.meta.url)
export const measure=()=>rules('monsters').map(row=>{
  const {brew}=fromOfficial('monsters',row)
  return {title:row.title,brew,facts:facts(brew),at:challenges.indexOf(brew.cr)}
})

// ---- Typical values: the median of each rating, smoothed over its neighbours and never falling.
const median=all=>{const s=[...all].sort((a,b)=>a-b);return (s[(s.length-1)>>1]+s[s.length>>1])/2}
const sum=(all,of)=>all.reduce((n,x,i)=>n+of(x,i),0)
function curve(rows,value,logs){
  const into=logs?n=>Math.log(n+1):n=>n,out=logs?n=>Math.exp(n)-1:n=>n
  const points=challenges.flatMap((_,at)=>{
    const all=rows.filter(r=>r.at===at).map(value).filter(n=>n!==undefined)
    return all.length?[{at,y:into(median(all)),weight:Math.sqrt(all.length)}]:[]
  })
  let floor=-Infinity
  return challenges.map((_,at)=>{
    // Wider where the SRD has few monsters, or none, as at CR 18 and from 25 to 29.
    let reach=1.6,near
    for(;;reach*=1.3){
      near=points.map(p=>p.weight*Math.exp(-(((p.at-at)/reach)**2)/2))
      if(near.filter(w=>w>0.2).length>=3||reach>9)break
    }
    const all=sum(near,w=>w),x=sum(points,(p,i)=>near[i]*p.at)/all,y=sum(points,(p,i)=>near[i]*p.y)/all
    const slope=sum(points,(p,i)=>near[i]*(p.at-x)*(p.y-y))/sum(points,(p,i)=>near[i]*(p.at-x)**2)
    floor=Math.max(floor,y+slope*(at-x))
    return Math.round(Math.max(0,out(floor))*10)/10
  })
}
/** Least squares. The small penalty keeps rare traits from being read as more than a hint. */
function fit(rows,answers,penalty=3){
  const n=rows[0].length,a=Array.from({length:n},(_,i)=>[...Array.from({length:n},(_,j)=>sum(rows,r=>r[i]*r[j])+(i===j&&i>2?penalty:0)),
    sum(rows,(r,k)=>r[i]*answers[k])])
  for(let i=0;i<n;i++){
    const pivot=a.reduce((best,r,k)=>k>=i&&Math.abs(r[i])>Math.abs(a[best][i])?k:best,i)
    ;[a[i],a[pivot]]=[a[pivot],a[i]]
    for(let r=0;r<n;r++)if(r!==i){
      const f=a[r][i]/a[i][i]
      for(let c=i;c<=n;c++)a[r][c]-=f*a[i][c]
    }
  }
  return a.map((r,i)=>Math.round(r[n]/r[i]*1000)/1000)
}
export function build(rows){
  const table={ac:curve(rows,r=>r.facts.ac),hp:curve(rows,r=>r.facts.hp,true),attack:curve(rows,r=>r.facts.offence.attack),
    dc:curve(rows,r=>r.facts.offence.dc),damage:curve(rows,r=>r.facts.offence.damage,true)}
  const usable=rows.map(r=>({r,p:place(r.facts,{table})})).filter(({p})=>p.defence!==undefined&&p.offence!==undefined)
  const [base,defence,offence,conditions,reactions,pack,burst]=
    fit(usable.map(({r,p})=>[1,p.defence,p.offence,...flags(r.facts)]),usable.map(({r})=>r.at))
  return {table,fit:{base,defence,offence,conditions,reactions,pack,burst}}
}

// ---- Spells: name|level|damage|more for each higher slot|area|half on a success. A name alone deals no damage.
const shots={two:2,three:3,four:4}
// They hurt the caster or someone who travels badly, or need more than one casting to matter.
const harmless=['Alter Self','Dimension Door','Meld into Stone','Teleport','Fire Shield','Storm of Vengeance']
const oneTarget=['Befuddlement','Disintegrate','Heat Metal','Sacred Flame'],manyTargets=['Chain Lightning','Spirit Guardians']
function spellRow({title,body}){
  const spell=parseSpell(body),text=(spell.text??'').replace(/an extra \d+d\d+/g,''),higher=spell.higher??''
  const hit=/\b(?:takes?|taking|deals|base damage is) (?:Force |Fire |Psychic )?(?:damage equal to )?(\d+d\d+(?: \+ \d+)?)(?: \w+)?(?: damage)?(?: and (?:another )?(\d+d\d+) \w+ damage)?/.exec(text)
  if(!/^(?:Bonus )?Action$/.test(spell.casting?.unit)||harmless.includes(title)||!hit||!/damage/.test(text.slice(hit.index,hit.index+hit[0].length+12)))return title
  const count=shots[/\b(two|three|four) (?:fiery rays|glowing darts)/.exec(text)?.[1]]??1,one=average(hit[1])
  const more=/(\d+)d(\d+) for each spell slot/.exec(higher)
  const step=/one (?:additional|more) (?:ray|dart)/.test(higher)?one:more?more[1]*(+more[2]+1)/2*(/both|and the Radiant/i.test(higher)?2:1):0
  const area=manyTargets.includes(title)||(!spell.attack&&!oneTarget.includes(title)&&/(?:each|any) creature|creatures? (?:in|within)|a creature (?:that|makes|takes)|Cone|Cube|Cylinder/.test(text))
  return [title,spell.level,(one+(hit[2]?average(hit[2]):0))*count,step,Number(area),Number(/half (?:as much|damage)/i.test(text))].join('|')
}
export function generate(){
  const {table,fit}=build(measure()),row=([key,all])=>'    '+key+':['+all.join(',')+']'
  const lines=[]
  for(const spell of rules('spells').map(spellRow)){
    if(lines.length&&lines.at(-1).length+spell.length<118)lines[lines.length-1]+=';'+spell
    else lines.push(spell)
  }
  return `// Generated by scripts/benchmarks.mjs from the 330 monsters and the spells of SRD 5.2.1 (CC BY 4.0). Do not edit by hand.
// These are measurements, not rules: the SRD has no such table. CR 18 and 25 to 29 have no monsters and are interpolated.
import type {Bench} from './estimate.ts'

/** One value for each entry of \`challenges\`, CR 0 to 30. */
export const bench:Bench={
  table:{
${Object.entries(table).map(row).join(',\n')}
  },
  fit:{${Object.entries(fit).map(([k,v])=>k+':'+v).join(',')}}
}
/** name|level|damage|more for each higher slot|hits an area|half on a success. A name alone deals no damage. */
export const spells=[
${lines.map(l=>'  '+JSON.stringify(l)).join(',\n')}
].join(';')
`
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  writeFileSync(target,generate())
  console.log('Wrote src/homebrew/benchmarks.ts')
}
