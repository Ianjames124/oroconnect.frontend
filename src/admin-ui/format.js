/** Small display helpers shared by the admin pages. Dates are always Manila dates. */
const HUES = ['#f9c74f', '#9ec5fe', '#f7a9a0', '#a8dcc0', '#d9c2f0', '#ffcf9f', '#b9dbe6']

export function initials(name) {
  const words = String(name ?? '').replace(/^Hon\.?\s+/i, '').split(/\s+/).filter(Boolean)
  if (!words.length) return '?'
  return (words[0][0] + (words.length > 1 ? words.at(-1)[0] : '')).toUpperCase()
}

export const nameColour = (name) =>
  HUES[[...String(name ?? '')].reduce((sum, letter) => sum + letter.codePointAt(0), 0) % HUES.length]

const manila = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

/** The date ("2026-12-22") and time ("10:20") in Manila, whatever the computer's own time zone is. */
export function manilaNow(now = new Date()) {
  const part = Object.fromEntries(manila.formatToParts(now).map(({ type, value }) => [type, value]))
  return { date: `${part.year}-${part.month}-${part.day}`, time: `${part.hour}:${part.minute}` }
}

export function shortDate(ymd) {
  const date = new Date(`${String(ymd).slice(0, 10)}T12:00:00Z`)
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

export function clockTime(value) {
  const [hour, minute] = String(value ?? '').split(':').map(Number)
  if (!Number.isInteger(hour) || !Number.isInteger(minute)) return ''
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`
}

/** A moment sent by the server. Without a time zone it is UTC. */
function serverMoment(moment) {
  const text = String(moment ?? '').trim().replace(' ', 'T')
  return new Date(/(Z|[+-]\d\d(:?\d\d)?)$/i.test(text) ? text.replace(/([+-]\d\d)$/, '$1:00') : `${text}Z`)
}

/** The Manila date of a moment sent by the server. */
export function manilaDay(moment) {
  const text = String(moment ?? '').trim()
  if (/^\d{4}-\d\d-\d\d$/.test(text)) return text
  const date = serverMoment(moment)
  return Number.isNaN(date.getTime()) ? '' : manilaNow(date).date
}

export function addDays(ymd, days) {
  const date = new Date(`${ymd}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/** "today", "yesterday", "Dec 19" or, in another year, "Dec 19, 2025". */
export function dayWord(moment, today) {
  const day = manilaDay(moment)
  if (!day) return ''
  if (day === today) return 'today'
  if (day === addDays(today, -1)) return 'yesterday'
  return day.slice(0, 4) === today.slice(0, 4) ? shortDate(day) : `${shortDate(day)}, ${day.slice(0, 4)}`
}

/** "today, 10:20 AM" */
export function dayTime(moment, today) {
  const day = dayWord(moment, today)
  return day && `${day}, ${clockTime(manilaNow(serverMoment(moment)).time)}`
}

export const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1)

export const longDate = (ymd) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
