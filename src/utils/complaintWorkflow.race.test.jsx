import { expect, it } from 'vitest'
import { complaintMutation } from './complaintWorkflow.js'

const row = { id: 5, status: 'received', revision: 'a'.repeat(64) }

it('echoes the reviewed revision and requires the written outcome for resolve and close', () => {
  expect(complaintMutation(row, 'status', 'in_progress')).toEqual({ id: 5, expected_revision: row.revision, status: 'in_progress' })
  expect(() => complaintMutation(row, 'status', 'resolved')).toThrow(/resolved/i)
  expect(() => complaintMutation(row, 'status', 'closed', { closureReason: ' ' })).toThrow(/closure reason/i)
  expect(complaintMutation(row, 'status', 'resolved', { resolution: ' Fixed ' }).resolution).toBe('Fixed')
  expect(complaintMutation(row, 'status', 'closed', { closureReason: 'resolved_confirmed' }).closure_reason).toBe('resolved_confirmed')
})

it('refuses legacy or unknown targets and rows without a revision', () => {
  expect(() => complaintMutation(row, 'status', 'rejected')).toThrow()
  expect(() => complaintMutation({ id: 5, status: 'received' }, 'status', 'in_progress')).toThrow(/Reload/)
  expect(complaintMutation(row, 'response', ' Hello ').response).toBe('Hello')
})
