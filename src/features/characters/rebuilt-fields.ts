// The workbench fields that a rebuilt sheet shows in its own place.
import {abilities,skills} from './engine.ts'

const carried=new Set([...abilities,...abilities.map(a=>a+' save'),...Object.keys(skills),
  ...Array.from({length:9},(_,i)=>['Slots '+(i+1),'Spent '+(i+1)]).flat(),
  'Level','Subclass','Speed','Initiative bonus','Casting ability','Temp HP','Hit dice','Death successes','Death failures','Inspiration',
  'AP','Ascension','Conditions','Proficiencies and languages','Attacks and damage','Equipment and currency','Features and traits',
  'Personality and bonds','Backstory','Cantrips and spells'])
export const onRebuiltSheet=(key:string)=>carried.has(key)
