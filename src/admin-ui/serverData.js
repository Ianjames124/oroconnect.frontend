/** Reading the server's { success, message, data } answers. An answer in another shape is a failure, never "nothing here". */
import api from '../api/axios.js'

const UNREADABLE = 'The server sent an answer that could not be read.'

export async function read(url, params, signal) {
  const { data } = await api.get(url, { params, signal })
  if (data?.success !== true || !data.data) throw new Error(data?.message || UNREADABLE)
  return data.data
}

export async function send(url, body) {
  const { data } = await api.post(url, body)
  if (data?.success !== true) throw new Error(data?.message || UNREADABLE)
  return data.data
}

export const list = (value) => {
  if (!Array.isArray(value)) throw new Error(UNREADABLE)
  return value
}

/** Every row of a list the server sends a page at a time (or the first `limit`), three pages at once. */
export const PAGE = 100
export async function pages(fetchPage, limit = Infinity) {
  const first = await fetchPage(1)
  const last = Math.ceil(Math.min(first.total, limit) / PAGE)
  const rows = [...first.rows]
  for (let page = 2; page <= last; page += 3) {
    const more = await Promise.all([page, page + 1, page + 2].filter((n) => n <= last).map(fetchPage))
    rows.push(...more.flatMap((next) => next.rows))
  }
  return { ...first, rows }
}

export const number = (value) => {
  const result = Number(value)
  if (value === null || value === undefined || value === '' || !Number.isFinite(result)) throw new Error(UNREADABLE)
  return result
}

/** The server's own words when it answered; otherwise a plain explanation. */
export const problem = (error) =>
  error?.response?.data?.message
  || (error?.isAxiosError ? '' : error?.message)
  || 'The server did not answer. Check the internet connection, then try again.'

/** The same for a file: when a download fails, the server's words arrive inside the file. */
export async function fileProblem(error, fallback = 'The file could not be loaded.') {
  const { data, headers } = error?.response ?? {}
  if (!(data instanceof Blob)) return problem(error)
  if (!String(headers?.['content-type'] ?? '').includes('application/json')) return fallback
  try {
    const answer = JSON.parse(await data.text())
    const missing = Array.isArray(answer.data?.missing_fields) ? answer.data.missing_fields.join(', ') : ''
    return missing ? `${answer.message || fallback} Missing: ${missing}.` : answer.message || fallback
  } catch {
    return fallback
  }
}
