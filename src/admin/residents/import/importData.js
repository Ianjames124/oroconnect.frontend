/** Reading a resident list from a file. The server keeps the file only in memory, and nothing here saves a resident. */
import api from '../../../api/axios.js'
import { fileProblem, list, number, problem, read } from '../../../admin-ui/serverData.js'
import { manilaNow } from '../../../admin-ui/format.js'
import { birthDate, MASTERLIST_STATUS } from '../residentData.js'

const UNREADABLE = 'The server sent an answer that could not be read.'
const URL = '/admin/masterlist-import'
export const PAGE_SIZE = 20
export const FIRST_VIEW = { search: '', filter: 'all', sheet: undefined, page: 1 }
export const RAW_ROWS = 10
/** The free server is slow, and the file is read before it answers. */
const SLOW_MS = 150000

/** status: [label, tone, icon] */
export const ROW_STATUS = {
  open: ['Needs a decision', 'w', 'alert'], ready: ['Ready to import', 'k', 'check'], existing: ['Already on the masterlist', 'a', 'users'],
  held: ['Held for separate review', 'w', 'clock'], skipped: ['Skipped, repeated', '', 'x'], excluded: ['Excluded', '', 'x'], left_out: ['Not a resident', '', 'x'],
}
/** What rows can have in common, as a filter. The first six are always shown, also when there are none. */
export const ROW_REASONS = [
  ['duplicate', 'Repeated rows'], ['match', 'Possible matches'], ['code', 'Resident code in use'], ['unofficial', 'Approved as not on the masterlist'], ['invalid', 'Invalid details'], ['missing', 'Missing details'],
  ['check', 'To check in the file'], ['compare', 'Not compared with the PDF'], ['hidden', 'Hidden in the file'], ['edited', 'Corrected'], ['distinct', 'Confirmed as other people'], ['no_birthdate', 'No birthdate'],
]

const ORDER = ['full_name', 'first_name', 'middle_name', 'last_name', 'suffix', 'birthdate', 'address', 'purok', 'contact_number', 'resident_code', 'gender', 'civil_status']
const place = ({ key }) => (ORDER.includes(key) ? ORDER.indexOf(key) : ORDER.length)

export async function loadInfo(signal) {
  const info = await read(URL, undefined, signal)
  return { ...info, max_bytes: number(info.max_bytes), extensions: list(info.extensions), fields: [...list(info.fields)].sort((a, b) => place(a) - place(b)) }
}

/** What the file is divided into, as people call it. */
const UNITS = { worksheet: ['worksheet', 'worksheets'], table: ['table', 'tables'], list: ['list', 'lists'] }
export const isPdf = (file) => file?.format === 'pdf'
export const unitOf = (file) => UNITS[file?.unit] ?? UNITS.worksheet
/** A spreadsheet names its columns A, B, C. Other files have only the first, the second and the third one. */
export const columnName = (unit, { index, letter }) => (unit === UNITS.worksheet ? letter : String(index + 1))
export const SEPARATORS = [['comma', 'A comma ,'], ['semicolon', 'A semicolon ;'], ['tab', 'A tab'], ['bar', 'A vertical bar |']]

export const megabytes = (bytes) => `${(bytes / 1000000).toFixed(1).replace(/\.0$/, '')} MB`
export const fileSize = (bytes) => (bytes < 100000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : megabytes(bytes))

/** What is wrong with a file before it is sent, or ''. The server checks again, and looks at what is in it. */
export function refuseFile(file, info) {
  const extension = /\.([a-z0-9]+)$/i.exec(file.name)?.[1].toLowerCase()
  if (extension === 'doc') return 'Old Word files (.doc) cannot be read reliably. Open the file in Word, choose Save As, and save it as a Word Document (.docx).'
  if (!info.extensions.includes(extension)) return `This kind of file cannot be used. Choose one of these: ${info.extensions.map((name) => `.${name}`).join(', ')}.`
  if (file.size === 0) return 'The file is empty.'
  return file.size > info.max_bytes ? `The file is ${megabytes(file.size)}. The most is ${megabytes(info.max_bytes)}. Copy only the resident list to a new workbook, without pictures.` : ''
}

/** When the server last heard of the file. It forgets one that nobody uses. In this page's memory only. */
let lastUse = 0
export const idleFor = () => Date.now() - lastUse

export async function uploadFile(file, { signal, onProgress, separator }) {
  const form = new FormData()
  form.append('file', file)
  if (separator) form.append('separator', separator)
  const { data } = await api.post(URL, form, {
    signal, timeout: SLOW_MS, headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: ({ loaded, total }) => onProgress(total ? Math.min(100, Math.round((loaded / total) * 100)) : null),
  })
  const opened = data?.data?.import
  if (data?.success !== true || !opened?.id) throw new Error(data?.message || UNREADABLE)
  list(opened.sheets)
  lastUse = Date.now()
  return { ...opened, until: lastUse + number(opened.seconds_left) * 1000 }
}

/** Marks an answer that means the server no longer has the file, so the page can offer to send it again. */
async function whileOpen(request) {
  try {
    const answer = await request
    lastUse = Date.now()
    return answer
  } catch (error) {
    if (error?.response?.status === 404) throw Object.assign(new Error(problem(error)), { gone: true })
    throw error
  }
}
async function post(id, path, body) {
  const { data: answer } = await whileOpen(api.post(`${URL}/${id}${path}`, body, { timeout: SLOW_MS }))
  if (answer?.success !== true || !answer.data) throw new Error(answer?.message || UNREADABLE)
  return answer.data
}
/** Why the server refused, in one word, for the few refusals that this page can do something about. */
export const reasonOf = (error) => error?.response?.data?.data?.reason ?? ''

export const loadRows = (id, sheet, page, signal) => whileOpen(read(`${URL}/${id}/rows`, { sheet, page, page_size: RAW_ROWS }, signal))
/** `like`: a table without column names that goes on with those of another one, { index, row }. */
export const loadColumns = async (id, { index, row, like }, signal) =>
  list((await whileOpen(read(`${URL}/${id}/columns`, { sheet: index, header_row: row, ...(like ? { like: like.index, like_row: like.row } : {}) }, signal))).columns)
/** Only asking keeps the file open as well. */
export const keepOpen = (id) => whileOpen(read(`${URL}/${id}/status`))

/** Compares the file with the masterlist. The same columns again keep every correction. */
export const startReview = (id, sheets) => post(id, '/review', { sheets })
export async function loadReviewRows(id, view) {
  const data = await post(id, '/review/rows', { ...view, page_size: PAGE_SIZE })
  list(data.rows)
  return data
}
export const loadReviewRow = async (id, n, signal) => (await whileOpen(read(`${URL}/${id}/review/rows/${n}`, undefined, signal))).row
export const changeRow = (id, n, action, values) => post(id, `/review/rows/${n}`, values ? { action, values } : { action })
/** With `dry`, the server only counts what would happen. */
export const changeRows = (id, revision, change, dry) => post(id, '/review/bulk', { dry_run: dry, revision, change })
export const loadSummary = async (id) => (await post(id, '/review/final', {})).summary
export const importResidents = async (id, { revision, code }, keepName) => (await post(id, '/import', { revision, code, keep_name: keepName, confirmed: true })).result
/** The result of an import that was saved, or null when nothing was saved under this reference. */
export async function findResult(reference) {
  try {
    return (await read(`${URL}/results/${reference}`)).result
  } catch (error) {
    if (error?.response?.status === 404) return null
    throw error
  }
}
// -- Files to download --------------------------------------------------------------------

export function saveFile(name, blob) {
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => window.URL.revokeObjectURL(url), 1000)
}
async function saved(name, request) {
  try {
    saveFile(name, (await request).data)
  } catch (error) {
    if (error?.response?.status === 404) throw Object.assign(new Error(await fileProblem(error)), { gone: true })
    throw new Error(await fileProblem(error, 'The file could not be downloaded.'), { cause: error })
  }
}
const AS_FILE = { responseType: 'blob', timeout: SLOW_MS }
export const downloadTemplate = (name) => saved(name, api.get(`${URL}/files/${name}`, AS_FILE))
/** The report holds names only with `details`. The corrected list always does. */
export const downloadReview = (id, kind, details = false) => whileOpen(saved(`${kind === 'corrected' ? 'corrected-list' : details ? 'review-report-with-names' : 'review-report'}-${manilaNow().date}.xlsx`, api.post(`${URL}/${id}/review/file`, { kind, details }, AS_FILE)))
export const downloadResult = (reference) => saved(`${reference}.xlsx`, api.get(`${URL}/results/${reference}/file`, AS_FILE))

export const HISTORY_SIZE = 10
export async function loadHistory({ search, from, to }, page, signal) {
  const { data } = await api.post(`${URL}/history`, { search, ...(from ? { from } : {}), ...(to ? { to } : {}), page, page_size: HISTORY_SIZE }, { signal })
  if (data?.success !== true || !data.data) throw new Error(data?.message || UNREADABLE)
  return { rows: list(data.data.imports), total: number(data.data.total) }
}

/** The server forgets the file by itself as well, so a failure here needs no message. */
export const closeFile = (id) => api.delete(`${URL}/${id}`, { skipAuthRedirect: true }).catch(() => {})

const NAME_PARTS = ['first_name', 'middle_name', 'last_name']
/** Matches a column. A field belongs to one column, and a full name replaces separate names, or the other way around. */
export function matchColumn(mapping, column, field) {
  const against = field === 'full_name' ? NAME_PARTS : NAME_PARTS.includes(field) ? ['full_name'] : []
  const kept = Object.entries(mapping).filter(([index, other]) => Number(index) !== column && other !== field && !against.includes(other))
  return Object.fromEntries(field ? [...kept, [column, field]] : kept)
}
export const suggestedMapping = (columns) => Object.fromEntries(columns.filter(({ suggestion }) => suggestion).map(({ index, suggestion }) => [index, suggestion]))

export function missingFields(mapping, fields) {
  const used = Object.values(mapping)
  const whole = used.includes('full_name')
  return fields.filter(({ key, required }) => required && !used.includes(key) && !(whole && NAME_PARTS.includes(key)))
}
export const namesMatched = (mapping) => {
  const used = Object.values(mapping)
  return used.includes('full_name') || (used.includes('first_name') && used.includes('last_name'))
}

/** Worksheets with the same columns in the same places are matched once. */
export function groupSheets(sheets) {
  const groups = new Map()
  for (const sheet of sheets) {
    const key = JSON.stringify(sheet.columns.map(({ index, title }) => [index, title]))
    if (groups.has(key)) groups.get(key).sheets.push(sheet)
    else groups.set(key, { key, sheets: [sheet], columns: sheet.columns })
  }
  return [...groups.values()]
}

export const ISO = /^\d{4}-\d\d-\d\d$/
/** A value as a person reads it. */
export const written = (field, value) => (field === 'birthdate' && ISO.test(value) ? birthDate(value) : field === 'masterlist_status' ? MASTERLIST_STATUS[value]?.[0] ?? value : value)
export const where = (row) => `${row.sheet}, ${row.place ?? `row ${row.row}`}`
export const count = (many, one, more) => `${many.toLocaleString()} ${many === 1 ? one : more}`
export const rowName = ({ values }) => [values.first_name, values.middle_name, values.last_name, values.suffix].filter(Boolean).join(' ') || values.full_name || 'No name'
