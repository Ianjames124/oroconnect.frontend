/**
 * Finding a person by name in a list that is already loaded. Accents, punctuation, word order, "Dela" or "De la"
 * and "Ma." or "Maria" do not matter. It helps staff find someone and decides nothing: whether two names are the
 * same is decided by the server (backend/src/utils/personName.ts). That file has this same search for the lists the
 * server searches, and backend/tests/fixtures/nameRules.json checks both.
 */
const LONG = { ma: 'maria', sta: 'santa', sto: 'santo' }
const HIDDEN = /[\p{M}\p{Cf}'\u0060\u00B4\u02B9\u02BB\u02BC\u2018\u2019\u201B\u2032\uFF07]/gu

const words = (text) => String(text ?? '').normalize('NFD').replace(HIDDEN, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
const long = (word) => LONG[word] ?? word

export function nameFound(name, search) {
  const parts = words(name)
  const text = [...parts, parts.join(''), ...parts.map(long)].join(' ')
  const wanted = words(search)
  return wanted.length > 0 && wanted.every((word) => text.includes(word) || text.includes(long(word)))
}
