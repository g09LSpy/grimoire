/** One sync between the laptop and the phone, whatever carries the messages. The laptop compares and decides, the phone
 * follows. Both keep what everything looked like after their last sync, so each knows what it changed since.
 *
 * Nothing is written before everything has arrived. The laptop saves first and the phone after it. If the connection breaks
 * in between, the two still share the point before, because the laptop keeps that too, and the next sync starts from there. */
import type {Asset,Vault,VaultRecord as Row} from './vault.ts'
import {FORMAT} from './format.ts'
import {mergeEdits,same} from './merge.ts'

export const PROTOCOL = 1
export type Side = 'laptop'|'phone'
export type Channel = {send:(data:Uint8Array<ArrayBuffer>)=>Promise<void>, receive:()=>Promise<Uint8Array<ArrayBuffer>>}
/** Something only the DM can decide. Until then each device keeps its own. Two or more entries when a whole set was deleted. */
export type Question = {id:string, base:Row|null, laptop:Row[], phone:Row[], ids:string[], many?:true}
/** The DM chose: the version marked `own`, which this device has now, is right, and the other device may drop the one that was
 * `seen`. If either has changed since, the answer no longer counts. */
export type Answer = {id:string, seen:string, own:string}
export type Point = {id:string, rows:Row[]}
/** What a device remembers between two syncs. The newest point comes first. */
export type Memory = {points:Point[], answers:Answer[], questions:Question[]}
export const nothing = ():Memory => ({points:[],answers:[],questions:[]})

export type Device = {
  side:Side, version:string
  read:()=>Promise<{vault:Vault,memory:Memory}>
  /** Keeps others from saving until `save` or `release`. False when something was saved since `read`. */
  hold:(vault:Vault)=>boolean, release:()=>void
  /** Backs up and saves in one go, or throws and leaves everything as it was. */
  save:(vault:Vault|undefined,memory:Memory)=>Promise<void>
  progress?:(text:string)=>void
  /** The DM wants to put two vaults together that have nothing in common. */
  join?:boolean
}
export type Outcome = {received:number, sent:number, questions:number}

export class ChangedMeanwhile extends Error { override name = 'ChangedMeanwhile' }

/** A short mark of one version of an entry. 'none' stands for an entry that is not there. */
export function mark(row:Row|undefined):string {
  if (!row) return 'none'
  const raw = JSON.stringify(row)
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i=0;i<raw.length;i++) {
    const c = raw.charCodeAt(i)
    a = Math.imul(a^c,2654435761)
    b = Math.imul(b^c,1597334677)
  }
  return raw.length+'.'+(a>>>0).toString(36)+'.'+(b>>>0).toString(36)
}
const byId = (rows:Row[]) => new Map(rows.map(r=>[r.id,r]))
const parentOf = (r?:Row) => r?.kind==='Atlas' ? (r.fields.chart as {parent?:string}|undefined)?.parent : undefined

/** What a device changed since a point. A restored entry can have an old number, so it gets the next one. */
export function changedSince(rows:Row[],base:Row[]=[]) {
  const old = byId(base), now = new Set(rows.map(r=>r.id))
  const edits = rows.filter(r=>!same(r,old.get(r.id))).map(r=>{
    const before = old.get(r.id)
    return before && r.revision<=before.revision ? {...r,revision:before.revision+1} : r
  })
  return {edits,removed:base.filter(r=>!now.has(r.id)).map(r=>r.id)}
}

const stamp = (r:Row) => r.revision+' '+r.updatedAt
/** The newest version that both entries have in their history, for devices that never synced, such as after a pack. */
function ancestor(local:Row,incoming:Row):Row|null {
  // Two edits in the same moment look like one version, and are not.
  const twins = stamp(local)===stamp(incoming)
  const versions = (r:Row) => [...twins ? [] : [r],...(r.history ?? []) as Row[]]
  const theirs = new Set(versions(incoming).map(stamp))
  const found = versions(local).find(v=>theirs.has(stamp(v)))
  if (!found || found===local) return found ?? null
  // Versions leave out the scenes that the next one still has.
  const scenes = local.fields.checkpoints
  return found.fields.checkpoints || !scenes ? found : {...found,fields:{...found.fields,checkpoints:scenes}}
}

type Input = {laptop:Row[], phone:Row[], base?:Row[], /** A newer point that only the laptop has, because the phone never confirmed it. */ ahead?:Row[], answers:Record<Side,Answer[]>, now?:string}
/** More than this at once is not something one deletes by hand. A restored snapshot or an emptied app looks like it. */
const isMany = (gone:number,all:number) => gone>=25 || gone>5 && gone>all*.3

/** Compare the two devices. Gives the rows that each should have, and what the DM has to decide. */
export function compare({laptop,phone,base,ahead,answers,now}:Input) {
  const b = byId(base ?? []), u = byId(ahead ?? []), l = byId(laptop), p = byId(phone)
  const settled = (list:Answer[],id:string,own:Row|undefined,other:Row|undefined) =>
    list.some(a=>a.id===id && a.seen===mark(other) && a.own===mark(own))
  const edits:{base:Row|null,incoming:Row}[] = [], removed:Row[] = []
  for (const id of new Set([...p.keys(),...b.keys()])) {
    const here = l.get(id), there = p.get(id)
    let before = b.get(id)
    if (same(there,here)) continue
    // An answer on one device beats the version it was given for. After answers on both, the DM is asked again.
    const chosenHere = settled(answers.laptop,id,here,there), chosenThere = settled(answers.phone,id,there,here)
    if (chosenHere && !chosenThere) continue
    if (chosenThere && !chosenHere) before = here
    if (same(there,before)) continue
    // The laptop has seen exactly this version already. Whatever it did after that, deleting included, is newer.
    if (!chosenThere && u.has(id) && same(there,u.get(id))) continue
    if (!there) { if (before) removed.push(before); continue }
    let from:Row|null = before ?? null
    if (!from && here && !chosenThere) {
      const twins = stamp(here)===stamp(there)
      // The same version, apart from what the app fills in without counting it as a change.
      if (twins && same({...here,campaignId:'',history:[]},{...there,campaignId:'',history:[]})) continue
      from = ancestor(here,there)
      // The laptop has a newer version of the very same entry.
      if (from && stamp(from)===stamp(there)) continue
      if (from && stamp(from)===stamp(here)) from = here
    }
    edits.push({base:from,incoming:from && there.revision<=from.revision ? {...there,revision:from.revision+1} : there})
  }
  const {records,conflicts} = mergeEdits(laptop,edits,now,removed)
  // Moves on both sides can put two maps inside each other, and then neither opens. The place on the laptop counts there.
  for (const [i,row] of records.entries()) {
    const seen = new Set([row.id])
    let up = parentOf(row)
    const mapOf = (id?:string) => id ? records.find(r=>r.id===id) : undefined
    while (up && !seen.has(up)) { seen.add(up); up = parentOf(mapOf(up)) }
    if (up!==row.id) continue
    const place = parentOf(l.get(row.id)), chart = {...row.fields.chart as {parent?:string}}
    if (place===chart.parent) continue
    if (place) chart.parent = place; else delete chart.parent
    records[i] = {...row,revision:row.revision+1,updatedAt:now ?? new Date().toISOString(),fields:{...row.fields,chart}}
  }
  const merged = byId(records)

  const held = new Map<string,Question>()
  const ask = (id:string,ids:string[],from:Row|null,many?:true) => {
    const rows = (side:Map<string,Row>) => ids.flatMap(x=>side.get(x) ?? [])
    const question:Question = {id,ids,base:from,laptop:rows(l),phone:rows(p),...many ? {many} : {}}
    for (const x of ids) held.set(x,question)
  }
  for (const {local,incoming,base:from} of conflicts) {
    const row = (local ?? incoming)!, ids = [row.id]
    if (held.has(row.id)) continue
    if (!local || !incoming) {
      // A map needs the maps above it, so the whole set waits for the answer.
      const has = local ? l : p, lacks = local ? p : l
      for (let up=parentOf(row);up && has.has(up) && !lacks.has(up) && !ids.includes(up);up=parentOf(has.get(up))) if (!held.has(up)) ids.push(up)
    }
    ask(row.id,ids,from)
  }
  // A new map under one that the other device deleted would hang in the air. That deletion waits for an answer too.
  for (const row of records) {
    const up = parentOf(row)
    if (!up || merged.has(up) || held.has(row.id) || held.has(up)) continue
    const has = l.has(up) ? l : p, lacks = has===l ? p : l
    if (!has.has(up) || lacks.has(row.id)) continue
    const ids = [up,row.id]
    for (let next=parentOf(has.get(up));next && has.has(next) && !lacks.has(next) && !ids.includes(next) && !held.has(next);next=parentOf(has.get(next))) ids.push(next)
    ask(up,ids,b.get(up) ?? null)
  }
  // Entries that would vanish from one device because they are gone from the other.
  for (const [side,has,lacks,list] of [['laptop',l,p,answers.phone],['phone',p,l,answers.laptop]] as const) {
    const gone = [...has.keys()].filter(id=>!merged.has(id) && !held.has(id) && !lacks.has(id) && !settled(list,id,undefined,has.get(id)))
    if (isMany(gone.length,has.size)) ask('many:'+side,gone,null,true)
  }

  const finalFor = (own:Map<string,Row>) => {
    const rows = records.filter(r=>!held.has(r.id) || own.has(r.id)).map(r=>held.has(r.id) ? own.get(r.id)! : r)
    const there = new Set(rows.map(r=>r.id))
    return [...rows,...[...own.values()].filter(r=>held.has(r.id) && !there.has(r.id))]
  }
  // What waits for an answer is not the same on both devices, so for that the old point stays.
  const point = [...records.filter(r=>!held.has(r.id)),...[...b.values()].filter(r=>held.has(r.id))]
  return {laptop:finalFor(l),phone:finalFor(p),point,questions:[...new Set(held.values())]}
}

// Messages: one JSON text, or the bytes of one picture. Cut in frames, of which the first byte says whether more follow.
const FRAME = (1<<20)-1
async function sendBytes(channel:Channel,data:Uint8Array) {
  for (let at=0;;at+=FRAME) {
    const part = data.subarray(at,at+FRAME), last = at+FRAME>=data.length
    const frame = new Uint8Array(part.length+1)
    frame[0] = last ? 1 : 0
    frame.set(part,1)
    await channel.send(frame)
    if (last) return
  }
}
async function receiveBytes(channel:Channel) {
  const parts:Uint8Array<ArrayBuffer>[] = []
  for (;;) {
    const frame = await channel.receive()
    if (!frame.length) throw Error('Unreadable message')
    parts.push(frame.subarray(1))
    if (frame[0]===1) return new Blob(parts)
  }
}
const say = (channel:Channel,message:object) => sendBytes(channel,new TextEncoder().encode(JSON.stringify(message)))
async function hear<T>(channel:Channel,type:string):Promise<T> {
  const message = JSON.parse(await (await receiveBytes(channel)).text())
  if (message?.type==='stop') throw Error(String(message.reason))
  if (message?.type!==type) throw Error('Unexpected message')
  return message
}
/** For a moment in which nothing else can be saved: gives up when the other end is silent for a while. */
async function hearSoon(channel:Channel,type:string,patience=15000) {
  for (;;) {
    let timer:ReturnType<typeof setTimeout>|undefined
    const late = new Promise<never>((_,no)=>{ timer = setTimeout(()=>no(Error('The '+(type==='saved' ? 'laptop' : 'other device')+' stopped answering.')),patience) })
    const heard = receiveBytes(channel)
    heard.catch(()=>{})
    try {
      const message = JSON.parse(await (await Promise.race([heard,late])).text())
      if (message?.type===type) return
      if (message?.type==='stop') throw Error(String(message.reason))
      if (message?.type!=='busy') throw Error('Unexpected message')
    } finally { clearTimeout(timer) }
  }
}
async function sendAssets(channel:Channel,assets:Asset[],ids:string[],progress?:(n:number)=>void) {
  const have = new Map(assets.map(a=>[a.id,a]))
  let n = 0
  for (const id of ids) {
    const found = have.get(id)
    if (!found) throw Error('A picture is missing')
    const {blob,...rest} = found
    await say(channel,{type:'asset',asset:rest,mime:blob.type,size:blob.size})
    await sendBytes(channel,new Uint8Array(await blob.arrayBuffer()))
    progress?.(++n)
  }
}
async function receiveAssets(channel:Channel,ids:string[],progress?:(n:number)=>void) {
  const out:Asset[] = []
  for (const id of ids) {
    const {asset,mime,size} = await hear<{asset:Omit<Asset,'blob'>,mime:string,size:number}>(channel,'asset')
    const raw = await receiveBytes(channel)
    if (asset.id!==id || raw.size!==size) throw Error('A picture did not arrive whole')
    out.push({...asset,blob:new Blob([raw],{type:mime})} as Asset)
    progress?.(out.length)
  }
  return out
}

type Hello = {app:'grimoire',protocol:number,format:number,version:string,side:Side,points:string[]}
async function greet(channel:Channel,{side,version}:Device,points:string[]) {
  const mine:Hello = {app:'grimoire',protocol:PROTOCOL,format:FORMAT,version,side,points}
  await say(channel,{type:'hello',...mine})
  const other = await hear<Hello>(channel,'hello')
  if (other.app!=='grimoire' || other.side===side) throw Error('This is not the other half of the pair')
  if (other.protocol!==PROTOCOL || other.format!==FORMAT) {
    throw Error('The two devices have different versions of Grimoire: '+version+' here and '+other.version+' there. Update both, then sync again.')
  }
  return other.points
}

const lacking = (wanted:string[],have:Asset[]) => { const ids = new Set(have.map(a=>a.id)); return wanted.filter(id=>!ids.has(id)) }
/** Counts what changes for one device. */
const difference = (before:Row[],after:Row[]) => {
  const old = byId(before), now = new Set(after.map(r=>r.id))
  return {put:after.filter(r=>!same(r,old.get(r.id))),remove:before.filter(r=>!now.has(r.id)).map(r=>r.id)}
}
const sameOrder = (a:Row[],b:Row[]) => a.length===b.length && a.every((r,i)=>r.id===b[i].id)

type Offer = {point:string|null,edits:Row[],removed:string[],answers:Answer[],assets:string[]}
type Verdict = {/** None when both were the same already. */ id:string|null,put:Row[],remove:string[],order:string[],questions:Question[],held:string[],assets:string[],sent:number}

async function asLaptop(channel:Channel,device:Device):Promise<Outcome> {
  const {vault,memory} = await device.read()
  const theirs = await greet(channel,device,memory.points.map(p=>p.id))
  // An empty app has forgotten everything, whatever it still remembers of a sync.
  const common = vault.records.length ? memory.points.find(p=>theirs.includes(p.id)) : undefined
  await say(channel,{type:'base',point:common?.id ?? null})
  device.progress?.('Comparing…')
  const offer = await hear<Offer>(channel,'offer')
  const base = offer.point && common ? common.rows : undefined
  const changed = byId(offer.edits), gone = new Set(offer.removed), old = new Set(base?.map(r=>r.id))
  const phone = [...(base ?? []).filter(r=>!gone.has(r.id)).map(r=>changed.get(r.id) ?? r),...offer.edits.filter(r=>!old.has(r.id))]
  const own = new Set(vault.records.map(r=>r.id))
  if (!base && !device.join && own.size && phone.length && !phone.some(r=>own.has(r.id))) {
    throw Error('The two devices hold different campaigns. To put them together, unpair them and pair them again.')
  }
  const ahead = base && memory.points[0]!==common ? memory.points[0].rows : undefined
  const {laptop,phone:next,point,questions} = compare({
    laptop:vault.records,phone,base,ahead,answers:{laptop:own.size ? memory.answers : [],phone:offer.answers}
  })

  const need = lacking(offer.assets,vault.assets)
  await say(channel,{type:'need',assets:need})
  const added = await receiveAssets(channel,need,n=>device.progress?.('Receiving picture '+n+' of '+need.length))
  const assets = [...vault.assets,...added]
  const id = crypto.randomUUID(), {put,remove} = difference(phone,next)
  const missing = assets.map(a=>a.id).filter(x=>!offer.assets.includes(x)), mine = difference(vault.records,laptop)
  // Then neither has to save anything, not even that it looked.
  const quiet = common===memory.points[0] && base && ![...offer.edits,...offer.removed,...offer.answers,...memory.answers,...put,...remove,...mine.put,...mine.remove,
    ...added,...missing].length && questions.length===memory.questions.length && sameOrder(vault.records,laptop)
  const verdict:Verdict = {
    id:quiet ? null : id,put,remove,order:next.map(r=>r.id),questions,held:questions.flatMap(q=>q.ids),assets:missing,sent:mine.put.length+mine.remove.length
  }
  await say(channel,{type:'verdict',...verdict})
  if (quiet) return {received:0,sent:0,questions:questions.length}
  await sendAssets(channel,assets,missing,n=>device.progress?.('Sending picture '+n+' of '+missing.length))
  await hear(channel,'ready')
  if (!device.hold(vault)) {
    await say(channel,{type:'stop',reason:'changed'})
    throw new ChangedMeanwhile('changed')
  }
  // The phone lets nobody save until it hears from the laptop, so it hears regularly that the laptop is still at it.
  let last:Promise<unknown> = Promise.resolve()
  const beat = setInterval(()=>{ last = say(channel,{type:'busy'}).catch(()=>{}) },2000)
  try {
    const dirty = mine.put.length || mine.remove.length || added.length || !sameOrder(vault.records,laptop)
    // Answers have done their work, except those the phone has not seen the result of.
    await device.save(dirty ? {...vault,records:laptop,assets} : undefined,{points:[{id,rows:point},...common ? [common] : []],answers:[],questions})
  } finally { clearInterval(beat); await last; device.release() }
  await say(channel,{type:'saved'})
  // The phone says that it saved too. If that never comes, the next sync finds out.
  await hear(channel,'saved').catch(()=>{ throw Error('The phone did not confirm. Sync once more.') })
  return {received:verdict.sent,sent:put.length+remove.length,questions:questions.length}
}

async function asPhone(channel:Channel,device:Device):Promise<Outcome> {
  const {vault,memory} = await device.read()
  const points = vault.records.length ? memory.points : []
  await greet(channel,device,points.map(p=>p.id))
  const {point:shared} = await hear<{point:string|null}>(channel,'base')
  const common = points.find(p=>p.id===shared)
  const {edits,removed} = changedSince(vault.records,common?.rows)
  const offer:Offer = {point:common?.id ?? null,edits,removed,answers:vault.records.length ? memory.answers : [],assets:vault.assets.map(a=>a.id)}
  await say(channel,{type:'offer',...offer})
  const {assets:need} = await hear<{assets:string[]}>(channel,'need')
  await sendAssets(channel,vault.assets,need,n=>device.progress?.('Sending picture '+n+' of '+need.length))
  const verdict = await hear<Verdict>(channel,'verdict')
  if (!verdict.id) return {received:0,sent:0,questions:memory.questions.length}
  const added = await receiveAssets(channel,verdict.assets,n=>device.progress?.('Receiving picture '+n+' of '+verdict.assets.length))

  const rows = byId(vault.records)
  // The laptop compared with the numbers that were sent.
  for (const r of edits) rows.set(r.id,r)
  for (const id of verdict.remove) rows.delete(id)
  for (const r of verdict.put) rows.set(r.id,r)
  if (rows.size!==verdict.order.length || verdict.order.some(id=>!rows.has(id))) throw Error('The devices disagree. Nothing was changed.')
  const records = verdict.order.map(id=>rows.get(id)!), held = new Set(verdict.held)
  const rest = records.filter(r=>!held.has(r.id)), old = (common?.rows ?? []).filter(r=>held.has(r.id))
  if (!device.hold(vault)) {
    await say(channel,{type:'stop',reason:'changed'})
    throw new ChangedMeanwhile('changed')
  }
  try {
    await say(channel,{type:'ready'})
    await hearSoon(channel,'saved')
    const dirty = added.length || !sameOrder(vault.records,records) || records.some((r,i)=>!same(r,vault.records[i]))
    await device.save(dirty ? {...vault,records,assets:[...vault.assets,...added]} : undefined,
      // The laptop has this point already, so an older one is of no use here.
      {points:[{id:verdict.id,rows:[...rest,...old]}],answers:[],questions:verdict.questions})
  } finally { device.release() }
  await say(channel,{type:'saved'}).catch(()=>{})
  return {received:verdict.put.length+verdict.remove.length,sent:verdict.sent,questions:verdict.questions.length}
}

export async function exchange(channel:Channel,device:Device):Promise<Outcome> {
  try { return await (device.side==='laptop' ? asLaptop : asPhone)(channel,device) }
  catch (err) {
    if (err instanceof Error && err.message==='changed') throw new ChangedMeanwhile('Something was saved during the sync.')
    // Tell the other end, if it is still there, so that it does not wait.
    if (!(err instanceof ChangedMeanwhile)) await say(channel,{type:'stop',reason:err instanceof Error ? err.message : String(err)}).catch(()=>{})
    throw err
  }
}
