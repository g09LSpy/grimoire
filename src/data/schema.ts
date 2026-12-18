/** SRD 5.2.1 category files are independent arrays. Body is Markdown, never trusted HTML. */
export const expected = {
  glossary: 155, conditions: 15, classes: 12, backgrounds: 4, species: 9, feats: 17,
  spells: 339, monsters: 330, 'magic-items': 258, equipment: 183, tables: 250, rules: 61
} as const
export type Category = keyof typeof expected
export type Rule = { id: string; title: string; body: string }
export type Spell = Rule & { level: number; school: string; classes: string[]; ritual: boolean; concentration: boolean }
export type Monster = Rule & { cr: string; ac: number; hp: number; initiative: number; creature: string }
export type Equipment = Rule & { group: string; stats: Record<string, string> }
export type Background = Rule & { abilities: string[]; feat: string }
export type Entries = { [K in Category]: K extends 'spells' ? Spell : K extends 'monsters' ? Monster :
  K extends 'equipment' ? Equipment : K extends 'backgrounds' ? Background : Rule }
export type RulesIndex = {
  version: '5.2.1'; attribution: string; source: string; sourceHash: string
  categories: { id: Category; title: string; file: string; count: number; sha256: string }[]
}

export function validate<K extends Category>(key: K, data: unknown): asserts data is Entries[K][] {
  if (!Array.isArray(data) || data.length !== expected[key])
    throw new Error('Unexpected count for ' + key + ': ' + (Array.isArray(data) ? data.length : 'invalid'))
  const ids = new Set()
  const str = (v: unknown) => typeof v === 'string' && v.trim().length > 0
  for (const r of data) {
    if (!r || !str(r.id) || !r.id.startsWith(key + '/') || ids.has(r.id) || !str(r.title) || !str(r.body))
      throw new Error('Invalid entry: ' + key + '/' + r?.title)
    ids.add(r.id)
    if (key === 'spells' && (!Number.isInteger(r.level) || r.level < 0 || r.level > 9 || !str(r.school)
      || !Array.isArray(r.classes) || !r.classes.length || !r.classes.every(str)
      || typeof r.ritual !== 'boolean' || typeof r.concentration !== 'boolean')) throw new Error('Invalid spell: ' + r.title)
    if (key === 'monsters' && (!str(r.creature) || !str(r.cr) || !/^\d+(?:\/\d+)?$/.test(r.cr)
      || ![r.hp, r.ac, r.initiative].every(Number.isInteger) || r.hp < 1 || r.ac < 1)) throw new Error('Invalid monster: ' + r.title)
    if (key === 'backgrounds' && (!Array.isArray(r.abilities) || r.abilities.length !== 3 || !r.abilities.every(str)
      || !str(r.feat))) throw new Error('Invalid background: ' + r.title)
    if (key === 'equipment' && (!str(r.group) || !r.stats || !str(r.stats.Cost))) throw new Error('Invalid equipment: ' + r.title)
  }
}
