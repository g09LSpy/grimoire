/** The number tells an app whether it understands a vault or pack before it writes anything.
 * 1: releases 0.1.0 to 0.7.0, which stored no number. 2: the same records, with the number.
 * Raise it only together with a step in upgrade.ts. */
export const FORMAT = 2

export class NewerFormatError extends Error {
  override name = 'NewerFormatError'
}

export function checkFormat(value:unknown, what:'vault'|'pack', newest=FORMAT):number {
  if (value===undefined) return 1
  if (typeof value!=='number' || !Number.isSafeInteger(value) || value<1) throw Error('Unreadable '+what+' format. Nothing was changed.')
  if (value>newest) {
    throw new NewerFormatError('This '+what+' was saved by a newer Grimoire (format '+value+', this app reads up to '+newest+
      '). Update Grimoire to open it. Nothing was changed.')
  }
  return value
}
