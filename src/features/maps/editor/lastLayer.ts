import type {Chart} from '../model.ts'
import {isPrivateLayer} from '../render.ts'
import type {Session} from './session.ts'

// The layer that each map was last worked on, by the id of the map. It belongs to this device, not to the map, so the vault
// and map files stay as they are.
const key='grimoire.maps.layers.1',most=500
function stored():Record<string,string>{
  try{
    const value=JSON.parse(localStorage.getItem(key)??'{}')
    return value&&typeof value==='object'&&!Array.isArray(value)?value:{}
  }catch{return {}}
}

/** The layer to open a map on: the last one used if it is still there and can be seen and changed, else the top one that can be seen and changed.
 *  A private layer only opens when it was chosen before: what is drawn there never reaches the players. Empty means the base map. */
export function openingLayer({sheets=[]}:Chart,map:string){
  const all=stored(),last=Object.hasOwn(all,map)?all[map]:undefined
  const open=sheets.filter(l=>!l.hidden&&!l.locked&&l.opacity!==0)
  return last===''||open.some(l=>l.id===last)?last!:open.findLast(l=>!isPrivateLayer(l))?.id??''
}
export function rememberLayer({active,atlas:{row},chart}:Session){
  // On a map without layers the base map was not a choice.
  if(!active&&!chart.sheets?.length)return
  const {[row.id]:last,...others}=stored()
  if(last===active)return
  try{localStorage.setItem(key,JSON.stringify(Object.fromEntries([...Object.entries(others).slice(1-most),[row.id,active]])))}catch{/* Kept for this visit only. */}
}
