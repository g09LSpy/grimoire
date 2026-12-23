import type {VaultRecord as Row} from '../../sync/vault.ts'
import {escape as e,markdown} from '../../core/journal.ts'
import {budget,levels,foes,type Foe} from './engine.ts'
import {conditionItems,creatures,foe,type Item} from '../library/data.ts'
import {signed} from '../../homebrew/calc.ts'

/** `placed`: the initiative was typed or rolled, so a 0 stays a 0. */
export type Unit={key:string,name:string,hp:number,temp:number,initiative:number,conditions:string,placed?:boolean}
export type Fight={party:string,round:number,units:Unit[]}
export function fightOf(r:Row,rows:Row[]):Fight{
  const c=r.fields.fight as Fight
  const party=levels(rows)
  return {
    party:typeof c?.party==='string'?c.party:party.includes('?')?'':party.join(', '),
    round:c?.round??1,
    units:Array.isArray(c?.units)?structuredClone(c.units).filter(x=>x?.key):[]
  }
}
function guidance(list:Foe[],party:string){
  const xp=list.reduce((s,f)=>s+f.xp*f.count,0)
  const base=xp+' XP · '
  if(!party)return base+'Enter party levels for difficulty guidance.'
  try{
    const b=budget(party),labels=['Low','Moderate','High']
    const budgets=labels.map((v,i)=>v+' '+b[i]).join(' / ')
    return base+(labels[b.findIndex(cost=>xp<=cost)]||'Above high')+' · '+budgets+' (SRD 5.2.1 budgets)'
  }catch{return base+'Check party levels.'}
}
// Encounters saved before 0.8 hold no Armor Class or initiative bonus.
type Stats=Foe&{ac?:number,initiative?:number}
const statsOf=(f:Stats)=>[typeof f.ac==='number'?'AC '+f.ac:'',typeof f.initiative==='number'?'Initiative '+signed(f.initiative):'',
  f.xp+' XP'].filter(Boolean).join(' · ')
const foeDetails=(f:Foe)=>`<details><summary>${f.count} × ${e(f.name)} · ${e(f.hp)} HP · ${e(statsOf(f))}</summary>`+
  `<div class="writing">${markdown(String(f.actions))}</div></details>`
const unitRow=(u:Unit)=>`<div class="row"><strong>${e(u.initiative)} · ${e(u.name)}</strong>`+
  `${u.hp?e(u.hp)+' HP + '+e(u.temp):'Defeated'} ${e(u.conditions)}</div>`
export function combatSummary(r:Row,rows:Row[]){
  const c=fightOf(r,rows),list=foes(r)
  if(!list.length)return ''
  return `<section class="panel"><h3>Round ${e(c.round)}</h3><p>${e(guidance(list,c.party))}</p>
  ${list.map(foeDetails).join('')}
  ${c.units.sort((a,b)=>b.initiative-a.initiative).map(unitRow).join('')}</section>`
}
export function combat(r:Row,rows:Row[]){
  const c=fightOf(r,rows)
  return `<details ${foes(r).length?'open':''}><summary>Encounter builder & tracker</summary><div class="stack">
  <label>Party levels · one per character<input id="party-levels" value="${e(c.party)}" placeholder="3, 3, 4, 4"></label>
  <input id="find-creature" type="search" aria-label="Find a creature" placeholder="Find a creature by name">
  <select data-choice id="creature" aria-label="Creature"><option>Loading monsters…</option></select>
  <button type="button" id="add-creature" disabled>Add creature</button>
  <strong id="xp-guidance" role="status"></strong>
  <div id="roster"></div>
  <label>Round<input id="round" type="number" min="1" value="${e(c.round)}"></label>
  <div class="actions"><button type="button" id="new-round">Next round</button>
  <button type="button" id="roll-initiative">Roll missing initiative</button></div>
  <div id="fighters"></div></div></details>`
}
const rosterRow=(f:Foe)=>`<div class="row"><label>${e(f.name)} ×`+
  `<input type="number" min="1" max="100" required value="${f.count}"></label><button type="button">Remove</button></div>`+
  `<small>${e(f.hp+' HP · '+statsOf(f))}</small><div data-source></div><details><summary>Stat block</summary><div class="writing">${markdown(String(f.actions))}</div></details>`

/** What the library says now, when it differs from the copy in the encounter. Details an old copy never had do not count. */
export function changedSource(f:Foe,source?:Item){
  if(!source)return
  const now=foe(source) as Record<string,unknown>,kept=f as unknown as Record<string,unknown>
  return Object.keys(now).some(k=>k!=='count'&&k in kept&&now[k]!==kept[k])?{...now,count:f.count} as Foe:undefined
}
/** Conditions named in the free text, for looking up their rules. */
export function namedConditions(text:string,all:Item[]){
  const words=text.toLowerCase().split(/[,;/]+/).map(s=>s.trim())
  return all.filter(x=>words.some(w=>w===x.title.toLowerCase()||w.startsWith(x.title.toLowerCase()+' ')))
}
/** One fighter for every creature of the list, with the kind it belongs to. Known fighters stay as they are. */
export function lineUp(list:Foe[],known:Iterable<Unit>){
  const tracked=new Map([...known].map(u=>[u.key,u])),units:Unit[]=[],kinds:Stats[]=[],counts=new Map<string,number>()
  for(const f of list)for(let i=0;i<f.count;i++){
    const n=(counts.get(f.id)??0)+1,key=f.id+'#'+n
    counts.set(f.id,n)
    units.push(tracked.get(key)??{key,name:f.name+' '+n,hp:f.hp,temp:0,initiative:0,conditions:''})
    kinds.push(f)
  }
  return {units,kinds}
}
/** Rolls for everyone who has no initiative yet. */
export function rollMissing(units:Unit[],kinds:Foe[],rng=Math.random){
  for(const u of units)if(!u.initiative&&!u.placed){
    const f:Stats|undefined=kinds.find(x=>u.key.startsWith(x.id+'#'))
    u.initiative=1+Math.floor(rng()*20)+(f?.initiative??0)
    u.placed=true
  }
}
const conditionRules=(text:string,all:Item[])=>namedConditions(text,all)
  .map(x=>`<details><summary>${e(x.title)} · rules</summary><div class="writing">${markdown(x.body)}</div></details>`).join('')

export function bindCombat(r:Row,rows:Row[]){
  const c=fightOf(r,rows),list=structuredClone(foes(r))
  const q=(id:string)=>document.getElementById(id) as HTMLInputElement
  const picker=q('creature'),add=q('add-creature'),party=q('party-levels')
  let library:Map<string,Item>|undefined,conditions:Item[]=[]
  creatures(rows).then(data=>{
    library=new Map(data.map(x=>[x.id,x]))
    const fill=()=>{
      const query=q('find-creature').value.trim().toLowerCase()
      const found=data.filter(x=>x.title.toLowerCase().includes(query))
      picker.innerHTML=found.map(x=>`<option value="${e(x.id)}">${e(x.title)} · ${e(Number(x.xp)||0)} XP`+
        `${x.custom?' · Homebrew':''}</option>`).join('')||'<option value="">No matching creature</option>'
      add.disabled=!found.length
    }
    q('find-creature').oninput=fill
    fill()
    add.onclick=()=>{list.push(foe(library!.get(picker.value)!));refresh()}
    showSources()
  }).catch(()=>picker.innerHTML='<option>Cannot load monsters</option>')
  conditionItems(rows).then(all=>{conditions=all;track()}).catch(()=>{})
  const update=()=>q('xp-guidance').textContent=guidance(list,party.value)
  party.oninput=update
  q('new-round').onclick=()=>q('round').stepUp()
  q('roll-initiative').onclick=()=>{
    rollMissing(c.units,list)
    track()
  }
  const tracked=new Map(c.units.map(u=>[u.key,u]))
  function track(){
    const {units,kinds}=lineUp(list,tracked.values())
    // Somebody removed by a smaller count comes back as they were.
    for(const u of units)tracked.set(u.key,u)
    c.units=units
    const box=q('fighters')
    const opened=new Set([...box.querySelectorAll('details[data-unit]')].flatMap(d=>(d as HTMLDetailsElement).open?[(d as HTMLElement).dataset.unit]:[]))
    const headline=(u:Unit,f:Stats)=>(u.placed||u.initiative?u.initiative+' · ':'')+u.name+' · '+(typeof f.ac==='number'?'AC '+f.ac+' · ':'')+(u.hp?u.hp+' HP':'Defeated')
    const bonus=(f:Stats)=>typeof f.initiative==='number'?' (bonus '+signed(f.initiative)+')':''
    const choices='<option value="">Choose…</option>'+conditions.map(x=>`<option>${e(x.title)}</option>`).join('')
    box.innerHTML=units.map((u,i)=>`<details data-unit="${e(u.key)}"${opened.has(u.key)?' open':''}><summary>${e(headline(u,kinds[i]))}</summary>
      <div class="form-grid">
      <label>Initiative${bonus(kinds[i])}<input type="number" value="${e(u.initiative)}"></label>
      <label>Hit points<input type="number" min="0" value="${e(u.hp)}"></label>
      <label>Temporary HP<input type="number" min="0" value="${e(u.temp)}"></label>
      <label>Conditions<input value="${e(u.conditions)}"></label>
      <label>Add condition<select>${choices}</select></label></div><div data-rules>${conditionRules(u.conditions,conditions)}</div></details>`).join('')
    box.querySelectorAll<HTMLElement>('details[data-unit]').forEach((el,i)=>{
      const [init,hp,temp,state]=el.querySelectorAll('input')
      const pick=el.querySelector('select')!
      el.oninput=ev=>{
        // An emptied field waits for a roll again.
        if(ev.target===init)units[i].placed=init.value.trim()!==''
        if(pick.value){
          const now=state.value.split(',').map(s=>s.trim()).filter(Boolean)
          state.value=[...new Set([...now,pick.value])].join(', ')
          pick.value=''
        }
        Object.assign(units[i],{initiative:+init.value,hp:+hp.value,temp:+temp.value,conditions:state.value})
        el.querySelector('summary')!.textContent=headline(units[i],kinds[i])
        el.querySelector('[data-rules]')!.innerHTML=conditionRules(state.value,conditions)
      }
    })
    // Shown in turn order. The saved list keeps its own order, which numbers the fighters.
    const rows=[...box.children]
    units.map((u,i)=>({u,row:rows[i]})).sort((a,b)=>b.u.initiative-a.u.initiative).forEach(({row})=>box.append(row))
  }
  // An edited or deleted library entry is only pointed out. The copy changes when the DM asks for it.
  function showSources(){
    if(!library)return
    q('roster').querySelectorAll('[data-source]').forEach((el,i)=>{
      const f=list[i],now=changedSource(f,library!.get(f.id))
      el.innerHTML=now?'<small>The library entry has changed since it was added.</small> <button type="button">Use the new version</button>'
        :library!.has(f.id)?'':'<small>No longer in the library. This copy keeps working.</small>'
      const button=el.querySelector('button')
      if(button)button.onclick=()=>{list[i]=now!;refresh()}
    })
  }
  function refresh(){
    const box=q('roster')
    box.innerHTML=list.map(rosterRow).join('')
    box.querySelectorAll('input').forEach((x,i)=>x.oninput=()=>{
      if(!x.validity.valid)return
      list[i].count=+x.value;update();track()
    })
    box.querySelectorAll('.row button').forEach((x,i)=>x.addEventListener('click',()=>{list.splice(i,1);refresh()}))
    update();track();showSources()
  }
  refresh()
  return (v:Record<string,unknown>)=>{
    if(!list.length&&!r.fields.foes)return
    c.round=+q('round').value||1
    c.party=party.value.trim()
    if(c.party)budget(c.party)
    v.foes=list
    v.fight=c
  }
}
