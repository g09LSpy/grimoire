// Node 24. Optional argument is a local copy of the exact source below.
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { validate, expected } from '../src/data/schema.ts'
import type { Category, Entries, RulesIndex } from '../src/data/schema.ts'

const source = 'https://raw.githubusercontent.com/your5e/5e-srd-markdown/f1f5060fd975aa2ffc3e4b336560ded479934d80/dnd/521/SRD_CC_v5.2.1.md'
const sourceHash = 'e4f4803e7cef3d33f42555616fae75abc72ec4f3d79ba1bf344afc906504bec2'
const digest = (s: string) => createHash('sha256').update(s).digest('hex')
const raw = process.argv[2] ? await readFile(process.argv[2], 'utf8') : await fetch(source).then(res => {
  if (!res.ok) throw new Error('Could not download SRD: ' + res.status)
  return res.text()
})
if (digest(raw) !== sourceHash) throw new Error('Unverified SRD source. No outputs changed.')
const attribution = 'This work includes material from the System Reference Document 5.2.1 (“SRD 5.2.1”) by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.'
const index: RulesIndex = { version: '5.2.1', attribution, source, sourceHash, categories: [] }
const names = { glossary: 'Rules glossary', conditions: 'Conditions', classes: 'Classes', backgrounds: 'Backgrounds',
  species: 'Species', feats: 'Feats', spells: 'Spells', monsters: 'Monsters', 'magic-items': 'Magic items',
  equipment: 'Equipment', tables: 'Tables', rules: 'Rules & guidance' }
const data = Object.fromEntries(Object.keys(names).map(k => [k, []])) as unknown as { [K in Category]: Entries[K][] }
const slug = (s: string) => s.toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
function add<K extends Category>(k: K, title: string, body: string,
    ...extra: K extends 'spells' | 'monsters' | 'equipment' | 'backgrounds' ? [Omit<Entries[K], 'id' | 'title' | 'body'>] : []) {
  const id = k + '/' + slug(title)
  const r = { id, title, body: body.trim(), ...extra[0] } as Entries[K]
  data[k].push(r)
}
function split(s: string, level: number) {
  return s.split(new RegExp('^#{' + level + '} ', 'gm')).slice(1).map(block => {
    const n = block.indexOf('\n')
    return { title: block.slice(0, n).replace(/\\([\[\]])/g, '$1'), body: block.slice(n+1).trim() }
  })
}
function prefixes(s: string, level: number) {
  return s.split(new RegExp('^#{' + level + '} ', 'm'))[0].trim()
}
const chapters = Object.fromEntries(split(raw, 1).map(x => [x.title, x.body]))
const sections = (name: string) => split(chapters[name], 2)
for (const x of sections('Classes')) add('classes', x.title, x.body)
for (const x of sections('Character Origins')) {
  const [intro, list] = x.body.split(/^### (?:Background|Species) Descriptions$/m)
  add('rules', x.title, intro)
  for (const {title,body} of split(list, 4)) {
    if (x.title === 'Character Species') add('species', title, body)
    else add('backgrounds', title, body, {
      abilities: body.match(/Ability Scores:\*\* (.+)/)![1].split(', '),
      feat: body.match(/Feat:\*\* (.+)/)![1].replace(/ \(see .*\)$/,'')
    })
  }
}
for (const x of split(chapters.Feats, 3)) {
  if (x.title === 'Parts of a Feat') add('rules', x.title, x.body)
  else for (const f of split(x.body, 4)) add('feats', f.title, f.body)
}
for (const {title, body} of split(chapters['Rules Glossary'], 3)) {
  add('glossary', title, body)
  if (title.endsWith(' [Condition]')) add('conditions', title.replace(' [Condition]', ''), body)
}
for (const {title, body} of split(chapters.Spells.split('## Spell Descriptions')[1], 3)) {
  const [,level,school,classes] = body.match(/^_(?:Level (\d) )?(\w+)(?: Cantrip)? \(([^)]+)\)_/)!
  add('spells', title, body, { level: Number(level ?? 0), school, classes: classes.split(', '),
    ritual: /Casting Time:\*\* .*Ritual/.test(body), concentration: /Duration:\*\* Concentration/.test(body) })
}
for (const x of split(chapters['Magic Items'].split('## Magic Items A-Z')[1], 3)) add('magic-items', x.title, x.body)
for (const group of sections('Monsters A-Z')) {
  for (const x of split(group.body, 3)) {
    // Official 5.2.1 p.290 has this initiative line missing from the transcription.
    const body = x.title === 'Goblin Boss' ? x.body.replace('- **AC** 17\n', '- **AC** 17\n- **Initiative** +2 (12)\n') : x.body
    add('monsters', x.title, body, { creature: body.match(/^_([^_]+)_/)![1], ac: +body.match(/\*\*AC\*\* (\d+)/)![1],
      hp: +body.match(/\*\*HP\*\* (\d+)/)![1], cr: body.match(/\*\*CR\*\* (\S+)/)![1],
      initiative: +body.match(/\*\*Initiative\*\* ([+-]?\d+)/)![1] })
  }
}

const tables = (s: string) => s.matchAll(/^(?:\|[^\n]*(?:\n|$)){3,}/gm)
const cells = (s: string) => s.split('|').slice(1,-1).map(c => c.trim())
for (const section of sections('Equipment')) {
  const group = section.title
  if (group === 'Tools') {
    for (const t of split(section.body, 4)) {
      const stats = Object.fromEntries([...t.body.matchAll(/^- \*\*([^:]+):\*\* (.+)$/gm)].map(m => [m[1], m[2]]))
      add('equipment', t.title, t.body, {group, stats})
    }
  }
  if (!['Weapons','Armor','Adventuring Gear','Mounts and Vehicles'].includes(group)) continue
  const descriptions = new Map(split(section.body, 3).map(x => [x.title,x.body]))
  for (const [table] of tables(section.body)) {
    const [columns,, ...rows] = table.trim().split('\n').map(cells)
    if (!columns.includes('Cost')) continue
    for (const [name,...values] of rows) {
      if (columns.length !== values.length + 1) throw new Error('Table mismatch: ' + name)
      const stats = Object.fromEntries(values.map((v,i) => [columns[i+1], v]))
      const description = descriptions.get(name) || descriptions.get(name.replace(/ \(.*\)$/,'')) || ''
      const body = Object.entries(stats).map(([k,v]) => '- **' + k + ':** ' + v).join('\n') + '\n\n' + description
      add('equipment', name, body, { group: ['Item','Ship'].includes(columns[0]) ? group : columns[0], stats })
    }
    if (group === 'Adventuring Gear') break // Nested focus and ammunition options live with the parent.
  }
}
for (const chapter of ['Playing the Game','Character Creation','Equipment','Gameplay Toolbox','Monsters','Spells','Magic Items','Rules Glossary']) {
  const intro = prefixes(chapters[chapter], 2)
  if (intro) add('rules', chapter, intro)
  for (const s of sections(chapter)) {
    const body = ['Magic Items A-Z','Spell Descriptions','Rules Definitions'].includes(s.title) ? prefixes(s.body,3) : s.body
    if (body) add('rules', chapter + ' · ' + s.title, body)
  }
}
for (const [chapter, body] of Object.entries(chapters)) {
  // Stat matrices already live inside the corresponding monster.
  if (chapter === 'Monsters A-Z') continue
  let n = 0
  for (const m of tables(body)) {
    const heading = [...body.slice(0, m.index).matchAll(/^#+ (.*)$/gm)].at(-1)?.[1] || chapter
    const label = cells(m[0].split('\n')[0]).slice(0,2).join(' / ')
    add('tables', chapter + ' ' + (++n) + ' · ' + heading + ' · ' + label, m[0])
  }
}

const out = new URL('../src/data/rules/',import.meta.url)
const files = new Map<string,string>()
for (const id of Object.keys(expected) as Category[]) {
  const records = data[id]
  validate(id, records)
  const file = id + '.json'
  const content = JSON.stringify(records) + '\n'
  files.set(file,content)
  index.categories.push({id,title:names[id],file,count:records.length,sha256:digest(content)})
}
files.set('index.json',JSON.stringify(index,null,2) + '\n')
await mkdir(out,{recursive:true})
for (const [file, content] of files) await writeFile(new URL(file,out),content)
console.log(index.categories.map(c => c.id + '=' + c.count).join(' '))
