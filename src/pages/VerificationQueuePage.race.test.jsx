import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { IntentContext } from '../admin-ui/intent.js'
import { ShellContext } from '../admin-ui/shell.js'
import VerificationQueuePage from './VerificationQueuePage.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../api/axios.js', () => ({ default: api }))

const ok = (data) => Promise.resolve({ data: { success: true, data } })
const refuse = (status, message) => Promise.reject({ isAxiosError: true, response: { status, data: { success: false, message, data: {} } } })
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no }); return { promise, resolve, reject } }
const row = (id, extra = {}) => ({ id, user_id: 100 + id, submitted_name: `Applicant ${id}`, user_name: `Applicant ${id}`, user_email: `applicant${id}@synthetic.invalid`, government_id_type: 'national_id',
  verification_status: 'pending', masterlist_match_status: 'possible_match', risk_level: 'low_risk', created_at: `2026-12-0${id}T00:00:00Z`, ...extra })
const person = (id, extra = {}) => ({ id: 900 + id, first_name: 'Applicant', last_name: String(id), birthdate: '1990-01-02', purok: '3', address: 'Lot 1', linked: false, ...extra })
const detail = (check, extra = {}) => ({
  verification: { ...check, has_government_id: true, has_selfie: true },
  submission: { submitted_name: check.submitted_name, first_name: 'Applicant', last_name: String(check.id), birthdate: '1990-01-02', purok: 'Purok 3', address: 'Lot 1' },
  matched_resident: null, candidates: [person(check.id)], review_logs: [], ...extra,
})
const account = (id, extra = {}) => ({ user_id: id, name: `Auto ${id}`, email: `auto${id}@synthetic.invalid`, verification_status: 'verified', resident_id: 500 + id, verification_log_id: 700 + id, approved_at: '2026-12-01T00:00:00Z', ...extra })
const suggestion = (id, extra = {}) => ({ id: String(id), resident_id: 600 + id, resident_name: `Blank ${id}`, field_name: 'contact_number', previous_value: null, proposed_value: '09175550124', status: 'pending', ...extra })

let checks, details, answers, toast, refreshCounts
beforeEach(() => {
  checks = [row(1), row(2), row(3)]
  details = {}
  answers = {}
  toast = vi.fn()
  refreshCounts = vi.fn()
  api.post.mockReset().mockImplementation(() => ok({}))
  api.get.mockReset().mockImplementation((path, config) => {
    if (answers[path]) return answers[path](config)
    if (path === '/face/queue') {
      const { status, page, page_size: size } = config.params
      const open = ['pending', 'under_review']
      const found = checks.filter((check) => status === 'all' || (status ? check.verification_status === status : open.includes(check.verification_status)))
      return ok({ items: found.slice((page - 1) * size, page * size), total: found.length })
    }
    if (path === '/admin/auto-approvals') return ok({ accounts: [] })
    if (path === '/admin/enrichment-proposals') return ok({ proposals: [] })
    if (path.startsWith('/face/detail/')) {
      const id = Number(path.split('/').at(-1))
      return ok(details[id] ?? detail(checks.find((check) => check.id === id) ?? row(id)))
    }
    if (/^\/face\/(id-image|selfie)\//.test(path)) return Promise.resolve({ data: new Blob([path]) })
    return Promise.reject(new Error(`Unexpected request ${path}`))
  })
})

const mount = (intent = null) => render(
  <MemoryRouter><ShellContext.Provider value={{ counts: {}, refreshCounts, toast }}><IntentContext.Provider value={intent}><VerificationQueuePage /></IntentContext.Provider></ShellContext.Provider></MemoryRouter>,
)
const open = (id) => screen.findByRole('heading', { level: 2, name: `Applicant ${id}` }, { timeout: 5000 })
const people = () => within(screen.getByRole('group', { name: 'People in line' })).getAllByRole('button').map((button) => button.textContent.replace(/^A\d/, ''))
const button = (name) => screen.getByRole('button', { name })
const key = (value, extra = {}) => fireEvent.keyDown(document.body, { key: value, ...extra })
const dialog = (name) => within(screen.getByRole('dialog', { name }))

describe('the line of IDs', () => {
  it('asks for open cases only, reads every page, and changes nothing by looking', async () => {
    checks = Array.from({ length: 130 }, (_, index) => row(index + 1, { created_at: '2026-12-01T00:00:00Z' }))
    mount()
    await open(1)
    const lists = api.get.mock.calls.filter(([path, config]) => path === '/face/queue' && config.params.page_size === 100).map(([, config]) => config.params)
    expect(lists).toEqual([{ status: undefined, page: 1, page_size: 100 }, { status: undefined, page: 2, page_size: 100 }])
    expect(people()).toHaveLength(51)
    fireEvent.click(button(/Show 50 more of 80/))
    expect(people()).toHaveLength(101)
    expect(api.post).not.toHaveBeenCalled()
  })

  it('filters by name, email, stage and risk, and orders by date', async () => {
    checks = [row(1), row(2, { risk_level: 'high_risk' }), row(3, { verification_status: 'manually_approved' })]
    mount()
    await open(1)
    expect(await screen.findByRole('option', { name: 'To decide (2)' })).toBeTruthy()
    expect(screen.getByRole('option', { name: 'Approved (1)' })).toBeTruthy()
    fireEvent.change(screen.getByRole('combobox', { name: 'Order' }), { target: { value: 'new' } })
    expect(people()[0]).toContain('Applicant 2')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'APPLICANT1@synthetic' } })
    expect(people()).toHaveLength(1)
    fireEvent.change(screen.getByRole('combobox', { name: 'Risk' }), { target: { value: 'high_risk' } })
    expect(screen.getByText('Nothing matches')).toBeTruthy()
    fireEvent.click(button('Clear filters'))
    fireEvent.change(screen.getByRole('combobox', { name: 'Stage' }), { target: { value: 'manually_approved' } })
    await open(3)
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()
    key('a')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('tells an empty line from one that could not be loaded', async () => {
    checks = []
    const view = mount()
    expect(await screen.findByText('No IDs to check')).toBeTruthy()
    view.unmount()
    answers['/face/queue'] = () => ok({ rows: [] })
    mount()
    expect(await screen.findByText('ID checks could not be loaded')).toBeTruthy()
    expect(screen.queryByText('No IDs to check')).toBeNull()
  })

  it('opens the person chosen on the Today page', async () => {
    mount({ check: 2 })
    await open(2)
    expect(api.get.mock.calls.some(([path]) => path === '/face/detail/1')).toBe(false)
  })
})

describe('comparing', () => {
  it('marks only what differs from the masterlist', async () => {
    details[1] = detail(row(1), { candidates: [person(1, { purok: '5', address: null })] })
    mount()
    await open(1)
    expect(screen.getAllByText('Match')).toHaveLength(2)
    expect(screen.getAllByText('Check')).toHaveLength(1)
    expect(screen.getByText('Masterlist: Purok 5')).toBeTruthy()
    expect(document.querySelector('mark').textContent).toBe('Purok 3')
    expect(screen.getByText('Blank on the masterlist')).toBeTruthy()
    expect(screen.getByText(/Yellow marks what differs/)).toBeTruthy()
  })

  it('shows staff only where the ID reading differs from what was typed, and never calls the ID real', async () => {
    const fields = { first_name: 'Applicant', middle_name: '', last_name: '1', suffix: '', birthdate: '1990-01-02', address: 'LOT 1', id_number: '' }
    const withReading = (id, reading) => { const found = detail(checks[id - 1]); return { ...found, verification: { ...found.verification, id_reading: reading } } }
    details[1] = withReading(1, { source: 'qr', id_type: 'national_id', fields, check: [] })
    details[2] = withReading(2, { source: 'text', id_type: 'national_id', fields: { ...fields, last_name: '2', birthdate: '1991-03-04', id_number: '1234' }, check: [] })
    mount()
    await open(1)
    expect(screen.getByText(/read the QR code of this ID, and it agrees with what the resident typed\. This does not prove that the ID is real/)).toBeTruthy()
    fireEvent.click(button('Skip'))
    await open(2)
    const note = screen.getByText(/read the words on this ID, and it differs/).closest('.adm-note')
    expect(within(note).getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Birth date: the ID says “Mar 4, 1991”, the resident typed “Jan 2, 1990”.', 'ID number: the ID says “1234”, the resident left it blank.',
    ])
    fireEvent.click(button('Skip'))
    await open(3)
    expect(screen.queryByText(/The app read/)).toBeNull()
  })

  it('says which part of the name or which birth date is in the way', async () => {
    const found = (status, record, more = {}) => detail(row(1, { masterlist_match_status: status }), { candidates: [person(1, record)], ...more })
    const shown = async (id, answer) => {
      details[1] = answer
      const view = mount()
      await open(1)
      const text = view.container.querySelector('.adm-rev').textContent
      view.unmount()
      return text
    }
    const differs = (...differences) => ({ match: 'conflict', differences })
    expect(await shown(1, found('conflicting_identity', differs({ field: 'suffix', kind: 'different' })))).toContain('A masterlist record has a similar name, but the suffix is different.')
    expect(await shown(1, found('conflicting_identity', differs({ field: 'middle_name', kind: 'different' })))).toContain('but the middle name is different.')
    expect(await shown(1, found('conflicting_identity', { match: 'same', differences: [{ field: 'birthdate', kind: 'different' }] }))).toContain('A masterlist record has this name, but the birth date is different.')
    expect(await shown(1, found('similar_name', { match: 'possible', differences: [{ field: 'last_name', kind: 'similar' }, { field: 'suffix', kind: 'missing' }] })))
      .toContain('but the last name is written differently and the suffix is missing or shortened on one side.')
    // Someone added to the masterlist after this was sent.
    expect(await shown(1, found('no_match', { match: 'possible', differences: [{ field: 'middle_name', kind: 'missing' }] }))).not.toContain('No masterlist record has this name')
    expect(await shown(1, detail(row(1, { masterlist_match_status: 'similar_name' }), { candidates: [person(1, differs()), person(2, differs())] }))).toContain('2 masterlist records have a similar name.')
  })

  it('does not call Pena and Peña a match', async () => {
    details[1] = detail(row(1, { masterlist_match_status: 'similar_name' }), {
      submission: { submitted_name: 'Ana Pena', first_name: 'Ana', last_name: 'Pena' },
      candidates: [person(1, { first_name: 'ANA', last_name: 'PEÑA', match: 'possible', differences: [{ field: 'last_name', kind: 'similar' }] })],
    })
    mount()
    expect((await screen.findByText('Ana Pena', { selector: 'mark' }, { timeout: 5000 })).closest('li').textContent).toContain('Masterlist: ANA PEÑA')
    expect(screen.queryByText('Same on the masterlist')).toBeNull()
  })

  it('never says Match when there is no single record to compare with', async () => {
    details[1] = detail(row(1, { masterlist_match_status: 'ambiguous_match' }), { candidates: [person(1), person(2)] })
    mount()
    await open(1)
    expect(screen.queryByText('Match')).toBeNull()
    expect(screen.getAllByText('No record to compare with')).toHaveLength(4)
  })

  it('shows the ID, switches to the selfie, and says when a photo fails', async () => {
    answers['/face/selfie/1'] = () => Promise.reject({ isAxiosError: true, response: { status: 404, headers: { 'content-type': 'application/json' }, data: new Blob([JSON.stringify({ message: 'Synthetic photo missing' })]) } })
    mount()
    await open(1)
    expect((await screen.findByAltText('PhilSys National ID')).src).toContain('blob:')
    expect(api.get.mock.calls.some(([path]) => path === '/face/selfie/1')).toBe(false)
    fireEvent.click(button('Selfie'))
    expect(await screen.findByText(/Synthetic photo missing/)).toBeTruthy()
    expect(URL.revokeObjectURL).toHaveBeenCalledTimes(1)
  })

  it('ignores a case that arrives after moving on, and refuses one that is another person’s', async () => {
    const old = deferred()
    answers['/face/detail/1'] = () => old.promise
    answers['/face/detail/3'] = () => ok(detail(row(2)))
    mount()
    await screen.findByText('Applicant 2')
    key('ArrowRight')
    await open(2)
    await act(async () => old.resolve({ data: { success: true, data: detail(row(1)) } }))
    expect(screen.queryByRole('heading', { name: 'Applicant 1' })).toBeNull()
    key('ArrowRight')
    expect(await screen.findByText('This ID check could not be loaded')).toBeTruthy()
    key('a')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('deciding', () => {
  const start = async (candidates, extra = {}, more = {}) => {
    details[1] = detail(row(1, extra), { candidates, ...more })
    mount()
    await open(1)
    key('a')
    return dialog('Approve this resident?')
  }
  const approveIt = (ask) => fireEvent.click(ask.getByRole('button', { name: 'Approve' }))
  const nothingChosen = (ask) => ask.getAllByRole('radio').every((radio) => !radio.checked)
  const sent = (choice, status = 'pending') => waitFor(() => expect(api.post).toHaveBeenCalledExactlyOnceWith('/face/review/approve', { verification_log_id: 1, expected_status: status, ...choice }))

  it('chooses nobody beforehand, then links the chosen record, saves the note, and opens the next person', async () => {
    const ask = await start([person(1, { match: 'same', differences: [] })])
    expect(nothingChosen(ask)).toBe(true)
    approveIt(ask)
    expect(ask.getByText('Choose who this is first.')).toBeTruthy()
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.click(ask.getByRole('radio', { name: /Record 901/ }))
    fireEvent.change(ask.getByRole('textbox'), { target: { value: 'Came to the office' } })
    approveIt(ask)
    await open(2)
    await sent({ resident_id: 901, notes: 'Came to the office' })
    expect(toast).toHaveBeenCalledWith('Applicant 1 was approved.')
    expect(refreshCounts).toHaveBeenCalled()
    expect(people().join()).not.toContain('Applicant 1')
  })

  it('shows what tells records apart, and does not offer one that cannot be used', async () => {
    const ask = await start([
      person(1, { match: 'same', differences: [], official: true, masterlist_status: 'active' }),
      person(2, { match: 'same', differences: [], official: true, masterlist_status: 'active', birthdate: null }),
      person(5, { match: 'same', differences: [], official: false, cannot_link_reason: 'It is not an official masterlist record.' }),
      person(3, { match: 'same', differences: [], linked: true, cannot_link_reason: 'It already belongs to another account.' }),
      person(4, { match: 'conflict', differences: [{ field: 'suffix', kind: 'different' }], masterlist_status: 'moved_out', cannot_link_reason: 'It is not active.' }),
    ], { masterlist_match_status: 'ambiguous_match', verification_status: 'under_review' })
    expect(ask.getAllByRole('radio')).toHaveLength(3)
    expect(ask.getByRole('radio', { name: /Same name.*Record 901, born Jan 2, 1990, Purok 3, Lot 1, active, official, no account/ })).toBeTruthy()
    expect(ask.getByRole('radio', { name: /Record 902, no birth date, .*official/ })).toBeTruthy()
    expect(ask.queryByRole('radio', { name: /Record 90[345]/ })).toBeNull()
    expect(ask.getByText('Cannot be chosen. It already belongs to another account.')).toBeTruthy()
    expect(ask.getByText(/Record 905, .*not official/)).toBeTruthy()
    expect(ask.getByText('Conflicting details')).toBeTruthy()
    fireEvent.click(ask.getByRole('radio', { name: /Record 902/ }))
    approveIt(ask)
    await sent({ resident_id: 902 }, 'under_review')
  })

  it.each([
    ['a similar name', { match: 'possible', differences: [{ field: 'suffix', kind: 'missing' }] }, 'Similar name', /although the suffix is missing or shortened on one side/],
    ['the same name with another birth date', { match: 'same', differences: [{ field: 'birthdate', kind: 'different' }] }, 'Same name, other birth date', /although the birth date is different/],
  ])('links %s only after staff confirm that they compared it', async (_, record, label, text) => {
    const ask = await start([person(1, record)], { masterlist_match_status: 'similar_name' })
    expect(nothingChosen(ask)).toBe(true)
    expect(ask.getByText(label)).toBeTruthy()
    fireEvent.click(ask.getByRole('radio', { name: /Record 901/ }))
    approveIt(ask)
    expect(ask.getByText('Confirm that you compared them.')).toBeTruthy()
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.click(ask.getByRole('checkbox', { name: text }))
    approveIt(ask)
    await sent({ resident_id: 901, differences_confirmed: true })
  })

  it('approves someone who is not on the masterlist only when that is chosen', async () => {
    const ask = await start([], { masterlist_match_status: 'no_match' })
    expect(nothingChosen(ask)).toBe(true)
    approveIt(ask)
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.click(ask.getByRole('radio', { name: /Not on the masterlist/ }))
    expect(ask.queryByRole('checkbox')).toBeNull()
    approveIt(ask)
    await sent({ create_resident: true })
  })

  it('asks to compare every record that looks alike before adding a new one, and forgets the answer when the choice changes', async () => {
    const ask = await start([person(1, { match: 'same', differences: [] }), person(2, { match: 'possible', differences: [{ field: 'middle_name', kind: 'missing' }] })])
    const none = ask.getByRole('radio', { name: /Not on the masterlist/ })
    fireEvent.click(none)
    approveIt(ask)
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.click(ask.getByRole('checkbox', { name: /compared all 2 records.*someone else/ }))
    fireEvent.click(ask.getByRole('radio', { name: /Record 902/ }))
    fireEvent.click(none)
    expect(ask.getByRole('checkbox').checked).toBe(false)
    fireEvent.click(ask.getByRole('checkbox'))
    approveIt(ask)
    await sent({ create_resident: true, other_people: [901, 902] })
  })

  it('finds a record that is not listed, keeps it when the search changes, and says when nothing matches', async () => {
    const other = person(8, { id: 950, first_name: 'Aplicant', match: 'possible', differences: [{ field: 'first_name', kind: 'similar' }], cannot_link_reason: null })
    const taken = person(9, { id: 951, match: 'conflict', differences: [], linked: true, cannot_link_reason: 'It already belongs to another account.' })
    answers['/face/review/records'] = ({ params }) => ok({ records: params.search === 'aplicant' ? [other, taken] : [], total: 0 })
    const ask = await start([], { masterlist_match_status: 'no_match' })
    const search = ask.getByRole('searchbox', { name: /Find another record/ })
    fireEvent.change(search, { target: { value: 'aplicant' } })
    fireEvent.click(await ask.findByRole('radio', { name: /Record 950/ }))
    expect(api.get.mock.calls.find(([path]) => path === '/face/review/records')[1].params).toEqual({ verification_log_id: 1, search: 'aplicant' })
    expect(ask.queryByRole('radio', { name: /Record 951/ })).toBeNull()
    fireEvent.change(search, { target: { value: 'nobody' } })
    expect(await ask.findByText('No record matches “nobody”.')).toBeTruthy()
    expect(ask.getByRole('radio', { name: /Record 950/ }).checked).toBe(true)
    fireEvent.click(ask.getByRole('checkbox'))
    approveIt(ask)
    await sent({ resident_id: 950, differences_confirmed: true })
  })

  it('says when the search failed, never that nobody was found', async () => {
    answers['/face/review/records'] = () => refuse(503, 'Synthetic outage')
    const ask = await start([])
    fireEvent.change(ask.getByRole('searchbox'), { target: { value: 'ana' } })
    expect(await ask.findByText(/The search failed\. Synthetic outage/)).toBeTruthy()
    expect(ask.queryByText(/No record matches/)).toBeNull()
    answers['/face/review/records'] = () => ok({ records: [person(8, { id: 950 })], total: 1 })
    fireEvent.click(ask.getByRole('button', { name: 'Try again' }))
    expect(await ask.findByRole('radio', { name: /Record 950/ })).toBeTruthy()
  })

  it('only confirms the record an account already has', async () => {
    const ask = await start([person(2)], {}, { linked_resident: person(1, { linked: true }) })
    expect(ask.getAllByRole('radio')).toHaveLength(1)
    expect(ask.queryByRole('searchbox')).toBeNull()
    fireEvent.click(ask.getByRole('radio', { name: /Record 901, already linked to this account/ }))
    approveIt(ask)
    await sent({ resident_id: 901 })
  })

  it('can keep the case pending or go on to reject it, and sends nothing for either', async () => {
    const ask = await start([])
    fireEvent.click(ask.getByRole('button', { name: 'Keep pending' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    key('a')
    fireEvent.click(dialog('Approve this resident?').getByRole('button', { name: 'Reject instead' }))
    expect(dialog('Reject this ID?').getByRole('textbox')).toBeTruthy()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('rejects with the R key only with a reason, once', async () => {
    const request = deferred()
    api.post.mockReturnValue(request.promise)
    mount()
    await open(1)
    key('r')
    const ask = dialog('Reject this ID?')
    fireEvent.click(ask.getByRole('button', { name: 'Reject' }))
    expect(ask.getByText('Write the reason. The resident will see it.')).toBeTruthy()
    expect(ask.getByRole('textbox').maxLength).toBe(100)
    fireEvent.click(ask.getByRole('button', { name: 'The ID photo is not clear' }))
    const form = document.getElementById('adm-reason')
    fireEvent.submit(form); fireEvent.submit(form)
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/face/review/reject', { verification_log_id: 1, expected_status: 'pending', reason: 'The ID photo is not clear' })
    expect(ask.getByRole('button', { name: 'Close' }).disabled).toBe(true)
    await act(async () => request.resolve({ data: { success: true, data: {} } }))
    await open(2)
  })

  it('says when someone else decided first, and loads the case again', async () => {
    api.post.mockImplementation(() => refuse(409, 'This case was already decided.'))
    mount()
    await open(1)
    key('a')
    fireEvent.click(dialog('Approve this resident?').getByRole('radio', { name: /Record 901/ }))
    fireEvent.click(dialog('Approve this resident?').getByRole('button', { name: 'Approve' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('This case was already decided.', { problem: true }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(api.get.mock.calls.filter(([path]) => path === '/face/detail/1').length).toBeGreaterThan(1)
  })

  it('keeps the dialog and what was typed after another failure', async () => {
    api.post.mockImplementation(() => Promise.reject(new Error('Synthetic failure')))
    mount()
    await open(1)
    key('r')
    const ask = dialog('Reject this ID?')
    fireEvent.change(ask.getByRole('textbox'), { target: { value: 'Not clear' } })
    fireEvent.click(ask.getByRole('button', { name: 'Reject' }))
    expect(await ask.findByText('Synthetic failure')).toBeTruthy()
    expect(ask.getByRole('textbox').value).toBe('Not clear')
  })

  it('ignores the keys while typing, held down, with Ctrl, or under a dialog', async () => {
    mount()
    await open(1)
    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'a' })
    key('a', { repeat: true })
    key('r', { ctrlKey: true })
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(button('All details and history'))
    key('r')
    key('ArrowRight')
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 2, name: 'Applicant 1' })).toBeTruthy()
  })

  it('marks a pending case as under review', async () => {
    mount()
    await open(1)
    fireEvent.click(button('Mark as under review'))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Applicant 1 is marked as under review.'))
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/face/review/begin', { verification_log_id: 1 })
  })
})

describe('approved automatically', () => {
  const rows = () => within(screen.getByRole('region', { name: 'Approved automatically' }))

  it('suspends and restores with a reason', async () => {
    answers['/admin/auto-approvals'] = () => ok({ accounts: [account(1), account(2, { verification_status: 'suspended' }), account(3, { verification_status: 'suspended', resident_id: null })] })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Suspend Auto 1' }))
    const ask = dialog('Suspend this account?')
    fireEvent.click(ask.getByRole('button', { name: 'Suspend' }))
    expect(ask.getByText('Write the reason.')).toBeTruthy()
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.change(ask.getByRole('textbox'), { target: { value: 'Disputed' } })
    fireEvent.click(ask.getByRole('button', { name: 'Suspend' }))
    await waitFor(() => expect(toast).toHaveBeenCalledWith('Auto 1 was suspended.', undefined))
    expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/auto-approval/suspend', { user_id: 1, reason: 'Disputed' })
    fireEvent.click(button('Restore Auto 2'))
    expect(dialog('Restore this account?').getByRole('textbox').value).toBe('')
    expect(rows().getByText('No longer linked')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Restore Auto 3' })).toBeNull()
  })

  it('releases the record of a suspended account from its details', async () => {
    answers['/admin/auto-approvals'] = () => ok({ accounts: [account(2, { verification_status: 'suspended' })] })
    details[702] = detail(row(702, { user_id: 2, verification_status: 'auto_approved', matched_resident_id: 502, account_verification_status: 'suspended', submitted_name: 'Auto 2' }), { matched_resident: person(2, { id: 502 }), candidates: [] })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Open the ID check of Auto 2' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Release record' }))
    const ask = dialog('Release the masterlist record?')
    fireEvent.change(ask.getByRole('textbox'), { target: { value: 'Another person' } })
    fireEvent.click(ask.getByRole('button', { name: 'Release' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/auto-approval/release', { user_id: 2, resident_id: 502, reason: 'Another person' }))
  })
})

describe('missing details', () => {
  it('fills in blanks only, with the id the server needs', async () => {
    answers['/admin/enrichment-proposals'] = () => ok({ proposals: [suggestion(41), suggestion(42, { field_name: 'address', previous_value: 'Official', proposed_value: 'Typed' })] })
    mount()
    fireEvent.click(await screen.findByRole('button', { name: 'Fill in Mobile number for Blank 41' }))
    expect(screen.queryByRole('button', { name: 'Fill in Address for Blank 42' })).toBeNull()
    expect(screen.getByText(/already says Official/)).toBeTruthy()
    const ask = dialog('Fill in this detail?')
    fireEvent.click(ask.getByRole('button', { name: 'It matches the ID' }))
    fireEvent.click(ask.getByRole('button', { name: 'Fill in' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/enrichment/approve', { proposal_id: '41', reason: 'It matches the ID' }))
    fireEvent.click(button('Dismiss Address for Blank 42'))
    fireEvent.change(dialog('Dismiss this detail?').getByRole('textbox'), { target: { value: 'Wrong' } })
    fireEvent.click(dialog('Dismiss this detail?').getByRole('button', { name: 'Dismiss' }))
    await waitFor(() => expect(api.post).toHaveBeenLastCalledWith('/admin/enrichment/reject', { proposal_id: '42', reason: 'Wrong' }))
  })
})

describe.each([
  ['/admin/auto-approvals', 'accounts', 'Automatic approvals could not be loaded', 'No account was approved by name only.'],
  ['/admin/enrichment-proposals', 'proposals', 'Missing details could not be loaded', 'There is nothing to fill in.'],
])('%s', (path, field, failed, empty) => {
  it.each([{}, null, 'invalid'])('shows %j as a problem, never as an empty list, and can try again', async (value) => {
    answers[path] = () => ok({ [field]: value })
    mount()
    const alert = (await screen.findByText(failed)).closest('[role="alert"]')
    expect(screen.queryByText(empty)).toBeNull()
    delete answers[path]
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText(empty)).toBeTruthy()
    expect(api.post).not.toHaveBeenCalled()
  })
})
