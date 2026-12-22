// The finished character sheet. One function per printed section.
import {escape as e} from '../../core/journal.ts'
import {abilities as A,derive} from './engine.ts'
import type {Hero} from './draft.ts'
import type {Builder} from './state.ts'
import {button,lore,plus,portrait,stats,strip,summary} from './ui.ts'
import {gearLedger} from './inventory.ts'

type Derived=ReturnType<typeof derive>
const paragraph=(text:unknown)=>'<p>'+e(text)+'</p>'

export function resources(h:Hero,d:Derived){
  const slots=d.slots.map((n,i)=>n?'L'+(i+1)+' × '+n:'').filter(Boolean)
  const overridden=Object.keys(h.overrides)
  return paragraph('Saves · '+A.map(a=>a+' '+plus(d.saves[a])).join('  '))+
    [h.temporary&&'Temporary HP '+h.temporary,h.movement&&'Movement '+h.movement,h.hitDice&&'Hit Dice '+h.hitDice,
     h.defenses,h.progress,h.attuned&&'Attuned · '+h.attuned,h.goals,h.relationships,
     overridden.length?'Manual overrides · '+overridden.join(', '):'',
     h.languages,slots.join(' · '),d.pact&&'Pact '+d.pact,h.resources,h.conditions].filter(Boolean).map(paragraph).join('')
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
    paragraph([c.armor,c.shield?'Shield':'',c.weapon,c.mastery,c.equipment].filter(Boolean).join(' · '))+
    lore(b.data,c,'equipment',c.weapon)
}

function features(c:Hero){
  const own=c.brew.filter(r=>r.group==='features').map(r=>r.title+' — '+r.body)
  return '<h3>Features</h3>'+paragraph([...c.feats,c.features,...own].filter(Boolean).join(' · '))
}

const spells=(c:Hero)=>'<h3>Spells</h3>'+paragraph(c.spells.join(', ')||'None')

export function sheetView(b:Builder){
  const c=b.hero,d=derive(c)
  return actions()+'<section class="hero-sheet">'+heading(c,b.title)+strip(c,d)+abilityScores(c,d)+resources(c,d)+
    skillList(d)+equipment(b)+features(c)+spells(c)+'</section>'
}
