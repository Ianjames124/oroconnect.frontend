/** Books a visit for a resident at the counter. The server gives the first free time of the day. */
import { useCallback, useRef, useState } from 'react'
import { ErrorState, Loading } from '../../admin-ui/data.jsx'
import { clockTime, longDate, manilaNow } from '../../admin-ui/format.js'
import { Dialog } from '../../admin-ui/overlays.jsx'
import { Button, Field, Note } from '../../admin-ui/parts.jsx'
import ResidentPicker from '../../admin-ui/ResidentPicker.jsx'
import { problem } from '../../admin-ui/serverData.js'
import { useSource } from '../../admin-ui/useSource.js'
import { bookVisit, isSunday, loadAvailability, loadHosts } from './visitData.js'

const ALREADY = /^You already have an active appointment/

function DayInfo({ date }) {
  const day = useSource(useCallback((signal) => loadAvailability(date, signal), [date]), false)
  if (day.error) return <Note tone="x" icon="alert" role="alert" action={<Button variant="soft" small onClick={day.reload}>Try again</Button>}>The free times could not be loaded. {day.error}</Note>
  if (day.data?.date !== date) return <p className="adm-mut adm-sm" role="status">Looking for free times…</p>
  const free = day.data.slots.filter((slot) => slot.available)
  const notes = (day.data.announcements ?? []).filter((notice) => notice.type !== 'unavailable')
  return (
    <div role="status" className="adm-form">
      {free.length
        ? <Note icon="clock">The visit gets the first free time, now <b>{clockTime(free[0].start)}</b>. {free.length === 1 ? 'It is the last one on this day.' : `${free.length} times are free on this day.`}</Note>
        : <Note tone="w" icon="alert">{day.data.settings?.is_unavailable ? `Closed on this day: ${day.data.settings.unavailable_note}` : 'No time is left on this day.'} The visit goes to the next open day with a free time.</Note>}
      {notes.map((notice) => <Note key={notice.id} tone={notice.type === 'warning' ? 'w' : 'a'}>{notice.message}</Note>)}
    </div>
  )
}

/** `onBooked(visit, resident, askedDate)` */
export default function BookDialog({ date: chosen, onClose, onBooked }) {
  const hosts = useSource(loadHosts, false)
  const today = manilaNow().date
  const [resident, setResident] = useState(null)
  const [date, setDate] = useState(chosen ?? today)
  const [reason, setReason] = useState('')
  const [host, setHost] = useState('')
  const [checked, setChecked] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)

  const dateProblem = !/^\d{4}-\d\d-\d\d$/.test(date) ? 'Choose a date.' : date < today ? 'Choose a date that has not passed.' : isSunday(date) ? 'The office is closed on Sundays.' : ''
  const need = (missing, text) => (checked && missing ? text : '')

  const submit = async (event) => {
    event.preventDefault()
    if (lock.current) return
    setChecked(true)
    if (!resident || dateProblem || !reason.trim() || !host) return
    lock.current = true
    setSaving(true)
    setError('')
    try {
      const { appointment } = await bookVisit({ user_id: Number(resident.user_id), date, reason: reason.trim(), official_id: Number(host) })
      onBooked(appointment, resident, date)
    } catch (failure) {
      const message = problem(failure)
      setError(ALREADY.test(message) ? 'This resident already has a visit on that date. Choose another date, or cancel that visit first.' : message)
      lock.current = false
      setSaving(false)
    }
  }

  return (
    <Dialog title="Book a visit" busy={saving} onClose={onClose} footer={(
      <>
        <Button variant="soft" disabled={saving} onClick={onClose}>Cancel</Button>
        <Button type="submit" form="adm-book" busy={saving} disabled={!hosts.data?.length}>Book visit</Button>
      </>
    )}>
      {hosts.error ? <ErrorState what="The officials" message={hosts.error} onRetry={hosts.reload} /> : null}
      {!hosts.data && !hosts.error ? <Loading what="officials" rows={3} /> : null}
      {hosts.data?.length === 0 ? <Note tone="w" icon="alert">No official takes visits right now. Turn on “Takes visits” for someone in Officials first.</Note> : null}
      {hosts.data?.length ? (
        <form id="adm-book" className="adm-form" noValidate onSubmit={submit}>
          {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
          <div>
            <ResidentPicker linked="Must have an OroConnect account, because visits are kept on it." value={resident} onChange={setResident} disabled={saving} />
            {need(!resident, 'x') ? <p className="adm-problem" role="alert">Choose a resident from the list.</p> : null}
          </div>
          <Field label="Date" error={date ? dateProblem : need(true, dateProblem)}>
            {(props) => <input {...props} type="date" min={today} disabled={saving} value={date} onChange={(event) => setDate(event.target.value)} />}
          </Field>
          {dateProblem ? null : <DayInfo key={date} date={date} />}
          <Field label="Purpose" error={need(!reason.trim(), 'Write what the visit is for.')}>
            {(props) => <input {...props} maxLength={500} autoComplete="off" placeholder="Document signing" disabled={saving} value={reason} onChange={(event) => setReason(event.target.value)} />}
          </Field>
          <Field label="With" error={need(!host, 'Choose an official.')}>
            {(props) => (
              <select {...props} disabled={saving} value={host} onChange={(event) => setHost(event.target.value)}>
                <option value="">Choose an official</option>
                {hosts.data.map((official) => <option key={official.id} value={official.id}>{official.full_name}, {official.position}</option>)}
              </select>
            )}
          </Field>
          <p className="adm-mut adm-sm">OroConnect sends no message for a visit booked here{dateProblem ? '' : ` on ${longDate(date)}`}. Tell the resident the time you see after saving.</p>
        </form>
      ) : null}
    </Dialog>
  )
}
