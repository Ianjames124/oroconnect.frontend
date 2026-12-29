/** Loading, naming and changing residents, for the Masterlist and Linked accounts. */
import api from '../../api/axios.js'
import { saveCsv } from '../../admin-ui/csv.js'
import { manilaNow, shortDate } from '../../admin-ui/format.js'
import { fileProblem, list, number, PAGE, pages, read, send } from '../../admin-ui/serverData.js'
import { nameFound } from '../../admin-ui/nameSearch.js'
import { buildResidentUpdate } from './residentUpdatePayload.js'

/** status: [label, tone, icon] */
export const MASTERLIST_STATUS = {
  active: ['Active', 'k', 'check'], inactive: ['Inactive'], moved_out: ['Moved out'], deceased: ['Deceased'],
}
export const ACCOUNT_STATUS = {
  verified: ['Verified', 'k', 'check'], pending: ['Waiting for ID check', 'w', 'clock'],
  rejected: ['Rejected', 'x', 'x'], suspended: ['Suspended', 'x', 'alert'],
}

export const nameOf = (resident) => resident.display_name || resident.account_name || 'Unnamed resident'
export const fullName = (person) => [person?.first_name, person?.middle_name, person?.last_name, person?.suffix].filter(Boolean).join(' ')
export const statusOf = (resident) => String(resident.masterlist_status ?? 'active').toLowerCase().trim()

export function purokOf(purok) {
  const text = String(purok ?? '').trim()
  return /^\d/.test(text) ? `Purok ${text}` : text
}

/** 09175550180 is easier to read out loud as 0917 555 0180. */
export const phone = (value) => {
  const text = String(value ?? '').trim()
  return /^09\d{9}$/.test(text) ? `${text.slice(0, 4)} ${text.slice(4, 7)} ${text.slice(7)}` : text
}

export const birthDate = (value) => (value && shortDate(value) ? `${shortDate(value)}, ${String(value).slice(0, 4)}` : value || '')

const plain = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
/** Every word must be somewhere: in the name (see nameFound) or, as typed, in the other details. */
export function findResident(resident, search) {
  const name = nameOf(resident)
  const text = plain([name, resident.account_email, resident.contact_number, resident.account_phone, resident.address, purokOf(resident.purok), resident.resident_code].join(' '))
  const digits = search.replace(/[\s-]/g, '')
  return nameFound(name, search) || search.split(/\s+/).filter(Boolean).every((word) => text.includes(plain(word)) || nameFound(name, word))
    || (/^\d{4,}$/.test(digits) && [resident.contact_number, resident.account_phone].some((number) => String(number ?? '').replace(/\D/g, '').includes(digits)))
}

/** Every resident on record, so that counts and searches cover the whole masterlist. */
export async function loadResidents(params, signal) {
  const { rows } = await pages(async (page) => {
    const data = await read('/residents', { ...params, page, page_size: PAGE }, signal)
    return { rows: list(data.residents), total: number(data.total) }
  })
  // Someone added while the pages were read can move a person onto two of them.
  return [...new Map(rows.map((row) => [row.id, row])).values()]
}

export async function loadResident(id, signal) {
  const { resident } = await read(`/resident/${id}`, undefined, signal)
  if (String(resident?.id) !== String(id)) throw new Error('The server sent another resident’s record.')
  return resident
}

export const createResident = (form, duplicateReason) => send('/admin/resident/create', {
  ...form, allow_duplicate: Boolean(duplicateReason), ...(duplicateReason ? { duplicate_reason: duplicateReason } : {}),
})
export const updateResident = (resident, form) => send('/admin/resident/update', buildResidentUpdate(resident, form))
export const changeStatus = (resident, status, reason) => send('/admin/resident/status', {
  id: resident.id, masterlist_status: status, reason, update_token: resident.update_token,
})

/** Saves the server's list of active residents as a file. Returns how many are in it, when the server says so. */
export async function downloadMasterlist() {
  let response
  try {
    response = await api.get('/admin/masterlist/export', { responseType: 'blob' })
  } catch (error) {
    throw new Error(await fileProblem(error, 'The list could not be downloaded.'), { cause: error })
  }
  saveCsv(`masterlist-${manilaNow().date}`, response.data)
  return response.headers?.['x-oroconnect-row-count'] ?? null
}
