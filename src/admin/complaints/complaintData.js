/** Loading, naming and changing complaints. */
import api from '../../api/axios.js'
import { manilaDay } from '../../admin-ui/format.js'
import { fileProblem, list, number, PAGE, pages, problem, read, send } from '../../admin-ui/serverData.js'
import { complaintMutation } from '../../utils/complaintWorkflow.js'

/** status: [label, tone, icon] */
export const COMPLAINT_STATUS = {
  received: ['Received', 'w', 'clock'], under_review: ['Under review', 'a', 'search'], in_progress: ['In progress', 'a', 'undo'],
  resolved: ['Resolved', 'k', 'check'], closed: ['Closed', '', 'check'], rejected: ['Rejected', 'x', 'x'],
}
/** The list the server accepts when a complaint is filed. */
export const CATEGORIES = ['Infrastructure', 'Public Safety', 'Sanitation', 'Noise', 'Others']
export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const PHOTO_MAX = 4000000
/** The server keeps no more of the reason for closing. */
export const CLOSE_MAX = 32

/** "Pending" is what the previous system called a complaint nobody has handled yet. */
export const statusOf = (complaint) => {
  const status = String(complaint?.status ?? '').toLowerCase().trim()
  return status === 'pending' ? 'received' : status
}
export const filer = (complaint) => complaint.resident_name || complaint.user_name || 'Unknown resident'

/** The stages to draw, and how many are behind it. A complaint can be closed without being resolved. */
export function stagesOf(complaint) {
  const status = statusOf(complaint)
  if (status === 'closed') return complaint.resolution ? ['received', 'under_review', 'in_progress', 'resolved', 'closed'] : ['received', 'closed']
  return ['received', 'under_review', 'in_progress', 'resolved']
}

export function findComplaint(complaint, search) {
  const text = [complaint.id, filer(complaint), complaint.user_name, complaint.user_email, complaint.category, complaint.subject, complaint.complaint_text].join(' ').toLowerCase()
  return search.toLowerCase().split(/\s+/).filter(Boolean).every((word) => text.includes(word))
}

/** Every complaint on record, newest first, so that counts and searches cover all of them. */
export async function loadComplaints(signal) {
  const { rows } = await pages(async (page) => {
    const data = await read('/complaints', { page, page_size: PAGE }, signal)
    return { rows: list(data.items), total: number(data.total) }
  })
  // One filed while the pages were read can move another onto two of them.
  return [...new Map(rows.map((row) => [row.id, { ...row, day: manilaDay(row.created_at) }])).values()]
}

export async function loadPhoto(id, signal) {
  let data
  try {
    ({ data } = await api.get(`/complaint/image/${id}`, { responseType: 'blob', signal }))
  } catch (error) {
    throw new Error(await fileProblem(error, 'The photo could not be loaded.'), { cause: error })
  }
  if (!PHOTO_TYPES.includes(String(data?.type).split(';')[0])) throw new Error('The photo could not be read.')
  return data
}

export const reply = (complaint, text) => send('/complaint/respond', complaintMutation(complaint, 'response', text))
export const move = (complaint, status, extra) => send('/complaint/update-status', complaintMutation(complaint, 'status', status, extra))
export const resolve = (complaint, resolution) => move(complaint, 'resolved', { resolution })
export const close = (complaint, closureReason) => move(complaint, 'closed', { closureReason })

/** Two steps on the server. When only the first one worked, the error says so and carries `replied`. */
export async function replyAndStart(complaint, text) {
  const answer = await reply(complaint, text)
  try {
    return await move(answer.complaint, 'in_progress')
  } catch (failure) {
    throw Object.assign(new Error(`The reply was sent, but the complaint did not move to In progress. ${problem(failure)}`), { replied: true })
  }
}

/** A complaint told at the counter. The resident gets no notice of it. */
export async function fileComplaint({ resident, category, subject, text, photo }) {
  const form = new FormData()
  form.append('user_id', String(resident.user_id))
  form.append('category', category)
  if (subject) form.append('subject', subject)
  form.append('complaint_text', text)
  if (photo) form.append('image', photo)
  const { data } = await api.post('/admin/complaint/create', form, { headers: { 'Content-Type': 'multipart/form-data' } })
  if (data?.success !== true || !data.data?.complaint) throw new Error(data?.message || 'The server sent an answer that could not be read.')
  return data.data.complaint
}
