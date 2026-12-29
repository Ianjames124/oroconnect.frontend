import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { detailOf, recordedOf } from '../admin/reports/reportData.js'
import api from '../api/axios.js'
import ActivityLogs from './ActivityLogs.jsx'

vi.mock('../api/axios.js', () => ({ default: { get: vi.fn() } }))

const item = {
  id: 19, action: 'document_status_changed', module: 'documents', description: 'Document status changed.', result: 'recorded',
  actor: { id: 3, name: 'Synthetic Administrator', role: 'admin' }, target: { type: 'account', id: 8 },
  metadata: { request_id: 12, previous_status: 'approved', new_status: 'ready_for_pickup' }, created_at: '2026-11-12T02:00:00.000Z',
}
const ok = (data) => Promise.resolve({ data: { success: true, message: 'OK', data } })
const totals = () => ok({ summary: { total: 1200, today: 3, last_seven_days: 8 } })
let answer
beforeEach(() => {
  answer = () => ok({ items: [item], total: 25, pagination: { page: 1, limit: 10, total: 25, pages: 3 } })
  api.get.mockReset().mockImplementation((path) => (path === '/admin/activity-logs/summary' ? totals() : answer()))
})
const asked = () => api.get.mock.calls.filter(([path]) => path === '/admin/activity-logs').at(-1)[1].params
const loaded = () => screen.findByText('Document status changed')

it('shows the totals and a page of the log in plain words', async () => {
  render(<ActivityLogs />)
  const row = within((await loaded()).closest('tr'))
  expect(row.getByText('Request 12, Accepted to Ready for pickup')).toBeTruthy()
  expect(row.getByText('Synthetic Administrator')).toBeTruthy()
  expect(row.getByText('Nov 12, 10:00 AM')).toBeTruthy()
  expect(await screen.findByText('1,200')).toBeTruthy()
  expect(asked()).toEqual({ page: 1, limit: 10 })
})

it('asks the server to filter the whole log and starts again at the first page', async () => {
  render(<ActivityLogs />)
  await loaded()
  fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
  await waitFor(() => expect(asked()).toEqual({ page: 2, limit: 10 }))
  fireEvent.change(screen.getByLabelText('Area'), { target: { value: 'documents' } })
  fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-11-01' } })
  fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-30' } })
  fireEvent.change(screen.getByLabelText('Search action or person'), { target: { value: ' status ' } })
  await waitFor(() => expect(asked()).toEqual({ page: 1, limit: 10, search: 'status', module: 'documents', date_from: '2026-11-01', date_to: '2026-11-30' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Clear filters' }))
  await waitFor(() => expect(asked()).toEqual({ page: 1, limit: 10 }))
  await loaded()
  fireEvent.change(screen.getByLabelText('Rows on a page'), { target: { value: '100' } })
  await waitFor(() => expect(asked()).toEqual({ page: 1, limit: 100 }))
})

it('opens one entry with everything recorded, and shows all others like it', async () => {
  render(<ActivityLogs />)
  await loaded()
  fireEvent.click(screen.getByRole('button', { name: /^Open Document status changed/ }))
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByText('Request number').nextSibling.textContent).toBe('12')
  expect(dialog.getByText('New status').nextSibling.textContent).toBe('Ready for pickup')
  expect(dialog.getByText('Account 8')).toBeTruthy()
  fireEvent.click(dialog.getByRole('button', { name: 'Everything by Synthetic Administrator' }))
  await waitFor(() => expect(asked()).toEqual({ page: 1, limit: 10, actor_id: '3' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  await loaded()
  fireEvent.click(screen.getByRole('button', { name: /^Open Document status changed/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Every “Document status changed”' }))
  await waitFor(() => expect(asked()).toEqual({ page: 1, limit: 10, action: 'document_status_changed' }))
  fireEvent.click(screen.getByRole('button', { name: 'Only “Document status changed”. Clear filters' }))
  await waitFor(() => expect(asked()).toEqual({ page: 1, limit: 10 }))
})

it('never shows a failure as an empty log', async () => {
  answer = () => Promise.reject(Object.assign(new Error('x'), { isAxiosError: true }))
  render(<ActivityLogs />)
  expect(await screen.findByText('The activity log could not be loaded')).toBeTruthy()
  expect(screen.queryByText('Nothing logged yet')).toBeNull()
  answer = () => ok({ items: [], total: 0 })
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('Nothing logged yet')).toBeTruthy()
})

it('describes an entry only with what was recorded', () => {
  expect(detailOf({ module: 'authentication', metadata: {} })).toBe('')
  expect(detailOf({ module: 'verification', metadata: { verification_log_id: 5 } })).toBe('ID check 5')
  expect(detailOf({ module: 'documents', metadata: { request_id: 4, receipt_number: 'OR-7' } })).toBe('Request 4, Receipt OR-7')
  expect(detailOf({ module: 'announcements', metadata: { announcement_id: 1, title: 'Closed on Friday' } })).toBe('Closed on Friday')
})

it('puts recorded codes in plain words and leaves other values alone', () => {
  expect(recordedOf({ metadata: { method: 'password_and_email_otp', policy_ref: 'ord-12-1', title: 'Closed on Friday' } }))
    .toEqual([['Method', 'Password and email code'], ['Policy ref', 'ord-12-1'], ['Title', 'Closed on Friday']])
})
