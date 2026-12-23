// CONTRACT ONLY for now: the types below are final, the functions are being written.
import type {Ability} from '../../homebrew/schema.ts'

export type Section='traits'|'actions'|'bonusActions'|'reactions'|'legendaryActions'|'lairActions'
/** One named entry of a stat block. `text` is its Markdown without the name. */
export type Power={name:string,section:Section,text:string,
  /** The least number on a d6 that brings it back. */ recharge?:number,
  /** Comes back after a rest only, so once per fight. */ rest?:boolean,
  uses?:{count:number,lair?:number},
  /** "can't take this action again until the start of its next turn" */ once?:boolean}
export type Stats={
  ac?:number,initiative?:number,hp?:number,hpFormula?:string,speed?:string,passive?:number,cr?:string,xp?:number,xpLair?:number,
  scores:Partial<Record<Ability,number>>,saves:Partial<Record<Ability,number>>,
  vulnerabilities?:string,resistances?:string,immunities?:string,
  powers:Power[],
  legendary?:{uses:number,lair?:number},
  /** Legendary Resistance per day. */ resist?:{count:number,lair?:number},
  regeneration?:{amount:number,text:string},
  /** Traits and other entries that do something at the start or end of its turns, regeneration left out. */ turnly:{name:string,at:'start'|'end',text:string}[]
}
export function statsOf(_body:string):Stats{throw Error('Not written yet')}
