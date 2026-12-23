// The page of one character: who it is, what the DM needs to know, and the trackers to use at the table.
import {escape as e,markdown} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {credit,icon,waxSeal} from '../../ui/components.ts'
import {statusBadge} from '../campaign/status.ts'
import {pictureOf,plateOf} from '../campaign/ui.ts'
import {abilities as A,skills,subclassIn} from './engine.ts'
import {choices,made,openChoices} from './choices.ts'
import {act,face,health,vitals} from './company-view.ts'
import {dials,featuresOf,traitsOf,type Gained} from './features.ts'
import {hookFields,lightWords} from './hooks-view.ts'
import {gearLedger} from './inventory.ts'
import {list} from './lists.ts'
import {callingOf,memberOf,plateFor,readyFor,withParty,type Member} from './overview.ts'
import {sheetPaper} from './sheet.ts'
import {alwaysReady,spellPlan} from './spell-plan.ts'
import type {Builder} from './state.ts'
import {weapon} from './steps/equipment.ts'
import {trackerPanel} from './tracker-panel.ts'
import {plus} from './ui.ts'

const said=(title:string,body:string,cls='',id='')=>body.trim()?`<section class="said ${cls}"${id?` id="${id}"`:''}><h3>${title}</h3>${body}</section>`:''
const prose=(text:string)=>text.trim()?`<div class="writing">${markdown(text)}</div>`:''

/** The line of numbers, redrawn with every change at the table. */
export function numbers(m:Member){
  const {d}=m
  const one=(label:string,v:unknown)=>`<div><dt>${label}</dt><dd>${e(v)}</dd></div>`
  return `${health(m)}${vitals(m)}<dl class="lesser">${one('Initiative',plus(d.initiative))}${one('Speed',d.speed+' ft.')}${one('Proficiency',plus(d.pb))}${
    m.hero.weapon?one('Attack',plus(d.attack)):''}${d.casters.map(c=>one((d.casters.length>1?c.name+' ':'Spell ')+'DC',c.dc+' ('+plus(c.attack)+')')).join('')}</dl>`
}
export function abilityRow({hero:h,d}:Member){
  return `<ul class="six">${A.map((a,i)=>`<li><small>${a}</small><strong>${plus(d.mods[a])}</strong><span>${h.scores[i]+h.bonus[i]}</span><em${d.saves[a]>d.mods[a]?' class="trained"':''} title="Saving throw">Save ${plus(d.saves[a])}</em></li>`).join('')}</ul>`
}
const skillList=({hero:h,d}:Member)=>`<ul class="skills">${Object.entries(skills).map(([s,a])=>
  `<li class="${h.expertise.includes(s)?'expert':h.proficient.includes(s)?'trained':''}"><span>${s} <small>${a}</small>${h.expertise.includes(s)?'<span class="sr"> Expertise</span>':h.proficient.includes(s)?'<span class="sr"> proficient</span>':''}</span><b>${plus(d.skills[s])}</b></li>`).join('')}</ul>`

export const featureList=(list:Gained[],picks:(f:Gained)=>string=()=>'')=>list.map(f=>{
  const pick=picks(f),head=`<b>${e(f.name)}</b>${pick?` <span class="picked">${e(pick)}</span>`:''} <small>${e(f.source)} ${f.level}</small>`
  return f.text?`<details class="rule" data-open="feature/${e(f.source+'/'+f.level+'/'+f.name)}"><summary>${head}</summary><div class="writing">${markdown(f.text)}</div></details>`:`<p class="rule">${head}</p>`
}).join('')

function features(b:Builder){
  const c=b.hero,all=choices(c,b.data)
  // What was chosen stands with the feature that gave it: of two of that name, the last one at or before that level.
  const chosen=(list:Gained[],source:string)=>(f:Gained)=>all.filter(x=>x.source===source&&x.name===f.name&&!x.auto&&x.kind!=='subclass'&&!x.id.includes('>')&&
    list.findLast(g=>g.name===x.name&&g.level<=x.at)===f).flatMap(x=>made(c,x).map(p=>p==='Ability Score Improvement'?raise(x.id):p)).filter(Boolean).join(', ')
  const raise=(id:string)=>all.filter(x=>x.id.startsWith(id+'>')&&x.kind==='raise').flatMap(x=>made(c,x)).map(a=>a+' +1').join(', ').replace(/^(\w+) \+1, \1 \+1$/,'$1 +2')
  const listed=(list:Gained[],source:string)=>featureList(list,chosen(list,source))
  const classes=[...new Set(c.levels)].map(k=>listed(featuresOf(c,b.data,k),k)).join('')
  const feats=c.feats.filter(f=>f!=='Ability Score Improvement').map(name=>{
    const body=list(b.data,c,'feats').find(f=>f.title===name)?.body??list(b.data,c,'feats').find(f=>f.title===name.replace(/ \(.+\)$/,''))?.body??''
    return {source:'Feat',level:0,name,text:body}
  })
  const words=[c.features,...c.brew.filter(r=>r.group==='features').map(r=>'**'+r.title+'.** '+r.body)].filter(Boolean).join('\n\n')
  const figures=dials(c,b.data).map(([k,v])=>`<span class="badge">${e(k)} ${e(v)}</span>`).join('')
  return (figures?`<p class="line">${figures}</p>`:'')+classes+listed(traitsOf(c,b.data),c.species).replaceAll(' 1</small>','</small>')+
    featureList(feats).replaceAll('Feat 0</small>','Feat</small>')+prose(words)
}

function spells(b:Builder){
  const c=b.hero,ready=new Map(alwaysReady(c,b.data).map(x=>[x.spell,x.source])),rows=list(b.data,c,'spells')
  const titles=[...new Set([...ready.keys(),...c.spells])]
  if(!titles.length)return ''
  const levels=new Map<number,string[]>()
  for(const title of titles.sort((x,y)=>x.localeCompare(y))){
    const s=rows.find(r=>r.title===title),n=s?.level??99
    const marks=[ready.get(title)?'always ready, '+ready.get(title):'',s?.ritual?'Ritual':'',s?.concentration?'Concentration':''].filter(Boolean).join(' · ')
    levels.set(n,[...levels.get(n)??[],`<details class="rule" data-open="spell/${e(title)}"><summary><b>${e(title)}</b>${marks?` <small>${e(marks)}</small>`:''}</summary><div class="writing">${markdown(String(s?.body??'Not in this library.'))}</div></details>`])
  }
  const plan=spellPlan(c,b.data).map(p=>`${p.klass}: ${p.prepares?`prepares ${p.prepares} a day from the book`:`${p.spells?.max??0} prepared`}, up to level ${p.top}.`).join(' ')
  return (plan?`<p class="hint">${e(plan)}</p>`:'')+[...levels].sort((a,b)=>a[0]-b[0]).map(([n,l])=>`<h4>${n===0?'Cantrips':n===99?'Others':'Level '+n}</h4>${l.join('')}`).join('')
}

function story(h:Builder['hero'],r:Row){
  const parts=hookFields.filter(([k])=>k!=='secrets').map(([k,label])=>h[k].trim()?`<section class="said"><h4>${label}</h4>${prose(h[k])}</section>`:'').join('')
  return `<p class="hint">${e(lightWords(h.spotlight))}.</p><div class="play">${parts}</div>${h.secrets.trim()?`<section class="said sealed private">${waxSeal('S')}<div><h4>DM secrets</h4>${prose(h.secrets)}</div></section>`:''}
    <div class="actions">${act('to-hooks',icon('edit')+'Hooks and goals')}</div>${r.body.trim()?`<section class="said"><h4>Backstory</h4>${prose(r.body)}</section>`:''}`
}

export function pageView(b:Builder){
  const r=b.existing!,m=memberOf(r)
  if(!m)return `<div class="hero-page"><div class="page-top">${act('back',icon('back')+'The company','quiet')}</div><p>This sheet cannot be read. Its history may hold a version that can.</p>${act('notes:'+r.id,'Full entry and history')}</div>`
  const h=b.hero,own=pictureOf(r)&&!plateOf(r),plate=own?undefined:plateFor(r)
  const open=openChoices(h,b.data).length,ready=readyFor(h),with_=withParty(r),level=h.levels.length
  const gear=[h.armor==='Unarmored'?'':h.armor,h.shield?h.shieldItem||'Shield':''].filter(Boolean).join(', ')
  const more=[['Player',h.player],['Background',h.background],['Languages',h.languages],['Weapon mastery',h.mastery],['Movement',h.movement],['Defences',h.defenses],['Attuned',h.attuned],['Experience',h.progress],['Resources',h.resources]]
    .filter(([,v])=>v.trim()).map(([k,v])=>`<div><dt>${k}</dt><dd>${e(v)}</dd></div>`).join('')
  return `<div class="hero-page person-page"><div class="page-top">${act('back',icon('back')+'The company','quiet')}
      <span class="actions">${level<20?act('level-up:'+r.id,icon('plus')+'Level up',ready?'primary':''):''}${act('edit:'+r.id,icon('edit')+'Edit')}${act('print','Print')}${act('export','Export')}</span></div>
    <div class="sitter"><figure class="plate-block"><div class="plate">${face(r)}</div><figcaption class="credit">${plate?credit(plate):''}</figcaption></figure>
      <div class="face-tools">${act('face','Change the portrait')}</div>
      <div class="face-tools">${`<button type="button" data-hero="company:${e(r.id)}" aria-pressed="${with_}">${with_?'Travels with the party':'Not with the party'}</button>`}</div></div>
    <article><header><p class="eyebrow">${e(['Level '+level,h.species,h.type==='PC'?'':h.type].filter(Boolean).join(' · '))}</p><h2 tabindex="-1">${e(r.title||'Unnamed adventurer')}</h2>
        <p class="kind">${e(callingOf(h,k=>subclassIn(h,k)))}</p>${statusBadge(r.tags)}</header>
      ${ready?`<p class="call">The Experience Points are enough for level ${ready}. ${act('level-up:'+r.id,'Level up','primary')}</p>`:''}
      ${open?`<p class="call">${open===1?'One choice is':open+' choices are'} still open. ${act('choices:'+r.id,'Choose now')}</p>`:''}
      <div class="figures" id="numbers">${numbers(m)}</div>
      ${abilityRow(m)}
      ${trackerPanel(b,b.panel)}
      ${said('Skills',skillList(m))}
      ${said('Weapons and gear',(gear?`<p>${e(gear)}</p>`:'')+weapon(b)+gearLedger(r,b.rows)+prose(h.equipment))}
      ${said('Features',features(b),'long','features')}
      ${said('Spells',spells(b),'long','spells')}
      ${said('Hooks and goals',story(h,r))}
      ${more?said('Details',`<dl class="facts">${more}</dl>`):''}
      <div class="actions page-end">${act('notes:'+r.id,'Full entry and history')}</div></article></div>${sheetPaper(b)}`
}
