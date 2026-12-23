// The one way to change a picture, from every button with data-action="picture".
import type {VaultRecord as Row} from '../sync/vault.ts'
import {forCreature,forItem,classPortrait,isReplaced,original,plate,type Plate} from '../ui/art.ts'
import {pictureUrl} from '../ui/picture.ts'
import {bridge} from '../features/characters/tracker-bridge.ts'
import {pictureOf,plateOf} from '../features/campaign/ui.ts'
import {isShop} from '../features/gear/shop.ts'
import {category} from '../features/library/data.ts'
import {hasPicture,pictureRows} from '../features/library/pictures.ts'
import {choosePicture,type Target} from '../features/pictures/dialog.ts'
import {artId,artKey,chosenPictures,groupOf,isOfficial,pictureChanges,plateName,shapeOf} from '../features/pictures/own.ts'
import {commitChanges} from './changes.ts'
import {dialog,notify} from './dialog.ts'
import {show} from './record-show.ts'
import {state,byId} from './state.ts'

const blobOf=(r?:Row)=>bridge.picture(r?.imageId)

/** The DM's own picture that stands in the place of one of the app. */
export const ownBlob=(p:Plate)=>blobOf(pictureRows(state.vault.records).get(artKey(p.id)))

/** The pictures of the DM that are in use, each once. */
function yours(){
  const seen=new Set<string>()
  return chosenPictures(state.vault.records).flatMap(({title,row})=>{
    const id=row.imageId,src=pictureUrl(blobOf(row))
    if(!id||!src||seen.has(id))return []
    seen.add(id)
    return [{id,src,title}]
  })
}

/** These chapters keep the room for their lists. */
const strips=['header-monsters','header-gear','header-rules','header-maps','header-combat']
type Found=Omit<Target,'yours'|'note'>&{name:string,note?:string}
async function find(key:string):Promise<Found|undefined>{
  const id=artId(key),row=isOfficial(key)?pictureRows(state.vault.records).get(key):byId(key),own=blobOf(row)
  if(id){
    const was=original(id),now=plate(id)
    if(!was||!now)return
    const group=groupOf(was),name=(group==='chapters'?'the ':'')+plateName(was)+(group==='chapters'?' chapter':'')
    return {name,title:group==='chapters'?'Picture over '+plateName(was):plateName(was),shape:shapeOf(was),most:group==='chapters'?1920:1400,strip:strips.includes(id),now:{src:now.file,plate:now},own,
      undo:isReplaced(id)?'Bring back the first picture':undefined,group:group==='ornament'?'':group,
      note:group==='chapters'?'It opens the chapter. The title stands on its left side.':'It changes wherever the app shows this picture.'}
  }
  if(isOfficial(key)){
    const kind=key.split('/')[0],x=(await category(kind)).find(i=>i.id===key)
    if(!x)return
    const chosen=row&&hasPicture(row)?row:undefined,first=kind==='monsters'?forCreature(key):kind==='classes'?classPortrait(x.title):forItem(key)
    const src=chosen&&pictureOf(chosen),now=src?{src,plate:plateOf(chosen!)}:first&&{src:first.file,plate:first}
    return {name:x.title,title:'Picture of '+x.title,shape:'tall',most:1400,now,own,undo:chosen?'Remove this picture':undefined,
      group:kind==='monsters'?'creatures':kind==='equipment'||kind==='magic-items'?'gear':kind==='classes'||kind==='species'?'people':''}
  }
  if(!row||row.kind==='Atlas')return
  const shop=isShop(row),src=pictureOf(row),tall=['Monsters','Characters','NPCs','Gear'].includes(row.kind)
  return {name:row.title,title:'Picture of '+(row.title||'this entry'),shape:tall?'tall':shop?'wide':'whole',most:2400,now:src?{src,plate:plateOf(row)}:undefined,own,
    undo:src?'Remove this picture':undefined,group:shop?'gear':({Monsters:'creatures',Gear:'gear',Characters:'people',NPCs:'people'} as const)[row.kind as 'Gear']??'places'}
}

export async function changePicture(key:string){
  const target=await find(key)
  if(!target)throw Error('This has no picture to change.')
  const reading=dialog().open,top=window.scrollY
  const picked=await choosePicture({note:'It is shown wherever this entry has a picture.',...target,yours:yours()},async({face,asset})=>{
    if(state.busy)throw Error('Another change is being saved. Try again in a moment.')
    const rows=pictureChanges(state.vault.records,key,target.name,face)
    if(!rows.length)return
    state.busy=true
    try{await commitChanges(rows,{added:asset?[asset]:[]})}finally{state.busy=false}
  })
  if(!picked)return
  notify(picked.face?'The picture is changed':'The first picture is back')
  // The page was drawn again. The DM stays where the button was.
  if(reading&&byId(key))show(byId(key)!)
  window.scrollTo(0,top)
  document.querySelector<HTMLElement>(`${dialog().open?'#modal ':''}[data-action=picture][data-id="${CSS.escape(key)}"]`)?.focus({preventScroll:true})
}
