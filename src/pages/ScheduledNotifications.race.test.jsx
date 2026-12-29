import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { ShellContext } from '../admin-ui/shell.js'
import ScheduledNotifications from './ScheduledNotifications.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../api/axios.js', () => ({ default: api }))
const ok = (data) => Promise.resolve({ data: { success: true, message: 'Notification scheduled.', data } })
const refuse = (status, message) => Promise.reject(Object.assign(new Error('x'), { isAxiosError: true, response: { status, data: { success: false, message } } }))
const WARNING = 'These do not send by themselves yet.'
const states = [['pending', null, 'Waiting'], ['sent', 'accepted', 'Accepted'], ['failed', 'rejected', 'Failed'], ['cancelled', null, 'Cancelled'], ['failed', 'unknown', 'Not certain']]
const rows = states.map(([status, delivery_state], index) => ({
  id: index + 1, type: 'email', recipient: `synthetic-${index + 1}@synthetic.invalid`, payload_json: { subject: `Subject ${index + 1}`, body: `Body ${index + 1}` },
  template_type: 'admin_scheduled', scheduled_for: '2099-01-01T02:00:00Z', status, delivery_state,
}))
let answer, toast
beforeEach(() => {
  answer = () => ok({ notifications: rows, total: rows.length, capabilities: { dispatch_available: false } })
  toast = vi.fn()
  api.post.mockReset().mockImplementation(() => ok({ scheduled_notification: { id: 101 } }))
  api.get.mockReset().mockImplementation((path) => (path === '/notifications/scheduled' ? answer()
    : path === '/residents' ? ok({ residents: [{ id: 31, user_id: 41, display_name: 'Fe Lim', account_email: 'fe@synthetic.invalid' }], total: 1 }) : Promise.reject(new Error(`Unexpected ${path}`))))
})
const show = () => render(<MemoryRouter><ShellContext.Provider value={{ counts: {}, refreshCounts: vi.fn(), toast }}><ScheduledNotifications /></ShellContext.Provider></MemoryRouter>)
const write = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
const dialog = () => within(screen.getAllByRole('dialog').at(-1))
const click = (scope, name) => fireEvent.click(scope.getByRole('button', { name }))
const fill = () => {
  write('Send to (email)', 'synthetic@synthetic.invalid')
  write('Subject', 'Synthetic subject')
  write('Message', 'Synthetic message')
  write('Date', '2099-01-01')
  write('Time', '10:00')
}

it('warns that nothing sends by itself: while loading, when the server does not say, and when loading failed', async () => {
  let resolve
  answer = () => new Promise((done) => { resolve = done })
  const view = show()
  expect(screen.getByText(WARNING)).toBeTruthy()
  await act(async () => resolve(await ok({ notifications: rows })))
  expect(await screen.findByText('Subject 1')).toBeTruthy()
  expect(screen.getByText(WARNING)).toBeTruthy()
  view.unmount()
  answer = () => refuse(500, 'History unavailable.')
  show()
  expect(await screen.findByText('History unavailable.')).toBeTruthy()
  expect(screen.getByText(WARNING)).toBeTruthy()
  expect(screen.queryByText('No saved messages')).toBeNull()
  answer = () => ok({ notifications: rows, capabilities: { dispatch_available: true } })
  click(screen, 'Try again')
  expect(await screen.findByText(/go out by themselves/)).toBeTruthy()
  expect(screen.queryByText(WARNING)).toBeNull()
})

it('shows every recorded status, the whole message, and only the actions that exist', async () => {
  show()
  await screen.findByText('Subject 1')
  for (const [index, [, , label]] of states.entries()) expect(within(screen.getByText(rows[index].recipient).closest('tr')).getByText(label)).toBeTruthy()
  click(screen, 'Open “Subject 5” to synthetic-5@synthetic.invalid')
  expect(dialog().getByText('Body 5')).toBeTruthy()
  expect(dialog().getByText(/never confirmed this email/)).toBeTruthy()
  expect(dialog().getAllByRole('button').map((button) => button.textContent).filter(Boolean)).toEqual(['Copy address', 'Copy message'])
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn(() => Promise.resolve()) } })
  click(dialog(), 'Copy address')
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Address copied.'))
  expect(navigator.clipboard.writeText).toHaveBeenCalledWith('synthetic-5@synthetic.invalid')
})

it('saves once, in Manila time, only after asking, and promises no delivery', async () => {
  let resolve
  api.post.mockImplementation(() => new Promise((done) => { resolve = done }))
  show()
  await screen.findByText('Subject 1')
  fill()
  click(screen, 'Save message')
  expect(api.post).not.toHaveBeenCalled()
  expect(dialog().getByText(/It does not send by itself/)).toBeTruthy()
  expect(dialog().getByText('Synthetic subject').parentElement.textContent).toBe('Synthetic subject to synthetic@synthetic.invalid, wanted Jan 1, 2099, 10:00 AM.')
  const confirm = dialog().getByRole('button', { name: 'Save message' })
  fireEvent.click(confirm)
  fireEvent.click(confirm)
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/notifications/schedule', {
    type: 'email', recipient: 'synthetic@synthetic.invalid', subject: 'Synthetic subject', message: 'Synthetic message', scheduled_for: '2099-01-01T02:00:00.000Z',
  })
  await act(async () => resolve(await ok({})))
  expect(toast).toHaveBeenCalledExactlyOnceWith('Saved. It does not send by itself.')
  expect(screen.getByLabelText('Message').value).toBe('')
  expect(api.get.mock.calls.every(([path]) => path === '/notifications/scheduled')).toBe(true)
})

it('keeps the form when saving fails', async () => {
  api.post.mockImplementation(() => refuse(500, 'Could not save.'))
  show()
  fill()
  click(screen, 'Save message')
  click(dialog(), 'Save message')
  expect((await screen.findByRole('alert')).textContent).toBe('Could not save.')
  expect(screen.getByLabelText('Message').value).toBe('Synthetic message')
  expect(toast).not.toHaveBeenCalled()
})

it('checks the address and the time, and fills in the address of a resident', async () => {
  show()
  fill()
  write('Send to (email)', 'not an address')
  write('Date', '2020-01-01')
  click(screen, 'Save message')
  expect(screen.getByText('Write a full email address.')).toBeTruthy()
  expect(screen.getByText('Choose a time that is still to come.')).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
  click(screen, 'Choose a resident')
  write('Resident', 'fe')
  fireEvent.click(await screen.findByRole('option', { name: /Fe Lim/ }))
  expect(screen.getByLabelText('Send to (email)').value).toBe('fe@synthetic.invalid')
})

it.each([401, 403])('shows a refusal (%s) without loading residents', async (status) => {
  answer = () => refuse(status, 'Administrator access required.')
  show()
  expect(await screen.findByText('Administrator access required.')).toBeTruthy()
  expect(api.get).toHaveBeenCalledTimes(1)
  expect(api.post).not.toHaveBeenCalled()
})
