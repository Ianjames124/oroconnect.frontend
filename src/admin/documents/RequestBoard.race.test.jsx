import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import api from '../../api/axios.js'
import { IntentContext } from '../../admin-ui/intent.js'
import { ShellContext } from '../../admin-ui/shell.js'
import RequestBoard from './RequestBoard.jsx'

vi.mock('../../api/axios.js', () => ({ default: { get: vi.fn(), post: vi.fn() } }))

const CLEARANCE = 'Barangay Clearance'
const row = (id, name, status, extra = {}) => ({
  id, resident_id: id, resident_name: name, user_email: `r${id}@example.test`, document_type: 'Barangay Certification',
  status, purpose: 'Employment Requirement', created_at: '2026-01-05 09:00:00', ...extra,
})
let rows, fees, pending, toast
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
const ok = (data) => ({ data: { success: true, data } })
const counts = () => {
  const count = { all: rows.length, queue: 0, pending: 0, approved: 0, in_progress: 0, ready_for_pickup: 0, released: 0, rejected: 0 }
  rows.forEach(({ status }) => { count[status] += 1 })
  count.queue = count.pending + count.approved + count.in_progress
  return count
}
const page = (list, { page: n, per_page, page_size }) => list.slice((n - 1) * (per_page ?? page_size), n * (per_page ?? page_size))
const pdf = (text = 'document', type = 'application/pdf') => ({ data: text, headers: { 'content-type': type } })
const settle = (task, value = pdf()) => act(async () => { task.resolve(value); await task.promise })
const fail = (task, error = new Error('Old request failed')) => act(async () => { task.reject(error); await task.promise.catch(() => {}) })

beforeEach(() => {
  vi.clearAllMocks()
  toast = vi.fn()
  pending = []
  rows = [
    row(101, 'Resident A', 'approved', { document_type: CLEARANCE }), row(202, 'Resident B', 'in_progress'),
    row(303, 'Resident C', 'ready_for_pickup'), row(404, 'Resident D', 'released'), row(505, 'Resident E', 'rejected', { admin_notes: 'Wrong type' }),
  ]
  fees = { 101: [5000, null], 202: [0, null], 303: [7000, null], 404: [7000, 'OR-2026-000001'], 505: [null, null] }
  api.get.mockImplementation((url, { params = {} } = {}) => {
    if (url === '/admin/documents/queue') {
      const wanted = rows.filter((item) => params.status === 'all' || (params.status === 'queue' ? ['pending', 'approved', 'in_progress'].includes(item.status) : item.status === params.status))
      return Promise.resolve(ok({ requests: page(wanted, params), counts: counts() }))
    }
    if (url === '/documents') {
      const wanted = rows.filter((item) => !params.status || item.status === params.status)
      return Promise.resolve(ok({ items: page(wanted, params).map((item) => ({ id: item.id, amount_centavos: fees[item.id]?.[0] ?? null, receipt_number: fees[item.id]?.[1] ?? null })), total: wanted.length }))
    }
    if (url === '/admin/documents/history') return Promise.resolve(ok({ request_id: params.request_id, current_status: rows.find((item) => item.id === params.request_id).status, history: [], history_matches_current_status: false }))
    if (url.startsWith('/document/')) {
      const [amount, receipt] = fees[url.split('/')[2]]
      return Promise.resolve(ok({ fee: { amount_centavos: amount }, receipt: receipt && { receipt_number: receipt } }))
    }
    const request = deferred()
    pending.push({ ...request, url })
    return request.promise
  })
  let serial = 0
  URL.createObjectURL = vi.fn(() => `blob:document-${++serial}`)
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(window, 'open').mockImplementation(() => null)
})

async function mount(intent = null) {
  const view = render(
    <MemoryRouter><ShellContext.Provider value={{ counts: {}, refreshCounts: vi.fn(), toast }}>
      <IntentContext.Provider value={intent}><RequestBoard /></IntentContext.Provider>
    </ShellContext.Provider></MemoryRouter>)
  await screen.findAllByText('Resident A')
  return view
}
const column = (name) => screen.getByRole('region', { name: new RegExp(`^${name}, `) })
const open = async (id) => {
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Open request ${id},`) }))
  await screen.findByRole('dialog', { name: `Request ${id}` })
  await screen.findByText('No recorded status history is available for this request.')
}
const drawer = (id) => within(screen.getByRole('dialog', { name: `Request ${id}` }))
const close = (id) => fireEvent.click(drawer(id).getByRole('button', { name: 'Close' }))
const press = (name) => fireEvent.click(screen.getByRole('button', { name, exact: true }))
const drag = (id, name) => {
  const card = document.querySelector(`[data-card="${id}"]`)
  const dataTransfer = { setData: vi.fn(), effectAllowed: '' }
  fireEvent.dragStart(card, { dataTransfer })
  fireEvent.dragOver(column(name), { dataTransfer })
  fireEvent.drop(column(name), { dataTransfer })
  fireEvent.dragEnd(card, { dataTransfer })
}

describe('the board', () => {
  it('puts each request in its stage, with the payment where it matters, and keeps rejected ones behind a link', async () => {
    await mount()
    expect(within(column('Accepted')).getByText('Resident A')).toBeTruthy()
    expect(within(column('In progress')).getByText('Resident B')).toBeTruthy()
    expect(within(column('Ready for pickup')).getByText('Unpaid')).toBeTruthy()
    expect(within(column('Released')).getByText('Paid')).toBeTruthy()
    expect(screen.queryByText('Resident E')).toBeNull()
    press('Rejected (1)')
    expect(screen.getByText('Resident E')).toBeTruthy()
    expect(screen.queryByText('Resident A')).toBeNull()
  })

  it('shows the link to rejected requests only when an older one exists', async () => {
    rows = rows.filter((item) => item.status !== 'rejected')
    await mount()
    expect(screen.queryByRole('button', { name: /^Rejected/ })).toBeNull()
  })

  it('offers Accept only for old pending requests, which wait in the Accepted column', async () => {
    rows[0].status = 'pending'
    api.post.mockResolvedValue({ data: { success: true } })
    await mount()
    press('Accept: request 101, Resident A')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Accept' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/documents/101/approve', { expected_status: 'pending', admin_notes: '' }))
  })

  it('starts new requests at In progress, without an Accepted column or a Start button', async () => {
    rows[0].status = 'in_progress'
    await mount()
    expect(within(column('In progress')).getByText('Resident A')).toBeTruthy()
    expect(screen.queryByRole('region', { name: /^Accepted/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /^(Start|Accept):/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Mark ready: request 101, Resident A' })).toBeTruthy()
  })

  it('asks before moving, keeps the note, and shows the new stage after saving', async () => {
    rows[0].admin_notes = 'Call first'
    api.post.mockImplementation(async () => { rows[0].status = 'in_progress'; return { data: { success: true } } })
    await mount()
    press('Start: request 101, Resident A')
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Start' }))
    await waitFor(() => expect(within(column('In progress')).getByText('Resident A')).toBeTruthy())
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/documents/101/update-status', { expected_status: 'approved', admin_notes: 'Call first', status: 'in_progress' })
    expect(toast).toHaveBeenCalledWith('Resident A moved to In progress.')
  })

  it('shows a dropped card in its new column at once, and puts it back when cancelled', async () => {
    await mount()
    drag(101, 'In progress')
    expect(within(column('In progress')).getByText('Resident A')).toBeTruthy()
    press('Cancel')
    expect(within(column('Accepted')).getByText('Resident A')).toBeTruthy()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('puts a dropped card back and explains when the server refuses', async () => {
    api.post.mockRejectedValue({ response: { status: 409, data: { message: 'This request changed since you reviewed it.' } } })
    await mount()
    drag(101, 'In progress')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Start' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('This request changed since you reviewed it.', { problem: true }))
    expect(within(column('Accepted')).getByText('Resident A')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('refuses a drop that skips a stage without asking the server', async () => {
    await mount()
    drag(101, 'Released')
    expect(toast.mock.calls[0][0]).toContain('one stage at a time')
    expect(within(column('Accepted')).getByText('Resident A')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('takes the payment first when an unpaid document is released, then carries on', async () => {
    const fakeHash = new Uint8Array(32).fill(0xab)
    vi.stubGlobal('crypto', { subtle: { digest: vi.fn().mockResolvedValue(fakeHash.buffer) } })
    api.post.mockResolvedValue({ data: { success: true, data: { receipt_number: 'OR-2026-000002' } } })
    await mount()
    drag(303, 'Released')
    fireEvent.change(screen.getByLabelText('Printed receipt number'), { target: { value: 'RB-1' } })
    press('Save receipt')
    fireEvent.click(await screen.findByRole('button', { name: 'Release' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2))
    expect(api.post.mock.calls.map(([url]) => url)).toEqual(['/admin/document-request/receipt', '/admin/documents/303/update-status'])
  })

  it('stops a decision when the request changed meanwhile', async () => {
    await mount()
    rows[0].status = 'released'
    await open(101)
    expect(await screen.findByText(/status changed since this list was loaded/)).toBeTruthy()
    expect(drawer(101).getByRole('button', { name: 'Start' }).disabled).toBe(true)
  })

  it('shows a failure as a failure, and missing fees as missing', async () => {
    const normal = api.get.getMockImplementation()
    api.get.mockRejectedValue(new Error('Queue down'))
    const view = render(<MemoryRouter><RequestBoard /></MemoryRouter>)
    expect((await screen.findByRole('alert')).textContent).toContain('Document requests could not be loaded')
    expect(screen.queryByText('No one is waiting.')).toBeNull()
    view.unmount()
    api.get.mockImplementation((url, options) => (url === '/documents' ? Promise.reject(new Error('Fees down')) : normal(url, options)))
    await mount()
    expect(screen.getByText(/Fees and payments could not be loaded/)).toBeTruthy()
    expect(within(column('Ready for pickup')).queryByText(/Unpaid|Free|No fee/)).toBeNull()
  })

  it('never leaves out an old request that is still open, and says when more exist', async () => {
    rows = [...Array.from({ length: 520 }, (_, index) => row(2000 - index, `Newer ${index}`, 'released')), row(7, 'Resident A', 'approved')]
    await mount()
    expect(within(column('Accepted')).getByText('Resident A')).toBeTruthy()
    expect(within(column('Released')).getByText('520')).toBeTruthy()
    expect(screen.getByText(/501 of 521/)).toBeTruthy()
    press('Load older requests')
    await waitFor(() => expect(screen.queryByText(/of 521/)).toBeNull())
  })

  it('searches and filters the list, and opens the request that another page asked for', async () => {
    await mount({ q: 'Resident A', request: rows[0] })
    expect(await screen.findByRole('dialog', { name: 'Request 101' })).toBeTruthy()
    close(101)
    expect(screen.getAllByRole('row')).toHaveLength(2)
    fireEvent.change(screen.getByLabelText('Search resident, purpose or number'), { target: { value: 'request 303' } })
    expect(screen.getByText('Resident C')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Document type'), { target: { value: CLEARANCE } })
    expect(screen.getByText('Nothing matches')).toBeTruthy()
    press('Clear filters')
    expect(screen.getAllByRole('row')).toHaveLength(6)
  })
})

describe('each opened request owns its PDF', () => {
  const pdfObject = () => screen.queryByLabelText(`${CLEARANCE} PDF`, { selector: 'object' })
  // Both presses arrive before the button is drawn as busy. The API ignores the abort on purpose.
  const pressTwice = () => {
    const button = drawer(101).getByRole('button', { name: 'Preview PDF' })
    act(() => { button.dispatchEvent(new MouseEvent('click', { bubbles: true })); button.dispatchEvent(new MouseEvent('click', { bubbles: true })) })
    expect(pending.map(({ url }) => url)).toEqual(Array(2).fill('/admin/document-request/101/clearance-pdf'))
  }

  it('discards the PDF, print and preview of a request that was closed, also when it is opened again', async () => {
    await mount()
    for (const name of ['Preview PDF', 'Print', 'Preview clearance']) {
      await open(101)
      fireEvent.click(drawer(101).getByRole('button', { name }))
      close(101)
      await open(101)
      await settle(pending.at(-1))
      expect(pdfObject()).toBeNull()
      expect(drawer(101).getByRole('button', { name: 'Preview PDF' }).disabled).toBe(false)
      close(101)
    }
    expect(window.open).not.toHaveBeenCalled()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
  })

  it('shows the PDF of the request that is open when an earlier one arrives last', async () => {
    await mount()
    await open(101)
    fireEvent.click(drawer(101).getByRole('button', { name: 'Preview PDF' }))
    close(101)
    await open(202)
    expect(drawer(202).queryByRole('button', { name: 'Preview clearance' })).toBeNull()
    fireEvent.click(drawer(202).getByRole('button', { name: 'Preview PDF' }))
    expect(pending.map(({ url }) => url)).toEqual(['/admin/document-request/101/clearance-pdf', '/admin/document-request/202/certification-pdf'])
    await fail(pending[0])
    expect(screen.queryByText('Old request failed')).toBeNull()
    expect(drawer(202).getByRole('button', { name: 'Making the PDF' }).disabled).toBe(true)
    await settle(pending[1])
    expect(screen.getByRole('link', { name: 'Open PDF' }).getAttribute('href')).toBe('blob:document-1')
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
  })

  it.each(['success', 'error'])('ignores an older PDF %s while its replacement is loading', async (result) => {
    await mount()
    await open(101)
    pressTwice()
    if (result === 'success') await settle(pending[0], pdf('older'))
    else await fail(pending[0], new Error('Older PDF denied'))
    expect(screen.queryByText('Older PDF denied')).toBeNull()
    expect(pdfObject()).toBeNull()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    await settle(pending[1], pdf('newer'))
    expect(pdfObject().getAttribute('data')).toBe('blob:document-1')
  })

  it('keeps the newer PDF when the older one arrives last', async () => {
    await mount()
    await open(101)
    pressTwice()
    await settle(pending[1], pdf('newer'))
    await settle(pending[0], pdf('older'))
    expect(pdfObject().getAttribute('data')).toBe('blob:document-1')
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1)
    expect(URL.revokeObjectURL).not.toHaveBeenCalledWith('blob:document-1')
  })

  it('discards an error that is decoded after the request was closed', async () => {
    const decoded = deferred()
    const errorBlob = new Blob(['{}'], { type: 'application/json' })
    errorBlob.text = vi.fn(() => decoded.promise)
    await mount()
    await open(101)
    fireEvent.click(drawer(101).getByRole('button', { name: 'Preview PDF' }))
    await fail(pending[0], { response: { data: errorBlob, headers: { 'content-type': 'application/json' } } })
    close(101)
    await open(202)
    await act(async () => { decoded.resolve(JSON.stringify({ message: 'A decoded error' })); await decoded.promise })
    expect(screen.queryByText(/A decoded error/)).toBeNull()
  })

  it('says which details are missing when the server cannot make the PDF', async () => {
    const errorBlob = new Blob(['{}'], { type: 'application/json' })
    errorBlob.text = async () => JSON.stringify({ message: 'Cannot print.', data: { missing_fields: ['Birthdate', 'Purok'] } })
    await mount()
    await open(101)
    fireEvent.click(drawer(101).getByRole('button', { name: 'Preview PDF' }))
    await fail(pending[0], { response: { data: errorBlob, headers: { 'content-type': 'application/json' } } })
    expect(await screen.findByText('Cannot print. Missing: Birthdate, Purok.')).toBeTruthy()
  })

  it('prints only the PDF of the open request, and releases every document it made', async () => {
    const view = await mount()
    await open(101)
    fireEvent.click(drawer(101).getByRole('button', { name: 'Preview clearance' }))
    await settle(pending[0], pdf('svg', 'image/svg+xml'))
    fireEvent.click(drawer(101).getByRole('button', { name: 'Print' }))
    await settle(pending[1])
    expect(window.open).toHaveBeenCalledExactlyOnceWith('blob:document-2', '_blank', 'noopener,noreferrer')
    view.unmount()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:document-1')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:document-2')
  })
})
