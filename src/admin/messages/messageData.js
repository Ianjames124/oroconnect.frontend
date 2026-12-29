/** Loading, naming and changing announcements, the delivery log and scheduled messages. */
import { addDays, capital, clockTime, dayTime, manilaDay, manilaNow } from '../../admin-ui/format.js'
import { list, number, PAGE, pages, read, send } from '../../admin-ui/serverData.js'
import { since } from '../../admin-ui/today/todayData.js'

/* Announcements */

/** The server sends the latest this many. */
export const ANNOUNCEMENT_LIMIT = 200
export const isShowing = (row) => Number(row.is_active) === 1
export const loadAnnouncements = async (signal) => list((await read('/admin/announcements', undefined, signal)).announcements)
export const saveAnnouncement = (id, body) => (id ? send('/admin/announcement/update', { ...body, id }) : send('/admin/announcement/create', body))
export const showAnnouncement = (id, on) => send('/admin/announcement/status', { id, is_active: on })

/* Delivery log */

export const CHANNEL = { email: 'Email', sms: 'SMS' }
export const channelOf = (row) => CHANNEL[String(row.type).toLowerCase()] ?? row.type
export const LOG_PAGE = 15
const FAILED_LIMIT = 300
const EXPORT_LIMIT = 10000

const RESULT = {
  success: ['Accepted', 'k', 'check'], sent: ['Accepted', 'k', 'check'], failed: ['Failed', 'x', 'x'],
  pending: ['Waiting', 'w', 'clock'], cancelled: ['Cancelled', '', 'x'],
}
/** [label, tone, icon]. The recorded status alone cannot show an unconfirmed or unfinished delivery. */
export function resultOf(row) {
  if (row.delivery_state === 'unknown') return ['Not certain', 'w', 'alert']
  if (row.delivery_state === 'dispatching') return ['Sending', 'a', 'clock']
  return RESULT[String(row.status).toLowerCase()] ?? [capital(String(row.status || 'unknown'))]
}

/** Why it failed, in plain words, from what the server wrote down. */
export function failureReason(row) {
  if (row.delivery_state === 'unknown') return 'Not certain if it arrived'
  const answer = String(row.provider_response ?? '').toLowerCase()
  if (/not_configured/.test(answer)) return 'Email was not set up'
  if (/sms_not_implemented/.test(answer)) return 'SMS is not available'
  if (/mailbox.*full|quota|over ?quota|552/.test(answer)) return 'Mailbox full'
  if (/^brevo 402|credit/.test(answer)) return 'No email credits left'
  if (/^brevo 429|rate limit|too many/.test(answer)) return 'Sending limit reached'
  if (/^brevo 40[13]|unauthori|key not found|^smtp 53\d/.test(answer)) return 'Email account refused'
  if (/invalid|not valid|no such user|user unknown|does not exist|^smtp 55[013]/.test(answer)) return 'Address not valid'
  if (/^transport_error|timeout|timed out|econn|enotfound/.test(answer)) return 'Provider not reached'
  return answer ? 'Refused by the provider' : 'No reason recorded'
}

const logPage = (filters, signal, limit = PAGE) => async (page) => {
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value))
  const data = await read('/notifications', { ...params, page, limit }, signal)
  return { rows: list(data.notifications), total: number(data.pagination?.total) }
}

/** `filters`: { search, type, status, date } */
export const loadLog = (filters, page, signal) => logPage(filters, signal, LOG_PAGE)(page)
export const loadWholeLog = (filters) => pages(logPage(filters), EXPORT_LIMIT)

export async function loadTotals(signal) {
  const { analytics } = await read('/notifications/analytics', undefined, signal)
  const total = number(analytics?.total_notifications)
  return {
    total, email: number(analytics.total_email), sms: number(analytics.total_sms), failed: number(analytics.failed),
    accepted: total ? `${Math.round(number(analytics.delivery_success_percent))}%` : null, today: number(analytics.today_count),
  }
}

export async function loadPerDay(days, today, signal) {
  const labels = Array.from({ length: days }, (_, index) => addDays(today, index - days + 1))
  const rows = await since(labels[0], logPage({}, signal))
  const count = (type) => labels.map((day) => rows.filter((row) => row.type === type && manilaDay(row.created_at) === day).length)
  return { days: labels, email: count('email'), sms: count('sms') }
}

/** The latest failures, grouped by reason, most frequent first. */
export async function loadFailures(signal) {
  const { rows, total } = await pages(logPage({ status: 'failed' }, signal), FAILED_LIMIT)
  const reasons = new Map()
  for (const row of rows) {
    if (row.delivery_state === 'dispatching') continue
    const reason = failureReason(row)
    reasons.set(reason, (reasons.get(reason) ?? 0) + 1)
  }
  return { reasons: [...reasons].sort((a, b) => b[1] - a[1]), read: rows.length, total }
}

/** Every try of one message, oldest first. */
export const loadTries = async (id, signal) => list((await read(`/notifications/detail/${id}`, undefined, signal)).timeline)

/** Only the last try can be sent again, only by email, and only while the server allows another one. */
export const canResend = (row) => row.type === 'email' && row.status === 'failed' && row.delivery_state !== 'dispatching' && Number(row.retry_count) < Number(row.max_retries)
/** Messages sent at once, such as login codes, are logged without their text. */
export const textKept = (tries) => tries.some((row) => row.payload_json?.schedule_id || typeof row.payload_json?.body === 'string')
export const resend = async (id, uncertain) => (await send('/notifications/retry', { notification_id: id, ...(uncertain ? { confirm_uncertain: true } : {}) })).notification

export const LOG_COLUMNS = [
  ['Number', (row) => row.id], ['Resident', (row) => row.user_name], ['Sent to', (row) => row.recipient], ['Channel', channelOf],
  ['Message', (row) => row.message], ['Kind', (row) => kindOf(row)], ['Sent (Manila time)', (row) => manilaStamp(row.created_at)],
  ['Result', (row) => resultOf(row)[0]], ['Provider answer', (row) => row.provider_response],
  ['Tries again', (row) => row.retry_count ?? 0], ['Most tries', (row) => row.max_retries], ['Try again of', (row) => row.retry_of_id],
]
export const kindOf = (row) => capital(String(row.template_type ?? '').replaceAll('_', ' ').replace(/\botp\b/, 'code'))
function manilaStamp(moment) {
  const date = new Date(moment)
  if (Number.isNaN(date.getTime())) return ''
  const at = manilaNow(date)
  return `${at.date} ${at.time}`
}

/* Scheduled */

/** `dispatch`: whether the server sends them by itself. Anything but a clear yes counts as no. */
export async function loadScheduled(signal) {
  const data = await read('/notifications/scheduled', undefined, signal)
  const rows = list(data.notifications)
  return { rows, total: Number(data.total ?? rows.length), dispatch: data.capabilities?.dispatch_available === true }
}
export const subjectOf = (row) => row.payload_json?.subject || kindOf(row) || 'No title'
export const textOf = (row) => row.payload_json?.body || row.payload_json?.message || ''

export const manilaMoment = (date, time) => new Date(`${date}T${time}:00+08:00`)
export const schedule = ({ to, subject, message, date, time }) => send('/notifications/schedule', {
  type: 'email', recipient: to, subject, message, scheduled_for: manilaMoment(date, time).toISOString(),
})

/** "tomorrow, 8:00 AM" */
export function wanted(moment, today) {
  const date = new Date(moment)
  if (Number.isNaN(date.getTime())) return ''
  const at = manilaNow(date)
  return at.date === addDays(today, 1) ? `tomorrow, ${clockTime(at.time)}` : dayTime(date.toISOString(), today)
}
