import assert from 'node:assert/strict'
import test from 'node:test'
import { csv } from './csv.js'

test('quotes what a spreadsheet would split', () => {
  assert.equal(csv([['Name', 'Text'], ['Cruz, Ana', 'She said "yes"\nand left'], [null, 7]]), 'Name,Text\r\n"Cruz, Ana","She said ""yes""\nand left"\r\n,7')
})

test('never lets a cell run as a formula', () => {
  assert.equal(csv([['=HYPERLINK("x")', '+639175550123', '-1', '@x', '\tx']]), '"\'=HYPERLINK(""x"")",\'+639175550123,\'-1,\'@x,\'\tx')
})
