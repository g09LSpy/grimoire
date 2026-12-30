// Lore from the linked lore folder: one text file is one entry. Its first heading says what it is, and the rest is its text.
// Nothing here saves. The caller gets every new and changed entry at once, for one save.
import {revise,splitNotes} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {digest,type Answer} from '../maps/folder.ts'

type Lore={key:string,read:string,row:Row}
export type Incoming={file:string,lore:Lore,/** What an earlier check brought in from this file. */ known:string[]}

const plain=(text:string)=>text.replaceAll('\r\n','\n').split('\n').map(line=>line.trimEnd()).join('\n').trim()
const hash=(body:string)=>digest(new TextEncoder().encode(plain(body)))
const keyOf=(r:Row)=>r.kind+'|'+r.title

export async function readLore(file:File,known:string[]):Promise<Incoming>{
  const text=plain(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()))
  // A file that is being written right now can be empty for a moment.
  if(!text)throw Error('Empty file')
  const name=file.name.split('/').at(-1)!.replace(/\.md$/i,'')
  const [first,...rest]=text.split('\n'),headed=/^#{1,6}\s+\S/.test(first)
  const row={...splitNotes(headed?first:'# '+name)[0],body:headed?rest.join('\n').trim():text}
  return {file:file.name,lore:{key:keyOf(row),read:await hash(row.body),row},known}
}

/** The entry that the DM brought in by hand before the folder was linked. */
function sameEntry({key,row}:Lore,here:Row[]){
  const free=here.filter(r=>!r.loreSource&&r.title.trim()===row.title&&r.fields.brew===undefined)
  // A general note can have been given another type when it was brought in.
  return free.find(r=>keyOf(r)===key)??(row.kind==='Notes'&&free.length===1?free[0]:undefined)
}

export async function planLore(records:Row[],incoming:Incoming[],campaignId?:string,answers=new Map<string,Answer>()){
  const plan={changed:new Map<string,Row>(),added:[] as Row[],asks:[] as {id:string,title:string}[],titles:[] as string[],known:new Map<string,string[]>()}
  const here=records.filter(r=>r.campaignId===campaignId&&!['Atlas','Campaign','Characters'].includes(r.kind))
  const linked=new Map(here.filter(r=>r.loreSource).map(r=>[r.loreSource!.key,r])),done=new Set<string>()
  for(const {file,lore,known} of incoming){
    const {key,read}=lore
    plan.known.set(file,[...new Set([...known,key])])
    // shortcut: two files with the same type and name are one entry, and the last one to change wins. Upgrade when someone needs both.
    if(done.has(key))continue
    done.add(key)
    const row=linked.get(key)??sameEntry(lore,here),loreSource={key,read}
    if(!row){
      // The DM deleted it here.
      if(known.includes(key))continue
      plan.added.push({...lore.row,campaignId,loreSource});plan.titles.push(lore.row.title);continue
    }
    if(row.loreSource?.read===read)continue
    const now=await hash(row.body),answer=answers.get(row.id)
    if(now===read||answer==='mine'){plan.changed.set(row.id,{...row,revision:row.revision+1,loreSource});continue}
    if(now!==row.loreSource?.read){
      if(!answer){plan.asks.push({id:row.id,title:row.title});continue}
      if(answer==='both'){
        const {history,loreSource,...mine}=structuredClone(row)
        plan.added.push({...mine,id:crypto.randomUUID(),title:row.title+' (mine)',revision:1,updatedAt:new Date().toISOString()})
      }
    }
    // Only the text. The name, type, notes, tags and pictures are the DM's.
    plan.changed.set(row.id,revise(row,{body:lore.row.body,loreSource}));plan.titles.push(row.title)
  }
  return plan
}
