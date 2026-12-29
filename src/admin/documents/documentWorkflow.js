/** The rules of a document request: its stages, what comes next, its fee, and how it is described. */
export const DOCUMENT_STATUSES = ['pending', 'approved', 'rejected', 'in_progress', 'ready_for_pickup', 'released']

/** The stages in order. A new request starts in progress by itself; "approved" (Accepted) only exists on older ones. */
const STAGES = ['approved', 'in_progress', 'ready_for_pickup', 'released']

/** The stages to show: Accepted only while an older request still waits there. */
export const stagesFrom = (waiting) => (waiting ? STAGES : STAGES.slice(1))

/** status: [label, tone, icon]. "Pending", "Accepted" and "Rejected" only exist on older records. */
export const REQUEST_STATUS = {
  pending: ['Pending', 'w', 'clock'], approved: ['Accepted', 'w', 'clock'], in_progress: ['In progress', 'a', 'edit'],
  ready_for_pickup: ['Ready for pickup', 'k', 'check'], released: ['Released', '', 'check'], rejected: ['Rejected', 'x', 'x'],
}

export const PAYMENT = { paid: ['Paid', 'k', 'check'], unpaid: ['Unpaid', 'w', 'clock'], free: ['Free', ''], none: ['No fee set', ''] }

// Requests only move forward, one stage at a time; the server refuses anything else.
const NEXT = {
  pending: { to: 'approved', verb: 'Accept' },
  approved: { to: 'in_progress', verb: 'Start' },
  in_progress: { to: 'ready_for_pickup', verb: 'Mark ready' },
  ready_for_pickup: { to: 'released', verb: 'Release' },
}
export const nextStage = (request) => NEXT[request.status] ?? null

export const requester = (request) => request.resident_name || request.user_name || 'Resident'

const SHORT = { 'barangay business clearance': 'Business Clearance', 'barangay certification': 'Certification', 'certificate of indigency': 'Indigency' }
export const shortType = (name) => SHORT[String(name ?? '').toLowerCase()] ?? name

/** 15000 is "₱150", 12345 is "₱123.45", 0 is "Free". */
export function peso(centavos) {
  if (centavos === null || centavos === undefined) return 'Not set'
  const amount = Number(centavos) / 100
  if (amount === 0) return 'Free'
  return `₱${amount.toLocaleString('en-PH', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })}`
}

/** 'paid', 'unpaid', 'free' or 'none'; null while the fee is not known. */
export function paymentOf(request) {
  if (request.receipt_number) return 'paid'
  if (request.amount_centavos === undefined) return null
  if (request.amount_centavos === null) return 'none'
  return Number(request.amount_centavos) > 0 ? 'unpaid' : 'free'
}

/** A receipt can be recorded once the request is accepted. */
export const canPay = (request) => paymentOf(request) === 'unpaid' && !['pending', 'rejected'].includes(request.status)

/** Whether someone typed the fee ("70", "₱70.00") where the printed receipt's number belongs. "0070" is a number on a receipt. */
export function isJustTheFee(text, centavos) {
  const amount = /^(?:₱|php|p)?\s*([1-9][\d,]*(?:\.\d{1,2})?)$/i.exec(String(text).trim())
  return Boolean(amount) && Math.round(Number(amount[1].replaceAll(',', '')) * 100) === Number(centavos)
}

const words = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)

/** Every search word must begin a word of the name, number, purpose, document, email, resident code or receipt. */
export function matches(request, search) {
  const text = words(['request', request.id, requester(request), request.purpose, request.document_type,
    request.user_email, request.resident_code, request.receipt_number].join(' '))
  return words(search).every((word) => text.some((other) => other.startsWith(word)))
}

/** The body of a status change. A note already on the request is kept unless a new one is given: the server overwrites it. */
export function statusMutation(request, mode, status = '', notes = request?.admin_notes ?? '') {
  if (!DOCUMENT_STATUSES.includes(request?.status)) throw new Error('Reload the document request before deciding.')
  const body = { expected_status: request.status, admin_notes: notes }
  if (mode === 'status') {
    if (!DOCUMENT_STATUSES.includes(status)) throw new Error('Unsupported document status.')
    body.status = status
  }
  return body
}

// A request identifier, never an authorization credential.
export function documentRequestKey() {
  return globalThis.crypto?.randomUUID?.() ?? `doc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`
}

/** What to open for a move: releasing an unpaid document needs its payment first. */
export const ask = (request, to) => (to === 'released' && paymentOf(request) === 'unpaid'
  ? { payment: { request, release: true } }
  : { decision: { request, to } })
