import type {Hero} from '../draft.ts'
import type {Builder} from '../state.ts'
import {area,input} from '../ui.ts'

export function journal(b:Builder){
  const c=b.hero
  const field=(key:keyof Hero,label:string)=>input(key,label,c[key])
  return '<div class="hero-form">'+input('current','Current HP · blank for full',c.current,'number')+
    input('temporary','Temporary HP',c.temporary,'number')+field('movement','Movement & speeds')+
    field('hitDice','Remaining Hit Dice')+field('progress','XP or milestones')+field('defenses','Resistances & immunities')+
    field('goals','Personality & goals')+field('relationships','Relationships')+field('conditions','Conditions')+
    field('resources','Resources & expended slots')+area('body','Backstory and links',b.body)+
    area('secrets','DM secrets',c.secrets)+area('hooks','Hooks and threads',c.hooks)+area('beats','Arc beats',c.beats)+'</div>'
}
