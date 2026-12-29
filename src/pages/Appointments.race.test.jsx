import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { IntentContext } from '../admin-ui/intent.js'
import { ShellContext } from '../admin-ui/shell.js'
import Appointments from './Appointments.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../api/axios.js', () => ({ default: api }))
// Tuesday 22 December 2026, 10:00 in Manila.
vi.mock('../admin-ui/format.js', async (original) => {
  const real = await original()
  return { ...real, manilaNow: (now) => (now ? real.manilaNow(now) : { date: '2026-12-22', time: '10:00' }) }
})

const ok = (data) => Promise.resolve({ data: { success: true, message: 'OK', data } })
const refuse = (status, message) => Promise.reject(Object.assign(new Error('Request failed'), { isAxiosError: true, response: { status, data: { success: false, message } } }))
const visit = (id, name, date, time, status = 'approved', more = {}) => ({
  id, user_id: id, resident_id: 500 + id, user_name: name, user_email: `${id}@synthetic.invalid`, appointment_date: date, start_time: `${time}:00`,
  end_time: `${time.slice(0, 3)}${time.endsWith('00') ? '30' : '59'}:00`, status, reason: 'Document signing', official_name_snapshot: 'Hon. Synthetic', official_position_snapshot: 'Barangay Kagawad', created_at: '2026-12-20T01:00:00Z', ...more,
})
const HASH = 'a'.repeat(64)
let visits, notices, slots, closed, post, toast, refreshCounts
beforeEach(() => {
  visits = [
    visit(1, 'Ana Reyes', '2026-12-22', '08:30'), visit(2, 'Ben Cruz', '2026-12-23', '09:00', 'pending'), visit(3, 'Carla Sy', '2026-12-22', '09:00', 'completed'),
    visit(4, 'Dan Uy', '2026-12-22', '08:30', 'cancelled'), visit(5, 'Ela Tan', '2027-01-05', '08:00', 'rejected', { rejection_reason: 'Missing papers' }),
  ]
  notices = () => ok({ announcements: [{ id: 1, date: '2026-12-25', message: 'Christmas Day', type: 'unavailable' }, { id: 2, date: '2026-12-24', message: 'Half staff', type: 'info' }] })
  slots = [{ start: '08:00:00', end: '08:30:00', available: false }, { start: '10:30:00', end: '11:00:00', available: true }, { start: '11:00:00', end: '11:30:00', available: true }]
  closed = null
  post = () => ok({})
  toast = vi.fn()
  refreshCounts = vi.fn()
  api.post.mockReset().mockImplementation((...args) => post(...args))
  api.get.mockReset().mockImplementation((path, { params } = {}) => {
    if (path === '/appointments') return ok({ items: visits.slice((params.page - 1) * params.page_size, params.page * params.page_size), total: visits.length })
    if (path === '/appointment/announcements') return notices()
    if (path === '/appointment/officials') return ok({ officials: [{ id: 7, full_name: 'Hon. Synthetic', position: 'Barangay Kagawad' }] })
    if (path === '/appointment/availability') return ok({ date: params.date, slots: closed ? [] : slots, announcements: [], settings: { is_unavailable: Boolean(closed), unavailable_note: closed ?? '' } })
    if (path === '/residents') return ok({ residents: [{ id: 31, user_id: 41, display_name: 'Fe Lim', purok: '2' }], total: 1 })
    if (path.startsWith('/resident/')) return ok({ resident: { id: Number(path.slice(10)), purok: '4', contact_number: '09175550123', revision: HASH } })
    return Promise.reject(new Error(`Unexpected ${path}`))
  })
})
const show = (intent = null) => render(<MemoryRouter><IntentContext.Provider value={intent}><ShellContext.Provider value={{ counts: {}, refreshCounts, toast }}><Appointments /></ShellContext.Provider></IntentContext.Provider></MemoryRouter>)
const day = async (name) => within(await screen.findByRole('region', { name }, { timeout: 5000 }))
const dialog = () => within(screen.getAllByRole('dialog').at(-1))
const click = (scope, name) => fireEvent.click(scope.getByRole('button', { name }))

it('shows the week around today, with closed days and one visit per time', async () => {
  show()
  const tuesday = await day('Tuesday, December 22')
  expect(screen.getByText(/December 21 to December 27, 2026/)).toBeTruthy()
  expect(tuesday.getByRole('button', { name: /^8:30 AM, Ana Reyes, Document signing, Confirmed$/ })).toBeTruthy()
  // The cancelled visit at the same time is counted, not drawn on top.
  expect(tuesday.queryByText('Dan Uy')).toBeNull()
  expect(tuesday.getByRole('button', { name: /^1 more at 8:30 AM/ })).toBeTruthy()
  const friday = await day('Friday, December 25')
  expect(await friday.findByText('Christmas Day')).toBeTruthy()
  expect(friday.queryByRole('button')).toBeNull()
  expect((await day('Sunday, December 27')).getByText('Closed')).toBeTruthy()
  expect((await day('Monday, December 21')).queryByRole('button', { name: /^Book/ })).toBeNull()
  expect(screen.getByRole('button', { name: 'All 4' })).toBeTruthy()
  click(screen, 'Next week')
  expect(await screen.findByText(/December 28 to January 3, 2027/)).toBeTruthy()
  click(screen, 'This week')
  click(await day('Tuesday, December 22'), /^1 more at 8:30 AM/)
  const table = within(await screen.findByRole('table'))
  expect(table.getByText('Dan Uy')).toBeTruthy()
  expect(table.queryByText('Ben Cruz')).toBeNull()
})

it('reads every page, and lists, searches and filters all dates', async () => {
  visits = Array.from({ length: 230 }, (_, index) => visit(index + 1, `Resident ${index + 1}`, '2026-11-03', '08:00', index ? 'completed' : 'cancelled'))
  show()
  await day('Tuesday, December 22')
  expect(api.get.mock.calls.filter(([path]) => path === '/appointments').map(([, { params }]) => params.page)).toEqual([1, 2, 3])
  expect(screen.queryByRole('button', { name: /^To confirm/ })).toBeNull()
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'resident 230' } })
  click(screen, 'Show in the list')
  expect(await screen.findByText('1 to 1 of 1')).toBeTruthy()
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } })
  click(screen, 'Completed 229')
  expect(screen.getByText('1 to 10 of 229')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-11-04' } })
  expect(screen.getByText('Nothing matches')).toBeTruthy()
  click(screen, 'Clear filters')
  expect(screen.getByText('1 to 10 of 230')).toBeTruthy()
})

it('completes a confirmed visit after asking, and cannot send it twice', async () => {
  show()
  click(await day('Tuesday, December 22'), /Ana Reyes/)
  expect(await dialog().findByText('Purok 4, 0917 555 0123')).toBeTruthy()
  expect(dialog().getByText('Hon. Synthetic, Barangay Kagawad')).toBeTruthy()
  expect(dialog().queryByRole('button', { name: 'Reject' })).toBeNull()
  click(dialog(), 'Mark as completed')
  expect(api.post).not.toHaveBeenCalled()
  expect(dialog().queryByText('This visit has not started yet.')).toBeNull()
  let finish
  post = () => new Promise((resolve) => { finish = resolve })
  const button = dialog().getByRole('button', { name: 'Mark as completed' })
  fireEvent.click(button)
  fireEvent.click(button)
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/appointment/update-status', { id: 1, status: 'completed', expected_status: 'approved' })
  finish({ data: { success: true, data: {} } })
  await waitFor(() => expect(toast).toHaveBeenCalledWith('The visit of Ana Reyes was completed.', undefined))
  expect(refreshCounts).toHaveBeenCalled()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('rejects an older booking only with a reason, and explains a finished one', async () => {
  show()
  click(await day('Wednesday, December 23'), /Ben Cruz.*To confirm/)
  expect(dialog().getByRole('button', { name: 'Confirm visit' })).toBeTruthy()
  click(dialog(), 'Reject')
  click(dialog(), 'Reject')
  expect(dialog().getByText('Write the reason.')).toBeTruthy()
  fireEvent.change(dialog().getByRole('textbox'), { target: { value: '  Missing papers ' } })
  click(dialog(), 'Reject')
  await waitFor(() => expect(api.post).toHaveBeenCalledExactlyOnceWith('/appointment/update-status', { id: 2, status: 'rejected', expected_status: 'pending', rejection_reason: 'Missing papers' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('opens the exact visit it is sent to, and reloads when that visit changed meanwhile', async () => {
  show({ visit: { id: 1, date: '2026-12-22' } })
  await day('Tuesday, December 22')
  click(dialog(), 'Cancel visit')
  post = () => refuse(409, 'This appointment changed since you reviewed it. Reload before deciding.')
  const before = api.get.mock.calls.filter(([path]) => path === '/appointments').length
  click(dialog(), 'Cancel visit')
  await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('changed since you reviewed it'), { problem: true }))
  expect(api.get.mock.calls.filter(([path]) => path === '/appointments').length).toBe(before + 1)
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('opens a rejected visit in another week with its reason and no actions', async () => {
  show({ visit: { id: 5, date: '2027-01-05' } })
  await day('Tuesday, January 5')
  expect(dialog().getByText('Missing papers')).toBeTruthy()
  expect(dialog().getAllByRole('button').map((button) => button.getAttribute('aria-label'))).toEqual(['Close'])
})

async function fillIn() {
  fireEvent.change(await screen.findByRole('combobox', { name: 'Resident' }, { timeout: 5000 }), { target: { value: 'fe' } })
  fireEvent.click(await screen.findByRole('option', { name: /Fe Lim/ }))
  fireEvent.change(dialog().getByLabelText('Purpose'), { target: { value: ' Mediation ' } })
  fireEvent.change(dialog().getByLabelText('With'), { target: { value: '7' } })
}

it('books the chosen day once, for people with an account, and opens the visit with the given time', async () => {
  show()
  click(await day('Thursday, December 24'), 'Book a visit on Thursday, December 24')
  expect(await dialog().findByText('10:30 AM')).toBeTruthy()
  click(dialog(), 'Book visit')
  expect(dialog().getByText('Choose a resident from the list.')).toBeTruthy()
  expect(api.post).not.toHaveBeenCalled()
  await fillIn()
  expect(api.get).toHaveBeenCalledWith('/residents', expect.objectContaining({ params: { search: 'fe', masterlist_status: 'active', page_size: 8, linked: true } }))
  post = () => {
    const appointment = visit(9, 'Fe Lim', '2026-12-28', '08:00', 'approved', { request_source: 'walk_in' })
    visits = [...visits, appointment]
    return ok({ appointment, requested_date: '2026-12-24', replayed: false })
  }
  const button = dialog().getByRole('button', { name: 'Book visit' })
  fireEvent.click(button)
  fireEvent.click(button)
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Booked: Fe Lim, Monday, December 28 at 8:00 AM. Dec 24 had no free time.'))
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/appointment/walk-in', { user_id: 41, date: '2026-12-24', reason: 'Mediation', official_id: 7 })
  await day('Monday, December 28')
  expect(await screen.findByText(/^At the counter/)).toBeTruthy()
})

it('says when a day is closed, refuses Sundays, and keeps the form after a refusal', async () => {
  closed = 'Christmas Day'
  show({ open: 'new' })
  expect(await screen.findByText(/Closed on this day: Christmas Day/)).toBeTruthy()
  await fillIn()
  fireEvent.change(dialog().getByLabelText('Date'), { target: { value: '2026-12-27' } })
  expect(dialog().getByText('The office is closed on Sundays.')).toBeTruthy()
  click(dialog(), 'Book visit')
  expect(api.post).not.toHaveBeenCalled()
  fireEvent.change(dialog().getByLabelText('Date'), { target: { value: '2026-12-28' } })
  post = () => refuse(409, 'You already have an active appointment for this date. Please select another available date or cancel your existing appointment.')
  click(dialog(), 'Book visit')
  expect(await dialog().findByText(/This resident already has a visit on that date/)).toBeTruthy()
  expect(dialog().getByLabelText('Purpose').value).toBe(' Mediation ')
})

it('never shows a failure as an empty calendar', async () => {
  notices = () => refuse(500, 'Synthetic closures failure')
  show()
  expect(await screen.findByText(/Synthetic closures failure/)).toBeTruthy()
  await day('Tuesday, December 22')
  api.get.mockImplementation(() => refuse(500, 'Synthetic failure'))
  click(await day('Tuesday, December 22'), /Ana Reyes/)
  expect(await dialog().findByText(/The contact details could not be loaded/)).toBeTruthy()
  click(dialog(), 'Mark as completed')
  click(dialog(), 'Mark as completed')
  expect(await screen.findByText('Appointments could not be loaded')).toBeTruthy()
  expect(screen.queryByText(/No visits/)).toBeNull()
})
