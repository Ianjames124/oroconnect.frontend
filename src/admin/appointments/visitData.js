/** Loading and changing visits, closures and officials, and the date sums of the calendar. */
import { addDays } from '../../admin-ui/format.js'
import { list, number, PAGE, pages, read, send } from '../../admin-ui/serverData.js'
import { appointmentStatusPayload } from '../../pages/appointmentPolicy.js'

/** status: [label, tone, icon]. Bookings are confirmed at once; only older ones still wait for an answer. */
export const VISIT_STATUS = {
  pending: ['To confirm', 'w', 'clock'],
  approved: ['Confirmed', 'a', 'check'],
  completed: ['Completed', 'k', 'check'],
  cancelled: ['Cancelled', '', 'x'],
  rejected: ['Rejected', 'x', 'x'],
}
/** type: [label, tone, icon] */
export const NOTICE_TYPE = {
  info: ['Note', 'a', 'info'],
  warning: ['Warning', 'w', 'alert'],
  unavailable: ['No booking', 'x', 'x'],
}

export const statusOf = (visit) => String(visit.status ?? '').toLowerCase().trim()
export const visitor = (visit) => visit.resident_name || visit.user_name || 'Unknown resident'
export const isOff = (visit) => ['cancelled', 'rejected'].includes(statusOf(visit))

export function minutes(time) {
  const [hour, minute] = String(time ?? '').split(':').map(Number)
  return Number.isInteger(hour) && Number.isInteger(minute) ? hour * 60 + minute : null
}
export const hhmm = (total) => `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`

const weekday = (ymd) => new Date(`${ymd}T12:00:00Z`).getUTCDay()
export const isSunday = (ymd) => weekday(ymd) === 0
/** The seven dates, Monday first, of the week a date is in. */
export function weekOf(ymd) {
  const monday = addDays(ymd, -((weekday(ymd) + 6) % 7))
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index))
}
/** The dates of a month ("2026-12"), and how many weekdays come before the first when weeks start on Sunday. */
export function monthOf(month) {
  const [year, number_] = month.split('-').map(Number)
  const length = new Date(Date.UTC(year, number_, 0)).getUTCDate()
  return { before: weekday(`${month}-01`), days: Array.from({ length }, (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`) }
}
export const moveMonth = (month, by) => {
  const date = new Date(`${month}-15T12:00:00Z`)
  date.setUTCMonth(date.getUTCMonth() + by)
  return date.toISOString().slice(0, 7)
}
export const words = (ymd, options) => new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' })

/** Why nobody can book on a date, or ''. As on the server, the newest closure of a date gives the reason. */
export function closedOn(ymd, notices) {
  const closures = (notices ?? []).filter((notice) => notice.type === 'unavailable' && notice.date === ymd)
  return closures.sort((a, b) => Number(b.id) - Number(a.id))[0]?.message ?? (isSunday(ymd) ? 'Closed' : '')
}

const plain = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
export function findVisit(visit, search) {
  const text = plain([visitor(visit), visit.user_email, visit.reason, visit.official_name_snapshot].join(' '))
  return plain(search).split(/\s+/).filter(Boolean).every((word) => text.includes(word))
}

/** Every visit on record, earliest first, so that counts, searches and any week are complete. */
export async function loadVisits(signal) {
  const { rows } = await pages(async (page) => {
    const data = await read('/appointments', { page, page_size: PAGE }, signal)
    return { rows: list(data.items), total: number(data.total) }
  })
  return [...new Map(rows.map((row) => [row.id, { ...row, date: String(row.appointment_date).slice(0, 10) }])).values()]
    .sort((a, b) => `${a.date} ${a.start_time}`.localeCompare(`${b.date} ${b.start_time}`) || Number(a.id) - Number(b.id))
}

export const loadNotices = (signal) => read('/appointment/announcements', undefined, signal)
  .then((data) => list(data.announcements).map((notice) => ({ ...notice, date: String(notice.date).slice(0, 10) })))
/** Those who take visits now, for booking. */
export const loadHosts = (signal) => read('/appointment/officials', undefined, signal).then((data) => list(data.officials))
export const loadOfficials = (signal) => read('/admin/officials', undefined, signal).then((data) => list(data.officials))
export const loadAvailability = (date, signal) => read('/appointment/availability', { date }, signal).then((data) => {
  if (data.date !== date) throw new Error('The server answered for another date.')
  return { ...data, slots: list(data.slots) }
})

export const changeVisit = (visit, status, reason) => send('/appointment/update-status', appointmentStatusPayload(visit, status, reason))
export const bookVisit = (body) => send('/appointment/walk-in', body).then((data) => {
  if (!data?.appointment?.appointment_date) throw new Error('The visit was sent, but the server’s answer could not be read. Look in the calendar before booking again.')
  return data
})
