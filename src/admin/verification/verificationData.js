/** Loading and deciding ID checks, automatic approvals and suggested details. */
import api from '../../api/axios.js'
import { shortDate } from '../../admin-ui/format.js'
import { nameFound } from '../../admin-ui/nameSearch.js'
import { fileProblem, list, number, PAGE, pages, read, send } from '../../admin-ui/serverData.js'
import { birthDate, fullName, MASTERLIST_STATUS, phone, purokOf } from '../residents/residentData.js'

/** stage: [label, tone, icon] */
export const STAGE = {
  pending: ['Pending', 'w', 'clock'], under_review: ['Under review', 'a', 'search'],
  manually_approved: ['Approved', 'k', 'check'], verified: ['Approved with a code', 'k', 'check'], auto_approved: ['Approved by name only', 'a', 'check'],
  manually_rejected: ['Rejected', 'x', 'x'], failed: ['Failed', 'x', 'alert'],
}
export const RISK = { low_risk: ['Low risk', 'k', 'check'], medium_risk: ['Medium risk', 'w', 'alert'], high_risk: ['High risk', 'x', 'alert'] }
export const ID_NAMES = { national_id: 'PhilSys National ID', drivers_license: 'Driver’s license', postal_id: 'Postal ID' }
const MATCH = {
  possible_match: 'One masterlist record has the same name.',
  no_match: 'No masterlist record has this name.',
  ambiguous_match: 'More than one masterlist record has this name. Choose the right one when you approve.',
  already_linked: 'The matching masterlist record already belongs to another account.',
  similar_name: 'A masterlist record has a similar name. Compare them before you decide.',
  conflicting_identity: 'A masterlist record has almost the same details, but something important differs. Compare them before you decide.',
  unique_match_linked: 'Linked to the masterlist record with this name.',
  administrator_confirmed: 'Staff chose the masterlist record.',
  not_on_masterlist: 'Staff approved this person as not on the masterlist.',
  verification_code_matched: 'Linked to the masterlist record the barangay code was given for.',
}
const PARTS = { first_name: 'first name', middle_name: 'middle name', last_name: 'last name', suffix: 'suffix', birthdate: 'birth date', name: 'name' }
const HOW = { similar: 'is written differently', missing: 'is missing or shortened on one side', misplaced: 'is typed in different boxes', different: 'is different' }

/** What differs between the resident and one record, as the server found it: "the middle name is different and …". Or ''. */
export function differencesOf(record) {
  const parts = (record?.differences ?? []).filter(({ field, kind }) => PARTS[field] && HOW[kind]).map(({ field, kind }) => `the ${PARTS[field]} ${HOW[kind]}`)
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] ?? ''
}
/** Records made from a registration are not on the barangay's official list. Older answers held official ones only. */
export const isOfficial = (record) => record.official !== false
const statusWord = (record) => (MASTERLIST_STATUS[record.masterlist_status ?? 'active']?.[0] ?? String(record.masterlist_status)).toLowerCase()
/** What the masterlist check found, in words that say which detail to look at. */
export function matchText({ verification: log, candidates: all = [] }) {
  const status = log.masterlist_match_status
  const candidates = all.filter(isOfficial)
  if (status === 'possible_match' && all.filter(sameName).length > 1) return 'More than one record has this name. Compare them before you decide.'
  if (status === 'no_match' && all.length && !candidates.length) return 'No official masterlist record has this name, but someone approved before as not on the masterlist has it or a similar one. Compare them before you decide.'
  // The records are looked up again each time, so one may have been added since this was sent.
  if (['similar_name', 'conflicting_identity', 'no_match'].includes(status) && candidates.length) {
    if (candidates.length > 1 && !candidates.some(sameName)) return `${candidates.length} masterlist records have a similar name. Compare them before you decide.`
    const record = candidates.find(sameName) ?? candidates[0]
    const what = differencesOf(record) || (!sameName(record) ? '' : record.linked ? 'it already belongs to another account' : statusWord(record) !== 'active' ? `it is marked as ${statusWord(record)}` : '')
    if (what) return `${sameName(record) ? 'A masterlist record has this name' : 'A masterlist record has a similar name'}, but ${what}. Compare them before you decide.`
  }
  return MATCH[status] ?? MATCH.no_match
}
/** Whether the server found the names to be the same, however they are formatted. Older answers do not say. */
export const sameName = (record) => (record.match ?? 'same') === 'same'
export const FIELD_NAMES = {
  birthdate: 'Birth date', place_of_birth: 'Place of birth', gender: 'Gender', civil_status: 'Civil status', nationality: 'Nationality',
  occupation: 'Occupation', house_no: 'House number', address: 'Address', contact_number: 'Mobile number', educational_attainment: 'Education',
  height: 'Height', weight: 'Weight', weight_unit: 'Weight unit', resident_code: 'Resident code',
}
export const fieldName = (field) => FIELD_NAMES[field] ?? String(field ?? '').replaceAll('_', ' ')
export const fieldValue = (field, value) => (field === 'birthdate' && shortDate(value) ? birthDate(value) : field === 'contact_number' ? phone(value) : String(value ?? ''))

export const isOpen = (log) => ['pending', 'under_review'].includes(log.verification_status)
export const personOf = (check) => check.submitted_name || check.user_name || check.user_email || 'Resident'

/** How long a decision took: 95 is "1 h 35 min". */
export function took(minutes) {
  if (minutes === null || minutes === undefined || !(Number(minutes) >= 0)) return ''
  const total = Math.round(Number(minutes))
  if (total < 1) return 'Under 1 min'
  if (total < 60) return `${total} min`
  if (total < 2880) return `${Math.floor(total / 60)} h${total % 60 ? ` ${total % 60} min` : ''}`
  return `${Math.round(total / 1440)} days`
}

/** `stage`: "open" is everything still to decide, "all" is every case. The most urgent come first. */
export async function loadQueue(stage, signal) {
  const { rows } = await pages(async (page) => {
    const data = await read('/face/queue', { status: stage === 'open' ? undefined : stage, page, page_size: PAGE }, signal)
    return { rows: list(data.items), total: number(data.total) }
  })
  return [...new Map(rows.map((row) => [row.id, row])).values()]
}

/** How many cases there are in each stage. */
export async function loadStageCounts(signal) {
  const stages = ['open', 'all', ...Object.keys(STAGE)]
  const totals = await Promise.all(stages.map((stage) => read('/face/queue', { status: stage === 'open' ? undefined : stage, page: 1, page_size: 1 }, signal).then((data) => number(data.total))))
  return Object.fromEntries(stages.map((stage, index) => [stage, totals[index]]))
}

export async function loadCase(id, signal) {
  const detail = await read(`/face/detail/${id}`, undefined, signal)
  if (String(detail.verification?.id) !== String(id)) throw new Error('The server sent another resident’s ID check.')
  return { ...detail, candidates: detail.candidates ?? [], review_logs: detail.review_logs ?? [] }
}

/** `kind`: "id-image" or "selfie". The photos are only sent to a signed-in administrator. */
export async function loadPhoto(id, kind, signal) {
  try {
    const { data } = await api.get(`/face/${kind}/${id}`, { responseType: 'blob', signal })
    return data
  } catch (error) {
    throw new Error(await fileProblem(error, 'The photo could not be loaded.'), { cause: error })
  }
}

export const beginReview = (log) => send('/face/review/begin', { verification_log_id: log.id })
/** Finds records by name or resident code. The server compares each with what this resident typed. */
export const searchRecords = (log, search, signal) => read('/face/review/records', { verification_log_id: log.id, search }, signal).then((data) => list(data.records))
/**
 * `record`: the record this person is, or null for "Not on the masterlist". `confirmed`: staff compared what differs.
 * `others`: the records that look alike and were compared before someone is approved as not on the masterlist.
 */
export const approve = (log, { record, confirmed = false, others = [] }, notes) => send('/face/review/approve', {
  verification_log_id: log.id, expected_status: log.verification_status,
  ...(record ? { resident_id: record.id, ...(confirmed ? { differences_confirmed: true } : {}) } : { create_resident: true, ...(others.length ? { other_people: others.map(({ id }) => id) } : {}) }),
  ...(notes ? { notes } : {}),
})
/** Whether staff must confirm that a record is the same person although something differs. */
export const needsConfirming = (record) => !sameName(record) || (record.differences ?? []).length > 0
/** How a record compares, as a short label: [text, tone, icon] */
export const likeness = (record) => {
  if (sameName(record)) return needsConfirming(record) ? ['Same name, other birth date', 'x', 'alert'] : ['Same name', 'k', 'check']
  return { possible: ['Similar name', 'w', 'alert'], conflict: ['Conflicting details', 'x', 'alert'], unknown: ['Nothing to compare', 'w', 'alert'] }[record.match] ?? ['Different name', 'x', 'alert']
}
/** What tells one record from another: number, birth date, purok, address, status, where it comes from and its account. */
export const recordFacts = (record) => [
  `Record ${record.id}`, record.birthdate ? `born ${birthDate(record.birthdate)}` : 'no birth date', purokOf(record.purok), record.address,
  statusWord(record), isOfficial(record) ? 'official' : 'not official', record.linked ? 'belongs to another account' : 'no account',
].filter(Boolean).join(', ')
/** Why a record cannot be chosen, or ''. */
export const blockedBecause = (record) => record.cannot_link_reason ?? (record.linked ? 'It already belongs to another account.' : '')
export const reject = (log, reason) => send('/face/review/reject', { verification_log_id: log.id, expected_status: log.verification_status, reason })

/** Accounts approved because their name matched the masterlist, newest first. */
export const loadAutoApprovals = (signal) => read('/admin/auto-approvals', undefined, signal).then((data) => list(data.accounts))
/** `action`: "suspend", "reinstate" or "release" (takes the resident off a suspended account). */
export const accountAction = (account, action, reason) => send(`/admin/auto-approval/${action}`, {
  user_id: account.user_id, reason, ...(action === 'release' ? { resident_id: account.resident_id } : {}),
})

export const loadSuggestions = (signal) => read('/admin/enrichment-proposals', undefined, signal).then((data) => list(data.proposals))
export const decideSuggestion = (suggestion, accept, reason) =>
  send(`/admin/enrichment/${accept ? 'approve' : 'reject'}`, { proposal_id: String(suggestion.id), reason })
/** Only a blank can be filled in; something the barangay wrote is never replaced this way. */
export const canFill = (suggestion) => String(suggestion.previous_value ?? '').trim() === ''

const plain = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
export const matchesCheck = (check, search) => {
  const name = [check.submitted_name, check.user_name].join(' ')
  const email = String(check.user_email ?? '').toLowerCase()
  return nameFound(name, search) || search.trim().toLowerCase().split(/\s+/).every((word) => email.includes(word) || nameFound(name, word))
}

/** The masterlist record to compare with: the linked one, the only one with this name, or the only similar one. */
export const recordOf = ({ matched_resident: matched, candidates }) => {
  const official = candidates.filter(isOfficial)
  const same = official.filter(sameName)
  return matched ?? (same.length === 1 ? same[0] : official.length === 1 ? official[0] : null)
}

/** Where the text read from the ID differs from what the resident typed: [{ label, read, typed }]. Null when nothing was read. */
export function idDifferences(submission, reading) {
  if (!reading?.fields || !submission) return null
  const { fields } = reading
  const rows = [
    ['Name', [fields.first_name, fields.middle_name, fields.last_name, fields.suffix].filter(Boolean).join(' '), fullName(submission) || submission.submitted_name],
    ['Birth date', birthDate(fields.birthdate), birthDate(submission.birthdate)],
    ['ID number', fields.id_number, submission.submitted_id_number],
    ['Address', fields.address, submission.address],
  ]
  return rows.filter(([, onId, typed]) => plain(onId) && plain(onId) !== plain(typed)).map(([label, onId, typed]) => ({ label, read: onId, typed: typed || '' }))
}

/** What the resident typed beside the record: [{ label, typed, official, result: "same" | "differs" | "unknown" }] */
export function compare(submission, record) {
  const rows = [
    ['Name', fullName(submission) || submission?.submitted_name, fullName(record)],
    ['Birth date', birthDate(submission?.birthdate), birthDate(record?.birthdate)],
    ['Purok', purokOf(submission?.purok), purokOf(record?.purok)],
    ['Address', submission?.address, record?.address],
  ]
  return rows.map(([label, typed, official]) => ({
    label, typed: typed || '', official: official || '',
    result: !plain(typed) || !plain(official) ? 'unknown'
      // The server knows that Pena and Peña are not simply the same name.
      : (label === 'Name' && record.match ? sameName(record) : plain(typed) === plain(official)) ? 'same' : 'differs',
  }))
}
