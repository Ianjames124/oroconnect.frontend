import { createElement } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ShellContext } from '../admin-ui/shell.js'
import AppointmentAnnouncements from './AppointmentAnnouncements.jsx'
import AppointmentSettings from './AppointmentSettings.jsx'
import BarangayOfficials from './BarangayOfficials.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../api/axios.js', () => ({ default: api }))
vi.mock('../admin-ui/format.js', async (original) => {
  const real = await original()
  return { ...real, manilaNow: (now) => (now ? real.manilaNow(now) : { date: '2026-12-22', time: '10:00' }) }
})
const ok = (data) => Promise.resolve({ data: { success: true, message: 'OK', data } })
const refuse = (status, message) => Promise.reject(Object.assign(new Error('Request failed'), { isAxiosError: true, response: { status, data: { success: false, message } } }))
let get, post, toast
beforeEach(() => {
  toast = vi.fn()
  post = () => ok({})
  api.get.mockReset().mockImplementation((path, { params } = {}) => (get[path] ? get[path](params) : Promise.reject(new Error(`Unexpected ${path}`))))
  api.post.mockReset().mockImplementation((...args) => post(...args))
})
const Where = () => <output>{JSON.stringify(useLocation().state)}</output>
const show = (page) => render(
  <MemoryRouter>
    <ShellContext.Provider value={{ counts: {}, refreshCounts: vi.fn(), toast }}><Routes><Route path="/" element={createElement(page)} /><Route path="*" element={<Where />} /></Routes></ShellContext.Provider>
  </MemoryRouter>,
)
const click = (scope, name) => fireEvent.click(scope.getByRole('button', { name }))
const type = (scope, name, value) => fireEvent.change(scope.getByLabelText(name), { target: { value } })
const dialog = () => within(screen.getAllByRole('dialog').at(-1))

describe('Office hours', () => {
  let saved
  beforeEach(() => {
    saved = { '2026-12-24': ['10:00', '15:00'] }
    const settings = (date) => {
      const [start, end] = saved[date] ?? ['08:00', '17:00']
      return { date, start_working_time: `${start}:00`, end_working_time: `${end}:00`, uses_default: !saved[date], revision: (start + end).replace(/\D/g, '').padEnd(64, 'a'), existing_bookings: date === '2026-12-22' ? 2 : 0, is_unavailable: date === '2026-12-27', unavailable_note: date === '2026-12-27' ? 'Sunday is closed.' : '' }
    }
    get = {
      '/appointment/settings': ({ date }) => ok({ settings: settings(date) }),
      '/appointment/availability': ({ date }) => ok({ date, settings: settings(date), slots: [{ start: '08:00:00', available: false }, { start: '08:30:00', available: true }] }),
    }
    post = (_path, body) => { saved[body.date] = [body.start_working_time.slice(0, 5), body.end_working_time.slice(0, 5)]; return ok({ settings: settings(body.date) }) }
  })

  it('shows the week and the times of a day, and edits the date that is chosen', async () => {
    show(AppointmentSettings)
    const week = within(await screen.findByRole('group', { name: 'This week' }))
    expect(week.getByRole('button', { name: /Thu, Dec 24.*10:00 AM to 3:00 PM.*Special hours/ })).toBeTruthy()
    expect(week.getByRole('button', { name: /Sun, Dec 27.*Closed/ })).toBeTruthy()
    expect(await screen.findByText(/2 visit times, 1 still free/)).toBeTruthy()
    expect(await screen.findByText(/2 visits are already on this date/)).toBeTruthy()
    fireEvent.click(week.getByRole('button', { name: /Thu, Dec 24/ }))
    await waitFor(() => expect(screen.getByLabelText('Opens').value).toBe('10:00'))
    expect(screen.getByLabelText('Preview date').value).toBe('2026-12-24')
    expect(screen.getByRole('button', { name: 'Save hours' }).disabled).toBe(true)
  })

  it('saves one date with its revision, and Undo puts the earlier hours back', async () => {
    show(AppointmentSettings)
    await waitFor(() => expect(screen.getByLabelText('Opens').disabled).toBe(false))
    fireEvent.change(screen.getByRole('slider', { name: 'Closing time' }), { target: { value: '900' } })
    type(screen, 'Opens', '16:00')
    expect(screen.getByText(/at least 30 minutes/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Save hours' }).disabled).toBe(true)
    type(screen, 'Opens', '09:00')
    expect(screen.getByText('Not saved yet')).toBeTruthy()
    click(screen, 'Save hours')
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Tuesday, December 22 is now open 9:00 AM to 3:00 PM.', { undo: expect.any(Function) }))
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/appointment/settings/update', { date: '2026-12-22', start_working_time: '09:00:00', end_working_time: '15:00:00', expected_revision: '08001700'.padEnd(64, 'a') })
    toast.mock.calls[0][1].undo()
    await waitFor(() => expect(toast).toHaveBeenLastCalledWith('Tuesday, December 22 is back to 8:00 AM to 5:00 PM.', { problem: false }))
    expect(saved['2026-12-22']).toEqual(['08:00', '17:00'])
  })

  it('keeps the slider at least half an hour open, and shows why a save was refused', async () => {
    show(AppointmentSettings)
    await waitFor(() => expect(screen.getByLabelText('Opens').disabled).toBe(false))
    fireEvent.change(screen.getByRole('slider', { name: 'Opening time' }), { target: { value: '1200' } })
    expect(screen.getByLabelText('Opens').value).toBe('16:30')
    post = () => refuse(409, '2 existing appointment(s) fall outside those hours. Move or cancel them first.')
    click(screen, 'Save hours')
    expect(await screen.findByText(/2 existing appointment\(s\) fall outside those hours/)).toBeTruthy()
    expect(toast).not.toHaveBeenCalled()
  })

  it('marks a day that fails, and never offers hours that were not loaded', async () => {
    const good = get['/appointment/settings']
    get['/appointment/settings'] = (params) => (params.date === '2026-12-22' ? refuse(500, 'Synthetic failure') : good(params))
    show(AppointmentSettings)
    expect((await screen.findByRole('button', { name: /Tue, Dec 22/ })).textContent).toContain('Could not be loaded')
    expect(await screen.findByText('Synthetic failure')).toBeTruthy()
    expect(screen.queryByLabelText('Opens')).toBeNull()
    get['/appointment/settings'] = good
    click(screen, 'Load again')
    expect(await screen.findByLabelText('Opens')).toBeTruthy()
  })
})

describe('Closures and notices', () => {
  let rows
  beforeEach(() => {
    rows = [
      { id: 1, date: '2026-12-25', message: 'Christmas Day', type: 'unavailable' }, { id: 2, date: '2026-12-25', message: 'Mass at 9', type: 'info' },
      { id: 3, date: '2026-12-28', message: 'Long lines', type: 'warning' }, { id: 4, date: '2026-11-30', message: 'Bonifacio Day', type: 'unavailable' },
    ]
    get = { '/appointment/announcements': () => ok({ announcements: rows }) }
  })

  it('shows notices in the month and in a list that can be searched and filtered', async () => {
    show(AppointmentAnnouncements)
    const christmas = await screen.findByRole('button', { name: /^Friday, December 25, No booking: Christmas Day, Note: Mass at 9/ })
    expect(christmas.dataset.type).toBe('unavailable')
    expect(screen.getByText('1 to 3 of 3')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('When'), { target: { value: 'past' } })
    expect(screen.getByText('Bonifacio Day')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'info' } })
    expect(screen.getByText('Nothing matches')).toBeTruthy()
    click(screen, 'Clear filters')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'lines' } })
    expect(screen.getByText('1 to 1 of 1')).toBeTruthy()
    click(screen, 'Previous month')
    expect(screen.getByRole('button', { name: /^Monday, November 30, No booking: Bonifacio Day/ })).toBeTruthy()
  })

  it('asks before blocking a date, because it cannot be taken back', async () => {
    show(AppointmentAnnouncements)
    fireEvent.click(await screen.findByRole('button', { name: 'Wednesday, December 30' }))
    click(screen, 'Block bookings')
    click(screen, 'Add to this date')
    expect(screen.getByText('Write the message.')).toBeTruthy()
    type(screen, 'Message', ' Rizal Day ')
    click(screen, 'Add to this date')
    expect(dialog().getByText(/cannot change or remove it afterwards/)).toBeTruthy()
    expect(api.post).not.toHaveBeenCalled()
    rows = [...rows, { id: 5, date: '2026-12-30', message: 'Rizal Day', type: 'unavailable' }]
    click(dialog(), 'Block bookings')
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Nobody can book Wednesday, December 30 now.'))
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/appointment/announcement/create', { date: '2026-12-30', message: 'Rizal Day', type: 'unavailable' })
    expect(await screen.findByRole('button', { name: /^Wednesday, December 30, No booking: Rizal Day/ })).toBeTruthy()
  })

  it('leads to the visits that stop a date from being blocked, and keeps the message', async () => {
    post = () => refuse(409, '1 appointment(s) are still booked for that date. Cancel or reject them before marking it unavailable.')
    show(AppointmentAnnouncements)
    fireEvent.click(await screen.findByRole('button', { name: 'Wednesday, December 30' }))
    click(screen, 'Block bookings')
    type(screen, 'Message', 'Rizal Day')
    click(screen, 'Add to this date')
    click(dialog(), 'Block bookings')
    expect(await screen.findByText(/still booked for that date/)).toBeTruthy()
    expect(screen.getByLabelText('Message').value).toBe('Rizal Day')
    click(screen, 'See that day')
    expect(screen.getByText('{"intent":{"date":"2026-12-30"}}')).toBeTruthy()
  })

  it('tells a failure from an empty list', async () => {
    get['/appointment/announcements'] = () => refuse(500, 'Synthetic failure')
    show(AppointmentAnnouncements)
    expect(await screen.findByText('Closures and notices could not be loaded')).toBeTruthy()
    expect(screen.queryByText('No closures or notices')).toBeNull()
    rows = []
    get['/appointment/announcements'] = () => ok({ announcements: rows })
    click(screen, 'Try again')
    expect(await screen.findByText('No closures or notices')).toBeTruthy()
  })
})

describe('Officials', () => {
  const HASH = 'b'.repeat(64)
  const NEXT = 'c'.repeat(64)
  let officials
  beforeEach(() => {
    officials = [{ id: 1, full_name: 'Hon. Ana Santos', position: 'Barangay Kagawad', is_active: true, appointment_eligible: true, revision: HASH }, { id: 2, full_name: 'Hon. Ben Cruz', position: 'SK Chairman', is_active: false, appointment_eligible: true, revision: HASH }]
    get = { '/admin/officials': () => ok({ officials }) }
  })

  it('switches an official off and back with Undo, each time with the newest revision', async () => {
    show(BarangayOfficials)
    const takes = await screen.findByRole('switch', { name: 'Hon. Ana Santos: takes visits' })
    expect(screen.getByRole('switch', { name: 'Hon. Ben Cruz: takes visits' }).disabled).toBe(true)
    post = (_path, body) => ok({ official: { ...officials[0], ...body, revision: NEXT } })
    fireEvent.click(takes)
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Hon. Ana Santos takes no visits now.', { undo: expect.any(Function) }))
    const body = { id: 1, full_name: 'Hon. Ana Santos', position: 'Barangay Kagawad', is_active: true, appointment_eligible: false, expected_revision: HASH }
    expect(api.post).toHaveBeenLastCalledWith('/admin/officials/update', body)
    toast.mock.calls[0][1].undo()
    await waitFor(() => expect(api.post).toHaveBeenLastCalledWith('/admin/officials/update', { ...body, appointment_eligible: true, expected_revision: NEXT }))
    await waitFor(() => expect(toast).toHaveBeenLastCalledWith('Hon. Ana Santos takes visits.', undefined))
  })

  it('adds and edits, and keeps what was typed when the server refuses', async () => {
    show(BarangayOfficials)
    await screen.findByRole('table')
    click(screen, 'Add official')
    click(dialog(), 'Add official')
    expect(dialog().getByText('Write the name.')).toBeTruthy()
    type(dialog(), 'Full name', ' Hon. Cara Diaz ')
    type(dialog(), 'Position', 'Barangay Kagawad')
    post = () => refuse(409, 'An official with this exact name already exists.')
    click(dialog(), 'Add official')
    expect(await dialog().findByText('An official with this exact name already exists.')).toBeTruthy()
    post = () => ok({})
    click(dialog(), 'Add official')
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Hon. Cara Diaz was added.'))
    expect(api.post).toHaveBeenLastCalledWith('/admin/officials/create', { full_name: 'Hon. Cara Diaz', position: 'Barangay Kagawad', is_active: true, appointment_eligible: true })
    click(screen, 'Edit Hon. Ben Cruz')
    fireEvent.click(dialog().getByRole('switch', { name: 'In office' }))
    click(dialog(), 'Save changes')
    await waitFor(() => expect(api.post).toHaveBeenLastCalledWith('/admin/officials/update', { id: 2, full_name: 'Hon. Ben Cruz', position: 'SK Chairman', is_active: true, appointment_eligible: true, expected_revision: HASH }))
  })

  it('reports a change made by someone else, and a list that fails', async () => {
    show(BarangayOfficials)
    post = () => refuse(409, 'Official changed since you reviewed it. Reload before saving.')
    fireEvent.click(await screen.findByRole('switch', { name: 'Hon. Ana Santos: in office' }))
    get['/admin/officials'] = () => refuse(500, 'Synthetic failure')
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.stringContaining('Official changed'), { problem: true }))
    expect(await screen.findByText('Officials could not be loaded')).toBeTruthy()
    expect(screen.queryByText('No officials yet')).toBeNull()
  })
})
