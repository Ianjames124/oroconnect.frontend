import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { IntentContext } from '../admin-ui/intent.js'
import { ShellContext } from '../admin-ui/shell.js'
import Announcements from './Announcements.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../api/axios.js', () => ({ default: api }))
const ok = (data) => Promise.resolve({ data: { success: true, message: 'OK', data } })
const refuse = (message) => Promise.reject(Object.assign(new Error('x'), { isAxiosError: true, response: { status: 422, data: { success: false, message } } }))

let rows, toast
beforeEach(() => {
  rows = [
    { id: 1, title: 'Office closed', message: 'No office on Friday.', is_active: true, created_at: '2026-12-20T01:00:00Z' },
    { id: 2, title: 'Clean-up drive', message: 'Bring gloves.', is_active: false, created_at: '2026-12-10T01:00:00Z' },
  ]
  toast = vi.fn()
  api.get.mockReset().mockImplementation(() => ok({ announcements: rows }))
  api.post.mockReset().mockImplementation((path, body) => {
    if (path.endsWith('/status')) rows = rows.map((row) => (row.id === body.id ? { ...row, is_active: body.is_active } : row))
    return ok({})
  })
})
const show = (intent = null) => render(<IntentContext.Provider value={intent}><ShellContext.Provider value={{ counts: {}, refreshCounts: vi.fn(), toast }}><Announcements /></ShellContext.Provider></IntentContext.Provider>)
const phone = () => within(screen.getByRole('region', { name: 'How residents see it' }))
const write = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const click = (name) => fireEvent.click(screen.getByRole('button', { name }))

it('shows the draft and the active posts on the phone, then publishes', async () => {
  show({ open: 'new' })
  expect(document.activeElement).toBe(screen.getByLabelText('Title'))
  expect(await phone().findByText('Office closed')).toBeTruthy()
  expect(phone().queryByText('Clean-up drive')).toBeNull()
  click('Publish')
  expect(screen.getByText('Write a title.')).toBeTruthy()
  expect(api.post).not.toHaveBeenCalled()
  write('Title', ' Water ')
  write('Message', 'Off on Friday.')
  expect(phone().getByText('Off on Friday.')).toBeTruthy()
  click('Publish')
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Published. Residents can see it now.'))
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/announcement/create', { title: 'Water', message: 'Off on Friday.' })
  expect(screen.getByLabelText('Title').value).toBe('')
})

it('edits without losing a new one that is half written, and keeps the words when saving fails', async () => {
  show()
  write('Title', 'Half written')
  fireEvent.click(await screen.findByRole('button', { name: 'Edit “Clean-up drive”' }))
  expect(screen.getByLabelText('Message').value).toBe('Bring gloves.')
  write('Message', 'Bring sacks.')
  api.post.mockImplementationOnce(() => refuse('Too long.'))
  click('Save changes')
  expect((await screen.findByRole('alert')).textContent).toBe('Too long.')
  expect(screen.getByLabelText('Message').value).toBe('Bring sacks.')
  click('Save changes')
  await waitFor(() => expect(api.post).toHaveBeenLastCalledWith('/admin/announcement/update', { id: 2, title: 'Clean-up drive', message: 'Bring sacks.' }))
  expect(await screen.findByDisplayValue('Half written')).toBeTruthy()
})

it('hides a post and brings it back with Undo', async () => {
  show()
  const toggle = await screen.findByRole('switch', { name: 'Show “Office closed”' })
  fireEvent.click(toggle)
  await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('false'))
  await waitFor(() => expect(toast).toHaveBeenCalled())
  await act(async () => toast.mock.calls[0][1].undo())
  expect(api.post.mock.calls.map(([, body]) => body)).toEqual([{ id: 1, is_active: false }, { id: 1, is_active: true }])
  expect(toggle.getAttribute('aria-checked')).toBe('true')
})

it('searches, filters and tells a failure from an empty list', async () => {
  const view = show()
  await screen.findByRole('button', { name: 'Read “Office closed”' })
  click('Hidden 1')
  expect(screen.queryByRole('button', { name: 'Read “Office closed”' })).toBeNull()
  write('Search announcements', 'zzz')
  expect(screen.getByText('Nothing matches')).toBeTruthy()
  view.unmount()
  api.get.mockImplementation(() => refuse('The server is resting.'))
  show()
  expect(await screen.findByText('Announcements could not be loaded')).toBeTruthy()
  expect(screen.queryByText('No announcements yet')).toBeNull()
  expect(phone().queryByText('No notices right now.')).toBeNull()
  rows = []
  api.get.mockImplementation(() => ok({ announcements: rows }))
  click('Try again')
  expect(await screen.findByText('No announcements yet')).toBeTruthy()
})
