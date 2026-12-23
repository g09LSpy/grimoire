import type { Asset, VaultRecord } from '../sync/vault.ts'
import { FORMAT, checkFormat } from '../sync/format.ts'
import { share, unshare, type Part, type Shared } from './share.ts'

type Selection = { records: VaultRecord[], assets: Asset[] }
type Attachment = { id: string, type: string }
// Releases up to 0.7.0 insist on version 1 and ignore format, so new packs still open there.
type Manifest = { retained?:string[], version: 1, format?: number, records: VaultRecord[], assets: Attachment[] }
/** A vault that does not fit in version 1. The records follow the manifest in entries of their own, first the values
 * they share, then the records. Older apps refuse the version, so version 1 is used whenever it is large enough. */
type LargeManifest = Omit<Manifest,'version'|'records'> & { version: 2, format: number, records: number, shared: number, parts: number }
const MiB = 1024 * 1024
const old = { pack: 128 * MiB, manifest: 32 * MiB, records: 20000, assets: 4095 }
const large = { pack: 1024 * MiB, manifest: 32 * MiB, records: 200000, assets: 60000 }
const largeFormat = 3
/** Text entries aim for this size. One big record may exceed it, up to the hard limit. */
const batch = 16 * MiB
const maxText = 256 * MiB
export const maxPack = large.pack
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })
const crc = Uint32Array.from({ length: 256 }, (_, x) => {
  for (let n = 0; n < 8; n++) x = (x >>> 1) ^ ((x & 1) ? 0xedb88320 : 0)
  return x
})

function check(ok: unknown, detail = 'Invalid or corrupt Grimoire pack'): asserts ok {
  if (!ok) throw Error(detail)
}
function checksum(bytes: Uint8Array) {
  let n = 0xffffffff
  for (const b of bytes) n = (n >>> 8) ^ crc[(n ^ b) & 255]
  return ~n >>> 0
}
function validId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,127}$/.test(id)
}
function validDate(s: unknown) {
  return typeof s === 'string' && Number.isFinite(Date.parse(s))
}
function validObject(x: unknown) {
  return x !== null && typeof x === 'object' && !Array.isArray(x)
}
function strings(x: unknown) {
  return Array.isArray(x) && x.every(v => typeof v === 'string')
}
function references(records: VaultRecord[], limit = large.records) {
  check(Array.isArray(records) && records.length <= limit, 'Expected at most '+limit.toLocaleString('en')+' records')
  const seen = new Set<string>()
  const wanted = new Set<string>()
  function visit(v: unknown, depth = 0) {
    check(depth < 64, 'Pack structure too deep')
    if (typeof v === 'number') check(Number.isFinite(v))
    if (v && typeof v === 'object') {
      for (const key of Object.keys(v)) {
        const value = (v as Record<string, unknown>)[key]
        visit(value, depth + 1)
      }
    }
  }
  function validateRow(r: VaultRecord) {
    check(r && validId(r.id) && r.role === 'dm' && r.ownerId === 'dm' && typeof r.kind === 'string' && typeof r.title === 'string' &&
      typeof r.body === 'string' && validObject(r.fields) && Number.isSafeInteger(r.revision) && r.revision > 0 &&
      validDate(r.updatedAt) && strings(r.tags) && strings(r.review) && Array.isArray(r.notes) &&
      (r.history === undefined || Array.isArray(r.history)), 'Invalid DM record')
    for (const n of r.notes) {
      check(n && typeof n.text === 'string' && typeof n.pinned === 'boolean' && validDate(n.at), 'Invalid note')
    }
    for (const ref of [r,...r.notes]) if (ref.imageId !== undefined) {
      check(validId(ref.imageId), 'Invalid attachment reference')
      wanted.add(ref.imageId)
    }
  }
  for (const r of records) {
    check(r && validId(r.id) && !seen.has(r.id), 'Duplicate or invalid record ID')
    seen.add(r.id)
    validateRow(r)
    for (const prior of r.history ?? []) {
      // An import before 0.8.0 left `history: undefined` on older versions. It holds nothing, and JSON leaves it out.
      check(validObject(prior) && (prior as VaultRecord).history === undefined, 'Invalid history entry')
      validateRow(prior as VaultRecord)
    }
    visit(r)
  }
  return wanted
}
function validateAssets(m: Pick<Manifest,'assets'|'retained'>, needed: Set<string>, limit: number) {
  check(Array.isArray(m.assets) && m.assets.length <= limit, 'Unsupported pack manifest')
  if(m.retained!==undefined){
    check(strings(m.retained)&&m.retained.length<=limit)
    for(const id of m.retained){check(validId(id)&&!needed.has(id));needed.add(id)}
  }
  for (const a of m.assets) {
    check(a && validId(a.id) && needed.delete(a.id), 'Unexpected or duplicate attachment')
    check(typeof a.type === 'string' && /^image\/(png|jpeg|webp)$/.test(a.type), 'Unsupported image type')
  }
  check(!needed.size, 'Missing attachment')
}
function isLarge(m: Manifest | LargeManifest): m is LargeManifest {
  checkFormat(m?.format, 'pack', m?.version === 2 ? largeFormat : FORMAT)
  if (m?.version === 2) {
    check(m.format === largeFormat && Array.isArray(m.assets) && m.assets.length <= large.assets &&
      [m.records, m.shared, m.parts].every(n => Number.isSafeInteger(n) && n >= 0), 'Unsupported pack manifest')
    return true
  }
  check(m?.version === 1, 'Unsupported pack manifest')
  return false
}

// Canonical ZIP32 subset. No compression, encryption, descriptors, comments,
// user-controlled paths or file extraction. Both headers are checked in full.
function header(i: number, size: number, sum: number, offset?: number) {
  const name = encoder.encode(i === 0 ? 'manifest.json' : 'assets/' + i + '.bin')
  const central = offset !== undefined
  const head = new Uint8Array((central ? 46 : 30) + name.length)
  const v = new DataView(head.buffer)
  v.setUint32(0, central ? 0x02014b50 : 0x04034b50, true)
  if (central) {
    v.setUint16(4, 20, true)
    v.setUint32(42, offset, true)
  }
  const base = central ? 2 : 0
  v.setUint16(base + 4, 20, true)
  v.setUint16(base + 12, 33, true) // 1980-01-01
  v.setUint32(base + 14, sum, true)
  v.setUint32(base + 18, size, true)
  v.setUint32(base + 22, size, true)
  v.setUint16(base + 26, name.length, true)
  head.set(name, head.length - name.length)
  return head
}
function footer(count: number, size: number, offset: number) {
  const v = new DataView(new ArrayBuffer(22))
  v.setUint32(0, 0x06054b50, true)
  v.setUint16(8, count, true)
  v.setUint16(10, count, true)
  v.setUint32(12, size, true)
  v.setUint32(16, offset, true)
  return new Uint8Array(v.buffer)
}

/** The manifest of version 1, or nothing if this selection is too large for it. */
function oldManifest(manifest: Manifest) {
  const {records,assets} = manifest
  if (records.length > old.records || assets.length > old.assets) return
  let size = 0
  for (const r of records) {
    // One row can be longer than the longest string there is, which JSON.stringify reports as a RangeError.
    try { size += JSON.stringify(r).length } catch (err) { if (err instanceof RangeError) return; throw err }
    if (size > old.manifest) return
  }
  const json = new Blob([JSON.stringify(manifest)])
  return json.size <= old.manifest ? json : undefined
}

/** JSON lists of about `batch` characters each. */
function lists(items: unknown[]) {
  const files: Blob[] = []
  let texts: string[] = [], size = 0
  const flush = () => {
    if (texts.length) files.push(new Blob(['[',texts.join(','),']']))
    texts = []
    size = 0
  }
  for (const item of items) {
    let text: string
    try { text = JSON.stringify(item) }
    catch (err) { if (err instanceof RangeError) throw Error('One entry is too large for a pack. Nothing was lost.'); throw err }
    if (size + text.length > batch) flush()
    texts.push(text)
    size += text.length
  }
  flush()
  return files
}

function largeFiles({records,assets,retained}: Manifest) {
  const {shared,parts} = share(records)
  const first = lists(shared), rest = lists(parts)
  const manifest: LargeManifest = {version: 2, format: largeFormat, records: records.length, shared: first.length, parts: rest.length, assets}
  if (retained) manifest.retained = retained
  return [new Blob([JSON.stringify(manifest)]), ...first, ...rest]
}

/** About how large a pack of the whole vault is, without packing it. */
export function packSize({records,assets}: Selection) {
  const {shared,parts} = share(records)
  const texts = [...lists(shared),...lists(parts)].reduce((n,f) => n + f.size, 0)
  return texts + assets.reduce((n,a) => n + a.blob.size + 120, 0)
}

/** Packs the records with the pictures they use, or with all pictures. `limit` is the largest size the reader accepts. */
export async function exportPack({records,assets}: Selection, retainAll=false, limit=maxPack): Promise<Blob> {
  const wanted = references(records)
  const selected = assets.filter(a => retainAll || wanted.has(a.id))
  const manifest: Manifest = {version: 1, format: FORMAT, records, assets: selected.map(({id,blob}) => ({id, type:blob.type}))}
  const retained=selected.filter(a=>!wanted.has(a.id)).map(a=>a.id)
  if(retained.length)manifest.retained=retained
  validateAssets(manifest, wanted, large.assets)
  const blobs = selected.map(a => a.blob)
  check(blobs.every(b => b instanceof Blob && b.size > 0), 'Empty asset')
  const total = (files: Blob[]) => files.reduce((n,f) => n + f.size + 120, 22)
  const json = oldManifest(manifest)
  let files = json && [json, ...blobs]
  if (!files || total(files) > old.pack) files = [...largeFiles(manifest), ...blobs]
  check(files[0].size <= large.manifest && files.slice(1, files.length - blobs.length).every(f => f.size <= maxText), 'An entry is too large for a pack')
  check(total(files) <= limit, 'This needs '+Math.ceil(total(files)/MiB)+' MiB and there is room for '+limit/MiB+
    ' MiB. Nothing was lost. Export one campaign at a time to make smaller packs.')
  const parts: BlobPart[] = [], directory: Uint8Array<ArrayBuffer>[] = []
  let offset = 0, centralSize = 0
  for (const [i,file] of files.entries()) {
    const sum = checksum(new Uint8Array(await file.arrayBuffer()))
    const head = header(i, file.size, sum)
    const central = header(i, file.size, sum, offset)
    parts.push(head, file)
    directory.push(central)
    offset += head.length + file.size
    centralSize += central.length
  }
  return new Blob([...parts, ...directory, footer(directory.length, centralSize, offset)], {type:'application/zip'})
}

export async function importPack(blob: Blob): Promise<Selection> {
  check(blob instanceof Blob && blob.size >= 22 && blob.size <= large.pack, 'Invalid pack size')
  // One entry at a time, so that a large pack is never in memory as a whole.
  const read = async (from: number, size: number) => {
    check(from + size <= blob.size)
    return new Uint8Array(await blob.slice(from, from + size).arrayBuffer())
  }
  const end = await read(blob.size - 22, 22)
  const count = new DataView(end.buffer).getUint16(10, true)
  check(count > 0)
  const directory: Uint8Array<ArrayBuffer>[] = []
  const assets: Asset[] = []
  const shared: Shared[] = [], parts: Part[] = []
  let manifest: Manifest | LargeManifest | undefined
  let cursor = 0
  function match(actual: Uint8Array, expected: Uint8Array) {
    check(actual.length === expected.length && expected.every((b,i) => actual[i] === b))
    cursor += expected.length
  }
  for (let i=0; i<count; i++) {
    const fixed = new DataView((await read(cursor, 30)).buffer)
    const size = fixed.getUint32(18, true)
    const sum = fixed.getUint32(14, true)
    check(size > 0 && (i > 0 || size <= large.manifest))
    directory.push(header(i, size, sum, cursor))
    const head = header(i, size, sum)
    match(await read(cursor, head.length), head)
    const payload = await read(cursor, size)
    check(checksum(payload) === sum, 'Pack checksum failed')
    const texts = manifest?.version === 2 ? manifest.shared + manifest.parts : 0
    if (i === 0) {
      const parsed: Manifest | LargeManifest = JSON.parse(decoder.decode(payload))
      if (isLarge(parsed)) check(parsed.assets.length + parsed.shared + parsed.parts + 1 === count)
      else {
        check(blob.size <= old.pack, 'Invalid pack size')
        validateAssets(parsed, references(parsed.records, old.records), old.assets)
        check(parsed.assets.length + 1 === count)
      }
      manifest = parsed
    } else if (i <= texts) {
      check(size <= maxText)
      const list = JSON.parse(decoder.decode(payload))
      check(Array.isArray(list))
      const target: unknown[] = i <= (manifest as LargeManifest).shared ? shared : parts
      for (const item of list) target.push(item)
    } else {
      check(manifest)
      const {id,type} = manifest.assets[i-1-texts]
      assets.push({id, blob:blob.slice(cursor,cursor+size,type)})
    }
    cursor += size
  }
  const start = cursor
  const tail = await read(start, blob.size - start)
  for (const central of directory) match(tail.subarray(cursor - start, cursor - start + central.length), central)
  match(tail.subarray(cursor - start), footer(count,cursor-start,start))
  check(cursor === blob.size && manifest)
  if (manifest.version === 1) return {records:manifest.records,assets}
  check(parts.length === manifest.records && parts.length <= large.records)
  const records = unshare(shared, parts) as VaultRecord[]
  validateAssets(manifest, references(records), large.assets)
  return {records,assets}
}
