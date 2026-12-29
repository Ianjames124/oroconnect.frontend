import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { ShellContext } from '../../admin-ui/shell.js'
import { smsWarning } from '../messages/smsData.js'
import SmsMessages from './SmsMessages.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../../api/axios.js', () => ({ default: api }))

const ok = (data) => Promise.resolve({ data: { success: true, message: 'OK', data } })
const refuse = (status, message, data = null) => Promise.reject(Object.assign(new Error('x'), { isAxiosError: true, response: { status, data: { success: false, message, data } } }))
const text = (id, status, more = {}) => ({
  id, recipient: `0917***000${id}`, user_name: null, message: `OroConnect: synthetic ${id}`, notification_type: 'document_ready', related_type: 'document', related_id: 40 + id, status,
  provider_message_id: null, attempt_count: 1, sent_at: null, delivered_at: null, error: null, created_at: new Date().toISOString(), can_retry: false, ...more,
})
const good = { enabled: true, only_to: null, worker: { running: true, last_error: null }, account: { credits: 420, sender_name: 'MASLOGCARE', sender_approved: true, error: null } }
let rows, status, toast
beforeEach(() => {
  rows = [text(1, 'accepted'), text(2, 'failed', { error: 'insufficient_credits: HTTP 500', can_retry: true }), text(3, 'unknown', { error: 'timeout: TimeoutError', can_retry: true }), text(4, 'delivered', { user_name: 'Synthetic Resident' })]
  status = good
  toast = vi.fn()
  api.post.mockReset().mockImplementation(() => ok({ message: {} }))
  api.get.mockReset().mockImplementation((path, { params } = {}) => {
    if (path === '/notifications/sms/status') return ok({ sms: status })
    if (path !== '/notifications/sms') return Promise.reject(new Error(`Unexpected ${path}`))
    const found = rows.filter((one) => (!params.status || one.status === params.status) && (!params.type || one.related_type === params.type))
    return ok({ messages: found, pagination: { total: found.length }, totals: { total: 4, pending: 0, processing: 0, accepted: 1, delivered: 1, failed: 1, unknown: 1, cancelled: 0 } })
  })
})
const show = () => render(<ShellContext.Provider value={{ counts: {}, refreshCounts: vi.fn(), toast }}><SmsMessages /></ShellContext.Provider>)
const dialog = () => within(screen.getAllByRole('dialog').at(-1))
const open = async (id) => { fireEvent.click(await screen.findByRole('button', { name: `Open the text message to 0917***000${id}` })) }
const click = (name) => fireEvent.click(dialog().getByRole('button', { name }))

it('shows the totals, the credits, masked numbers and why one failed', async () => {
  show()
  const line = async (words) => within((await screen.findByText(words)).closest('tr'))
  expect((await line('0917***0002')).getByText('No SMS credits left')).toBeTruthy()
  expect((await line('0917***0003')).getByText('Not certain')).toBeTruthy()
  expect((await line('Synthetic Resident')).getByText('Delivered')).toBeTruthy()
  expect(await screen.findByText('420')).toBeTruthy()
})

it('filters on the server', async () => {
  show()
  await screen.findByText('0917***0002')
  fireEvent.change(screen.getByRole('combobox', { name: 'Result' }), { target: { value: 'failed' } })
  await waitFor(() => expect(screen.queryByText('0917***0001')).toBeNull())
  expect(api.get).toHaveBeenLastCalledWith('/notifications/sms', expect.objectContaining({ params: { status: 'failed', page: 1, limit: 15 } }))
})

it('asks before sending a failed message again, and sends one request for two clicks', async () => {
  show()
  await open(2)
  click('Send again')
  expect(api.post).not.toHaveBeenCalled()
  const button = dialog().getByRole('button', { name: 'Send again' })
  fireEvent.click(button)
  fireEvent.click(button)
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Back in the queue. It goes out within a minute.'))
  expect(api.post).toHaveBeenCalledExactlyOnceWith('/notifications/sms/retry', { id: 2 })
})

it('warns that an uncertain message may have arrived, also when it only became uncertain meanwhile', async () => {
  show()
  await open(3)
  click('Send again')
  expect(dialog().getByText('It may already have arrived')).toBeTruthy()
  click('Send it anyway')
  await waitFor(() => expect(api.post).toHaveBeenLastCalledWith('/notifications/sms/retry', { id: 3, confirm_uncertain: true }))

  api.post.mockImplementationOnce(() => refuse(409, 'May have arrived.', { uncertain_delivery: true }))
  await open(2)
  click('Send again')
  click('Send again')
  expect(await screen.findByText('It may already have arrived')).toBeTruthy()
})

it('offers nothing for an accepted message, and shows the server’s words when sending again is refused', async () => {
  show()
  await open(1)
  expect(dialog().queryByRole('button', { name: 'Send again' })).toBeNull()
  click('Close')
  api.post.mockImplementationOnce(() => refuse(409, 'The account has no valid mobile number.'))
  await open(2)
  click('Send again')
  click('Send again')
  await waitFor(() => expect(toast).toHaveBeenCalledWith('The account has no valid mobile number.', { problem: true }))
})

it('says when the list cannot be loaded, instead of showing nothing', async () => {
  api.get.mockImplementation((path) => (path.endsWith('/status') ? ok({ sms: status }) : refuse(503, 'SMS is not set up in this database yet.')))
  show()
  expect(await screen.findByText('SMS is not set up in this database yet.')).toBeTruthy()
  expect(screen.queryByText('No text messages yet')).toBeNull()
})

it.each([
  [{ ...good, enabled: false, account: null }, /switched off/], [{ ...good, account: { ...good.account, credits: 0 } }, /no SMS credits/],
  [{ ...good, account: { credits: null, sender_approved: null, error: 'invalid_api_key: HTTP 200' } }, /refused the account key/],
  [{ ...good, account: { ...good.account, sender_approved: false } }, /not approved the sender name MASLOGCARE/],
  [{ ...good, worker: { running: false, last_error: null } }, /not sending messages right now/], [{ ...good, account: { ...good.account, credits: 12 } }, /Only 12/],
])('warns about %j', (state, words) => {
  const [, said] = smsWarning(state)
  expect(said).toMatch(words)
})
it('has no warning when all is well', () => expect(smsWarning(good)).toBeNull())
