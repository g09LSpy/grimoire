import {abilities as A} from '../engine.ts'
import {spellbook} from '../catalog.ts'
import type {Builder} from '../state.ts'
import {spellData} from '../lists.ts'
import {select} from '../ui.ts'

export const spells=(b:Builder)=>select('casting','Casting ability',A,b.hero.casting)+'<div id="spellbook"></div>'

export const bindSpells=(root:HTMLElement,b:Builder,changed:()=>void)=>
  spellbook(root.querySelector('#spellbook')!,spellData(b.data,b.hero),b.hero.spells,changed)
