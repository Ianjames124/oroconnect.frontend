import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ResidentImport from './ResidentImport.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() } }))
vi.mock('../api/axios.js', () => ({ default: api }))

const answer = (data) => ({ data: { success: true, data } })
const field = (key, label, required = false) => ({ key, label, required })
const INFO = { max_bytes: 5000000, max_rows: 20000, extensions: ['xlsx', 'csv', 'txt', 'docx', 'pdf'], fields: [field('first_name', 'First name', true), field('last_name', 'Last name', true), field('address', 'Address', true), field('purok', 'Purok', true), field('birthdate', 'Birthdate'), field('full_name', 'Full name')] }
const sheet = (index, name, more) => ({ index, name, title: '', continues: null, hidden: false, problem: null, filled_rows: 12, header_row: 3, header_sure: true, ...more })
const OPENED = { id: 'one', file: { name: 'residents.xlsx', size: 20480, format: 'xlsx', unit: 'worksheet' }, separator: null, idle_minutes: 30, seconds_left: 14400, sheets: [sheet(0, 'Purok 1'), sheet(1, 'Purok 2'), sheet(2, 'Notes', { hidden: true, header_sure: false, header_row: 1 }), sheet(3, 'Huge', { problem: 'This worksheet has too many rows.', filled_rows: null, header_row: null })] }
const column = (index, title, suggestion, sure = true) => ({ index, letter: 'ABCD'[index], title, hidden: index === 3, samples: ['Example'], filled: 12, suggestion, sure })
const COLUMNS = [column(0, 'PANGALAN', 'first_name', false), column(1, 'APELYIDO', 'last_name'), column(2, 'ADDRESS', 'address'), column(3, 'REMARKS', null)]
const row = (n, status, values, more) => ({ n, sheet: 'Purok 1', row: n + 3, status, tags: [], hidden: null, left_out: null, values: { address: '1 A St', ...values }, issues: [], ...more })
const CAN = { distinct: false, undo_distinct: false, skip: false, undo_skip: false, confirm: false, exclude: true, include: false, reset: false }
const detail = (from, more) => ({ ...from, original: from.values, edited: [], can: CAN, matches: { total: 0, rows: [], records: [] }, ...more })
const NINO = row(1, 'ready', { first_name: 'Niño', last_name: 'Dela Peña' })
const ANA = row(2, 'open', { first_name: 'Ana', last_name: 'Reyes', birthdate: '01/02/1990' }, { issues: [{ tag: 'invalid', field: 'birthdate', text: 'Birthdate can mean two days.', action: 'Correct it, or exclude this row.' }] })
const SHEETS = [{ index: 0, name: 'Purok 1', residents: 2, missing_columns: [], without_purok: 1, dates: { numeric: 1, mdy: 1, dmy: 1, chosen: null, examples: ['01/02/1990'], mixed: false } }]
const counted = (more) => ({ total: 2, all: 2, open: 1, ready: 1, existing: 0, held: 0, skipped: 0, excluded: 0, left_out: 0, duplicate: 0, match: 0, code: 0, unofficial: 0, invalid: 1, missing: 0, check: 0, hidden: 0, edited: 0, distinct: 0, no_birthdate: 0, undecided_hidden: 0, undecided_filtered: 0, ...more })
const SETTLED = counted({ open: 0, ready: 2, invalid: 0 })
const SUMMARY = { file: 'residents.xlsx', history_name: 'residents.xlsx', sheets: ['Purok 1'], revision: 1, code: 'ABCD1234', reference: 'IMP-20260101-ABCDEFGH', counts: { reviewed: 2, adding: 2, existing: 0, skipped: 0, excluded: 0, held: 0, left_out: 0, open: 0, distinct: 0, edited: 1, no_birthdate: 0 } }
const RESULT = { reference: SUMMARY.reference, saved_at: '2026-01-01T02:03:00.000Z', administrator: 'Admin One', status: 'completed', imported: 2, existing: 0, skipped: 0, excluded: 0, held: 0, left_out: 0 }
const refusal = (status, message, reason) => ({ isAxiosError: true, response: { status, data: { success: false, message, data: { reason } } } })

/** What the stand-in server knows. */
let server
const answers = {
  '/review': () => answer({ revision: server.revision, counts: server.counts, sheets: SHEETS }),
  '/review/rows': () => answer({ revision: server.revision, counts: server.counts, sheets: SHEETS, rows: server.rows, total: server.rows.length, page: 1, page_size: 20 }),
  '/review/bulk': ({ dry_run }) => {
    if (!dry_run) Object.assign(server, { revision: server.revision + 1, counts: SETTLED })
    return answer({ effect: { affected: 1, different: 0, unusable: 0 }, revision: server.revision, counts: server.counts, sheets: SHEETS })
  },
  '/review/rows/2': ({ values }) => {
    Object.assign(server, { revision: server.revision + 1, counts: SETTLED, rows: [NINO, { ...ANA, status: 'ready', values: { ...ANA.values, ...values }, issues: [] }] })
    return answer({ revision: server.revision, counts: server.counts, sheets: SHEETS, row: detail(server.rows[1], { original: ANA.values, edited: Object.keys(values) }) })
  },
  '/review/final': () => answer({ summary: { ...SUMMARY, revision: server.revision } }),
  '/import': () => answer({ result: RESULT }),
  '/review/file': () => ({ data: new Blob(['x']) }),
}
let upload
beforeEach(() => {
  api.get.mockReset(); api.post.mockReset(); api.delete.mockReset()
  api.delete.mockResolvedValue(answer({}))
  upload = vi.fn().mockResolvedValue(answer({ import: OPENED }))
  server = { revision: 0, counts: counted(), rows: [NINO, ANA] }
  api.get.mockImplementation(async (url) => (url.endsWith('/review/rows/2') ? answer({ row: detail(ANA) }) : url.endsWith('/columns') ? answer({ columns: COLUMNS }) : url.endsWith('/rows') ? answer({ total: 1, columns: 2, rows: [{ row: 1, cells: ['Nothing', 'here'] }] }) : answer(INFO)))
  api.post.mockImplementation((url, ...rest) => {
    const path = /masterlist-import\/[a-z]+(\/.+)$/.exec(url)?.[1]
    return path ? Promise.resolve().then(() => answers[path](...rest)) : upload(url, ...rest)
  })
})
afterEach(cleanup)

const page = () => render(
  <MemoryRouter initialEntries={['/residents/import']}>
    <Link to="/documents">Documents</Link>
    <Routes><Route path="/residents/import" element={<ResidentImport />} /><Route path="*" element={<p>Another page</p>} /></Routes>
  </MemoryRouter>,
)
const file = (name = 'residents.xlsx') => new File(['x'], name)
const choose = async (...files) => fireEvent.change(await screen.findByLabelText('Resident list'), { target: { files } })
const button = (name) => screen.getByRole('button', { name })
async function toColumns() {
  await choose(file())
  fireEvent.click(await screen.findByRole('button', { name: 'Continue with 2 worksheets' }))
  await screen.findByRole('combobox', { name: 'What column A, PANGALAN, holds' })
}
const sent = (path) => api.post.mock.calls.filter(([url]) => url.endsWith(path)).map(([, body]) => body)
async function toReview() {
  await toColumns()
  fireEvent.click(button('Review the residents'))
  await screen.findByText('Niño Dela Peña')
}
async function toFinal() {
  server.counts = SETTLED
  await toReview()
  fireEvent.click(button('Continue to the final check'))
  fireEvent.click(await screen.findByRole('checkbox', { name: /I checked this summary/ }))
}

it('goes from the file to the review, sends the matched columns, and never saves', async () => {
  page()
  await toColumns()
  expect(screen.getByText('Please check this match')).toBeTruthy()
  expect(screen.getByText(/Purok is not matched/)).toBeTruthy()
  // Both worksheets have the same columns, so they are matched once.
  expect(screen.getByText('Purok 1 and Purok 2')).toBeTruthy()
  fireEvent.change(screen.getByRole('combobox', { name: 'What column D, REMARKS, holds' }), { target: { value: 'purok' } })
  fireEvent.click(button('Review the residents'))
  expect(await screen.findByText('Niño Dela Peña')).toBeTruthy()
  expect(screen.getByText(/Nothing is saved yet/)).toBeTruthy()
  const columns = [{ index: 0, field: 'first_name' }, { index: 1, field: 'last_name' }, { index: 2, field: 'address' }, { index: 3, field: 'purok' }]
  expect(sent('/review')[0].sheets).toEqual([{ index: 0, header_row: 3, columns }, { index: 1, header_row: 3, columns }])

  fireEvent.click(screen.getByRole('button', { name: /^Invalid details/ }))
  await waitFor(() => expect(sent('/review/rows').at(-1).filter).toBe('invalid'))
  fireEvent.change(screen.getByLabelText('Search the rows'), { target: { value: ' ana ' } })
  await waitFor(() => expect(sent('/review/rows').at(-1).search).toBe('ana'))
  expect(button('Continue to the final check').disabled).toBe(true)
  expect(screen.getByText('1 row still needs a decision.')).toBeTruthy()
  expect(sent('/import')).toEqual([])
})

it('corrects a row, sends only what changed, and asks before typed text is lost', async () => {
  page()
  await toReview()
  fireEvent.click(button('Open Ana Reyes, Purok 1, row 5'))
  const drawer = await screen.findByRole('dialog')
  expect(await within(drawer).findByText('Birthdate can mean two days.')).toBeTruthy()
  fireEvent.click(within(drawer).getByRole('button', { name: 'Correct this row' }))
  expect(within(drawer).getByText('In the file: 01/02/1990')).toBeTruthy()
  expect(within(drawer).getByRole('button', { name: 'Save the correction' }).disabled).toBe(true)
  fireEvent.change(within(drawer).getByLabelText('Birthdate'), { target: { value: '1990-02-01' } })
  fireEvent.click(within(drawer).getAllByRole('button', { name: 'Close' })[0])
  const question = (await screen.findByText('Leave without saving?')).closest('dialog')
  fireEvent.click(within(question).getByRole('button', { name: 'Cancel' }))
  const save = within(drawer).getByRole('button', { name: 'Save the correction' })
  fireEvent.click(save)
  fireEvent.click(save)
  await within(drawer).findByText('Corrected. In the file: 01/02/1990')
  expect(sent('/review/rows/2')).toEqual([{ action: 'edit', values: { birthdate: '1990-02-01' } }])
  await waitFor(() => expect(button('Continue to the final check').disabled).toBe(false))
  // Now there is work to lose.
  fireEvent.click(button('Replace the file'))
  expect(await screen.findByText(/corrections and decisions you made are lost/)).toBeTruthy()
})

it('counts a bulk change first, and changes nothing until it is confirmed', async () => {
  page()
  await toReview()
  fireEvent.click(button('Month first'))
  expect(await screen.findByText('1 birthdate in Purok 1 will be read as month/day/year.')).toBeTruthy()
  expect(sent('/review/bulk')).toEqual([{ dry_run: true, revision: 0, change: { action: 'date_format', sheet: 0, format: 'mdy' } }])
  fireEvent.click(button('Read them this way'))
  await waitFor(() => expect(sent('/review/bulk').at(-1).dry_run).toBe(false))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  // Ticked rows: the row numbers are sent, and nothing offers to approve people together.
  fireEvent.click(screen.getByRole('checkbox', { name: 'Select Ana Reyes, Purok 1, row 5' }))
  expect(within(screen.getByRole('group', { name: 'Selected rows' })).getAllByRole('button').map(({ textContent }) => textContent)).toEqual(['Set the purok', 'Mark as checked', 'Restore', 'Exclude', 'Clear selection'])
  fireEvent.click(button('Exclude'))
  await waitFor(() => expect(sent('/review/bulk').at(-1).change).toEqual({ action: 'exclude', target: { rows: [2] } }))
})

it('imports once after the box is ticked, also when the button is pressed twice, and shows the result', async () => {
  page()
  server.counts = SETTLED
  await toReview()
  fireEvent.click(button('Continue to the final check'))
  const box = await screen.findByRole('checkbox', { name: /Add 2 new residents/ })
  expect(button('Import 2 residents').disabled).toBe(true)
  fireEvent.click(box)
  fireEvent.click(button('Import 2 residents'))
  fireEvent.click(button('Import 2 residents'))
  expect(await screen.findByText('2 residents were added to the masterlist.')).toBeTruthy()
  expect(sent('/import')).toEqual([{ revision: 0, code: 'ABCD1234', keep_name: true, confirmed: true }])
  expect(screen.getByText(SUMMARY.reference)).toBeTruthy()
  expect(screen.getByText('Admin One')).toBeTruthy()
  expect(screen.getByText(/January 1, 2026/)).toBeTruthy()
  // Nothing is left to lose, so leaving does not ask.
  fireEvent.click(screen.getByText('Documents'))
  expect(await screen.findByText('Another page')).toBeTruthy()
})

it('a refused confirmation must be compared and ticked again', async () => {
  page()
  await toFinal()
  api.post.mockImplementationOnce(() => Promise.reject(refusal(409, 'The masterlist changed after you reviewed this list.', 'stale')))
  fireEvent.click(button('Import 2 residents'))
  expect(await screen.findByText(/The masterlist changed after you reviewed/)).toBeTruthy()
  expect(button('Import 2 residents').disabled).toBe(true)
  fireEvent.click(button('Compare again'))
  expect((await screen.findByRole('checkbox', { name: /I checked this summary/ })).checked).toBe(false)
  expect(sent('/review/final')).toHaveLength(2)
})

it('a lost answer is looked up by its reference instead of importing again', async () => {
  page()
  await toFinal()
  api.post.mockImplementationOnce(() => Promise.reject({ isAxiosError: true, code: 'ERR_NETWORK' }))
  const get = api.get.getMockImplementation()
  let known = false
  api.get.mockImplementation((url, ...rest) => (url.includes('/results/') ? (known ? Promise.resolve(answer({ result: RESULT })) : Promise.reject({ isAxiosError: true })) : get(url, ...rest)))
  fireEvent.click(button('Import 2 residents'))
  expect(await screen.findByText(/not known yet whether the residents were saved/)).toBeTruthy()
  expect(button('Import 2 residents').disabled).toBe(true)
  known = true
  // The server restarted, so the file is gone, but the audit trail still knows the import.
  api.post.mockImplementationOnce(() => Promise.reject(refusal(404, 'Gone.')))
  fireEvent.click(button('Check the result'))
  expect(await screen.findByText('2 residents were added to the masterlist.')).toBeTruthy()
})

it('leaves hidden, unclear and unusable worksheets for the person to decide', async () => {
  page()
  await choose(file())
  expect((await screen.findByRole('checkbox', { name: /Purok 1/ })).checked).toBe(true)
  expect(screen.getByRole('checkbox', { name: /Notes/ }).checked).toBe(false)
  expect(screen.getByRole('checkbox', { name: /Huge/ }).disabled).toBe(true)
  expect(screen.getByText('This worksheet has too many rows.')).toBeTruthy()
  fireEvent.click(screen.getByRole('checkbox', { name: /Notes/ }))
  expect(await screen.findByRole('radio', { name: 'Row 1' })).toBeTruthy()
  expect(screen.getByText(/not recognised/)).toBeTruthy()
})

it('choosing the full name clears separate names, and names are needed to go on', async () => {
  page()
  await toColumns()
  fireEvent.change(screen.getByRole('combobox', { name: 'What column D, REMARKS, holds' }), { target: { value: 'full_name' } })
  expect(screen.getByRole('combobox', { name: 'What column A, PANGALAN, holds' }).value).toBe('')
  expect(screen.getByRole('combobox', { name: 'What column B, APELYIDO, holds' }).value).toBe('')
  expect(button('Review the residents').disabled).toBe(false)
  fireEvent.change(screen.getByRole('combobox', { name: 'What column D, REMARKS, holds' }), { target: { value: '' } })
  expect(button('Review the residents').disabled).toBe(true)
})

it('refuses a wrong file without sending it, and shows the server’s own words', async () => {
  page()
  await choose(file('list.doc'))
  expect(screen.getByRole('alert').textContent).toMatch(/Save As/)
  await choose(file('a.csv'), file('b.csv'))
  expect(screen.getByRole('alert').textContent).toMatch(/one file at a time/)
  expect(upload).not.toHaveBeenCalled()
  upload.mockRejectedValueOnce({ isAxiosError: true, response: { status: 422, data: { message: 'The file is damaged.' } } })
  await choose(file())
  await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/The file is damaged/))
})

it('sends a file once, and cancelling returns to the start', async () => {
  upload.mockImplementation((url, body, { signal }) => new Promise((resolve, reject) => { signal.addEventListener('abort', () => reject(new Error('canceled'))) }))
  page()
  const input = await screen.findByLabelText('Resident list')
  fireEvent.change(input, { target: { files: [file()] } })
  fireEvent.change(input, { target: { files: [file()] } })
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
  expect(await screen.findByRole('button', { name: 'Choose a file' })).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(upload).toHaveBeenCalledTimes(1)
})

it('when the server forgot the file, it can be sent again and the choices are kept', async () => {
  page()
  await toColumns()
  fireEvent.change(screen.getByRole('combobox', { name: 'What column D, REMARKS, holds' }), { target: { value: 'purok' } })
  api.post.mockImplementationOnce(() => Promise.reject({ isAxiosError: true, response: { status: 404, data: { message: 'Gone.' } } }))
  fireEvent.click(button('Review the residents'))
  expect(await screen.findByText(/no longer has this file/)).toBeTruthy()
  upload.mockResolvedValueOnce(answer({ import: { ...OPENED, id: 'two' } }))
  fireEvent.click(button('Send it again'))
  expect(await screen.findByText('Niño Dela Peña')).toBeTruthy()
  expect(sent('/review').at(-1).sheets[0].columns).toContainEqual({ index: 3, field: 'purok' })
})

it('asks before leaving, and the server forgets the file afterwards', async () => {
  page()
  await choose(file())
  await screen.findByRole('checkbox', { name: /Purok 1/ })
  fireEvent.click(screen.getByText('Documents'))
  const dialog = await screen.findByRole('dialog')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByText('Another page')).toBeNull()
  fireEvent.click(screen.getByText('Documents'))
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Leave' }))
  expect(await screen.findByText('Another page')).toBeTruthy()
  expect(api.delete).toHaveBeenCalledWith('/admin/masterlist-import/one', expect.anything())
})

it('asks when the browser goes back, and stays when that is cancelled', async () => {
  page()
  await choose(file())
  await screen.findByRole('checkbox', { name: /Purok 1/ })
  act(() => { window.history.back() })
  const dialog = await screen.findByRole('dialog')
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.getByRole('checkbox', { name: /Purok 1/ })).toBeTruthy()
  act(() => { window.history.back() })
  expect(await screen.findByText('Leave the import?')).toBeTruthy()
})

it('a Word table without column names waits until somebody says where they are', async () => {
  upload.mockResolvedValue(answer({ import: { ...OPENED, file: { name: 'list.docx', size: 900, format: 'docx', unit: 'table' }, sheets: [sheet(0, 'Table 1', { title: 'Purok 1' }), sheet(1, 'Table 2', { header_sure: false, header_row: 1, continues: 0 })] } }))
  page()
  await choose(file('list.docx'))
  expect(await screen.findByText('Below “Purok 1”')).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Step 2: Choose tables' })).toBeTruthy()
  fireEvent.click(screen.getByRole('checkbox', { name: /Table 2/ }))
  expect(button('Continue with 2 tables').disabled).toBe(true)
  fireEvent.click(await screen.findByRole('radio', { name: /goes on from Table 1/ }))
  expect(screen.getByText('those of Table 1')).toBeTruthy()
  fireEvent.click(button('Continue with 2 tables'))
  await screen.findByRole('combobox', { name: 'What column 1, PANGALAN, holds' })
  expect(api.get.mock.calls.filter(([url]) => url.endsWith('/columns')).map(([, { params }]) => params)).toEqual([{ sheet: 0, header_row: 3 }, { sheet: 1, header_row: 0, like: 0, like_row: 3 }])
  expect(screen.getByText('Hidden in the file')).toBeTruthy()
  fireEvent.click(button('Review the residents'))
  await screen.findByText('Niño Dela Peña')
  expect(sent('/review')[0].sheets.map(({ header_row: row }) => row)).toEqual([3, 0])
})

it('another separator reads the same text file again', async () => {
  upload.mockResolvedValue(answer({ import: { ...OPENED, file: { name: 'list.txt', size: 900, format: 'txt', unit: 'list' }, separator: { used: 'comma', sure: false }, sheets: [sheet(0, 'TXT')] } }))
  page()
  await choose(file('list.txt'))
  expect(await screen.findByText(/This is not certain/)).toBeTruthy()
  fireEvent.change(screen.getByRole('combobox', { name: 'What stands between two details' }), { target: { value: 'semicolon' } })
  await waitFor(() => expect(upload).toHaveBeenCalledTimes(2))
  expect([upload.mock.calls[0][1].get('separator'), upload.mock.calls[1][1].get('separator'), upload.mock.calls[1][1].get('file').name]).toEqual([null, 'semicolon', 'list.txt'])
})

it('the report leaves names out unless they are asked for', async () => {
  page()
  await toReview()
  fireEvent.click(button('Download report'))
  await waitFor(() => expect(sent('/review/file')).toEqual([{ kind: 'report', details: false }]))
  await waitFor(() => expect(button('Download corrected list').disabled).toBe(false))
  fireEvent.click(screen.getByRole('checkbox', { name: /Include names/ }))
  fireEvent.click(button('Download report'))
  await waitFor(() => expect(sent('/review/file').at(-1)).toEqual({ kind: 'report', details: true }))
})

it('the file name is only kept in the history when that is wanted', async () => {
  page()
  await toFinal()
  fireEvent.click(screen.getByRole('checkbox', { name: /Keep the file name/ }))
  fireEvent.click(button('Import 2 residents'))
  await screen.findByText('2 residents were added to the masterlist.')
  expect(sent('/import')[0].keep_name).toBe(false)
})

it('warns before the server closes the file, and keeps it open when asked', async () => {
  upload.mockResolvedValue(answer({ import: { ...OPENED, seconds_left: 40 * 60 } }))
  const start = Date.now()
  const clock = vi.spyOn(Date, 'now').mockReturnValue(start)
  try {
    page()
    await toReview()
    expect(screen.queryByText(/The server closes this file/)).toBeNull()
    clock.mockReturnValue(start + 26 * 60000)
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(screen.getByText('The server closes this file in about 4 minutes.')).toBeTruthy()
    fireEvent.click(button('Keep working'))
    await waitFor(() => expect(screen.queryByText(/The server closes this file/)).toBeNull())
    expect(api.get.mock.calls.at(-1)[0]).toMatch(/\/one\/status$/)
    // The most a file can stay open: only a download helps.
    clock.mockReturnValue(start + 39 * 60000)
    act(() => { document.dispatchEvent(new Event('visibilitychange')) })
    expect(screen.getByText(/in about a minute/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Keep working' })).toBeNull()
    expect(window.localStorage.length + window.sessionStorage.length).toBe(0)
  } finally { clock.mockRestore() }
})

it('shows what a PDF leaves uncertain, and reads only the chosen pages', async () => {
  const pdf = { id: 'two', file: { name: 'list.pdf', size: 20480, format: 'pdf', unit: 'table' }, separator: null, idle_minutes: 30, seconds_left: 14400, notes: ['Page 4 has no text that can be read.'],
    sheets: [sheet(0, 'Table 1', { header_row: 1, header_place: 'page 1, row 1', pages: [1, 3], notes: ['This table has no lines between its columns.'] }), sheet(1, 'Table 2', { pages: [5, 5], notes: [], problem: 'These look like more columns of Table 1.', header_row: null })] }
  upload.mockResolvedValue(answer({ import: pdf }))
  const unread = { tag: 'compare', field: null, text: 'Read from a PDF, and not compared with it yet.', action: 'Compare every detail with the PDF.' }
  const [first, second] = [{ ...NINO, status: 'open', tags: ['compare'], issues: [unread] }, { ...ANA, status: 'open', tags: ['compare'], issues: [unread], sheet: 'Table 1', place: 'page 2, row 7' }]
  Object.assign(server, { rows: [first, second], counts: counted({ open: 2, ready: 0, compare: 2, duplicate: 1 }) })
  page()
  await choose(file('list.pdf'))
  expect(await screen.findByText(/A PDF only shows where letters are/)).toBeTruthy()
  for (const text of ['Page 4 has no text that can be read.', 'This table has no lines between its columns.', 'Pages 1 to 3', 'Page 5', 'page 1, row 1', 'These look like more columns of Table 1.']) expect(screen.getByText(text)).toBeTruthy()
  expect(screen.getByRole('checkbox', { name: /Table 2/ }).disabled).toBe(true)
  fireEvent.change(screen.getByRole('combobox', { name: 'First page of Table 1' }), { target: { value: '2' } })
  fireEvent.click(button('Continue'))
  await screen.findByRole('combobox', { name: 'What column 1, PANGALAN, holds' })
  fireEvent.click(button('Review the residents'))
  expect(await screen.findByText(/This list was read from a PDF/)).toBeTruthy()
  expect(screen.getAllByText(/Table 1, page 2, row 7/).length).toBeGreaterThan(0)
  expect(sent('/review')[0].sheets).toEqual([expect.objectContaining({ index: 0, header_row: 1, pages: [2, 3] })])

  // Nothing is confirmed for many rows at once, and the next row opens by itself.
  expect(screen.queryByRole('button', { name: 'Skip them' })).toBeNull()
  fireEvent.click(screen.getByRole('checkbox', { name: 'Select the rows on this page' }))
  expect(button('Exclude')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Mark as checked' })).toBeNull()
  expect(button('Continue to the final check').disabled).toBe(true)
  const load = api.get.getMockImplementation()
  api.get.mockImplementation(async (url) => (!/rows\/\d$/.test(url) ? load(url) : answer({ row: detail(url.endsWith('/1') ? first : second, { can: { ...CAN, confirm: true }, blank: ['purok'] }) })))
  answers['/review/rows/1'] = () => { server.rows = [{ ...NINO }, second]; server.counts = counted({ compare: 1 }); return answer({ revision: 1, counts: counted({ compare: 1 }), sheets: SHEETS, row: detail(NINO) }) }
  fireEvent.click(button(/^Open Niño/))
  expect(await screen.findByText('Nothing was read')).toBeTruthy()
  fireEvent.click(button('I compared it, it is all right'))
  expect(await screen.findByRole('heading', { name: /Ana/ })).toBeTruthy()
  expect(sent('/review/rows/1')).toEqual([{ action: 'confirm' }])
})
