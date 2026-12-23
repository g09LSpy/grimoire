// Build a sheet for a record that has none yet, keeping what its fields already say.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {blank,type Hero} from './draft.ts'
import {applyOrigin,chooseClass} from './build.ts'

// "Cleric 3 / Fighter 1" from a plain journal entry becomes one class name per level.
export function parseLevels(text:string):string[]{
  return text.split(/[,/;]+/).flatMap(part=>{
    const match=part.trim().match(/^(.+?)\s+(\d{1,2})$/)
    return match?Array(Math.min(20,+match[2])).fill(match[1]):[part.trim()]
  }).filter(Boolean).slice(0,20)
}

export function heroFromEntry(r?:Row):Hero{
  const c=blank()
  if(r?.kind==='NPCs')c.type='NPC'
  c.player=String(r?.fields.Player||'')
  c.species=String(r?.fields.Species||'Human')
  c.background=String(r?.fields.Background||'Soldier')
  applyOrigin(c)
  const f:Record<string,unknown>=r?.fields||{}
  const levels=parseLevels(String(f['Class and levels']||'Fighter'))
  chooseClass(c,levels[0]||'Fighter')
  c.levels.push(...levels.slice(1));c.rolls=c.levels.map(()=>0)
  c.mastery=String(f['Weapon mastery']??'')
  c.current=String(f['Current HP']??'')
  if(String(f.AC??'').trim()&&Number.isFinite(Number(f.AC)))c.overrides.ac=Number(f.AC)
  if(String(f['Max HP']??'').trim()&&Number.isFinite(Number(f['Max HP'])))c.overrides.hp=Number(f['Max HP'])
  // Whoever wrote the levels down has made their choices.
  c.settled=f['Class and levels']?c.levels.length:0
  return c
}
