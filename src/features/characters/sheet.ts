// The finished character sheet. One function per printed section.
import {escape as e} from '../../core/journal.ts'
import {choices,made} from './choices.ts'
import {featuresOf} from './features.ts'
import {alwaysReady} from './spell-plan.ts'
import {abilities as A,derive} from './engine.ts'
import type {Hero} from './draft.ts'
import type {Builder} from './state.ts'
import {button,lore,plus,portrait,stats,strip,summary} from './ui.ts'
import {gearLedger} from './inventory.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {limits,readDice,readTrackers} from './trackers.ts'
import {weapon} from './steps/equipment.ts'
import {trackerLines,trackerPanel} from './tracker-panel.ts'

type Derived=ReturnType<typeof derive>
const paragraph=(text:unknown)=>'<p>'+e(text)+'</p>'

export function resources(h:Hero,d:Derived,row?:Row){
  const max=limits(h,d),trackers=readTrackers(row,h,max)
  // Text such as "two from the ring" is a remark, not a count.
  const remark=h.hitDice.trim()&&!readDice(h.hitDice,max)?'Hit Dice · '+h.hitDice:''
  const overridden=Object.keys(h.overrides)
  return paragraph('Saves · '+A.map(a=>a+' '+plus(d.saves[a])).join('  '))+
    [trackerLines(trackers,max).join(' · '),remark,h.movement&&'Movement '+h.movement,
     h.defenses,h.progress,h.attuned&&'Attuned · '+h.attuned,h.goals,h.relationships,
     overridden.length?'Manual overrides · '+overridden.join(', '):'',
     h.languages,h.resources].filter(Boolean).map(paragraph).join('')
}

const actions=()=>'<div class="actions">'+button('print','Print / PDF')+button('export','Export private JSON')+'</div>'

const heading=(c:Hero,title:string)=>portrait(c)+'<h2>'+e(title||'Unnamed adventurer')+'</h2>'+
  paragraph([summary(c),c.background,c.player].filter(Boolean).join(' · '))

const abilityScores=(c:Hero,d:Derived)=>
  stats(Object.fromEntries(A.map((a,i)=>[a,(c.scores[i]+c.bonus[i])+' ('+plus(d.mods[a])+')'])))

const skillList=(d:Derived)=>
  '<h3>Skills</h3>'+stats(Object.fromEntries(Object.entries(d.skills).map(([k,v])=>[k,plus(v)])))

function equipment(b:Builder){
  const c=b.hero
  return gearLedger(b.existing,b.rows)+'<h3>Equipment</h3>'+
    paragraph([c.armor,c.shield?c.shieldItem||'Shield':'',c.weapon,c.mastery,c.equipment].filter(Boolean).join(' · '))+weapon(b)+
    lore(b.data,c,'equipment',c.weapon)
}

function features({hero:c,data}:Builder){
  const gained=[...new Set(c.levels)].flatMap(k=>featuresOf(c,data,k).map(f=>f.name)),picks=choices(c,data).filter(x=>x.kind==='option').flatMap(x=>made(c,x))
  const own=c.brew.filter(r=>r.group==='features').map(r=>r.title+' — '+r.body)
  return '<h3>Features</h3>'+paragraph([...new Set([...gained,...picks]),...c.feats,c.features,...own].filter(Boolean).join(' · '))
}

const spells=({hero:c,data}:Builder)=>'<h3>Spells</h3>'+paragraph([...new Set([...alwaysReady(c,data).map(x=>x.spell),...c.spells])].join(', ')||'None')

/** The sheet on paper. */
export function sheetPaper(b:Builder,cls=' on-paper'){
  const c=b.hero,d=derive(c)
  return '<section class="hero-sheet'+cls+'">'+heading(c,b.title)+
    '<div id="sheet-strip">'+strip(c,d)+'</div>'+abilityScores(c,d)+'<div id="sheet-resources">'+resources(c,d,b.existing)+'</div>'+
    skillList(d)+equipment(b)+features(b)+spells(b)+'</section>'
}
export const sheetView=(b:Builder)=>actions()+trackerPanel(b,b.panel)+sheetPaper(b,'')
