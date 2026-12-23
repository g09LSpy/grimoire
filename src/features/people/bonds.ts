// How somebody is tied to the rest of the campaign. @ stands for the other one: a person, a character, a place or a
// faction of this campaign, or somebody who is made up on the spot.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {dossier} from '../campaign/engine.ts'

export type Bond={key:string,text:string,role:string,/** The entry it is about. */ target?:string,locked?:boolean}
type Kind='person'|'hero'|'place'|'faction'|'new'
type Line=[role:string,text:string]
const lines:Record<Kind,Line[]>={
person:[
['Related','Owes @ more money than the house is worth.'],
['Related','Was once engaged to @. Neither of them talks about it.'],
['Ally','Would lie to anybody for @, and has.'],
['Enemy','Blames @ for a fire that killed somebody dear.'],
['Related','Is a cousin of @ by marriage, and hopes nobody finds out.'],
['Ally','Sends @ a letter every month. The answers have stopped.'],
['Enemy','Plays cards with @ every week, and knows that @ cheats.'],
['Related','Learned the trade from @, and then took half the customers along.'],
['Enemy','Saw what @ did that night, and is waiting to be paid for it.'],
['Related','Is in love with @, and thinks it is a secret.'],
['Ally','Hides something for @, without having looked inside.'],
['Enemy','Has sworn never to be under the same roof as @.'],
['Related','Is the only one who still calls @ by a childhood name.'],
['Ally','Was pulled out of the river by @, and has been trying to repay it since.'],
['Enemy','Spreads a rumour about @ that happens to be true.']],
hero:[
['Related','Mistakes @ for somebody who died in the war.'],
['Enemy','Has seen a drawing of @ on a notice, and kept the notice.'],
['Ally','Heard a song about @, and believes every word.'],
['Related','Once met a relative of @, and has a message to pass on.'],
['Enemy','Lost a bet because of something @ did.'],
['Ally','Had a dream in which @ opened a door that should stay closed.'],
['Related','Recognises something that @ carries, and wants to know where it came from.'],
['Ally','Takes an instant liking to @, and cannot say why.']],
place:[
['Located in','Can be found at @ on most evenings.'],
['Located in','Was born at @, and will not go back.'],
['Located in','Knows a way into @ that is on no map.'],
['Located in','Is looking for somebody who was last seen at @.'],
['Located in','Pays a boy to keep an eye on @.'],
['Located in','Claims to own a part of @, and has a paper to prove it.']],
faction:[
['Member of','Belongs to @, and has begun to have doubts.'],
['Related','Was thrown out of @, and kept the ring.'],
['Member of','Reports to @ once a week, for a little money.'],
['Enemy','Has been running from @ for three years.'],
['Related','Would give anything to be let into @.'],
['Enemy','Knows what @ is planning, but not whom to tell.']],
new:[
['Related','Has a twin, @, and they have not spoken for ten years.'],
['Related','Shares a house with @, who never leaves the attic.'],
['Related','Takes care of an old teacher, @, who forgets more every day.'],
['Related','Was married to @, who went out for bread one morning.'],
['Related','Works for @, who has not been seen in public since winter.'],
['Related','Is raising a child of @, and tells everybody it is a niece.'],
['Related','Has an old rival, @, with a shop across the street.'],
['Related','Is being followed by @, or believes so.'],
['Related','Visits the grave of @ every week. It is empty.'],
['Related','Trusts nobody but @, a dog of great age.']]}

const kindOf=(r:Row):Kind|undefined=>r.kind==='NPCs'?'person':r.kind==='Characters'?'hero':r.kind==='Places'?'place':r.kind==='Factions'?'faction':undefined
const mark=(t:string)=>/[[\]\n]/.test(t)
const known=(rows:Row[],self:string)=>rows.filter(r=>kindOf(r)&&r.id!==self&&r.title.trim()&&!mark(r.title))
/** Entries somebody can be tied to. The dead and the missing are left in peace. */
export const ties=(rows:Row[],self='')=>known(rows,self).filter(r=>!r.fields.done&&!['Deceased','Missing'].includes(String(dossier(r).Status)))

export type BondNeeds={rows:Row[],rng:()=>number,/** A first name for somebody who does not exist yet. */ stranger:()=>string,self?:string}
/** `taken` are the ties that are there already: no two about the same one, and none twice. */
export function newBond({rows,rng,stranger,self}:BondNeeds,taken:Bond[]=[]):Bond{
  const pick=<T>(list:T[])=>list[Math.floor(rng()*list.length)]
  const used=new Set(taken.map(b=>b.target)),free=ties(rows,self).filter(r=>!used.has(r.id))
  const chances:[Kind,number][]=[['person',5],['faction',2],['place',2],['hero',2]]
  const open=chances.filter(([k])=>free.some(r=>kindOf(r)===k))
  // Sometimes somebody new, also in a campaign that is full of people.
  let at=rng()*(open.reduce((n,[,w])=>n+w,0)+2.5)
  const kind=open.find(([,w])=>(at-=w)<0)?.[0]??'new'
  const target=kind==='new'?undefined:pick(free.filter(r=>kindOf(r)===kind)),name=target?.title??stranger()
  const fresh=lines[kind].filter(([,t])=>!taken.some(b=>b.text===t.replaceAll('@',()=>name)||same(b.text,t))),[role,text]=pick(fresh.length?fresh:lines[kind])
  return {key:'b'+Math.floor(rng()*1e12).toString(36),role,text:text.replaceAll('@',()=>name),target:target?.id}
}
// The same sentence about somebody else.
export const same=(text:string,line:string)=>{const parts=line.split('@');return parts[0].length>8&&text.startsWith(parts[0])&&text.endsWith(parts.at(-1)!)}

const word=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
const names=(title:string)=>new RegExp(`(?<![\\p{L}\\p{N}])${word(title)}(?![\\p{L}\\p{N}])`,'u')
/** The entry a sentence is about: the one it was made for, or else the longest name that stands in it. */
export function subject(b:Pick<Bond,'text'|'target'>,rows:Row[],self=''):Row|undefined{
  let rest=b.text
  const found:Row[]=[]
  // The longest name first, so that "Oda Brand the Elder" is not taken for Oda Brand.
  for(const r of known(rows,self).filter(r=>b.text.includes(r.title)).sort((x,y)=>y.title.length-x.title.length)){
    if(!names(r.title).test(rest))continue
    found.push(r)
    rest=rest.replace(new RegExp(names(r.title),'gu'),m=>'\0'.repeat(m.length))
  }
  return found.find(r=>r.id===b.target)??found[0]
}
/** The sentence with the name as a link, as it is kept. */
export function linkedText(b:Pick<Bond,'text'|'target'>,rows:Row[],self=''):string{
  const text=b.text.replace(/\s+/g,' ').trim(),row=subject({...b,text},rows,self)
  if(!row||text.includes('[['+row.title+']]'))return text
  let done=false
  // What stands between brackets is a link already.
  return text.split(/(\[\[[^\]]*\]\])/).map(part=>{
    if(done||part.startsWith('[['))return part
    return part.replace(names(row.title),()=>{done=true;return '[['+row.title+']]'})
  }).join('')
}
