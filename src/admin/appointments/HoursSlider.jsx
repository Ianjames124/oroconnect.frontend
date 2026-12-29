/** Opening and closing time on one line, from 6 AM to 8 PM, or wider when the saved hours are. Moves by half hours. */
import { clockTime } from '../../admin-ui/format.js'
import { hhmm, minutes } from './visitData.js'

const STEP = 30

export default function HoursSlider({ start, end, disabled, onChange }) {
  const from = minutes(start) ?? 480
  const to = minutes(end) ?? 1020
  const min = Math.min(360, Math.floor(from / 60) * 60)
  const max = Math.max(1200, Math.ceil(to / 60) * 60)
  const share = (value) => `${((value - min) / (max - min)) * 100}%`
  const props = { type: 'range', min, max, step: STEP, disabled }
  return (
    <div>
      <div className="adm-dual" style={{ '--from': share(Math.min(from, to)), '--to': share(Math.max(from, to)) }}>
        <i />
        <input {...props} aria-label="Opening time" aria-valuetext={clockTime(start)} value={from} onChange={(event) => onChange({ start: hhmm(Math.max(min, Math.min(Number(event.target.value), to - STEP))) })} />
        <input {...props} aria-label="Closing time" aria-valuetext={clockTime(end)} value={to} onChange={(event) => onChange({ end: hhmm(Math.min(max, Math.max(Number(event.target.value), from + STEP), 1439)) })} />
      </div>
      <div className="adm-between adm-mut adm-sm" aria-hidden="true">{[min, (min + max) / 2, max].map((value) => <span key={value}>{clockTime(hhmm(Math.min(value, 1439))).replace(':00', '')}</span>)}</div>
    </div>
  )
}
