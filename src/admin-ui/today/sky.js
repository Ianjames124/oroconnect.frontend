/** The colours and words of the Today scene for any hour of the day (0 to 24, Manila time). */
import { clockTime } from '../format.js'

export const DAY_START = 7
export const DAY_END = 18

// hour, sky top, sky bottom, mountain, hills
const STOPS = [
  [6, '#f2a680', '#ffe2ae', '#5d6f8f', '#4b7a5c'],
  [8, '#8ccdf0', '#e5f5fa', '#5b7590', '#4f8f62'],
  [12, '#49b0e8', '#cfecfa', '#52708d', '#4a9560'],
  [16, '#79c0ea', '#ffe6b6', '#566c8c', '#4b8a5b'],
  [17.2, '#ef9a63', '#ffdc9a', '#5b5679', '#48735a'],
  [17.7, '#4a4790', '#ee8a63', '#3a3767', '#2d5648'],
  [19, '#121a45', '#4c488c', '#232752', '#1b3d38'],
]

const clamp = (value, low, high) => Math.min(high, Math.max(low, value))
const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))
const mix = (from, to, share) => {
  const end = channels(to)
  return `rgb(${channels(from).map((value, index) => Math.round(value + (end[index] - value) * share)).join(' ')})`
}

/** Where an hour sits on the 7 AM to 6 PM line, from 0 to 1. */
export const dayShare = (hour) => (clamp(hour, DAY_START, DAY_END) - DAY_START) / (DAY_END - DAY_START)
export const shareToHour = (share) => Math.round((DAY_START + clamp(share, 0, 1) * (DAY_END - DAY_START)) * 20) / 20

export function skyAt(hour) {
  // Before dawn is as dark as late evening.
  const at = hour < 5.5 ? 19 : clamp(hour, 6, 19)
  const next = Math.max(1, STOPS.findIndex(([stop]) => stop >= at))
  const [from, to] = [STOPS[next - 1], STOPS[next]]
  const share = (at - from[0]) / (to[0] - from[0])
  const dusk = clamp((at - 17.3) / 1.2, 0, 1)
  const moon = hour >= DAY_END || hour < 5.5
  return {
    moon,
    dusk,
    lightText: at > 17.45,
    disc: moon ? '#fdf3d3' : mix('#ffd34d', '#ff7a45', dusk),
    colours: {
      '--sky-1': mix(from[1], to[1], share),
      '--sky-2': mix(from[2], to[2], share),
      '--mt': mix(from[3], to[3], share),
      '--g1': mix(from[4], to[4], share),
      '--g2': mix('#3f7d53', '#1a3f37', dusk),
      '--g3': mix('#1d4b3c', '#143529', dusk),
      '--pl': mix('#2f6b47', '#17352f', dusk),
      '--wn': mix('#7aa3b8', '#ffd77a', dusk),
    },
  }
}

export const greeting = (hour) => (hour < 12 ? 'Magandang umaga' : hour < 18 ? 'Magandang hapon' : 'Magandang gabi')

export function toHour(time) {
  const [hour, minute] = String(time ?? '').split(':').map(Number)
  return Number.isInteger(hour) && Number.isInteger(minute) ? hour + minute / 60 : null
}

export function hourLabel(hour, step = 1) {
  const minutes = Math.round((hour * 60) / step) * step
  return clockTime(`${Math.floor(minutes / 60)}:${minutes % 60}`)
}

/** The visit under the sun: the hour lies inside it, or within a few minutes of it. */
export const visitAt = (visits, hour) =>
  visits.find((visit) => hour >= toHour(visit.start_time) - 0.05 && hour < toHour(visit.end_time ?? visit.start_time))
  ?? visits.find((visit) => Math.abs(toHour(visit.start_time) - hour) <= 0.15)

export function describeVisit(visit) {
  const reason = String(visit.reason ?? '').trim()
  const official = visit.official_name_snapshot
  return `${visit.user_name || 'Resident'}${reason ? `, ${reason}` : ''}${official ? ` with ${official}` : ''}`
}

/** One sentence about the hour. `hours` is null when the office hours are not known. */
export function dayStatus({ hour, visits, hours }) {
  const hit = visitAt(visits, hour)
  if (hit) return describeVisit(hit)
  if (hours?.closed) return `Closed today${hours.note ? `: ${hours.note}` : ''}`
  if (!visits.length) return 'No visits booked today'
  if (hours?.open && hour < toHour(hours.open)) {
    return `Office opens at ${clockTime(hours.open)}. First visit at ${clockTime(visits[0].start_time)}.`
  }
  const next = visits.find((visit) => toHour(visit.start_time) > hour)
  if (next) return `Next at ${clockTime(next.start_time)}: ${next.user_name || 'Resident'}`
  if (hours?.close && hour >= toHour(hours.close)) {
    return `Office closed. ${visits.length} ${visits.length === 1 ? 'visit' : 'visits'} today. Drag the sun to look back.`
  }
  return 'No more visits today'
}
