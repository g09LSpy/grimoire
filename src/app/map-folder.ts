// The map folder: maps that something else keeps up to date come in by themselves.
import {hooks} from './hooks.ts'
import {linkedFolder} from './linked-folder.ts'
import {state} from './state.ts'

export const mapFolder=linkedFolder<import('../features/maps/folder.ts').Incoming>({
  id:'map-folder',box:'#mapFolder',command:'map_folder',name:'map folder',thing:'map',yours:'Your maps stay',versions:'the versions of the map',
  hint:'Map files that you keep in a folder come in by themselves, and later changes update the same maps.',
  about:'New and changed map files in this folder come in by themselves.',
  load:async()=>{
    const {readMaps,planUpdate}=await import('../features/maps/folder.ts')
    return {read:readMaps,plan:planUpdate}
  },
  // Other pages take what they need from the vault, and a redraw would close what is open there.
  redraw:async()=>{if(state.current==='Maps'){hooks.keepView();await hooks.render()}}
})
