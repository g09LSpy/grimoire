// Builder tabs, in order.
import type {Builder} from '../state.ts'
import {sheetView} from '../sheet.ts'
import {identity} from './identity.ts'
import {ancestry} from './ancestry.ts'
import {abilities} from './abilities.ts'
import {equipment} from './equipment.ts'
import {training} from './training.ts'
import {spells} from './spells.ts'
import {levels} from './levels.ts'
import {homebrew} from './homebrew.ts'
import {journal} from './journal.ts'

export const steps:[string,(b:Builder)=>string][]=[
  ['Identity',identity],['Ancestry',ancestry],['Abilities',abilities],['Equipment',equipment],['Training',training],
  ['Spells',spells],['Levels & choices',levels],['Homebrew',homebrew],['Journal',journal],['Sheet',sheetView]
]
export const tabs={identity:0,abilities:2,spells:5,levels:6,sheet:9}
