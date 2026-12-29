import { useCallback, useRef, useState } from 'react'
import api from '../api/axios.js'
import { manilaNow } from './format.js'
import { usePolling } from './polling.js'

const whole = (value) => (Number.isSafeInteger(Number(value)) && value !== null && value !== '' && Number(value) >= 0 ? Number(value) : null)

async function read(url, params, signal, pick) {
  const { data } = await api.get(url, { params, signal })
  return data?.success === true && data.data ? pick(data.data) : null
}

/** How many things wait for staff. Each number stands alone: one failure hides only that number. */
const SOURCES = {
  // Work to do on the board: in progress, plus older pending and accepted requests.
  documents: (signal) => read('/admin/documents/queue', { status: 'queue', page: 1, per_page: 1 }, signal, (data) => whole(data.counts?.queue)),
  // Finished papers with a fee and no receipt yet. Beyond 100 the total is unknown, so no number is shown.
  payments: (signal) => read('/documents', { status: 'ready_for_pickup', page_size: 100 }, signal, (data) =>
    Array.isArray(data.items) && data.items.length >= Number(data.total ?? Infinity)
      ? data.items.filter((row) => Number(row.amount_centavos) > 0 && !row.receipt_number).length
      : null),
  verification: (signal) => read('/face/queue', { page_size: 1 }, signal, (data) => whole(data.total)),
  // Confirmed visits still to come today.
  appointments: (signal) => {
    const now = manilaNow()
    return read('/appointments', { from: now.date, to: now.date, status: 'approved', page_size: 100 }, signal, (data) =>
      Array.isArray(data.items) ? data.items.filter((row) => String(row.end_time ?? '').slice(0, 5) > now.time).length : null)
  },
  complaints: (signal) => read('/complaints', { status: 'received', page_size: 1 }, signal, (data) => whole(data.total)),
}

const EMPTY = Object.fromEntries(Object.keys(SOURCES).map((key) => [key, null]))

export function useCounts() {
  const [counts, setCounts] = useState(EMPTY)
  const latest = useRef(0)
  const refresh = useCallback(async (signal) => {
    const id = ++latest.current
    const keys = Object.keys(SOURCES)
    const results = await Promise.allSettled(keys.map((key) => SOURCES[key](signal)))
    if (signal?.aborted || id !== latest.current) return
    setCounts(Object.fromEntries(keys.map((key, index) => [key, results[index].status === 'fulfilled' ? results[index].value : null])))
  }, [])
  usePolling(refresh, 120000, true)
  return { counts, refresh }
}
