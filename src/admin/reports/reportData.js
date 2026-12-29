/** Reports: the activity log, how well IDs are read, and what was decided about them. */
import { addDays, capital, manilaDay, shortDate } from '../../admin-ui/format.js'
import { list, number, read } from '../../admin-ui/serverData.js'
import { VISIT_STATUS } from '../appointments/visitData.js'
import { COMPLAINT_STATUS } from '../complaints/complaintData.js'
import { peso, REQUEST_STATUS } from '../documents/documentWorkflow.js'
import { fieldName, ID_NAMES, isOpen, loadQueue, STAGE } from '../verification/verificationData.js'

export const PERIODS = [['7', 'Last 7 days'], ['14', 'Last 14 days'], ['30', 'Last 30 days']]
export const daysUntil = (today, count) => Array.from({ length: count }, (_, index) => addDays(today, index - count + 1))

/** How many of `rows` fall on each of `days`; `moment(row)` is when it happened. */
export function perDay(days, rows, moment) {
  const count = new Map(days.map((day) => [day, 0]))
  for (const row of rows) {
    const day = manilaDay(moment(row))
    if (count.has(day)) count.set(day, count.get(day) + 1)
  }
  return days.map((day) => count.get(day))
}

/** The middle value: one case that waited for weeks does not change it. */
export function middle(values) {
  const known = values.filter((value) => value !== null && value !== undefined && value !== '').map(Number).filter(Number.isFinite).sort((a, b) => a - b)
  if (!known.length) return null
  const half = Math.floor(known.length / 2)
  return known.length % 2 ? known[half] : (known[half - 1] + known[half]) / 2
}

/** [[name, count], …], the most common first. */
export function tally(rows, nameOf) {
  const count = new Map()
  for (const row of rows) count.set(nameOf(row), (count.get(nameOf(row)) ?? 0) + Number(row.total ?? 1))
  return [...count].sort((a, b) => b[1] - a[1])
}
export const idName = (type) => ID_NAMES[type] ?? (type ? capital(String(type).replaceAll('_', ' ')) : 'Not given')

/* Activity log */

/** The areas the server sorts actions into. */
export const AREAS = {
  documents: 'Documents', residents: 'Residents', verification: 'Verification', appointments: 'Appointments', complaints: 'Complaints',
  announcements: 'Announcements', notifications: 'Messages', authentication: 'Account', system: 'System', other: 'Other',
}
export const NO_FILTERS = { search: '', module: '', date_from: '', date_to: '', actor_id: '', action: '' }

export async function loadActivity(filters, page, limit, signal) {
  const chosen = Object.fromEntries(Object.entries(filters).filter(([, value]) => value !== ''))
  const data = await read('/admin/activity-logs', { page, limit, ...chosen }, signal)
  return { rows: list(data.items), total: number(data.total ?? data.pagination?.total) }
}
export async function loadActivityTotals(signal) {
  const { summary } = await read('/admin/activity-logs/summary', undefined, signal)
  return { today: number(summary?.today), week: number(summary?.last_seven_days), total: number(summary?.total) }
}

export const areaOf = (item) => AREAS[item.module] ?? AREAS.other
export const actorOf = (item) => item.actor?.name || (item.actor?.id ? `Account ${item.actor.id}` : 'Unknown')
/** The server's own words, so that searching for what is shown finds it. */
export const whatOf = (item) => String(item.description || capital(String(item.action ?? '').replaceAll('_', ' '))).replace(/\.$/, '')

const STATUSES = { documents: REQUEST_STATUS, appointments: VISIT_STATUS, complaints: COMPLAINT_STATUS, verification: STAGE }
const statusWord = (item, status) => STATUSES[item.module]?.[status]?.[0] ?? capital(String(status).replaceAll('_', ' '))
const ABOUT = [['request_id', 'Request'], ['complaint_id', 'Complaint'], ['appointment_id', 'Visit'], ['verification_log_id', 'ID check'], ['resident_id', 'Resident record']]

/** One line about what exactly was changed, made only from what the log recorded. */
export function detailOf(item) {
  const data = item.metadata ?? {}
  const about = ABOUT.find(([key]) => data[key] !== undefined)
  const change = data.new_status === undefined ? '' : data.previous_status === undefined ? statusWord(item, data.new_status)
    : `${statusWord(item, data.previous_status)} to ${statusWord(item, data.new_status)}`
  return [
    about && `${about[1]} ${data[about[0]]}`, data.title ?? data.name, data.document_type, data.field && fieldName(data.field),
    data.receipt_number && `Receipt ${data.receipt_number}`, change,
  ].filter(Boolean).join(', ')
}

/** The server records some values as codes, such as password_and_email_otp. */
const plain = (value) => (/^[a-z]+(_[a-z]+)+$/.test(value) ? capital(value.replaceAll('_', ' ').replace(/\botp\b/, 'code')) : value)

/** Everything the log kept about one action: [[label, value], …] */
export function recordedOf(item) {
  return Object.entries(item.metadata ?? {}).map(([key, value]) => {
    const money = key.endsWith('_centavos') && typeof value === 'number'
    const label = capital(key.replace(/_centavos$/, '').replaceAll('_', ' ').replace(/\bids?\b/, 'number'))
    const text = typeof value === 'boolean' ? (value ? 'Yes' : 'No') : money ? peso(value)
      : /(^|_)status$/.test(key) ? statusWord(item, value) : key === 'field' ? fieldName(value) : plain(String(value))
    return [label, text]
  })
}

/* ID scanning */

export const CONFIDENCE = { high: ['High', 'All four details'], medium: ['Medium', 'Two or three details'], low: ['Low', 'One detail or none'] }
const RECENT = 50 // the server sends no more than its latest 50 scans

export async function loadScanTotals(days, signal) {
  const data = await read('/ocr/analytics', { days }, signal)
  const groups = list(data.breakdown).map((group) => ({ ...group, total: number(group.total) }))
  const scans = number(data.attempts)
  const count = (level) => groups.filter((group) => group.status === 'success' && group.confidence === level).reduce((sum, group) => sum + group.total, 0)
  return {
    scans, failed: scans - number(data.successes), rate: data.success_rate === null ? null : number(data.success_rate),
    types: tally(groups, (group) => idName(group.id_type)),
    levels: Object.entries(CONFIDENCE).map(([level, [, label]]) => [label, count(level)]),
    ready: data.provider_configured !== false,
  }
}
export const loadScans = (signal) => read('/ocr/recent', undefined, signal).then((data) => list(data.scans))
export async function loadScan(id, signal) {
  const { log } = await read(`/ocr/detail/${id}`, undefined, signal)
  if (String(log?.id) !== String(id)) throw new Error('The server sent another scan.')
  return log
}

/** The days for which every scan is known. When the server's list is full, older days would look emptier than they were. */
export function knownDays(days, scans) {
  if (scans.length < RECENT) return days
  const oldest = manilaDay(scans.at(-1).created_at)
  return days.filter((day) => day > oldest)
}
export const scanName = (scan) => scan.extracted_name || scan.account_email || 'Name not read'
export const seconds = (ms) => (ms === null || ms === undefined || ms === '' || !Number.isFinite(Number(ms)) ? '' : `${(Number(ms) / 1000).toFixed(1)} s`)

/* Verification results */

/** status: [who decided, approved]. */
const DECIDED = {
  manually_approved: ['Staff', true], manually_rejected: ['Staff', false],
  verified: ['Verification code', true], auto_approved: ['Name match only', true],
}
const WAITS = [['Under 6 hours', 6], ['6 to 24 hours', 24], ['More than a day', Infinity]]

/** Every ID check there is, with who decided it and when. */
export async function loadChecks(signal) {
  const rows = await loadQueue('all', signal)
  return rows.map((row) => {
    const [by, approved] = DECIDED[row.verification_status] ?? []
    // An automatic approval happens the moment the resident registers.
    return { ...row, by, approved, decided_at: by ? row.reviewed_at ?? (row.verification_status === 'auto_approved' ? row.created_at : null) : null }
  })
}

export function resultsOf(checks, days, now = Date.now()) {
  const inside = (moment) => { const day = manilaDay(moment); return day >= days[0] && day <= days.at(-1) }
  const decided = checks.filter((row) => row.decided_at && inside(row.decided_at)).sort((a, b) => String(b.decided_at).localeCompare(String(a.decided_at)))
  const open = checks.filter(isOpen)
  const sent = checks.filter((row) => inside(row.created_at))
  const today = decided.filter((row) => manilaDay(row.decided_at) === days.at(-1))
  const hours = (row) => (now - new Date(row.created_at).getTime()) / 3600000
  const waits = WAITS.map(([label, limit], index) => [label, open.filter((row) => hours(row) < limit && (!index || hours(row) >= WAITS[index - 1][1])).length])
  return {
    decided, open, sent, waits,
    byHand: middle(decided.filter((row) => row.by === 'Staff').map((row) => row.approval_turnaround_minutes)),
    approvedToday: today.filter((row) => row.approved).length, rejectedToday: today.filter((row) => !row.approved).length,
    approved: perDay(days, decided.filter((row) => row.approved), (row) => row.decided_at),
    rejected: perDay(days, decided.filter((row) => !row.approved), (row) => row.decided_at),
    sentPerDay: perDay(days, sent, (row) => row.created_at),
    who: tally(decided, (row) => row.by), types: tally(sent.filter((row) => row.government_id_type), (row) => idName(row.government_id_type)),
    stages: Object.entries(STAGE).map(([stage, [label]]) => [label, checks.filter((row) => row.verification_status === stage).length]).filter(([, count]) => count),
  }
}

/** Why a chart covers fewer days than asked, or ''. */
export const shortenedTo = (known, days) => (known.length < days.length && known.length ? `Only the latest ${RECENT} scans can be listed, so the lines start on ${shortDate(known[0])}.` : '')
