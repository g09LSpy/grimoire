import type {VaultRecord as Row} from '../../sync/vault.ts'
import {escape as e,markdown} from '../../core/journal.ts'
import {secondLookText} from './difficulty.ts'
import {budget,levels,foes,type Foe} from './engine.ts'
import {creatures,foe,type Item} from '../library/data.ts'
// Types only: model.ts itself builds on this file.
import type {Fight as Running,Fighter} from '../combat/model.ts'
import {signed} from '../../homebrew/calc.ts'

/** `placed`: the initiative was typed or rolled, so a 0 stays a 0. */
export type Unit={key:string,name:string,hp:number,temp:number,initiative:number,conditions:string,placed?:boolean}
export type Fight={party:string,round:number,units:Unit[]}
const number=(v:unknown,other:number)=>typeof v==='number'&&Number.isFinite(v)?v:typeof v==='string'&&v.trim()&&Number.isFinite(+v)?+v:other
const text=(v:unknown,other='')=>typeof v==='string'?v:other
/** Takes out what should be a list and is not. */
function onlyLists(x:object,keys:string[]){
  const o=x as Record<string,unknown>
  for(const k of keys)if(k in o&&!Array.isArray(o[k]))delete o[k]
}
/** The stored fight as a copy of its own. What this version does not know stays in it, and damaged parts get usable values. */
export function fightOf(r:Row,rows:Row[]):Running{
  const stored=r.fields.fight,party=levels(rows)
  const c=(stored&&typeof stored==='object'&&!Array.isArray(stored)?structuredClone(stored):{}) as Running
  const units=(Array.isArray(c.units)?c.units:[]).filter(u=>typeof u?.key==='string'&&u.key)
  for(const u of units){
    Object.assign(u,{name:text(u.name,u.key),hp:number(u.hp,foes(r).find(f=>f.id===idOf(u.key))?.hp??0),temp:number(u.temp,0),
      initiative:number(u.initiative,0),conditions:text(u.conditions)})
    onlyLists(u,['timers','checks','once'])
  }
  onlyLists(c,['absent','log'])
  if('turn' in c&&(typeof c.turn!=='string'||!c.turn))delete c.turn
  return {...c,party:text(c.party,party.includes('?')?'':party.join(', ')),round:Math.max(1,Math.trunc(number(c.round,1))),units}
}
const idOf=(key:string)=>key.slice(0,Math.max(0,key.lastIndexOf('#')))
const placed=(u:Unit)=>!!(u.placed||u.initiative)
const friend=(u:Fighter)=>u.is==='hero'||u.is==='guest'&&u.side!=='foe'
/** Highest initiative first, those without one last. Ties as in the Combat tab: by `tie`, then the party, then who was there first. */
export function inOrder(units:Fighter[]){
  const place=(u:Fighter)=>placed(u)?u.initiative:-1e9
  return [...units].sort((a,b)=>place(b)-place(a)||(b.tie??0)-(a.tie??0)||Number(friend(b))-Number(friend(a)))
}
// Older versions knew no turns, but they did count rounds.
const begun=(c:Running)=>!!c.turn||!!c.ended||c.round>1
/** "Round 3, 4 of 6 still standing", or "Not begun". */
export function fightState(c:Running){
  if(!begun(c))return 'Not begun'
  const up=c.units.filter(u=>u.hp>0&&!u.gone).length
  return (c.ended?'Ended in round ':'Round ')+c.round+(c.units.length?', '+up+' of '+c.units.length+' still standing':'')
}
/** The fight after its list of foes has changed. Those who stay keep everything about them, characters and guests always stay. */
export function withRoster(c:Running,list:Foe[]):Running{
  const units:Fighter[]=[...lineUp(list,c.units.filter(u=>!u.is)).units,...c.units.filter(u=>u.is)]
  const next={...c,units},here=new Map(units.map(u=>[u.key,u]))
  if(!c.turn||c.turn==='lair'||here.has(c.turn))return next
  // The one whose turn it was is gone. The turn goes to the next in the old order who is still here and can act, because
  // starting over at the top would give some a second turn. Past the last one a new round begins, as it does in play.
  // With nobody left to act the fight waits to be begun again.
  delete next.turn
  const old=inOrder(c.units),at=old.findIndex(u=>u.key===c.turn)
  for(let i=1;i<=old.length;i++){
    const u=here.get(old[(at+i)%old.length].key)
    if(!u||u.gone||u.hp<=0&&!friend(u))continue
    // What comes back at the start of a turn comes back here too.
    const {reacted:_r,legendary:_l,once:_o,...fresh}=u
    return {...next,turn:u.key,round:c.round+(at+i>=old.length?1:0),units:units.map(x=>x===u?fresh:x)}
  }
  return next
}
export function guidance(list:Foe[],party:string){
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
const health=(u:Fighter)=>u.gone?'Left the fight':u.hp>0?e(u.hp)+' HP + '+e(u.temp):friend(u)?'Down':'Defeated'
const unitRow=(u:Fighter)=>`<div class="row"><strong>${placed(u)?e(u.initiative)+' · ':''}${e(u.name)}</strong>`+
  `${health(u)} ${e(u.conditions)}</div>`
export function combatSummary(r:Row,rows:Row[]){
  const c=fightOf(r,rows),list=foes(r)
  if(!list.length&&!c.units.length)return ''
  return `<section class="panel"><h3>${e(fightState(c))}</h3>${list.length?`<p>${e(guidance(list,c.party))}</p><p><small>${e(secondLookText(list,c.party))}</small></p>`:''}
  <div class="actions"><button type="button" class="primary" data-action="fight" data-id="${e(r.id)}">${begun(c)?'Open in Combat':'Run this fight'}</button></div>
  ${list.map(foeDetails).join('')}
  ${inOrder(c.units).map(unitRow).join('')}</section>`
}
export function combat(r:Row,rows:Row[]){
  const c=fightOf(r,rows)
  return `<details ${foes(r).length?'open':''}><summary>Encounter builder</summary><div class="stack">
  <label>Party levels · one per character<input id="party-levels" value="${e(c.party)}" placeholder="3, 3, 4, 4"></label>
  <input id="find-creature" type="search" aria-label="Find a creature" placeholder="Find a creature by name">
  <select data-choice id="creature" aria-label="Creature"><option>Loading monsters…</option></select>
  <button type="button" id="add-creature" disabled>Add creature</button>
  <strong id="xp-guidance" role="status"></strong>
  <small id="second-look"></small>
  <div id="roster"></div>
  <p><strong id="fight-state">${e(fightState(c))}</strong><br><small>Initiative, turns and hit points are in the Combat tab. Save, then run the fight from there.</small></p>
  </div></details>`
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
/** Rolls for every foe who has no initiative yet. Identical creatures share one roll, as the rules have it. */
export function rollMissing(units:Fighter[],kinds:Foe[],rng=Math.random){
  const rolls=new Map<string,number>()
  for(const u of units)if(!u.is&&!placed(u)){
    const id=idOf(u.key),f:Stats|undefined=kinds.find(x=>x.id===id)
    if(!rolls.has(id))rolls.set(id,1+Math.floor(rng()*20)+(f?.initiative??0))
    u.initiative=rolls.get(id)!
    u.placed=true
  }
}

export function bindCombat(r:Row,rows:Row[]){
  const c=fightOf(r,rows),list=structuredClone(foes(r))
  const q=(id:string)=>document.getElementById(id) as HTMLInputElement
  const picker=q('creature'),add=q('add-creature'),party=q('party-levels')
  let library:Map<string,Item>|undefined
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
  const update=()=>{
    q('xp-guidance').textContent=guidance(list,party.value)
    q('second-look').textContent=secondLookText(list,party.value)
  }
  party.oninput=update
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
      list[i].count=+x.value;update()
    })
    box.querySelectorAll('.row button').forEach((x,i)=>x.addEventListener('click',()=>{list.splice(i,1);refresh()}))
    update();showSources()
  }
  refresh()
  return (v:Record<string,unknown>)=>{
    if(!list.length&&!r.fields.foes&&!r.fields.fight)return
    c.party=party.value.trim()
    if(c.party)budget(c.party)
    v.foes=list
    v.fight=withRoster(c,list)
  }
}
