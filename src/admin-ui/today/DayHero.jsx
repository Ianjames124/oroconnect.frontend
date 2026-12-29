/** The top of the Today page: Mayon at this hour, the greeting, and today's visits on a line from 7 AM to 6 PM. */
import { useEffect, useRef, useState } from 'react'
import { clockTime, initials, longDate, nameColour } from '../format.js'
import MayonScene from './MayonScene.jsx'
import { DAY_END, DAY_START, dayShare, dayStatus, greeting, hourLabel, skyAt, toHour, visitAt } from './sky.js'

const HOURS = Array.from({ length: DAY_END - DAY_START + 1 }, (_, index) => DAY_START + index)
const arrival = { played: false }

/** Moves an hour value smoothly; returns the value and a way to start from somewhere else. */
function useGlide(target) {
  const [from, setFrom] = useState(null) // the hour shown while moving, or null when at rest
  const frame = useRef(0)
  const stop = () => { cancelAnimationFrame(frame.current); setFrom(null) }
  const glide = (start) => {
    cancelAnimationFrame(frame.current)
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setFrom(null); return }
    const began = performance.now()
    const step = (time) => {
      const part = Math.min(1, Math.max(0, (time - began) / 1300))
      setFrom(part < 1 ? start + (target - start) * (1 - (1 - part) ** 3) : null)
      if (part < 1) frame.current = requestAnimationFrame(step)
    }
    frame.current = requestAnimationFrame(step)
  }
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  return { hour: from ?? target, glide, stop }
}

/** `visits` and `hours` are useSource results; `now` is { date, time } in Manila. */
export default function DayHero({ name, now, waiting, visits, hours, onVisit }) {
  const nowHour = toHour(now.time)
  const [picked, setPicked] = useState(null)
  const { hour: moving, glide, stop } = useGlide(nowHour)
  const hour = picked ?? moving

  // The sun travels up to the present once, on the first visit to this page.
  const arrive = useRef(glide)
  useEffect(() => {
    if (arrival.played) return
    arrival.played = true
    arrive.current(Math.min(8, Math.max(6, nowHour - 3)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const pick = (value) => { stop(); setPicked(value) }
  const back = () => { glide(picked); setPicked(null) }

  const booked = visits.data ?? []
  const hit = visitAt(booked, hour)
  const label = picked === null ? clockTime(now.time) : hourLabel(hour, 5)
  const status = visits.error
    ? 'Today’s visits could not be loaded.'
    : visits.data ? dayStatus({ hour, visits: booked, hours: hours.data }) : 'Loading today’s visits…'

  return (
    <section className="adm-hero" data-night={skyAt(hour).lightText || undefined} aria-label="Today at the barangay hall">
      <MayonScene hour={hour} onHour={pick} />
      <div className="adm-say">
        <h1 className="adm-h1">{greeting(hour)}, {name}</h1>
        <p>{longDate(now.date)}. {waiting}</p>
      </div>
      <div className="adm-day">
        <div className="adm-saynow">
          <b className="adm-num">{label}</b>
          <span>{status}</span>
          {visits.error ? <button type="button" className="adm-daybtn" onClick={visits.reload}>Try again</button> : null}
          {picked === null ? null : <button type="button" className="adm-daybtn" onClick={back}>Back to now</button>}
        </div>
        <div className="adm-lane">
          {HOURS.map((mark) => <span key={mark} className="adm-hour" style={{ left: `${dayShare(mark) * 100}%` }}>{mark % 12 || 12} {mark < 12 ? 'AM' : 'PM'}</span>)}
          {booked.map((visit) => (
            <button key={visit.id} type="button" className="adm-pin" data-on={visit.id === hit?.id || undefined} style={{ left: `${dayShare(toHour(visit.start_time)) * 100}%` }}
              aria-label={`${clockTime(visit.start_time)}, ${visit.user_name || 'Resident'}`} onClick={() => onVisit(visit)}>
              <span style={{ background: nameColour(visit.user_name) }}><b>{initials(visit.user_name)}</b></span>
            </button>
          ))}
          <input className="adm-scrub" type="range" min={DAY_START} max={DAY_END} step="0.05" value={Math.min(DAY_END, Math.max(DAY_START, hour))}
            aria-label="Look through the day" aria-valuetext={`${label}. ${status}`} onChange={(event) => pick(Number(event.target.value))} />
        </div>
      </div>
    </section>
  )
}
