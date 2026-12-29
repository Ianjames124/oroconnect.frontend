import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { IntentContext } from '../admin-ui/intent.js'
import { ShellContext } from '../admin-ui/shell.js'
import Residents from './Residents.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../api/axios.js', () => ({ default: api }))

// Component-test fixtures, not database rows. src/test/setup.js also denies all live requests.
const TOKEN = 'a'.repeat(64)
const make = (n, extra = {}) => ({
  id: 1000 + n, user_id: 2000 + n, display_name: `Synthetic Resident ${String(n).padStart(3, '0')}`, first_name: 'Synthetic', last_name: `Resident ${n}`,
  account_email: `resident${String(n).padStart(3, '0')}@synthetic.invalid`, contact_number: `0917555${String(n).padStart(4, '0')}`, address: `Lot ${n}`, purok: `Purok ${(n % 7) + 1}`,
  masterlist_status: 'active', verification_status: 'verified', update_token: TOKEN, ...extra,
})
const ok = (data) => Promise.resolve({ data: { success: true, data } })
const refuse = (status, message, data = {}) => Promise.reject({ isAxiosError: true, response: { status, data: { success: false, message, data } } })
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
const code = { status: { state: 'none' }, can_issue: true, cannot_issue_reason: null, birthdate_missing: false }

let rows, answers, toast
beforeEach(() => {
  rows = Array.from({ length: 357 }, (_, index) => make(index + 1))
  answers = {}
  toast = vi.fn()
  api.post.mockReset()
  api.get.mockReset().mockImplementation((path, config) => {
    if (answers[path]) return answers[path](config)
    if (path === '/residents') {
      const { page, page_size: size } = config.params
      return ok({ residents: rows.slice((page - 1) * size, page * size), total: rows.length })
    }
    const [, id, part] = /^\/(?:admin\/residents|resident)\/(\d+)\/?(.*)$/.exec(path) ?? []
    if (path.startsWith('/resident/')) return ok({ resident: rows.find((row) => row.id === Number(id)), history: [] })
    if (part === 'verification-code') return ok(code)
    if (part) return ok({ [part]: [] })
    return Promise.reject(new Error(`Unexpected request ${path}`))
  })
})

const Where = () => { const { pathname, state } = useLocation(); return <output data-testid="where">{pathname} {JSON.stringify(state?.intent ?? null)}</output> }
async function mount(intent = null) {
  const view = render(
    <MemoryRouter><ShellContext.Provider value={{ counts: {}, refreshCounts: vi.fn(), toast }}><IntentContext.Provider value={intent}><Residents /><Where /></IntentContext.Provider></ShellContext.Provider></MemoryRouter>,
  )
  await screen.findByRole('table')
  return view
}
const listCalls = () => api.get.mock.calls.filter(([path]) => path === '/residents')
const search = (value) => fireEvent.change(screen.getByRole('searchbox', { name: 'Search name, email or number' }), { target: { value } })
const pick = (name, value) => fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } })
const openRow = (row) => fireEvent.click(screen.getByRole('button', { name: `Open ${row.display_name}` }))
const text = (name, value) => fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } })

describe('masterlist', () => {
  it('reads every page, so counts, search and paging cover everyone on record', async () => {
    await mount()
    expect(listCalls().map(([, config]) => config.params)).toEqual([1, 2, 3, 4].map((page) => ({ page, page_size: 100 })))
    expect(screen.getByText(/357 people on record, 357 active/)).toBeTruthy()
    expect(screen.getByText('1 to 8 of 357')).toBeTruthy()
    expect(screen.getAllByRole('row')).toHaveLength(9)
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    expect(screen.getByText('9 to 16 of 357')).toBeTruthy()
    expect(screen.getByText(rows[8].display_name)).toBeTruthy()
    expect(screen.queryByText(rows[0].display_name)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Previous page' }))
    expect(screen.getByText(rows[0].display_name)).toBeTruthy()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('counts a person once who moved between two pages while they were read', async () => {
    rows = [...rows.slice(0, 100), rows[99], ...rows.slice(100, 150)]
    await mount()
    expect(screen.getByText('1 to 8 of 150')).toBeTruthy()
  })

  it.each([
    ['email', 'RESIDENT357@synthetic.invalid'], ['number as shown', '0917 555 0357'], ['number as stored', '09175550357'], ['address', 'lot 357'],
  ])('finds a resident on the last page by %s', async (_by, value) => {
    await mount()
    search(value)
    expect(screen.getByText('1 to 1 of 1')).toBeTruthy()
    expect(screen.getByText(rows[356].display_name)).toBeTruthy()
  })

  it.each([
    ['capitals', 'JUAN DELA CRUZ'], ['surname first with a comma', 'Dela Cruz, Juan'], ['De la', 'juan de la cruz'], ['suffix without a period', 'juan dela cruz jr'], ['name and purok', 'cruz purok'],
  ])('finds a name whatever way it is typed: %s', async (_by, value) => {
    rows.push(make(902, { display_name: 'Juan Dela Cruz Jr.' }))
    await mount()
    search(value)
    expect(screen.getByText('Juan Dela Cruz Jr.')).toBeTruthy()
    expect(screen.queryByText(rows[0].display_name)).toBeNull()
  })

  it('filters by account and status, and can clear a search without matches', async () => {
    rows.push(make(900, { user_id: null, account_email: null, display_name: 'Synthetic Without Account', verification_status: 'pending' }), make(901, { masterlist_status: 'deceased', display_name: 'Synthetic Deceased' }))
    await mount()
    expect(screen.getByRole('option', { name: 'No account (1)' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'Deceased (1)' })).toBeTruthy()
    pick('Account', 'none')
    expect(screen.getByText('Synthetic Without Account')).toBeTruthy()
    expect(screen.getByText('1 to 1 of 1')).toBeTruthy()
    pick('Status', 'deceased')
    expect(screen.getByText('Nothing matches')).toBeTruthy()
    pick('Account', 'linked')
    expect(screen.getByText('Synthetic Deceased')).toBeTruthy()
    pick('Status', 'inactive')
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }))
    expect(screen.getByText('1 to 8 of 359')).toBeTruthy()
  })

  it('orders by name both ways and by purok number', async () => {
    rows = [make(1, { display_name: 'Beta', purok: '10' }), make(2, { display_name: 'Alpha', purok: 'Purok 2' })]
    await mount()
    const names = () => screen.getAllByRole('button', { name: /^Open / }).map((button) => button.getAttribute('aria-label'))
    expect(names()).toEqual(['Open Alpha', 'Open Beta'])
    pick('Order', 'za')
    expect(names()).toEqual(['Open Beta', 'Open Alpha'])
    pick('Order', 'purok')
    expect(names()).toEqual(['Open Alpha', 'Open Beta'])
    expect(screen.getByText('Purok 10')).toBeTruthy()
  })

  it('marks demo associations without hiding the real account', async () => {
    rows = [make(1, { has_demo_association: true })]
    await mount()
    expect(screen.getByText('Demo, login disabled')).toBeTruthy()
    expect(screen.getByText('Linked')).toBeTruthy()
  })

  it('tells an empty masterlist from one that could not be loaded', async () => {
    rows = []
    render(<MemoryRouter><Residents /></MemoryRouter>)
    expect(await screen.findByText('No residents yet')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it.each([['a failed request', () => Promise.reject(new Error('Synthetic failure'))], ['an unreadable answer', () => ok({ rows: [] })]])('shows %s as a problem, and can try again', async (_what, answer) => {
    answers['/residents'] = answer
    render(<MemoryRouter><Residents /></MemoryRouter>)
    expect(await screen.findByText('The masterlist could not be loaded')).toBeTruthy()
    expect(screen.queryByText('No residents yet')).toBeNull()
    expect(screen.queryByText(/0 people/)).toBeNull()
    delete answers['/residents']
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('1 to 8 of 357')).toBeTruthy()
  })
})

describe('download', () => {
  it('saves the server’s list as a CSV file that Excel reads as UTF-8', async () => {
    const saved = []
    URL.createObjectURL = vi.fn((blob) => { saved.push(blob); return 'blob:list' })
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { saved.push(this.download) })
    answers['/admin/masterlist/export'] = () => Promise.resolve({ data: new Blob(['name\nNuñez']), headers: { 'x-oroconnect-row-count': '26' } })
    await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Download list' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Downloaded 26 active residents.'))
    expect(new Uint8Array(await saved[0].arrayBuffer()).slice(0, 3)).toEqual(new Uint8Array([0xef, 0xbb, 0xbf]))
    expect(saved[1]).toMatch(/^masterlist-\d{4}-\d\d-\d\d\.csv$/)
    click.mockRestore()
  })

  it('shows the server’s own words when the download is refused', async () => {
    answers['/admin/masterlist/export'] = () => Promise.reject({ isAxiosError: true, response: { status: 503, headers: { 'content-type': 'application/json' }, data: new Blob([JSON.stringify({ message: 'Synthetic refusal' })]) } })
    await mount()
    fireEvent.click(screen.getByRole('button', { name: 'Download list' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Synthetic refusal', { problem: true }))
  })
})

describe('one resident', () => {
  it('shows the number of the account when the official record has none, and says so', async () => {
    Object.assign(rows[1], { contact_number: null, account_phone: '09171234567' })
    await mount()
    expect(screen.getByText('0917 123 4567')).toBeTruthy()
    expect(screen.getByText('From the account')).toBeTruthy()
    openRow(rows[1])
    expect(await within(screen.getByRole('dialog', { name: 'Resident' })).findByText('0917 123 4567, from the account')).toBeTruthy()
  })

  it('shows the details, account, requests and visits without changing anything', async () => {
    const row = rows[0]
    answers[`/admin/residents/${row.id}/documents`] = () => ok({ documents: [{ id: 1, document_type: 'Barangay Clearance', purpose: 'Employment', status: 'released', created_at: '2026-12-01T00:00:00Z' }] })
    answers[`/admin/residents/${row.id}/appointments`] = () => Promise.reject(new Error('Synthetic visits failure'))
    await mount()
    openRow(row)
    const drawer = within(screen.getByRole('dialog', { name: 'Resident' }))
    expect(await drawer.findByText('0917 555 0001')).toBeTruthy()
    expect(drawer.getByText(row.account_email)).toBeTruthy()
    expect(drawer.getByText('Verified')).toBeTruthy()
    expect(await drawer.findByText('Released')).toBeTruthy()
    expect((await drawer.findByText(/Synthetic visits failure/)).getAttribute('role')).toBe('alert')
    expect(screen.queryByText(/used app|SUS respondent/i)).toBeNull()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('opens the person chosen in the search', async () => {
    await mount({ q: rows[2].display_name, resident: rows[2] })
    expect(screen.getByRole('dialog', { name: 'Resident' })).toBeTruthy()
    expect(screen.getByRole('searchbox', { name: /Search name/ }).value).toBe(rows[2].display_name)
  })

  it('starts a walk-in request for an active resident only', async () => {
    rows[1].masterlist_status = 'moved_out'
    await mount()
    openRow(rows[1])
    expect(screen.queryByRole('button', { name: 'Request a document' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    openRow(rows[0])
    fireEvent.click(screen.getByRole('button', { name: 'Request a document' }))
    expect(screen.getByTestId('where').textContent).toMatch(/^\/documents \{"open":"new","resident":\{"id":1001/)
  })

  it('edits only after the full record arrived, and ignores a record that arrives after another was opened', async () => {
    const old = deferred()
    answers[`/resident/${rows[0].id}`] = () => old.promise
    await mount()
    openRow(rows[0])
    expect(screen.getByRole('button', { name: 'Edit details' }).disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Close' }))
    openRow(rows[1])
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit details' }).disabled).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: 'Edit details' }))
    await act(async () => old.resolve({ data: { success: true, data: { resident: rows[0] } } }))
    expect(screen.getByRole('textbox', { name: 'Last name' }).value).toBe('Resident 2')
  })

  it('does not accept another resident’s record', async () => {
    answers[`/resident/${rows[0].id}`] = () => ok({ resident: rows[1] })
    await mount()
    openRow(rows[0])
    expect(await screen.findByText('This resident could not be loaded')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Edit details' }).disabled).toBe(true)
  })

  it('saves only what was changed, with the revision it was loaded with', async () => {
    api.post.mockImplementation(() => ok({ resident: { ...rows[0], occupation: 'Teacher' } }))
    await mount()
    openRow(rows[0])
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit details' }).disabled).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: 'Edit details' }))
    for (const name of ['First name', 'Middle name', 'Last name', 'Suffix', 'Purok']) expect(screen.getByRole('textbox', { name }).readOnly).toBe(true)
    text('Occupation', 'Teacher')
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit details' })).toBeNull())
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/resident/update', { id: 1001, update_token: TOKEN, occupation: 'Teacher' })
    expect(toast).toHaveBeenCalledWith('Synthetic Resident 001’s details were saved.')
  })

  it('keeps the form open with the server’s words beside the field', async () => {
    api.post.mockImplementation(() => refuse(422, 'Check the details.', { errors: { contact_number: 'Enter a valid mobile number.' } }))
    await mount()
    openRow(rows[0])
    await waitFor(() => expect(screen.getByRole('button', { name: 'Edit details' }).disabled).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: 'Edit details' }))
    text('Mobile number', '12')
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }))
    expect(await screen.findByText('Enter a valid mobile number.')).toBeTruthy()
    expect(screen.getByRole('textbox', { name: 'Mobile number' }).value).toBe('12')
    expect(screen.getByRole('textbox', { name: 'Mobile number' }).getAttribute('aria-invalid')).toBe('true')
  })

  it('changes the status only with a new status and a reason', async () => {
    api.post.mockImplementation(() => ok({ resident: rows[0] }))
    await mount()
    openRow(rows[0])
    await waitFor(() => expect(screen.getByRole('button', { name: 'Change status' }).disabled).toBe(false))
    fireEvent.click(screen.getByRole('button', { name: 'Change status' }))
    const dialog = within(screen.getByRole('dialog', { name: 'Change status' }))
    const save = dialog.getByRole('button', { name: 'Change status' })
    fireEvent.click(save)
    expect(dialog.getByText('Choose the new status.')).toBeTruthy()
    expect(dialog.getByText('Write the reason.')).toBeTruthy()
    expect(api.post).not.toHaveBeenCalled()
    expect(dialog.queryByRole('option', { name: 'Active' })).toBeNull()
    fireEvent.change(dialog.getByRole('combobox'), { target: { value: 'moved_out' } })
    fireEvent.change(dialog.getByRole('textbox'), { target: { value: ' Moved to Daraga ' } })
    fireEvent.click(save)
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Synthetic Resident 001 is now moved out.'))
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/resident/status', { id: 1001, masterlist_status: 'moved_out', reason: 'Moved to Daraga', update_token: TOKEN })
  })
})

describe('adding a resident', () => {
  const required = () => { text('First name', 'Synthetic'); text('Last name', 'Applicant'); text('Address', 'Lot 1'); text('Purok', '3') }
  const send = () => fireEvent.submit(document.getElementById('adm-resident'))
  const namesake = () => refuse(409, 'An identical name already exists.', { duplicate_warning: true, candidate: { id: 77, name: 'Synthetic Existing', masterlist_status: 'active' }, candidate_count: 1 })
  const why = () => screen.getByRole('combobox', { name: 'Why this is another person' })

  it('opens from the New menu and asks for the needed details first', async () => {
    await mount({ open: 'new' })
    send()
    expect(screen.getAllByText('This is needed for a new resident.')).toHaveLength(4)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'First name' })))
    expect(api.post).not.toHaveBeenCalled()
  })

  it('sends one request however often it is submitted', async () => {
    const request = deferred()
    api.post.mockReturnValue(request.promise)
    await mount({ open: 'new' })
    required()
    send(); send(); send()
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/resident/create', expect.objectContaining({ first_name: 'Synthetic', middle_name: '', suffix: '', purok: '3', masterlist_status: 'active', allow_duplicate: false }))
    const before = listCalls().length
    await act(async () => request.resolve({ data: { success: true, data: { resident: make(999, { display_name: 'Synthetic Applicant' }) } } }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(toast).toHaveBeenCalledWith('Synthetic Applicant was added to the masterlist.')
    await waitFor(() => expect(listCalls().length).toBeGreaterThan(before))
  })

  it('adds a namesake only after a reason was chosen for exactly these details', async () => {
    api.post.mockImplementationOnce(namesake).mockImplementation(() => ok({ resident: make(999) }))
    await mount({ open: 'new' })
    required()
    send()
    expect(await screen.findByText(/is already on the masterlist/)).toBeTruthy()
    const confirm = screen.getByRole('button', { name: 'Add as another person' })
    expect(confirm.disabled).toBe(true)
    fireEvent.change(why(), { target: { value: 'different_person_same_name' } })
    expect(confirm.disabled).toBe(false)
    text('Last name', 'Changed')
    expect(why().value).toBe('')
    expect(confirm.disabled).toBe(true)
    text('First name', '')
    fireEvent.change(why(), { target: { value: 'different_person_same_name' } })
    fireEvent.click(confirm)
    expect(screen.getByText('This is needed for a new resident.')).toBeTruthy()
    expect(api.post).toHaveBeenCalledTimes(1)
    required()
    fireEvent.change(why(), { target: { value: 'different_person_same_name' } })
    fireEvent.click(confirm)
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(api.post).toHaveBeenLastCalledWith('/admin/resident/create', expect.objectContaining({ allow_duplicate: true, duplicate_reason: 'different_person_same_name' }))
  })
})
