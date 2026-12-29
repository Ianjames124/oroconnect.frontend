import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { nameFound } from './nameSearch.js'

// The same examples as the server's search, so that both lists find the same people.
const { people, search } = JSON.parse(readFileSync(new URL('../test/fixtures/nameRules.json', import.meta.url), 'utf8'))
const names = people.map((person) => [person.first_name, person.middle_name, person.last_name, person.suffix].filter(Boolean).join(' '))

for (const { query, found } of search) {
  test(`${JSON.stringify(query)} finds ${found.length}`, () => {
    assert.deepEqual(names.flatMap((name, index) => (nameFound(name, query) ? [index] : [])), found)
  })
}
