/** Undo frames keep changed values and the original order, including duplicate titles. */
type Entity = { id: string }
export type Frame<T> = { order: string[], replaced: T[] }

function index<T extends Entity>(rows: T[]) {
  const map = new Map<string,T>()
  for (const row of rows) {
    if (typeof row.id !== 'string' || !row.id || map.has(row.id)) throw Error('Missing or duplicate record ID')
    map.set(row.id, row)
  }
  return map
}

export function changes<T extends Entity>(before: T[], after: T[], same: (a:T,b:T)=>boolean) {
  const old = index(before), next = index(after)
  const frame: Frame<T> = {order: [...old.keys()], replaced: []}
  const put: T[] = [], remove: string[] = []
  for (const row of before) {
    const updated = next.get(row.id)
    if (!updated) remove.push(row.id)
    if (!updated || !same(row,updated)) {
      frame.replaced.push(row)
      if (updated) put.push(updated)
    }
  }
  for (const row of after) if (!old.has(row.id)) put.push(row)
  return {frame, put, remove}
}

export function rewind<T extends Entity>(rows:T[], frame:Frame<T>): T[] {
  const byId = index(rows)
  for (const row of frame.replaced) byId.set(row.id,row)
  return frame.order.map(id=>{
    const row = byId.get(id)
    if (!row) throw Error('Incomplete vault or snapshot. No changes written.')
    return row
  })
}
