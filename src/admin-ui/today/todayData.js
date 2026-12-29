/** Everything the Today page asks the server for. Each load stands alone, so one failure hides one part. */
import { addDays, manilaDay } from '../format.js'
import { list, number, read } from '../serverData.js'
import { toHour } from './sky.js'

const PAGE = 100
const MAX_PAGES = 50

export async function loadVisits(date, signal) {
  const data = await read('/appointments', { from: date, to: date, page: 1, page_size: PAGE }, signal)
  return list(data.items)
    .filter((visit) => !['cancelled', 'rejected'].includes(visit.status) && toHour(visit.start_time) !== null)
    .sort((a, b) => String(a.start_time).localeCompare(String(b.start_time)))
}

export async function loadHours(date, signal) {
  const { settings } = await read('/appointment/availability', { date }, signal)
  return {
    open: settings.start_working_time,
    close: settings.end_working_time,
    closed: Boolean(settings.is_unavailable),
    note: settings.unavailable_note || '',
  }
}

/** Lists come newest first; this returns the `count` oldest and the total. */
async function oldest(fetchPage, count) {
  const first = await fetchPage(1)
  const last = Math.ceil(first.total / PAGE)
  const rows = last > 1 ? (await fetchPage(last)).rows : first.rows
  return { rows: rows.slice(-count).reverse(), total: first.total }
}

const requestPage = (status, signal) => async (page) => {
  const data = await read('/admin/documents/queue', { status, page, per_page: PAGE }, signal)
  return { rows: list(data.requests), total: number(data.counts?.[status]) }
}

const itemPage = (url, params, signal) => async (page) => {
  const data = await read(url, { ...params, page, page_size: PAGE }, signal)
  return { rows: list(data.items), total: number(data.total) }
}

/** What waits for staff. `failed` names the parts that could not be read. */
export async function loadTodo(today, signal) {
  const parts = {
    checks: async () => {
      const data = await read('/face/queue', { page: 1, page_size: 2 }, signal)
      return { rows: list(data.items).slice(0, 2), total: number(data.total) }
    },
    // In progress, plus older requests still waiting as pending or accepted.
    requests: () => oldest(requestPage('queue', signal), 3),
    complaints: () => oldest(itemPage('/complaints', { status: 'received' }, signal), 2),
    visits: () => oldest(itemPage('/appointments', { status: 'pending', from: today }, signal), 1),
  }
  const names = { checks: 'ID checks', requests: 'document requests', complaints: 'complaints', visits: 'visits to confirm' }
  const keys = Object.keys(parts)
  const results = await Promise.allSettled(keys.map((key) => parts[key]()))
  if (results.every((result) => result.status === 'rejected')) throw results[0].reason
  return {
    ...Object.fromEntries(keys.map((key, index) => [key, results[index].status === 'fulfilled' ? results[index].value : null])),
    failed: keys.filter((_, index) => results[index].status === 'rejected').map((key) => names[key]),
  }
}

export async function loadRequests(signal) {
  const data = await read('/admin/documents/queue', { status: 'all', page: 1, per_page: 6 }, signal)
  const counts = Object.fromEntries(['all', 'pending', 'approved', 'in_progress', 'ready_for_pickup', 'released', 'rejected']
    .map((key) => [key, number(data.counts?.[key])]))
  return { counts, latest: list(data.requests).slice(0, 6) }
}

export async function loadAnnouncements(signal) {
  const data = await read('/admin/announcements', undefined, signal)
  return list(data.announcements)
    .filter((item) => Number(item.is_active ?? 1) === 1)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
}

/** Totals; one that fails stays null and shows as a dash. */
export async function loadTotals(signal) {
  const total = (url, params) => read(url, { ...params, page: 1, page_size: 1 }, signal).then((data) => number(data.total))
  const results = await Promise.allSettled([
    total('/residents'),
    total('/residents', { linked: true }),
    total('/residents', { linked: true, verification_status: 'verified' }),
    total('/appointments'),
    total('/appointments', { status: 'approved' }),
    read('/complaints', { page: 1, page_size: 1 }, signal).then((data) => {
      const of = (...keys) => keys.reduce((sum, key) => sum + Number(data.counts?.[key] ?? 0), 0)
      if (!data.counts) throw new Error('No counts')
      return { all: Object.values(data.counts).reduce((sum, value) => sum + Number(value), 0), fresh: of('received', 'pending'), handled: of('under_review', 'in_progress'), done: of('resolved', 'closed') }
    }),
  ])
  const [residents, linked, verified, visits, confirmed, complaints] = results.map((result) => (result.status === 'fulfilled' ? result.value : null))
  return { residents, linked, verified, visits, confirmed, complaints, failed: results.some((result) => result.status === 'rejected') }
}

/** Reads a newest-first list back to the first wanted day. */
export async function since(from, fetchPage) {
  const rows = []
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const next = await fetchPage(page)
    rows.push(...next.rows)
    const reached = !next.rows.length || rows.length >= next.total
    if (reached || (from && manilaDay(next.rows.at(-1).created_at) < from)) return rows
  }
  throw new Error('There are too many records to count here. Choose fewer days.')
}

/**
 * New records per Manila day, counted from their own creation time. The server's daily report
 * cannot be used: its days start at 8 AM Manila time.
 */
export async function loadTrend(days, today, signal) {
  const labels = Array.from({ length: days }, (_, index) => addDays(today, index - days + 1))
  const from = labels[0]
  const lists = await Promise.all([
    since(from, requestPage('all', signal)),
    // Sorted by visit date. A visit is never booked for a past date, so this covers every new booking.
    since(null, itemPage('/appointments', { from }, signal)),
    since(from, itemPage('/complaints', {}, signal)),
  ])
  const [documents, appointments, complaints] = lists.map((rows) => {
    const count = new Map(labels.map((day) => [day, 0]))
    for (const row of rows) {
      const day = manilaDay(row.created_at)
      if (count.has(day)) count.set(day, count.get(day) + 1)
    }
    return labels.map((day) => count.get(day))
  })
  return { days: labels, documents, appointments, complaints }
}
