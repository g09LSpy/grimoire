import type {VaultRecord as Row} from '../../sync/vault.ts'
import {escape as e,markdown} from '../../core/journal.ts'
import {budget,levels,foes,type Foe} from './engine.ts'
import {monsters} from './lists.ts'

type Unit={key:string,name:string,hp:number,temp:number,initiative:number,conditions:string}
type Fight={party:string,round:number,units:Unit[]}
function state(r:Row,rows:Row[]):Fight{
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
const foeDetails=(f:Foe)=>`<details><summary>${f.count} × ${e(f.name)} · ${e(f.hp)} HP</summary>`+
  `<div class="writing">${markdown(String(f.actions))}</div></details>`
const unitRow=(u:Unit)=>`<div class="row"><strong>${e(u.initiative)} · ${e(u.name)}</strong>`+
  `${u.hp?e(u.hp)+' HP + '+e(u.temp):'Defeated'} ${e(u.conditions)}</div>`
export function combatSummary(r:Row,rows:Row[]){
  const c=state(r,rows),list=foes(r)
  if(!list.length)return ''
  return `<section class="panel"><h3>Round ${e(c.round)}</h3><p>${e(guidance(list,c.party))}</p>
  ${list.map(foeDetails).join('')}
  ${c.units.sort((a,b)=>b.initiative-a.initiative).map(unitRow).join('')}</section>`
}
export function combat(r:Row,rows:Row[]){
  const c=state(r,rows)
  return `<details ${foes(r).length?'open':''}><summary>Encounter builder & tracker</summary><div class="stack">
  <label>Party levels · one per character<input id="party-levels" value="${e(c.party)}" placeholder="3, 3, 4, 4"></label>
  <select id="creature" aria-label="Creature"><option>Loading monsters…</option></select>
  <button type="button" id="add-creature" disabled>Add creature</button>
  <strong id="xp-guidance" role="status"></strong>
  <div id="roster"></div>
  <label>Round<input id="round" type="number" min="1" value="${e(c.round)}"></label>
  <button type="button" id="new-round">Next round</button>
  <div id="fighters"></div></div></details>`
}
const rosterRow=(f:Foe)=>`<div class="row"><label>${e(f.name)} ×`+
  `<input type="number" min="1" max="100" required value="${f.count}"></label><button type="button">Remove</button></div>`+
  `<details><summary>Stat block</summary><div class="writing">${markdown(String(f.actions))}</div></details>`
export function bindCombat(r:Row,rows:Row[]){
  const c=state(r,rows),list=structuredClone(foes(r))
  const q=(id:string)=>document.getElementById(id) as HTMLInputElement
  const picker=q('creature'),add=q('add-creature'),party=q('party-levels')
  monsters(rows).then(data=>{
    picker.innerHTML=data.map((f,i)=>`<option value="${i}">${e(f.name)} · ${e(f.xp)} XP</option>`).join('')
    add.disabled=!data.length
    add.onclick=()=>{list.push({...data[+picker.value]});refresh()}
  }).catch(()=>picker.innerHTML='<option>Cannot load monsters</option>')
  const update=()=>q('xp-guidance').textContent=guidance(list,party.value)
  party.oninput=update
  q('new-round').onclick=()=>q('round').stepUp()
  const tracked=new Map(c.units.map(u=>[u.key,u]))
  function track(){
    const units:Unit[]=[],counts=new Map<string,number>()
    for(const f of list)for(let i=0;i<f.count;i++){
      const n=(counts.get(f.id)??0)+1,key=f.id+'#'+n
      counts.set(f.id,n)
      if(!tracked.has(key))tracked.set(key,{key,name:f.name+' '+n,hp:f.hp,temp:0,initiative:0,conditions:''})
      units.push(tracked.get(key)!)
    }
    c.units=units
    const box=q('fighters')
    box.innerHTML=units.map(u=>`<details><summary>${e(u.name)} · ${u.hp?e(u.hp)+' HP':'Defeated'}</summary><div class="form-grid">
      <label>Initiative<input type="number" value="${e(u.initiative)}"></label>
      <label>Hit points<input type="number" min="0" value="${e(u.hp)}"></label>
      <label>Temporary HP<input type="number" min="0" value="${e(u.temp)}"></label>
      <label>Conditions<input value="${e(u.conditions)}"></label></div></details>`).join('')
    box.querySelectorAll('details').forEach((el,i)=>{
      const [init,hp,temp,conditions]=el.querySelectorAll('input')
      el.oninput=()=>{
        Object.assign(units[i],{initiative:+init.value,hp:+hp.value,temp:+temp.value,conditions:conditions.value})
        el.querySelector('summary')!.textContent=units[i].name+' · '+(+hp.value?hp.value+' HP':'Defeated')
      }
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
    update();track()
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
