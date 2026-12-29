import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ShellContext } from '../admin-ui/shell.js'
import Dashboard from './Dashboard.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../api/axios.js', () => ({ default: api }))
vi.mock('../context/useAuth.jsx', () => ({ useAuth: () => ({ user: { name: 'Synthetic Administrator' } }) }))

const NOW = new Date('2026-12-22T02:20:00Z') // 10:20 AM in Manila
const STATUSES = ['pending', 'approved', 'in_progress', 'ready_for_pickup', 'released', 'rejected']
let data
let failing

// Answers like the real endpoints: newest first, paged, totals over the whole list.
function answer(route, params = {}) {
  const page = (rows, size) => rows.slice(((params.page ?? 1) - 1) * size, (params.page ?? 1) * size)
  const keep = (rows) => rows.filter((row) => !params.status || params.status === 'all' || row.status === params.status)
  switch (route) {
    case '/admin/documents/queue': {
      const counts = Object.fromEntries(STATUSES.map((key) => [key, data.requests.filter((row) => row.status === key).length]))
      const queue = data.requests.filter((row) => ['pending', 'approved', 'in_progress'].includes(row.status))
      return { requests: page(params.status === 'queue' ? queue : keep(data.requests), params.per_page), counts: { all: data.requests.length, queue: queue.length, ...counts } }
    }
    case '/appointments': {
      const rows = keep(data.visits).filter((row) => (!params.from || row.appointment_date >= params.from) && (!params.to || row.appointment_date <= params.to))
      return { items: page(rows, params.page_size), total: rows.length }
    }
    case '/complaints': {
      const counts = {}
      for (const row of data.complaints) counts[row.status] = (counts[row.status] ?? 0) + 1
      return { items: page(keep(data.complaints), params.page_size), total: keep(data.complaints).length, counts }
    }
    case '/face/queue': return { items: page(data.checks, params.page_size), total: data.checks.length }
    case '/residents': return { residents: [], total: params.verification_status ? data.verified : params.linked ? data.linked : data.residents }
    case '/admin/announcements': return { announcements: data.announcements }
    case '/appointment/availability': return { settings: { start_working_time: '08:00:00', end_working_time: '17:00:00', is_unavailable: false, unavailable_note: '' } }
    default: throw new Error(`Unexpected route ${route}`)
  }
}

const request = (id, status, created_at = '2026-12-21T02:00:00Z') => ({ id, status, created_at, resident_name: `Synthetic Resident ${id}`, document_type: 'Barangay Certification', purpose: 'Schooling' })
const visit = (id, start_time, end_time, more) => ({ id, start_time, end_time, status: 'approved', appointment_date: '2026-12-22', user_name: `Synthetic Visitor ${id}`, reason: 'Signing', created_at: '2026-12-20T02:00:00Z', ...more })

const toast = vi.fn()
function Where() {
  const { pathname, state } = useLocation()
  return <output data-testid="where">{pathname} {JSON.stringify(state?.intent ?? null)}</output>
}
const open = () => render(
  <MemoryRouter initialEntries={['/dashboard']}>
    <ShellContext.Provider value={{ counts: {}, refreshCounts: vi.fn(), toast }}><Dashboard /><Where /></ShellContext.Provider>
  </MemoryRouter>)
const section = (name) => screen.getByRole('heading', { name }).closest('section')
const total = (label) => within(screen.getByLabelText('Totals')).getByText(label).parentElement.querySelector('dd').textContent

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
  failing = new Set()
  data = { requests: [], visits: [], complaints: [], checks: [], announcements: [], residents: 0, linked: 0, verified: 0 }
  toast.mockReset()
  api.post.mockReset()
  api.get.mockReset()
  api.get.mockImplementation(async (route, options) => {
    if (failing.has(route)) throw Object.assign(new Error('Network Error'), { isAxiosError: true })
    return { data: { success: true, data: answer(route, options?.params) } }
  })
})
afterEach(() => vi.useRealTimers())

it('counts whole lists, not one page, and starts with the oldest work', async () => {
  data = { ...data, residents: 400, linked: 357, verified: 350, requests: Array.from({ length: 357 }, (_, i) => request(1000 - i, i < 240 ? 'in_progress' : 'released')) }
  open()
  await waitFor(() => expect(total('residents, 357 with accounts, 350 verified')).toBe('400'))
  expect(total('document requests')).toBe('357')
  expect(within(section('Document requests')).getByText('In progress').closest('div').textContent).toBe('In progress240')
  expect(within(section('Document requests')).queryByText('Accepted')).toBeNull()
  const tasks = within(section('Do next')).getAllByRole('listitem')
  expect(tasks.map((item) => item.querySelector('b').textContent)).toEqual([761, 762, 763].map((id) => `Barangay Certification for Synthetic Resident ${id}`))
  expect(screen.getByText(/Waiting for you: 240 document requests\./)).toBeTruthy()
  expect(within(section('Latest document requests')).getAllByRole('listitem')).toHaveLength(6)
  expect(screen.queryByRole('alert')).toBeNull()
})

it('a failed part says so, never shows zero, and leaves the other parts alone', async () => {
  data.complaints = [{ id: 1, status: 'received', category: 'Noise', user_name: 'Synthetic Neighbour', created_at: '2026-12-22T01:00:00Z' }]
  failing = new Set(['/admin/documents/queue', '/residents', '/appointments'])
  open()
  await screen.findByText('Document requests could not be loaded')
  expect(await screen.findByText('Noise complaint from Synthetic Neighbour')).toBeTruthy()
  expect(screen.getByText(/Could not load: document requests, visits to confirm/)).toBeTruthy()
  expect(screen.getByText('Today’s visits could not be loaded.')).toBeTruthy()
  expect(total('residents')).toBe('–')
  expect(total('document requests')).toBe('–')
  expect(screen.queryByText('No document requests yet')).toBeNull()
  expect(screen.queryByText('All caught up')).toBeNull()
  expect(screen.queryByText(/No visits booked today/)).toBeNull()
  expect(screen.queryByText(/Nothing is waiting/)).toBeNull()

  failing.clear()
  fireEvent.click(within(section('Document requests')).getByRole('button', { name: 'Try again' }))
  expect(await within(section('Document requests')).findByText('No document requests yet.')).toBeTruthy()
})

it('shows empty results only after successful empty answers', async () => {
  open()
  expect(await screen.findByText('All caught up')).toBeTruthy()
  expect(await screen.findByText('No document requests yet')).toBeTruthy()
  expect(await screen.findByText('No visits booked today.')).toBeTruthy()
  expect(screen.getByText(/Nothing is waiting for you\./)).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})

it('loading shows no counts and no empty messages', () => {
  api.get.mockImplementation(() => new Promise(() => {}))
  open()
  expect(screen.getByText('Loading tasks…')).toBeTruthy()
  expect(total('residents')).toBe('–')
  expect(screen.queryByText('All caught up')).toBeNull()
  expect(screen.queryByText('0')).toBeNull()
  expect(screen.queryByText(/Nothing is waiting/)).toBeNull()
})

it('the timeline tells who is next, looks through the day and comes back to now', async () => {
  data.visits = [visit(3, '14:00:00', '14:30:00'), visit(9, '11:00:00', '11:30:00', { status: 'cancelled' }), visit(2, '10:30:00', '11:00:00')]
  open()
  expect(await screen.findByText('Next at 10:30 AM: Synthetic Visitor 2')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Magandang umaga, Synthetic Administrator')
  expect(screen.queryByRole('button', { name: /Synthetic Visitor 9/ })).toBeNull()

  const slider = screen.getByRole('slider', { name: 'Look through the day' })
  fireEvent.change(slider, { target: { value: '14.1' } })
  expect(slider.getAttribute('aria-valuetext')).toBe('2:05 PM. Synthetic Visitor 3, Signing')
  fireEvent.click(screen.getByRole('button', { name: 'Back to now' }))
  await waitFor(() => expect(slider.getAttribute('aria-valuetext')).toContain('10:20 AM'), { timeout: 4000 })
  expect(screen.queryByRole('button', { name: 'Back to now' })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: '2:00 PM, Synthetic Visitor 3' }))
  expect(within(screen.getByRole('dialog', { name: 'Visit' })).getByText('Today, 2:00 PM to 2:30 PM')).toBeTruthy()
})

it('counts new requests by Manila day, not by the server’s UTC day', async () => {
  data.requests = [request(3, 'released', '2026-12-21T16:30:00Z'), request(2, 'released', '2026-12-21T15:30:00Z'), request(1, 'released', '2026-11-01T00:00:00Z')]
  open()
  const rows = await waitFor(() => within(screen.getByRole('table', { hidden: true })).getAllByRole('row', { hidden: true }))
  expect(rows).toHaveLength(8)
  expect(rows.at(-1).textContent).toBe('Today100')
  expect(rows.at(-2).textContent).toBe('Dec 21100')
})

it('asks before starting an older accepted request, sends the status it saw, and reloads after a refusal', async () => {
  data.requests = [request(7, 'approved')]
  open()
  const start = await screen.findByRole('button', { name: /^Start Barangay/ })
  fireEvent.click(start)
  expect(api.post).not.toHaveBeenCalled()
  api.post.mockRejectedValueOnce({ response: { data: { message: 'This request was changed by someone else.' } } })
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Start' }))
  await waitFor(() => expect(toast).toHaveBeenCalledWith('This request was changed by someone else.', { problem: true }))

  fireEvent.click(await screen.findByRole('button', { name: /^Start Barangay/ }))
  api.post.mockImplementationOnce(async () => { data.requests[0].status = 'in_progress'; return { data: { success: true, data: {} } } })
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Start' }))
  await waitFor(() => expect(screen.queryByRole('button', { name: /^Start Barangay/ })).toBeNull())
  expect(await screen.findByRole('button', { name: /^Open Barangay/ })).toBeTruthy()
  expect(api.post).toHaveBeenLastCalledWith('/admin/documents/7/update-status', { expected_status: 'approved', admin_notes: '', status: 'in_progress' })
})

it('opens the right page with the resident already searched', async () => {
  data.complaints = [{ id: 1, status: 'received', category: 'Noise', user_name: 'Synthetic Neighbour', created_at: '2026-12-22T01:00:00Z' }]
  open()
  fireEvent.click(await screen.findByRole('button', { name: 'Open the complaint from Synthetic Neighbour' }))
  expect(screen.getByTestId('where').textContent).toBe('/complaints {"complaint":1}')
})
