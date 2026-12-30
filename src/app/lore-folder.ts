// The lore folder: text files that the DM writes elsewhere come in as entries by themselves.
import {hooks} from './hooks.ts'
import {linkedFolder} from './linked-folder.ts'
import {state} from './state.ts'

export const loreFolder=linkedFolder<import('../features/lore/folder.ts').Incoming>({
  id:'lore-folder',box:'#loreFolder',command:'lore_folder',name:'lore folder',thing:'entry',yours:'Your entries stay',versions:'the versions of the entry',
  hint:'Markdown files in a folder come in as entries, one for each file, and later changes update the same entries. Start a file with a line such as “# NPC: The ferryman”.',
  about:'New and changed .md files in this folder, and in folders inside it, come in by themselves.',
  confirmFirst:true,
  load:async()=>{
    const {readLore,planLore}=await import('../features/lore/folder.ts')
    return {read:readLore,plan:planLore}
  },
  // Maps, a fight and a character sheet read the vault when they need it. A redraw would close what is open there.
  redraw:async()=>{
    if(!['Maps','Combat','Characters'].includes(state.current)&&!document.activeElement?.matches('input,select,textarea'))await hooks.render()
  }
})
