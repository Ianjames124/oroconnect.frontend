// Statuses staff may move a complaint to (existing lifecycle: received -> under_review -> in_progress -> resolved -> closed).
export const COMPLAINT_TARGETS = ['under_review', 'in_progress', 'resolved', 'closed']

export function complaintMutation(row, kind, value, extra = {}) {
  if (!row?.id || !/^[a-f0-9]{64}$/.test(row.revision || '')) throw new Error('Reload this complaint before saving.')
  const body = { id: row.id, expected_revision: row.revision }
  if (kind === 'status') {
    if (!COMPLAINT_TARGETS.includes(value)) throw new Error('Unsupported complaint status.')
    body.status = value
    if (value === 'resolved') {
      const resolution = String(extra.resolution ?? '').trim()
      if (!resolution) throw new Error('Describe how the complaint was resolved.')
      body.resolution = resolution
    }
    if (value === 'closed') {
      const reason = String(extra.closureReason ?? '').trim()
      if (!reason) throw new Error('Enter a closure reason (up to 32 characters).')
      body.closure_reason = reason.slice(0, 32)
    }
  } else {
    if (typeof value !== 'string' || !value.trim() || value.length > 5000) throw new Error('Enter a response of at most 5000 characters.')
    body.response = value.trim()
  }
  return body
}
