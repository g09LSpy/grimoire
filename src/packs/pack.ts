import type { Asset, VaultRecord } from '../sync/vault.ts'
import { FORMAT, checkFormat } from '../sync/format.ts'

type Selection = { records: VaultRecord[], assets: Asset[] }
type Attachment = { id: string, type: string }
// Releases up to 0.7.0 insist on version 1 and ignore format, so new packs still open there.
type Manifest = { retained?:string[], version: 1, format?: number, records: VaultRecord[], assets: Attachment[] }
const MiB = 1024 * 1024
const maxPack = 128 * MiB
const maxManifest = 32 * MiB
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
function references(records: VaultRecord[]) {
  check(Array.isArray(records) && records.length <= 20000, 'Expected at most 20,000 records')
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
function validateManifest(m: Manifest) {
  checkFormat(m?.format, 'pack')
  check(m?.version === 1 && Array.isArray(m.assets) && m.assets.length <= 4095, 'Unsupported pack manifest')
  const needed = references(m.records)
  if(m.retained!==undefined){
    check(strings(m.retained)&&m.retained.length<=4095)
    for(const id of m.retained){check(validId(id)&&!needed.has(id));needed.add(id)}
  }
  for (const a of m.assets) {
    check(a && validId(a.id) && needed.delete(a.id), 'Unexpected or duplicate attachment')
    check(typeof a.type === 'string' && /^image\/(png|jpeg|webp)$/.test(a.type), 'Unsupported image type')
  }
  check(!needed.size, 'Missing attachment')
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

export async function exportPack({records,assets}: Selection, retainAll=false): Promise<Blob> {
  const wanted = references(records)
  const selected = assets.filter(a => retainAll || wanted.has(a.id))
  const manifest: Manifest = {version: 1, format: FORMAT, records, assets: selected.map(({id,blob}) => ({id, type:blob.type}))}
  const retained=selected.filter(a=>!wanted.has(a.id)).map(a=>a.id)
  if(retained.length)manifest.retained=retained
  validateManifest(manifest)
  const json = encoder.encode(JSON.stringify(manifest))
  check(json.length <= maxManifest, 'Pack manifest exceeds 32 MiB')
  const parts: BlobPart[] = [], directory: Uint8Array<ArrayBuffer>[] = []
  let offset = 0, centralSize = 0
  for (const [i,file] of [new Blob([json]), ...selected.map(a => a.blob)].entries()) {
    check(file instanceof Blob && file.size > 0 && file.size + offset <= maxPack, 'Empty asset or oversized pack')
    const sum = checksum(new Uint8Array(await file.arrayBuffer()))
    const head = header(i, file.size, sum)
    const central = header(i, file.size, sum, offset)
    parts.push(head, file)
    directory.push(central)
    offset += head.length + file.size
    centralSize += central.length
  }
  check(offset + centralSize + 22 <= maxPack, 'Pack exceeds 128 MiB')
  return new Blob([...parts, ...directory, footer(directory.length, centralSize, offset)], {type:'application/zip'})
}

export async function importPack(blob: Blob): Promise<Selection> {
  check(blob instanceof Blob && blob.size >= 22 && blob.size <= maxPack, 'Invalid pack size')
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const view = new DataView(bytes.buffer)
  const count = view.getUint16(bytes.length - 12, true)
  check(count > 0 && count <= 4096)
  const directory: Uint8Array<ArrayBuffer>[] = []
  const assets: Asset[] = []
  let manifest: Manifest | undefined
  let cursor = 0
  function match(expected: Uint8Array) {
    check(expected.every((b,i) => bytes[cursor+i] === b))
    cursor += expected.length
  }
  for (let i=0; i<count; i++) {
    check(cursor + 30 <= bytes.length)
    const size = view.getUint32(cursor + 18, true)
    const sum = view.getUint32(cursor + 14, true)
    check(size > 0 && (i > 0 || size <= maxManifest))
    directory.push(header(i, size, sum, cursor))
    match(header(i, size, sum))
    check(cursor + size <= bytes.length)
    const payload = bytes.subarray(cursor,cursor+size)
    check(checksum(payload) === sum, 'Pack checksum failed')
    if (i === 0) {
      const parsed: Manifest = JSON.parse(decoder.decode(payload))
      validateManifest(parsed)
      check(parsed.assets.length + 1 === count)
      manifest = parsed
    } else {
      check(manifest)
      const {id,type} = manifest.assets[i-1]
      assets.push({id, blob:blob.slice(cursor,cursor+size,type)})
    }
    cursor += size
  }
  const start = cursor
  for (const central of directory) match(central)
  match(footer(count,cursor-start,start))
  check(cursor === bytes.length && manifest)
  return {records:manifest.records,assets}
}
