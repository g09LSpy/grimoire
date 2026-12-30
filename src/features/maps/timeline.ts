import type {Chart} from './model.ts'

type Command={label:string,before:Partial<Chart>,after:Partial<Chart>}
export function timeline(initial:Chart){
  let current=initial,cursor=0
  const commands:Command[]=[]
  return {
    get value(){return current},
    get cursor(){return cursor},
    labels(){return ['Opened map',...commands.map(c=>c.label)]},
    apply(after:Partial<Chart>,label:string){
      const before=Object.fromEntries(Object.keys(after).map(k=>[k,current[k as keyof Chart]]))
      commands.length=cursor
      commands.push({label,before,after})
      cursor++
      current={...current,...after}
      return current
    },
    /** Looks at another floor. That is no edit, so it adds no step. */
    visit(floor:number){return current={...current,floor}},
    go(to:number){
      if(!Number.isInteger(to)||to<0||to>commands.length)return current
      while(to<cursor)current={...current,...commands[--cursor].before}
      while(to>cursor)current={...current,...commands[cursor++].after}
      return current
    }
  }
}

export type Draft={title:string,chart:Chart,revision:number,at:number}
export type Checkpoint={name:string,chart:Chart,at:number}

// Independent recovery store. A draft never advances the live campaign head.
function recovery<T>(key:string,mode:'read'|'write'|'clear',value?:T):Promise<T|undefined>{
  return new Promise((resolve,reject)=>{
    const open=indexedDB.open('grimoire-atlas-recovery',1)
    open.onupgradeneeded=()=>open.result.createObjectStore('drafts')
    open.onerror=()=>reject(open.error)
    open.onsuccess=()=>{
      const db=open.result
      try{
        const tx=db.transaction('drafts',mode==='read'?'readonly':'readwrite'),store=tx.objectStore('drafts')
        const req=mode==='read'?store.get(key):mode==='write'?store.put(value,key):store.delete(key)
        tx.oncomplete=()=>{db.close();resolve(mode==='read'?req.result:undefined)}
        tx.onabort=()=>{db.close();reject(tx.error)}
      }catch(error){db.close();reject(error)}
    }
  })
}
export function drafts(key:string,onError:()=>void){
  let queue=Promise.resolve(),timer:ReturnType<typeof setTimeout>|undefined
  const schedule=(work:()=>Promise<unknown>)=>queue=queue.then(work).then(()=>{},onError)
  return {
    load:()=>recovery<Draft>(key,'read'),
    put(value:Draft){
      clearTimeout(timer)
      timer=setTimeout(()=>schedule(()=>recovery(key,'write',value)),500)
    },
    clear(){
      clearTimeout(timer)
      return schedule(()=>recovery(key,'clear'))
    }
  }
}
