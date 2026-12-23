/** The original, unmodified string remains in a separate durable backup.
 * The caller commits the returned records and blobs in one transaction. */
export type Asset = { id: string, blob: Blob }
type Fields = Record<string, unknown>
export type MigratedRecord = {
  id: string, kind: string, title: string, body: string, fields: Fields,
  tags: string[], role: 'dm', ownerId: 'dm', revision: number, updatedAt: string,
  notes: [], review: string[], imageId?: string
}

const marker = '\n⟡GRIMOIRE⟡'
function object(v: unknown): v is Fields {
  return !!v && typeof v === 'object' && !Array.isArray(v)
}

function sheet(text: string): [string, Fields] {
  const i = text.lastIndexOf(marker)
  if (i !== -1) {
    try {
      const fields = JSON.parse(text.slice(i + marker.length))
      if (object(fields)) return [text.slice(0, i), fields]
    } catch { /* A literal marker in free text must survive. */ }
  }
  return [text, {}]
}

function atlas(text: string): [string, Fields] {
  const m: unknown = JSON.parse(text)
  const size = (n: unknown) => typeof n === 'number' && Number.isInteger(n) && n >= 4 && n <= 60
  const point = (p: unknown) => Array.isArray(p) && p.length === 2 &&
    p.every(x => Number.isFinite(x) && Math.abs(x) < 100000)
  if (!object(m) || !size(m.cols) || !size(m.rows) || !Array.isArray(m.lines) ||
      !m.lines.every(l => Array.isArray(l) && Array.isArray(l[1]) && l[1].length && l[1].every(point))) {
    throw Error('Invalid map dimensions or coordinates')
  }
  return ['', m]
}

function imageAsset(url: unknown): Asset {
  const prefix = typeof url === 'string' && /^data:(image\/(?:png|jpeg|webp));base64,/i.exec(url)
  if (!prefix || typeof url !== 'string') throw Error('Unsupported embedded image')
  const decoded = atob(url.slice(prefix[0].length))
  if (!decoded.length) throw Error('Empty image')
  const bytes = new Uint8Array(decoded.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = decoded.charCodeAt(i)
  return { id: crypto.randomUUID(), blob: new Blob([bytes], { type: prefix[1] }) }
}

export async function migrate(raw: string, backup: (raw: string) => Promise<void>) {
  await backup(raw)
  const source: unknown = JSON.parse(raw.replace(/^\uFEFF/, ''))
  const rows = object(source) ? source.data : source
  if (!Array.isArray(rows) || (object(source) &&
      ('grimoire' in source ? source.grimoire !== 1 : typeof source.rev !== 'string'))) {
    throw Error('Expected a legacy journal, version 1 export or local journal array')
  }
  const assets: Asset[] = []
  const updatedAt = new Date().toISOString()
  const records = rows.map((row, i): MigratedRecord => {
    if (!Array.isArray(row) || row.length !== 4 || !row.every(v => typeof v === 'string')) {
      throw Error('Invalid journal entry ' + (i + 1))
    }
    const [kind, tag, title, text] = row
    const [body, fields] = kind === 'Atlas' ? atlas(text) : sheet(text)
    const record: MigratedRecord = {
      id: crypto.randomUUID(), kind, tags: [tag], title, body, fields, revision: 1,
      role: 'dm', ownerId: 'dm', updatedAt, notes: [], review: []
    }
    if (fields.image) {
      const asset = imageAsset(fields.image)
      assets.push(asset)
      record.imageId = asset.id
      delete fields.image
    }
    if (kind === 'Characters') {
      if (!('Species' in fields) && 'Race' in fields) fields.Species = fields.Race
      // Do not infer the original unmodified ability scores or reapply bonuses.
      record.review = ['Species traits', 'Background ability increases', 'Origin feat',
        'Class and subclass features', 'Weapon mastery', 'Spells']
    }
    return record
  })
  return { records, assets }
}

type Known = Pick<MigratedRecord, 'kind'|'title'|'body'|'fields'|'tags'> & { history?: unknown[] }
// Keys in one order, so equal fields give equal text however they were built.
const ordered = (_: string, v: unknown) => object(v) ?
  Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v
const signature = (r: Known, fields: unknown = r.fields) => JSON.stringify([r.kind, r.title, r.body, fields], ordered)

/** Says for each legacy entry whether the vault holds it already, as it is or in an earlier version.
 * Every vault entry answers for one legacy entry, so a second identical one still counts as new. */
export function alreadyImported(drafts: Known[], existing: Known[]): string[] {
  const versions = existing.map(r => {
    const all = [r, ...(r.history ?? []) as Known[]].filter(v => object(v?.fields))
    // A rebuilt character and a converted map keep their original for good, also when old versions have gone.
    const originals = all.flatMap(v => {
      const { chart, checkpoints: _, originalCharacter, originalBody, ...rest } = v.fields
      if (object(originalCharacter)) {
        return [signature({ ...v, body: typeof originalBody === 'string' ? originalBody : v.body }, originalCharacter)]
      }
      return chart === undefined ? [] : [signature(v, rest)]
    })
    return { tags: all.flatMap(v => v.tags ?? []), keys: new Set([...all.map(v => signature(v)), ...originals]) }
  })
  const holders = new Map<string, number[]>()
  versions.forEach((v, i) => { for (const k of v.keys) holders.set(k, [...holders.get(k) ?? [], i]) })
  const used = new Set<number>()
  return drafts.map(draft => {
    const at = holders.get(signature(draft))?.find(i => !used.has(i))
    if (at === undefined) return ''
    used.add(at)
    return 'Already in your grimoire' + (draft.tags.every(t => versions[at].tags.includes(t)) ? '' : ', with another status')
  })
}
