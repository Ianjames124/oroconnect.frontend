import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ask, canPay, isJustTheFee, matches, nextStage, paymentOf, peso, statusMutation } from './documentWorkflow.js'

test('mutation carries the state actually reviewed and only canonical values', () => {
  assert.deepEqual(statusMutation({ status: 'pending' }, 'approve', '', 'review'), { expected_status: 'pending', admin_notes: 'review' })
  assert.deepEqual(statusMutation({ status: 'approved' }, 'status', 'ready_for_pickup'), { expected_status: 'approved', admin_notes: '', status: 'ready_for_pickup' })
  assert.throws(() => statusMutation({ status: 'pending' }, 'status', 'completed'))
})
test('a status change keeps the note already on the request, because the server overwrites it', () => {
  assert.equal(statusMutation({ status: 'approved', admin_notes: 'Call first' }, 'status', 'in_progress').admin_notes, 'Call first')
})
test('requests only move forward', () => {
  const path = []
  for (let request = { status: 'pending' }; nextStage(request); request = { status: nextStage(request).to }) path.push(nextStage(request).to)
  assert.deepEqual(path, ['approved', 'in_progress', 'ready_for_pickup', 'released'])
  assert.equal(nextStage({ status: 'rejected' }), null)
})
test('fees: paid, unpaid, free, not set and not known are five different things', () => {
  assert.equal(paymentOf({ amount_centavos: 15000, receipt_number: 'OR-1' }), 'paid')
  assert.equal(paymentOf({ amount_centavos: 15000, receipt_number: null }), 'unpaid')
  assert.equal(paymentOf({ amount_centavos: 0 }), 'free')
  assert.equal(paymentOf({ amount_centavos: null }), 'none')
  assert.equal(paymentOf({}), null)
  assert.deepEqual([15000, 7050, 123456, 0, null].map(peso), ['₱150', '₱70.50', '₱1,234.56', 'Free', 'Not set'])
  assert.equal(canPay({ status: 'pending', amount_centavos: 100 }), false)
})
test('the fee typed as a receipt number is noticed, a real receipt number is not', () => {
  for (const text of ['70', ' ₱70 ', '70.00', 'PHP 70', 'P70']) assert.equal(isJustTheFee(text, 7000), true, text)
  for (const text of ['0070', 'No. 70', '71', 'RB-70', '700', '']) assert.equal(isJustTheFee(text, 7000), false, text)
  assert.equal(isJustTheFee('1,500', 150000), true)
})
test('releasing an unpaid document asks for the payment first', () => {
  const request = { status: 'ready_for_pickup', amount_centavos: 15000, receipt_number: null }
  assert.deepEqual(ask(request, 'released'), { payment: { request, release: true } })
  const paid = { ...request, receipt_number: 'OR-1' }
  assert.deepEqual(ask(paid, 'released'), { decision: { request: paid, to: 'released' } })
})
test('search finds a request by name without accents, number, purpose, document or receipt', () => {
  const request = { id: 239, resident_name: 'Edgardo Nuñez', purpose: 'Employment Requirement', document_type: 'Barangay Certification', receipt_number: 'OR-2026-000004' }
  for (const search of ['nunez', 'request 239', 'employment edgardo', 'certification', 'or-2026-000004']) assert.equal(matches(request, search), true, search)
  for (const search of ['nunez clearance', 'edgardo a']) assert.equal(matches(request, search), false, search)
})
