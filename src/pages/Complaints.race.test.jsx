import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { IntentContext } from '../admin-ui/intent.js'
import { ShellContext } from '../admin-ui/shell.js'
import Complaints from './Complaints.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../api/axios.js', () => ({ default: api }))

const ok = (data) => Promise.resolve({ data: { success: true, message: 'OK', data } })
const refuse = (status, message) => Promise.reject(Object.assign(new Error('Request failed'), { isAxiosError: true, response: { status, data: { success: false, message } } }))
const REV = (letter) => letter.repeat(64)
const complaint = (id, name, status, more = {}) => ({
  id, user_id: id, resident_id: 500 + id, user_name: name, resident_name: name, user_email: `${id}@synthetic.invalid`, category: 'Noise', subject: null,
  complaint_text: `Words of ${name}`, image: null, status, response: null, resolution: null, closure_reason: null, request_source: 'online',
  created_at: `2026-12-${20 - id}T02:00:00Z`, revision: REV('a'), ...more,
})
let rows, post, toast, refreshCounts
beforeEach(() => {
  rows = [
    complaint(1, 'Ana Reyes', 'received', { category: 'Sanitation' }), complaint(2, 'Ben Cruz', 'pending'), complaint(3, 'Carla Sy', 'in_progress', { response: 'We are on it.' }),
    complaint(4, 'Dan Uy', 'resolved', { resolution: 'Lamp replaced.' }), complaint(5, 'Ela Tan', 'closed', { closure_reason: 'Duplicate' }),
  ]
  post = () => ok({})
  toast = vi.fn()
  refreshCounts = vi.fn()
  api.post.mockReset().mockImplementation((...args) => post(...args))
  api.get.mockReset().mockImplementation((path, { params } = {}) => {
    if (path === '/complaints') return ok({ items: rows.slice((params.page - 1) * params.page_size, params.page * params.page_size), total: rows.length })
    if (path === '/residents') return ok({ residents: [{ id: 31, user_id: 41, display_name: 'Fe Lim', purok: '2' }], total: 1 })
    if (path.startsWith('/resident/')) return ok({ resident: { id: Number(path.slice(10)), purok: '4', contact_number: '09175550123' } })
    return Promise.reject(new Error(`Unexpected ${path}`))
  })
})
const show = (intent = null) => render(<IntentContext.Provider value={intent}><ShellContext.Provider value={{ counts: {}, refreshCounts, toast }}><Complaints /></ShellContext.Provider></IntentContext.Provider>)
const detail = (name) => screen.findByRole('region', { name: new RegExp(`from ${name}$`) }).then((region) => within(region))
const dialog = () => within(screen.getAllByRole('dialog').at(-1))
const click = (scope, name) => fireEvent.click(scope.getByRole('button', { name }))
const list = () => within(screen.getByRole('list', { name: 'Complaints' }))

it('opens the first complaint beside the list, with the contact details of the resident', async () => {
  show()
  const open = await detail('Ana Reyes')
  expect(await open.findByText('Purok 4, 0917 555 0123')).toBeTruthy()
  expect(open.getByText('Words of Ana Reyes')).toBeTruthy()
  expect(list().getAllByRole('button')).toHaveLength(5)
  // What the previous system called "pending" counts as received.
  expect(screen.getByRole('button', { name: 'Received 2' })).toBeTruthy()
})

it('replies and starts work after asking, with the revision that the reply returned', async () => {
  post = (path, body) => {
    rows[0] = path === '/complaint/respond'
      ? { ...rows[0], response: body.response, status: 'under_review', revision: REV('b') }
      : { ...rows[0], status: body.status, revision: REV('c') }
    return ok({ complaint: rows[0] })
  }
  show()
  const open = await detail('Ana Reyes')
  click(open, 'Reply and start work')
  expect(open.getByText('Write the reply first.')).toBeTruthy()
  fireEvent.change(open.getByLabelText('Reply'), { target: { value: ' We will visit. ' } })
  click(open, 'Reply and start work')
  expect(api.post).not.toHaveBeenCalled()
  click(dialog(), 'Reply and start work')
  await waitFor(() => expect(toast).toHaveBeenCalledWith('The reply was sent and work has started.', { problem: false }))
  expect(api.post.mock.calls).toEqual([
    ['/complaint/respond', { id: 1, expected_revision: REV('a'), response: 'We will visit.' }],
    ['/complaint/update-status', { id: 1, expected_revision: REV('b'), status: 'in_progress' }],
  ])
  const after = await detail('Ana Reyes')
  expect(await after.findByRole('button', { name: 'Reply and resolve' })).toBeTruthy()
  expect(after.getByLabelText('Reply').value).toBe('')
  expect(refreshCounts).toHaveBeenCalled()
})

it('says so when the reply was sent but the complaint did not move', async () => {
  post = (path) => (path === '/complaint/respond' ? ok({ complaint: { ...rows[0], revision: REV('b') } }) : refuse(500, 'Server trouble.'))
  show()
  const open = await detail('Ana Reyes')
  fireEvent.change(open.getByLabelText('Reply'), { target: { value: 'Hello' } })
  click(open, 'Reply and start work')
  click(dialog(), 'Reply and start work')
  await waitFor(() => expect(toast).toHaveBeenCalledWith('The reply was sent, but the complaint did not move to In progress. Server trouble.', { problem: true }))
})

it('keeps what was written when a save fails or someone else changed the complaint', async () => {
  post = () => refuse(500, 'Server trouble.')
  show()
  let open = await detail('Ana Reyes')
  fireEvent.change(open.getByLabelText('Reply'), { target: { value: 'My words' } })
  click(open, 'Reply only')
  expect((await open.findByRole('alert')).textContent).toBe('Server trouble.')
  expect(open.getByLabelText('Reply').value).toBe('My words')
  post = () => { rows[0] = { ...rows[0], status: 'under_review', revision: REV('d') }; return refuse(409, 'This complaint changed.') }
  click(open, 'Reply only')
  await waitFor(() => expect(toast).toHaveBeenCalledWith('This complaint changed.', { problem: true }))
  open = await detail('Ana Reyes')
  expect(open.getByLabelText('Reply').value).toBe('My words')
  // Another complaint has its own words.
  fireEvent.click(list().getAllByRole('button')[1])
  expect((await detail('Ben Cruz')).getByLabelText('Reply').value).toBe('')
})

it('closes only with a reason of at most 32 characters, and a closed one takes no reply', async () => {
  show({ complaint: 4 })
  const open = await detail('Dan Uy')
  expect(open.getByText('Lamp replaced.')).toBeTruthy()
  click(open, 'Close complaint')
  click(dialog(), 'Close complaint')
  expect(dialog().getByText('Write the reason.')).toBeTruthy()
  expect(dialog().getByLabelText('Reason for closing').maxLength).toBe(32)
  for (const button of within(dialog().getByRole('group', { name: 'Common reasons' })).getAllByRole('button')) expect(button.textContent.length).toBeLessThanOrEqual(32)
  click(dialog(), 'Duplicate complaint')
  click(dialog(), 'Close complaint')
  await waitFor(() => expect(api.post).toHaveBeenCalledExactlyOnceWith('/complaint/update-status', { id: 4, expected_revision: REV('a'), status: 'closed', closure_reason: 'Duplicate complaint' }))
  fireEvent.click(list().getAllByRole('button')[4])
  const closed = await detail('Ela Tan')
  expect(closed.getByText('Closed: Duplicate')).toBeTruthy()
  expect(closed.queryByLabelText('Reply')).toBeNull()
})

it('narrows by stage, category and words, and says when nothing matches', async () => {
  show()
  await detail('Ana Reyes')
  click(screen, 'In progress 1')
  expect((await detail('Carla Sy')).getByText('We are on it.')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'Sanitation' } })
  expect(screen.getByText('Nothing matches')).toBeTruthy()
  click(screen, 'Clear filters')
  fireEvent.change(screen.getByLabelText('Search resident or complaint'), { target: { value: 'words uy' } })
  expect(await detail('Dan Uy')).toBeTruthy()
  expect(list().getAllByRole('button')).toHaveLength(1)
})

it('records a complaint told at the counter, with its photo', async () => {
  post = () => { const filed = complaint(9, 'Fe Lim', 'received'); rows = [filed, ...rows]; return ok({ complaint: filed }) }
  show({ open: 'new' })
  await detail('Ana Reyes')
  click(dialog(), 'Record complaint')
  expect(dialog().getByText('Choose a resident from the list.')).toBeTruthy()
  fireEvent.change(dialog().getByLabelText('Resident'), { target: { value: 'fe' } })
  fireEvent.click(await dialog().findByRole('option', { name: /Fe Lim/ }))
  expect(api.get).toHaveBeenCalledWith('/residents', expect.objectContaining({ params: expect.objectContaining({ linked: true }) }))
  fireEvent.change(dialog().getByLabelText('Category'), { target: { value: 'Noise' } })
  fireEvent.change(dialog().getByLabelText('What happened'), { target: { value: 'Loud music.' } })
  const photo = dialog().getByLabelText('Photo (optional)')
  fireEvent.change(photo, { target: { files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] } })
  click(dialog(), 'Record complaint')
  expect(dialog().getByText('Choose a JPEG, PNG or WebP photo.')).toBeTruthy()
  expect(api.post).not.toHaveBeenCalled()
  fireEvent.change(photo, { target: { files: [new File(['x'], 'x.webp', { type: 'image/webp' })] } })
  click(dialog(), 'Record complaint')
  await waitFor(() => expect(toast).toHaveBeenCalledWith('Complaint 9 was recorded.'))
  const [path, form, options] = api.post.mock.calls[0]
  expect(path).toBe('/admin/complaint/create')
  expect(options.headers['Content-Type']).toBe('multipart/form-data')
  expect(Object.fromEntries(form)).toMatchObject({ user_id: '41', category: 'Noise', complaint_text: 'Loud music.' })
  expect(form.get('image').type).toBe('image/webp')
  expect(form.has('subject')).toBe(false)
  expect(await detail('Fe Lim')).toBeTruthy()
})

it('shows the private photo, and what went wrong when it cannot', async () => {
  rows[0].image = 'complaints/1'
  const others = api.get.getMockImplementation()
  let photo = () => Promise.reject(Object.assign(new Error('x'), { isAxiosError: true, response: { status: 404, headers: { 'content-type': 'application/json' }, data: new Blob([JSON.stringify({ message: 'The photo is missing.' })]) } }))
  api.get.mockImplementation((path, options) => (path === '/complaint/image/1' ? photo() : others(path, options)))
  URL.createObjectURL = vi.fn(() => 'blob:synthetic')
  URL.revokeObjectURL = vi.fn()
  const view = show()
  const open = await detail('Ana Reyes')
  expect(await open.findByText(/The photo is missing\./)).toBeTruthy()
  photo = () => Promise.resolve({ data: new Blob(['x'], { type: 'image/webp' }) })
  await act(async () => click(open, 'Try again'))
  expect((await open.findByAltText('Photo sent with this complaint')).src).toBe('blob:synthetic')
  view.unmount()
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:synthetic')
})
