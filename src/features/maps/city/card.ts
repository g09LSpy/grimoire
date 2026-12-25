// What opens when a house or a landmark in a drawn town is clicked: who lives there, what is inside, and where it leads.
import {escape as e} from '../../../core/journal.ts'
import type {Session} from '../editor/session.ts'
import {rawPoint} from '../editor/camera.ts'
import {change} from '../editor/edits.ts'
import {navigate,save} from '../editor/save.ts'
import type {Hit} from './layer.ts'
import {houseBox,inside,roofs,type House,type Plan,type Stamp} from './plan.ts'
import type {Point} from '../model.ts'

const button=(key:string,name:string,extra='')=>`<button type="button" data-town="${key}" ${extra}>${name}</button>`
const built:Record<string,string>={dome:'Domed house',cone:'Tower',spire:'Spire',flat:'Stone house',gambrel:'Tall house',shed:'Shed'}
const centre=(o:House|Stamp):Point=>{
  if('art' in o)return [o.x,o.y]
  const b=houseBox(o)
  return [(b[0]+b[2])/2,(b[1]+b[3])/2]
}
export function describe(plan:Plan,{kind,item}:Hit){
  const at=centre(item),ward=plan.districts.find(d=>d.name&&inside(at,d.p))?.name
  const sort=kind==='stamp'||item.big?'Landmark':built[roofs[(item as House).b[0][6]]]??((item as House).b[0][5]<14?'Outbuilding':'House')
  return {title:item.name||sort,under:[item.name&&sort!=='House'?sort:'',ward].filter(Boolean).join(' · ')}
}
const find=(plan:Plan,id:string):Hit|undefined=>{
  const house=plan.houses.find(h=>h.id===id)
  if(house)return {kind:'house',item:house}
  const stamp=plan.stamps.find(s=>s.id===id)
  return stamp&&{kind:'stamp',item:stamp}
}
/** The plan with one house or landmark changed, or taken away. */
export function withPlace(plan:Plan,id:string,patch?:Partial<House&Stamp>):Plan{
  const each=<T extends {id:string}>(list:T[])=>list.some(o=>o.id===id)?list.flatMap(o=>o.id!==id?[o]:patch?[{...o,...patch}]:[]):list
  return {...plan,houses:each(plan.houses),stamps:each(plan.stamps)}
}

export function installHouses(ed:Session){
  const {stage}=ed,card=document.createElement('section')
  card.className='map-card town-card';card.hidden=true
  card.setAttribute('aria-live','polite')
  let open='',editing=false,last:House|Stamp|undefined
  // The stage takes every press to draw or to drag. What happens on the card stays there.
  for(const name of ['pointerdown','pointermove','pointerup','wheel','dblclick','contextmenu','keydown'])card.addEventListener(name,ev=>ev.stopPropagation())
  stage.append(card)

  function show(id:string,edit=false){
    const plan=ed.chart.city,hit=plan&&find(plan,id)
    open=hit?id:'';editing=edit&&!!hit;last=hit?.item
    ed.canvas.choose(hit?[id]:[])
    card.hidden=!hit
    if(!hit)return
    const {item}=hit,{title,under}=describe(plan,hit),{index,records}=ed.atlas,linked=index.get(item.link??''),record=records.find(r=>r.id===item.entityId)
    if(edit){
      const look=hit.kind==='house'?plan.looks[(item as House).d??'']??Object.values(plan.looks)[0]:undefined
      card.innerHTML=`<header><strong>Change ${e(title)}</strong>${button('shut','×','aria-label="Close"')}</header>
        <label>Name<input data-f="name" maxlength="200" value="${e(item.name??'')}" placeholder="Nobody knows yet"></label>
        <label>For players<textarea data-f="info" rows="2">${e(item.info??'')}</textarea></label>
        <label>DM notes<textarea data-f="note" rows="3">${e(item.note??'')}</textarea></label>
        <label>Inside map<select data-f="link"><option value="">None</option>${[...ed.children,...linked&&!ed.children.includes(linked)?[linked]:[]].map(m=>`<option value="${e(m.id)}" ${m.id===item.link?'selected':''}>${e(m.title)}</option>`).join('')}</select></label>
        <label><input data-f="big" type="checkbox" ${(hit.kind==='stamp'?item.big!==false:item.big)?'checked':''}>Landmark: name it from further away</label>
        <label><input data-f="dm" type="checkbox" ${item.dm?'checked':''}>Players do not get to know what this is</label>
        ${look?`<div class="town-colours" role="group" aria-label="Roof colour">${look.roofs.map((c,i)=>button('roof',' ',`data-value="${i}" style="background:${e(c)}" aria-label="Roof colour ${i+1}"`)).join('')}</div>`:''}
        <div class="actions">${button('done','Done')}${button('remove',hit.kind==='house'?'Remove house':'Remove landmark')}</div>`
      card.querySelector<HTMLInputElement>('[data-f=name]')!.focus()
      return
    }
    const line=(name:string,text?:string)=>text?`<p><small>${name}</small> ${e(text)}</p>`:''
    card.innerHTML=`<header><strong>${e(title)}</strong><small>${e([under,item.dm?'DM only':''].filter(Boolean).join(' · '))}</small>${button('shut','×','aria-label="Close"')}</header>
      ${line('For players',item.info)}${line('DM notes',item.note)}${item.info||item.note||item.name?'':'<p>Nobody has written about this house yet.</p>'}
      <div class="actions">${linked?button('enter','Enter · '+e(linked.title)):button('inside','Make an inside map')}
      ${record?button('record','Open · '+e(record.title)):''}${button('edit',item.name?'Change':'Name this house')}</div>`
  }
  // Whatever leaves a field is kept at once, so no way out of the card can lose it.
  function keep(){
    const plan=ed.chart.city,now=plan&&editing?find(plan,open):undefined
    if(!plan||!now)return
    const patch:Record<string,unknown>={},before=now.item as unknown as Record<string,unknown>
    for(const f of card.querySelectorAll<HTMLInputElement>('[data-f]')){
      const name=f.dataset.f!
      // A landmark is named from afar unless that is turned off, a house only when it is turned on.
      patch[name]=f.type!=='checkbox'?f.value.trim()||undefined:name==='big'&&now.kind==='stamp'?f.checked?undefined:false:f.checked||undefined
    }
    if(now.kind==='stamp'&&before.big===true&&patch.big===undefined)patch.big=true
    if(!Object.keys(patch).some(k=>patch[k]!==before[k]))return
    // A house with a story of its own stays when its street is built again.
    const city=withPlace(plan,open,{...patch,...now.kind==='house'?{keep:true}:{}} as Partial<House&Stamp>)
    last=find(city,open)?.item
    change(ed,{city},'Change '+(patch.name??'a house'))
  }
  card.onchange=ev=>{ev.stopPropagation();keep()}
  /** After undo, redo or any other change of the map. */
  function refresh(){
    if(!open)return
    const item=ed.chart.city&&find(ed.chart.city,open)?.item
    if(item!==last)show(item?open:'',editing)
  }
  card.onclick=ev=>{
    const b=(ev.target as Element).closest<HTMLElement>('[data-town]'),plan=ed.chart.city
    ev.stopPropagation()
    if(!b||!plan||!open)return
    const item=find(plan,open)?.item,id=open
    if(!item)return show('')
    const run:Record<string,()=>void>={
      shut:()=>show(''),edit:()=>show(id,true),done(){keep();show(id)},
      roof(){keep();change(ed,{city:withPlace(ed.chart.city!,id,{c:Number(b.dataset.value),keep:true})},'Change a roof')},
      remove(){change(ed,{city:withPlace(ed.chart.city!,id)},'Remove a house')},
      enter:()=>navigate(ed,item.link!),record(){const r=ed.atlas.records.find(r=>r.id===item.entityId);if(r)ed.host.show(r)},
      inside:()=>{void save(ed,'inside',id).catch(ed.fail)}
    }
    run[b.dataset.town!]?.()
  }
  card.onkeydown=ev=>{
    if(ev.key==='Escape'){keep();show('');stage.focus()}
    // Save works from inside a field too. Undo there is that of the field.
    if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='s'){ev.preventDefault();keep();void save(ed,'save').catch(ed.fail)}
  }
  const at=(ev:PointerEvent|MouseEvent)=>ed.canvas.place(rawPoint(ed,ev.clientX,ev.clientY),.6)
  // A press that does not move, on nothing that is drawn by hand, is for the town below it.
  let press:[number,number]|undefined
  stage.addEventListener('pointerdown',ev=>{press=ev.button||!ed.chart.city||!['select','pan'].includes(ed.tool.value)?undefined:[ev.clientX,ev.clientY]},true)
  stage.addEventListener('pointerup',ev=>{
    if(!press||Math.hypot(ev.clientX-press[0],ev.clientY-press[1])>5||ev.target instanceof Element&&card.contains(ev.target))return
    press=undefined
    if(ed.tool.value==='select'&&ed.stroke.hit)return show('')
    if(editing)keep()
    show(at(ev)?.item.id??'')
  })
  stage.addEventListener('dblclick',ev=>{const item=ed.chart.city&&at(ev)?.item;if(item?.link&&ed.atlas.index.has(item.link))navigate(ed,item.link)})
  stage.addEventListener('pointermove',ev=>{
    if(!ed.chart.city||ed.stroke.pan||ed.stroke.pointer!==-1||!['select','pan'].includes(ed.tool.value)||card.contains(ev.target as Element))return
    ed.stage.querySelector('svg')!.style.cursor=at(ev)?'pointer':ed.tool.value==='pan'?'grab':'crosshair'
  })
  return {show,refresh}
}
