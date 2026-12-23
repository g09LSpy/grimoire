// Uses that run out and come back with a rest: Rage, Focus Points, Channel Divinity and the like. SRD 5.2.1. No DOM.
// They are worked out from class, level, species and feats. What is left of each is kept with the trackers.
import {countLevels,homebrewCounters,picked,subclassIn,type derive} from './engine.ts'

export type Resource={
  id:string,name:string,max:number,/** The rest that brings back everything. A Long Rest always does. */ reset:'short'|'long',
  /** Uses that come back on a Short Rest when it does not bring back all. */ regain?:number
}
type Derived=Pick<ReturnType<typeof derive>,'pb'|'mods'|'level'>
type Given=[name:string,max:number,reset:'short'|'long',regain?:number,/** Its place when the name can change. */ id?:string]
/** Highest entry whose level is reached: [[1,2],[3,3]] at level 4 is 3. */
const at=(n:number,steps:[number,number][])=>steps.reduce((value,[level,x])=>n>=level?x:value,0)
const least=(n:number)=>Math.max(1,n)

type Class=(n:number,mods:Record<string,number>,subclass:string,c:any)=>Given[]
const classes:Record<string,Class>={
  Barbarian:(n,_m,sub)=>[
    ['Rage',at(n,[[1,2],[3,3],[6,4],[12,5],[17,6]]),'long',1],
    ['Persistent Rage',at(n,[[15,1]]),'long'],
    ...(sub==='Path of the Berserker'?[['Intimidating Presence',at(n,[[14,1]]),'long'] as Given]:[])],
  Bard:(n,m)=>[['Bardic Inspiration (d'+at(n,[[1,6],[5,8],[10,10],[15,12]])+')',least(m.CHA),n>=5?'short':'long']],
  Cleric:n=>[
    ['Channel Divinity',at(n,[[2,2],[6,3],[18,4]]),'long',1],
    ['Divine Intervention',at(n,[[10,1]]),'long']],
  Druid:(n,_m,sub)=>[
    ['Wild Shape',at(n,[[2,2],[6,3],[17,4]]),'long',1],
    ['Wild Resurgence slot',at(n,[[5,1]]),'long'],
    ...(sub==='Circle of the Land'?[['Natural Recovery',at(n,[[6,1]]),'long'],['Circle spell without a slot',at(n,[[6,1]]),'long']] as Given[]:[]),
    ['Nature Magician',at(n,[[20,1]]),'long']],
  Fighter:n=>[
    ['Second Wind',at(n,[[1,2],[4,3],[10,4]]),'long',1],
    ['Action Surge',at(n,[[2,1],[17,2]]),'short'],
    ['Indomitable',at(n,[[9,1],[13,2],[17,3]]),'long']],
  Monk:(n,m,sub)=>[
    ['Focus Points',n>=2?n:0,'short'],
    ['Uncanny Metabolism',at(n,[[2,1]]),'long'],
    ...(sub==='Warrior of the Open Hand'&&n>=6?[['Wholeness of Body',least(m.WIS),'long'] as Given]:[])],
  Paladin:(n,_m,sub)=>[
    ['Lay On Hands',n*5,'long'],
    ['Divine Smite without a slot',at(n,[[2,1]]),'long'],
    ['Channel Divinity',at(n,[[3,2],[11,3]]),'long',1],
    ['Find Steed without a slot',at(n,[[5,1]]),'long'],
    ...(sub==='Oath of Devotion'?[['Holy Nimbus',at(n,[[20,1]]),'long'] as Given]:[])],
  Ranger:(n,m)=>[
    ["Hunter's Mark without a slot",at(n,[[1,2],[5,3],[9,4],[13,5],[17,6]]),'long'],
    ['Tireless',n>=10?least(m.WIS):0,'long'],
    ["Nature's Veil",n>=14?least(m.WIS):0,'long']],
  Rogue:n=>[['Stroke of Luck',at(n,[[20,1]]),'short']],
  Sorcerer:(n,_m,sub)=>[
    ['Sorcery Points',n>=2?n:0,'long'],
    ['Innate Sorcery',2,'long'],
    ['Sorcerous Restoration',at(n,[[5,1]]),'long'],
    ...(sub==='Draconic Sorcery'?[['Dragon Wings',at(n,[[14,1]]),'long'],['Summon Dragon without a slot',at(n,[[18,1]]),'long']] as Given[]:[])],
  Warlock:(n,m,sub,c)=>{
    const known=invocations(c)
    return [
      ['Magical Cunning',at(n,[[2,1]]),'long'],
      ['Contact Patron',at(n,[[9,1]]),'long'],
      ...[6,7,8,9].map((level,i)=>['Mystic Arcanum · level '+level,at(n,[[11+i*2,1]]),'long'] as Given),
      ...(known.includes('Gift of the Depths')?[['Water Breathing without a slot',1,'long'] as Given]:[]),
      ...(known.includes('Gift of the Protectors')?[['Gift of the Protectors',1,'long'] as Given]:[]),
      ...(sub==='Fiend Patron'?[["Dark One's Own Luck",n>=6?least(m.CHA):0,'long'],['Hurl Through Hell',at(n,[[14,1]]),'long']] as Given[]:[])]
  },
  Wizard:(n,_m,sub)=>[
    ['Arcane Recovery',1,'long'],
    ...(sub==='Evoker'?[['Overchannel without harm',at(n,[[14,1]]),'long'] as Given]:[]),
    ['Signature Spells',at(n,[[20,2]]),'short']]
}
/** Every invocation a Warlock has picked, over all levels. */
export const invocations=(c:any)=>Object.keys(c.growth??{}).filter(k=>/^Warlock\/\d+\/Eldritch Invocations$/.test(k)).flatMap(k=>picked(c,k))

/** The cantrips of a lineage or legacy, then its spells of character level 3 and 5. */
const lineageSpells:Record<string,[cantrips:string[],three:string,five:string]>={
  Drow:[['Dancing Lights'],'Faerie Fire','Darkness'],'High Elf':[['Prestidigitation'],'Detect Magic','Misty Step'],
  'Wood Elf':[['Druidcraft'],'Longstrider','Pass without Trace'],Abyssal:[['Poison Spray'],'Ray of Sickness','Hold Person'],
  Chthonic:[['Chill Touch'],'False Life','Ray of Enfeeblement'],Infernal:[['Fire Bolt'],'Hellish Rebuke','Darkness'],
  'Forest Gnome':[['Minor Illusion'],'',''],'Rock Gnome':[['Mending','Prestidigitation'],'','']
}
const lineageOf=(c:any)=>[...picked(c,'Elf/1/Elven Lineage'),...picked(c,'Tiefling/1/Fiendish Legacy'),...picked(c,'Gnome/1/Gnomish Lineage')][0]
/** Leveled spells of a lineage or legacy at this character level. Each can be cast once without a slot. */
function lineageCasts(c:any,level:number){
  const line=lineageOf(c),[,three,five]=line&&Object.hasOwn(lineageSpells,line)?lineageSpells[line]:[[],'','']
  return [level>=3?three:'',level>=5?five:''].filter(Boolean)
}
/** Everything a species always has ready, cantrips included. */
export function lineageReady(c:any,level:number):string[]{
  const line=lineageOf(c),cantrips=line&&Object.hasOwn(lineageSpells,line)?lineageSpells[line][0]:[]
  return [...cantrips,...lineageCasts(c,level),...(line==='Forest Gnome'?['Speak with Animals']:[]),...(c.species==='Tiefling'?['Thaumaturgy']:[])]
}
function ofSpecies(c:any,d:Derived):Given[]{
  const {level,pb}=d
  switch(c.species){
    case 'Dragonborn':return [['Breath Weapon',pb,'long'],['Draconic Flight',at(level,[[5,1]]),'long']]
    case 'Dwarf':return [['Stonecunning',pb,'long']]
    case 'Gnome':return picked(c,'Gnome/1/Gnomish Lineage').includes('Forest Gnome')?[['Speak with Animals without a slot',pb,'long']]:[]
    case 'Goliath':return [[picked(c,'Goliath/1/Giant Ancestry')[0]??'Giant Ancestry',pb,'long',undefined,'Giant Ancestry'],['Large Form',at(level,[[5,1]]),'long']]
    case 'Orc':return [['Adrenaline Rush',pb,'short'],['Relentless Endurance',1,'long']]
    case 'Elf':case 'Tiefling':return lineageCasts(c,level).map(s=>[s+' without a slot',1,'long'] as Given)
    default:return []
  }
}
/** How many times a feat that repeats was taken. */
const taken=(c:any,feat:string)=>Math.max(1,Object.keys(c.growth??{}).flatMap(k=>c.growth[k]?.kind==='feat'?picked(c,k):[]).filter(p=>p===feat).length)
function ofFeats(c:any):Given[]{
  const feats:string[]=Array.isArray(c.feats)?c.feats:[]
  return [
    ...feats.filter(f=>/^Magic Initiate\b/.test(f)).map(f=>[f+' spell without a slot',taken(c,f),'long'] as Given),
    ...(feats.includes('Boon of Fate')?[['Boon of Fate',1,'short'] as Given]:[])]
}

export function resourcesOf(c:any,d:Derived):Resource[]{
  const levels:string[]=Array.isArray(c.levels)?c.levels:[],counts=countLevels(levels),names=Object.keys(counts)
  const out:Resource[]=[],add=(source:string,list:Given[])=>{
    for(const [name,max,reset,regain,fixed] of list)if(name&&max>0){
      // The die of Bardic Inspiration grows, and a chosen ancestry gets its own name. The place in the list stays.
      const id='res:'+source+'/'+(fixed??name).replace(/ \(d\d+\)$/,'')
      out.push({id,name,max,reset,...(regain?{regain}:{})})
    }
  }
  for(const name of names){
    if(Object.hasOwn(classes,name))add(name,classes[name](counts[name],d.mods,subclassIn(c,name),c))
    else add(name,homebrewCounters(name,counts[name]))
  }
  add('Species',ofSpecies(c,d))
  add('Feats',ofFeats(c))
  // Two classes can each have a pool of the same name, and the rules keep them apart.
  return out.map(r=>out.some(x=>x!==r&&x.name===r.name)?{...r,name:r.name+' · '+r.id.slice(4).split('/')[0]}:r)
}
