// Large packs store a repeated map or picture once. A record's twelve versions often hold the same picture,
// and each of them would otherwise repeat it.
/** Where a shared value belongs: its number, then the path of keys that leads to it. */
export type Ref = [number, ...(string|number)[]]
export type Part = { value: unknown, refs: Ref[] }
/** A picture as data, or a chart whose pictures are shared too. Nothing nests deeper than that. */
export type Shared = string | Part

/** Shorter values are not worth a reference. */
const small = 4096
/** Restored charts together, in characters of JSON. Stops a small hostile pack from filling the memory. */
const maxRestored = 1024 ** 3
const isPicture = (v:unknown) => typeof v==='string' && v.length>=small && v.startsWith('data:image/')
const fail = ():never => { throw Error('Invalid or corrupt Grimoire pack') }

/** Splits records into shared values and what remains. The records themselves are not changed.
 * Charts that would go over the limit of `unshare` stay where they are, so whatever is written can be read. */
export function share(records:unknown[],limit=maxRestored):{shared:Shared[], parts:Part[]} {
  const shared:Shared[] = []
  const known = new Map<string,number>()
  let restored = 0
  function number(key:string, value:Shared) {
    let id = known.get(key)
    if (id===undefined) {
      id = shared.push(value)-1
      known.set(key,id)
    }
    return id
  }
  function split(root:unknown, inChart=false):Part {
    const refs:Ref[] = []
    function visit(value:unknown, path:(string|number)[]):unknown {
      if (isPicture(value)) {
        refs.push([number(value as string,value as string),...path])
        return null
      }
      if (!value || typeof value!=='object') return value
      if (!inChart && path.at(-1)==='chart' && !Array.isArray(value)) {
        const chart = split(value,true), json = JSON.stringify(chart)
        if (json.length>=small && restored+json.length<=limit) {
          restored += json.length
          refs.push([number(json,chart),...path])
          return null
        }
      }
      let copy:any
      for (const key of Object.keys(value)) {
        if (key==='__proto__') continue
        const old = (value as Record<string,unknown>)[key]
        const next = visit(old,[...path,Array.isArray(value) ? Number(key) : key])
        if (next===old) continue
        copy ??= Array.isArray(value) ? value.slice() : {...value}
        copy[key] = next
      }
      return copy ?? value
    }
    return {value:visit(root,[]),refs}
  }
  return {parts:records.map(r=>split(r)),shared}
}

/** Puts the shared values back. Every version gets a chart object of its own. */
export function unshare(shared:Shared[], parts:Part[], limit=maxRestored):unknown[] {
  const sizes = shared.map(v=>typeof v==='string' ? 0 : JSON.stringify(v).length)
  let restored = 0
  function fill(part:Part, inChart=false):unknown {
    if (!part || typeof part!=='object' || !Array.isArray(part.refs)) fail()
    for (const ref of part.refs) {
      if (!Array.isArray(ref) || ref.length<2) fail()
      const [id,...path] = ref
      let value:unknown = Number.isSafeInteger(id) ? shared[id] : undefined
      if (typeof value!=='string') {
        if (!value || inChart) fail()
        restored += sizes[id]
        if (restored>limit) throw Error('The maps in this pack are too large to open.')
        value = fill(structuredClone(value) as Part,true)
      }
      let holder:any = part.value
      for (const [i,key] of path.entries()) {
        if (!holder || typeof holder!=='object' || key==='__proto__' || !Object.hasOwn(holder,key)) fail()
        if (i<path.length-1) holder = holder[key]
        else if (holder[key]!==null) fail()
        else holder[key] = value
      }
    }
    return part.value
  }
  return parts.map(p=>fill(p))
}
