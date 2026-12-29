import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ShellContext } from '../../admin-ui/shell.js'
import MessageDrawer from '../messages/MessageDrawer.jsx'
import { failureReason } from '../messages/messageData.js'
import NotificationAnalytics from './NotificationAnalytics.jsx'

const { api, saveCsv } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() }, saveCsv: vi.fn() }))
vi.mock('../../api/axios.js', () => ({ default: api }))
vi.mock('../../admin-ui/csv.js', async (original) => ({ ...await original(), saveCsv }))

const ok = (data) => Promise.resolve({ data: { success: true, message: 'OK', data } })
const refuse = (status, message, data = null) => Promise.reject(Object.assign(new Error('x'), { isAxiosError: true, response: { status, data: { success: false, message, data } } }))
const row = (id, delivery_state, more = {}) => ({
  id, type: 'email', recipient: `r${id}@synthetic.invalid`, user_name: null, message: `Subject ${id}`, status: delivery_state === 'accepted' ? 'success' : 'failed', delivery_state,
  provider_response: null, payload_json: { schedule_id: id }, template_type: 'document_ready', retry_count: 0, max_retries: 3, retry_of_id: null, chain_child_count: 0, created_at: new Date().toISOString(), ...more,
})
let rows, analytics, toast
beforeEach(() => {
  rows = [row(1, 'unknown'), row(2, 'rejected', { provider_response: 'mail_not_configured' }), row(3, 'dispatching'), row(4, 'accepted', { user_name: 'Synthetic Resident' })]
  analytics = { total_notifications: 4, total_email: 4, total_sms: 0, failed: 3, uncertain: 1, successful: 1, today_count: 4, delivery_success_percent: 25, daily_trend: [] }
  toast = vi.fn()
  saveCsv.mockReset()
  api.post.mockReset().mockImplementation(() => ok({ notification: { status: 'success' } }))
  api.get.mockReset().mockImplementation((path, { params } = {}) => {
    if (path === '/notifications/analytics') return ok({ analytics })
    if (path === '/notifications') {
      const found = rows.filter((one) => (!params.status || one.status === params.status) && (!params.search || one.message.includes(params.search)))
      return ok({ notifications: found.slice((params.page - 1) * params.limit, params.page * params.limit), pagination: { total: found.length } })
    }
    if (path.startsWith('/notifications/detail/')) return ok({ timeline: [rows.find((one) => one.id === Number(path.split('/').at(-1)))] })
    return Promise.reject(new Error(`Unexpected ${path}`))
  })
})
const show = () => render(<ShellContext.Provider value={{ counts: {}, refreshCounts: vi.fn(), toast }}><NotificationAnalytics /></ShellContext.Provider>)
const dialog = () => within(screen.getAllByRole('dialog').at(-1))
const click = (scope, name) => fireEvent.click(scope.getByRole('button', { name }))
const open = async (id) => { fireEvent.click(await screen.findByRole('button', { name: `Open the message to r${id}@synthetic.invalid` })) }

it('shows uncertain and unfinished deliveries as such, not as plain failures', async () => {
  show()
  const line = async (text) => within((await screen.findByText(text)).closest('tr'))
  expect((await line('r1@synthetic.invalid')).getByText('Not certain')).toBeTruthy()
  expect((await line('r2@synthetic.invalid')).getByText('Failed')).toBeTruthy()
  expect((await line('r3@synthetic.invalid')).getByText('Sending')).toBeTruthy()
  expect((await line('Synthetic Resident')).getByText('Accepted')).toBeTruthy()
  expect(await screen.findByText('Email was not set up')).toBeTruthy()
  expect(screen.getByText('25%')).toBeTruthy()
})

it('always asks before sending again, and warns when it may have arrived', async () => {
  show()
  await open(1)
  click(dialog(), await dialog().findByRole('button', { name: 'Send again' }).then(() => 'Send again'))
  expect(dialog().getByText('It may already have arrived')).toBeTruthy()
  expect(api.post).not.toHaveBeenCalled()
  click(dialog(), 'Cancel')
  click(dialog(), 'Send again')
  click(dialog(), 'Send it anyway')
  await waitFor(() => expect(api.post).toHaveBeenCalledExactlyOnceWith('/notifications/retry', { notification_id: 1, confirm_uncertain: true }))
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Sent again. The provider accepted it.', { problem: false }))
})

it('asks a second time when the outcome has become uncertain meanwhile', async () => {
  api.post.mockImplementationOnce(() => refuse(409, 'May have arrived.', { uncertain_delivery: true }))
  show()
  await open(2)
  await dialog().findByRole('button', { name: 'Send again' })
  click(dialog(), 'Send again')
  click(dialog(), 'Send again')
  expect(await screen.findByText('It may already have arrived')).toBeTruthy()
  expect(api.post).toHaveBeenLastCalledWith('/notifications/retry', { notification_id: 2 })
  click(dialog(), 'Send it anyway')
  await waitFor(() => expect(api.post).toHaveBeenLastCalledWith('/notifications/retry', { notification_id: 2, confirm_uncertain: true }))
})

it('does not offer to send again what is being sent, was accepted, is an SMS, or used every try', async () => {
  for (const one of [rows[2], rows[3], row(5, 'rejected', { type: 'sms' }), row(6, 'rejected', { retry_count: 3 })]) {
    rows = [one]
    const view = render(<MessageDrawer row={one} onClose={() => {}} onSent={() => {}} />)
    expect(await dialog().findByText('Tried once')).toBeTruthy()
    expect(dialog().queryByRole('button', { name: 'Send again' })).toBeNull()
    view.unmount()
  }
})

it('warns that only the title is left of an email whose text was not kept', async () => {
  rows = [row(7, 'rejected', { payload_json: { subject: 'Code', state: 'rejected' } })]
  render(<MessageDrawer row={rows[0]} onClose={() => {}} onSent={() => {}} />)
  fireEvent.click(await dialog().findByRole('button', { name: 'Send again' }))
  expect(dialog().getByText(/only its title is sent/)).toBeTruthy()
})

it('ignores the answer for a message that is no longer open', async () => {
  let late
  const others = api.get.getMockImplementation()
  api.get.mockImplementation((path, options) => (path === '/notifications/detail/1' ? new Promise((resolve) => { late = resolve }) : others(path, options)))
  const view = render(<MessageDrawer key="1" row={rows[0]} onClose={() => {}} onSent={() => {}} />)
  view.rerender(<MessageDrawer key="2" row={rows[1]} onClose={() => {}} onSent={() => {}} />)
  await dialog().findByText('Email was not set up')
  await act(async () => late({ data: { success: true, data: { timeline: [row(1, 'accepted')] } } }))
  expect(dialog().queryByText('Accepted')).toBeNull()
  expect(dialog().getByText('Subject 2')).toBeTruthy()
})

it('searches on the server and exports everything that matches', async () => {
  rows = Array.from({ length: 130 }, (_, index) => row(index + 1, 'accepted', { message: index % 2 ? 'Even one' : 'Odd one' }))
  show()
  expect(await screen.findByText('1 to 15 of 130')).toBeTruthy()
  click(screen, 'Next page')
  expect(await screen.findByText('16 to 30 of 130')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Search recipient or message'), { target: { value: 'Odd' } })
  expect(await screen.findByText('1 to 15 of 65')).toBeTruthy()
  click(screen, 'Clear filters')
  expect(await screen.findByText('1 to 15 of 130')).toBeTruthy()
  click(screen, 'Export log')
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Exported 130 messages.'))
  expect(saveCsv.mock.calls[0][1].split('\r\n')).toHaveLength(131)
  expect(saveCsv.mock.calls[0][1]).not.toContain('schedule_id')
})

describe('states', () => {
  it('an empty log is empty, without an error', async () => {
    rows = []
    analytics = { ...analytics, total_notifications: 0, total_email: 0, failed: 0, delivery_success_percent: 0 }
    show()
    expect(await screen.findByText('No messages yet')).toBeTruthy()
    expect(await screen.findByText('No failures.')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it.each(['offline', 'malformed'])('an %s server never looks like an empty log', async (mode) => {
    api.get.mockImplementation(() => (mode === 'offline' ? Promise.reject(new Error('Connection unavailable')) : ok({})))
    show()
    for (const what of ['Messages', 'Messages per day', 'Failures']) expect(await screen.findByText(`${what} could not be loaded`)).toBeTruthy()
    expect(screen.getByText(/The totals could not be loaded/)).toBeTruthy()
    expect(screen.queryByText('No messages yet')).toBeNull()
    expect(screen.queryByText('0')).toBeNull()
  })

  it('totals in another shape are unavailable, without hiding the log', async () => {
    analytics = { total: 8, success: 6, failed: 2 }
    show()
    expect(await screen.findByText(/The totals could not be loaded/)).toBeTruthy()
    expect(await screen.findByText('r1@synthetic.invalid')).toBeTruthy()
  })
})

it.each([
  ['brevo 400: {"message":"email is not valid in to"}', 'Address not valid'], ['brevo 401: {"message":"Key not found"}', 'Email account refused'], ['brevo 429: x', 'Sending limit reached'],
  ['smtp 552: mailbox full', 'Mailbox full'], ['transport_error: ETIMEDOUT', 'Provider not reached'], ['sms_not_implemented', 'SMS is not available'], ['brevo 400: x', 'Refused by the provider'], [null, 'No reason recorded'],
])('puts “%s” in plain words', (provider_response, words) => expect(failureReason({ status: 'failed', provider_response })).toBe(words))
