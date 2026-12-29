/** Loading, naming and sending again text messages. The server hides most of every number. */
import { capital } from '../../admin-ui/format.js'
import { list, number, read, send } from '../../admin-ui/serverData.js'

export const SMS_PAGE = 15

/** [label, tone, icon] */
const STATUS = {
  pending: ['Waiting', 'w', 'clock'], processing: ['Sending', 'a', 'clock'], accepted: ['Accepted', 'a', 'check'], delivered: ['Delivered', 'k', 'check'],
  failed: ['Failed', 'x', 'x'], unknown: ['Not certain', 'w', 'alert'], cancelled: ['Not needed', '', 'x'],
}
export const smsResult = (row) => STATUS[row.status] ?? [capital(String(row.status || 'unknown'))]

const KIND = {
  registration_approved: 'Registration approved', registration_rejected: 'Registration not approved', appointment_approved: 'Appointment approved',
  appointment_rejected: 'Appointment rejected', appointment_cancelled: 'Appointment cancelled', appointment_reminder: 'Appointment reminder',
  document_approved: 'Document request approved', document_ready: 'Document ready', complaint_received: 'Complaint received', complaint_response: 'Complaint reply',
  complaint_status: 'Complaint update', complaint_resolved: 'Complaint resolved', complaint_closed: 'Complaint closed', test: 'Test message',
}
export const smsKind = (row) => KIND[row.notification_type] ?? capital(String(row.notification_type ?? '').replaceAll('_', ' '))

const REASON = {
  invalid_number: 'The mobile number is not valid', not_allowed: 'Not on this server’s list of test numbers', insufficient_credits: 'No SMS credits left',
  invalid_api_key: 'Semaphore refused the account key', invalid_sender_name: 'Semaphore has not approved the sender name', rate_limited: 'Semaphore asked to slow down',
  provider_unreachable: 'Semaphore could not be reached', network_failed: 'The mobile network rejected it', expired: 'It could not be sent within a day',
  timeout: 'Semaphore did not answer in time', connection_lost: 'The connection was lost while sending', interrupted: 'The server stopped while sending',
  provider_error: 'Semaphore had a problem', unclear_answer: 'Semaphore’s answer was not clear', refused: 'Semaphore refused it', not_needed: 'The appointment is no longer upcoming',
}
/** The server writes "code: detail". */
export const smsReason = (row) => (row.error ? REASON[String(row.error).split(':', 1)[0]] ?? 'Semaphore refused it' : '')

/** `filters`: { status, type } */
export async function loadSms(filters, page, signal) {
  const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value))
  const data = await read('/notifications/sms', { ...params, page, limit: SMS_PAGE }, signal)
  const totals = Object.fromEntries(['total', 'pending', 'processing', 'accepted', 'delivered', 'failed', 'unknown'].map((name) => [name, number(data.totals?.[name])]))
  return { rows: list(data.messages), total: number(data.pagination?.total), totals }
}

export async function loadSmsStatus(signal) {
  const { sms } = await read('/notifications/sms/status', undefined, signal)
  if (typeof sms?.enabled !== 'boolean') throw new Error('The server sent an answer that could not be read.')
  return sms
}

/** What an administrator should know before relying on SMS, most serious first; null when all is well. */
export function smsWarning(status) {
  if (!status.enabled) return ['w', 'SMS is switched off on this server. Nothing is queued or sent. Residents still get their notices in the app.']
  const { account, worker } = status
  if (/^invalid_api_key/.test(account?.error ?? '')) return ['x', 'Semaphore refused the account key, so no text message can be sent. Check SMS_API_KEY on the server.']
  if (account?.credits != null && account.credits < 1) return ['x', 'There are no SMS credits left. Add credits in Semaphore, then send the failed messages again.']
  if (account?.sender_approved === false) return ['x', `Semaphore has not approved the sender name ${account.sender_name}, so messages will be refused.`]
  if (!worker?.running || worker.last_error) return ['w', worker?.last_error || 'This server is not sending messages right now. Waiting messages go out when it is.']
  if (account?.error) return ['w', 'Semaphore did not answer, so the credits and the sender name could not be checked.']
  if (account?.credits != null && account.credits < 50) return ['w', `Only ${account.credits} SMS credits are left.`]
  if (status.only_to) return ['w', `Testing: this server sends only to ${status.only_to} allowed ${status.only_to === 1 ? 'number' : 'numbers'}.`]
  return null
}

export const resendSms = (id, uncertain) => send('/notifications/sms/retry', { id, ...(uncertain ? { confirm_uncertain: true } : {}) })
