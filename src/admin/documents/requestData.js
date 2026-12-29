/** Loading and changing document requests, for the Request board and Payments. */
import { list, number, PAGE, pages, read, send } from '../../admin-ui/serverData.js'
import { statusMutation } from './documentWorkflow.js'

/** The newest requests loaded at first, and how many more each time older ones are asked for. */
export const STEP = 500
const OPEN = ['pending', 'approved', 'in_progress', 'ready_for_pickup']

const requestPage = (status, signal) => async (page) => {
  const data = await read('/admin/documents/queue', { status, page, per_page: PAGE }, signal)
  return { rows: list(data.requests), counts: data.counts, total: number(data.counts?.[status]) }
}

const feePage = (status, signal) => async (page) => {
  const data = await read('/documents', { status, page, page_size: PAGE }, signal)
  return { rows: list(data.items), total: number(data.total) }
}

const known = (promise) => promise.then(({ rows }) => rows, () => null)

/**
 * { rows, counts, total, complete, feesFailed }, newest first.
 * The queue knows the residents' names and the other list knows the fees, so both are read and joined.
 * When there are more than `limit` requests, every one still being worked on is loaded as well,
 * so an old request can never be missing from the board.
 */
export async function loadRequests(limit, signal) {
  const [recent, recentFees] = await Promise.all([pages(requestPage('all', signal), limit), known(pages(feePage(undefined, signal), limit))])
  const complete = recent.total <= limit
  const rows = [...recent.rows]
  const fees = [recentFees]
  if (!complete) {
    const [open, ready, ...more] = await Promise.all([
      pages(requestPage('queue', signal)), pages(requestPage('ready_for_pickup', signal)),
      ...OPEN.map((status) => known(pages(feePage(status, signal)))),
    ])
    rows.push(...open.rows, ...ready.rows)
    fees.push(...more)
  }
  const fee = new Map(fees.flatMap((part) => part ?? []).map((row) => [Number(row.id), row]))
  const joined = new Map(rows.map((row) => {
    const { amount_centavos, receipt_number } = fee.get(Number(row.id)) ?? {}
    return [Number(row.id), { ...row, amount_centavos, receipt_number }]
  }))
  return { rows: [...joined.values()], counts: recent.counts, total: recent.total, complete, feesFailed: fees.includes(null) }
}

/** Moves a request to its next stage. */
export function decide(request, to, notes) {
  const mode = to === 'approved' ? 'approve' : 'status'
  const body = statusMutation(request, mode, to, notes)
  return send(`/admin/documents/${request.id}/${mode === 'status' ? 'update-status' : mode}`, body)
}

async function sha256Hex(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Records a payment. The server gives the receipt its number; sending the same reference again is safe. */
export async function recordPayment(request, reference) {
  const receipt = await send('/admin/document-request/receipt', {
    request_id: request.id, payment_ref: reference, evidence_sha256: await sha256Hex(reference),
  })
  return receipt.receipt_number
}
