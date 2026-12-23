// What each kind of campaign record asks for. "Name:a,b" is a choice, "*Name" is long text.
import type {VaultRecord as Row} from '../../sync/vault.ts'

export const sections:Record<string,string[]>={
  World:['Places','Factions','Events','Lore'],Story:['Story','Arcs','Chapters','Adventures','Scenes','Quests','Threads','Clues'],
  Sessions:['Sessions'],NPCs:['NPCs','Tables'],Notes:['Notes','Guide'],Prep:['Prep','Tables']
}
const story='Date|Objectives|*Secrets|*Branching outcomes|*Consequences|Rewards'
const fields:Record<string,string>={
  Campaign:'Party|Progression',
  NPCs:'Status:Active,Missing,Deceased|Disposition:Ally,Neutral,Hostile|Importance:Minor,Important,Central|'+
    'Pronouns|Age|Appearance|Personality|Goals|*Secrets|*Background|*Dialogue|First words|Last interaction|Stat block|Equipment',
  Places:'Type:Continent,Country,Kingdom,Region,City,Town,Village,Location,Building,Dungeon,Point of interest|'+
    'Ruler|Population|Government|Culture|Resources|Trade|*Secrets|*Current events',
  Lore:'Subject:Religion,Deity,Culture,Government,Politics,Trade,History,Resource|Date|*Secrets',
  Factions:'Leadership|Objectives|Influence|Resources|Party reputation|Progress|*Secrets',
  Events:'Date|Status:Unresolved,Resolved,Historical|*Consequences',
  Quests:'Scope:Main,Side|Status:Proposed,Active,Blocked,Failed,Completed|Optional objectives|'+story,
  Sessions:'Date|Stage:Planning,In play,Finished|In-game time|*Strong start|*Preparation checklist|*Secrets and clues|'+
    'Important rules|Rewards|*Previous recap|*Events|Completed objectives|New quests|Relationship changes|'+
    'Unresolved consequences|Progression|*Next steps',
  Prep:'Environment|Objectives|*Tactics|Reinforcements|Rewards|*Outcome',
  Notes:'Collection',Guide:'Collection',Tables:'Purpose:Names,Encounters,Other|Next entry',
  Threads:'Status:Unresolved,Resolved|'+story,Clues:'Status:Hidden,Discovered,Revealed|Revelation|'+story
}
for(const k of sections.Story)fields[k]??=story

export const keys=(r:Row)=>Object.hasOwn(fields,r.kind)?fields[r.kind].split('|'):[]
export const name=(s:string)=>s.split(':')[0].replace(/^\*/,'')
export const choicesOf=(s:string)=>s.split(':')[1]?.split(',')
