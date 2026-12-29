import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import DocumentStatusHistory from './DocumentStatusHistory.jsx'
import api from '../../api/axios.js'

vi.mock('../../api/axios.js', () => ({ default: { get: vi.fn() } }))
const history = (id, events = [
  { id: '11', previous_status: null, status: 'pending', created_at: '2026-01-01 01:00:00' },
  { id: '12', previous_status: 'pending', status: 'approved', created_at: '2026-01-02 01:00:00' },
  { id: '13', previous_status: 'approved', status: 'in_progress', created_at: '2026-01-02 17:30:00' },
], extra = {}) => ({ data: { success: true, data: { request_id: id, current_status: 'in_progress', history: events, history_matches_current_status: true, ...extra } } })
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
const NONE = 'No recorded status history is available for this request.'
beforeEach(() => { api.get.mockReset(); api.get.mockResolvedValue(history(10)) })

it('lists the recorded events newest first, in Manila time, and reports the current status', async () => {
  const request = deferred()
  const current = vi.fn()
  api.get.mockReturnValue(request.promise)
  render(<DocumentStatusHistory requestId={10} onCurrentStatus={current} />)
  expect(screen.getByText('Loading status history…')).toBeTruthy()
  await act(async () => request.resolve(history(10)))
  const events = within(screen.getByRole('region', { name: 'Document status history' })).getAllByRole('listitem')
  expect(events.map((item) => item.textContent)).toEqual([
    expect.stringMatching(/^In progress.*Jan 3.*1:30 AM/), expect.stringMatching(/^Accepted.*Jan 2.*9:00 AM/), expect.stringMatching(/^Pending.*Jan 1.*9:00 AM/),
  ])
  expect(current).toHaveBeenCalledWith('in_progress')
  expect(api.get.mock.calls[0][0]).toBe('/admin/documents/history')
  expect(api.get.mock.calls[0][1].params).toEqual({ request_id: 10 })
})

it('shows an empty history without making up an event', async () => {
  api.get.mockResolvedValue(history(10, [], { current_status: 'released', history_matches_current_status: false }))
  render(<DocumentStatusHistory requestId={10} />)
  expect(await screen.findByText(NONE)).toBeTruthy()
  expect(screen.queryAllByRole('listitem')).toHaveLength(0)
})

it('says when the history is incomplete and never shows private fields', async () => {
  api.get.mockResolvedValue(history(10, [{ id: '1', status: 'pending', created_at: '2026-01-01 09:00:00', admin_notes: 'PRIVATE SENTINEL' }], { current_status: 'released', history_matches_current_status: false, metadata_json: 'PRIVATE SENTINEL' }))
  render(<DocumentStatusHistory requestId={10} />)
  expect(await screen.findByText(/Some status changes may not have been recorded/)).toBeTruthy()
  expect(screen.queryByText(/PRIVATE SENTINEL/)).toBeNull()
})

it.each([403, 404, 503])('offers a retry after failure %s', async (status) => {
  api.get.mockRejectedValueOnce({ response: { status, data: { message: 'Could not load this history.' } } })
  render(<DocumentStatusHistory requestId={10} />)
  expect(await screen.findByText('Could not load this history.')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Retry status history' }))
  expect(await screen.findByRole('list')).toBeTruthy()
})

it.each(['success', 'failure'])('ignores a stale %s after changing to another request', async (outcome) => {
  const old = deferred()
  api.get.mockReturnValueOnce(old.promise).mockResolvedValue(history(20, [], { current_status: 'released' }))
  const view = render(<DocumentStatusHistory requestId={10} />)
  const { signal } = api.get.mock.calls[0][1]
  view.rerender(<DocumentStatusHistory requestId={20} />)
  await screen.findByText(NONE)
  expect(signal.aborted).toBe(true)
  await act(async () => (outcome === 'success' ? old.resolve(history(10)) : old.reject(new Error('Stale request failed.'))))
  expect(screen.queryByRole('list')).toBeNull()
  expect(screen.queryByText('Stale request failed.')).toBeNull()
})

it('refuses the history of another request', async () => {
  api.get.mockResolvedValueOnce(history(20))
  render(<DocumentStatusHistory requestId={10} />)
  expect(await screen.findByText('Could not load status history for this request.')).toBeTruthy()
})
