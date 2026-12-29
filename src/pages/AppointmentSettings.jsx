/** Appointments, second tab: the regular hours, the hours of single dates, and the times residents can book. */
import { useCallback, useState, useSyncExternalStore, useEffect } from 'react'
import api from '../api/axios.js'
import { EmptyState, ErrorState, Loading } from '../admin-ui/data.jsx'
import { clockTime, longDate, manilaNow } from '../admin-ui/format.js'
import { Button, Field, Note, PageHead, Pill } from '../admin-ui/parts.jsx'
import { read } from '../admin-ui/serverData.js'
import { useShell } from '../admin-ui/shell.js'
import { useSource } from '../admin-ui/useSource.js'
import '../admin/appointments/appointments.css'
import HoursSlider from '../admin/appointments/HoursSlider.jsx'
import { isSunday, loadAvailability, minutes, weekOf, words } from '../admin/appointments/visitData.js'
import { createAppointmentEditor } from '../utils/appointmentWorkflow.js'

// Fixed on the server; only single dates can differ.
const REGULAR = { start: '08:00', end: '17:00' }
const span = (start, end) => `${clockTime(start)} to ${clockTime(end)}`

/** This week's hours. A day that fails is marked, and the others still show. */
async function loadWeek(signal) {
  const days = weekOf(manilaNow().date)
  const results = await Promise.allSettled(days.map((date) => read('/appointment/settings', { date }, signal)))
  if (results.every((result) => result.status === 'rejected')) throw results[0].reason
  return days.map((date, index) => ({ date, settings: results[index].value?.settings ?? null }))
}

function WeekHours({ week, date, onChoose }) {
  if (week.error) return <ErrorState what="The hours of this week" message={week.error} onRetry={week.reload} />
  if (!week.data) return <Loading what="the hours of this week" rows={7} />
  return (
    <div role="group" aria-label="This week">
      {week.data.map(({ date: day, settings }) => (
        <button key={day} type="button" className="adm-weekrow" aria-pressed={day === date} onClick={() => onChoose(day)}>
          <b>{words(day, { weekday: 'short', month: 'short', day: 'numeric' })}</b>
          <span>{!settings ? 'Could not be loaded' : settings.is_unavailable ? <span className="adm-mut">{isSunday(day) ? 'No visits on Sundays' : settings.unavailable_note}</span> : span(settings.start_working_time, settings.end_working_time)}</span>
          {!settings ? null : settings.is_unavailable ? <Pill>Closed</Pill> : settings.uses_default ? null : <Pill tone="w">Special hours</Pill>}
        </button>
      ))}
    </div>
  )
}

function Preview({ date, source }) {
  const { data, error, reload } = source
  if (error) return <ErrorState what="The visit times" message={error} onRetry={reload} />
  if (data?.date !== date) return <Loading what="visit times" rows={2} />
  if (data.settings?.is_unavailable) return <EmptyState title="No times on this date">{data.settings.unavailable_note}</EmptyState>
  const free = data.slots.filter((slot) => slot.available).length
  return (
    <>
      <p className="adm-mut">{data.slots.length} visit times, {free} still free{free < data.slots.length ? '. The crossed out ones are taken or have passed.' : ''}</p>
      <ul className="adm-slots">{data.slots.map((slot) => <li key={slot.start} data-off={slot.available ? undefined : ''}>{clockTime(slot.start)}{slot.available ? null : <span className="adm-sr"> not free</span>}</li>)}</ul>
    </>
  )
}

export default function AppointmentSettings() {
  const { toast } = useShell()
  const [editor] = useState(() => createAppointmentEditor(api, manilaNow().date))
  const { date, start, end, usesDefault, saved, loading, saving, error, loaded, existingBookings, unavailable } = useSyncExternalStore(editor.subscribe, editor.getSnapshot)
  const [previewDate, setPreviewDate] = useState(date)
  const week = useSource(loadWeek)
  const preview = useSource(useCallback((signal) => (previewDate ? loadAvailability(previewDate, signal) : Promise.reject(new Error('Choose a date.'))), [previewDate]))

  useEffect(() => {
    void editor.load()
    return () => editor.cancelLoads()
  }, [editor])

  const dirty = start !== saved.start || end !== saved.end
  const from = minutes(start)
  const to = minutes(end)
  const wrong = !start || !end ? 'Enter both times.' : to - from < 30 ? 'The office must be open for at least 30 minutes, long enough for one visit.' : ''
  const locked = loading || saving || !loaded

  const choose = (next) => { if (next) { setPreviewDate(next); void editor.select(next) } }
  const refresh = () => { void week.reload(); void preview.reload() }

  const putBack = async (day, hours) => {
    setPreviewDate(day)
    await editor.select(day)
    editor.edit(hours)
    const done = await editor.save()
    toast(done ? `${longDate(day)} is back to ${span(hours.start, hours.end)}.` : 'The earlier hours could not be put back. The page says why.', { problem: !done })
    refresh()
  }
  const save = async (event) => {
    event.preventDefault()
    if (locked || !dirty || wrong) return
    const before = { ...saved }
    if (!await editor.save()) return
    toast(`${longDate(date)} is now open ${span(start, end)}.`, { undo: () => void putBack(date, before) })
    refresh()
  }

  return (
    <>
      <PageHead title="Office hours" actions={(
        <>
          <span className="adm-mut adm-sm" role="status">{!loaded ? '' : dirty ? 'Not saved yet' : 'All changes saved'}</span>
          <Button type="submit" form="adm-hours" icon="check" busy={saving} disabled={locked || !dirty || Boolean(wrong)}>Save hours</Button>
        </>
      )}>Residents can only book inside these hours, Asia/Manila time.</PageHead>

      <div className="adm-half adm-hourscols">
        <section className="adm-form">
          <h2 className="adm-h2">Regular day</h2>
          <p className="adm-num adm-big">{span(REGULAR.start, REGULAR.end)}</p>
          <p className="adm-mut">Each visit takes 30 minutes. Open Monday to Saturday, closed on Sundays. These are fixed in OroConnect, but any single date can have its own hours.</p>
          <h3 className="adm-h3">This week</h3>
          <WeekHours week={week} date={date} onChoose={choose} />
        </section>

        <section>
          <form id="adm-hours" className="adm-form" noValidate onSubmit={save}>
            <h2 className="adm-h2">Change one date</h2>
            <Field label="Date">{(props) => <input {...props} type="date" value={date} disabled={saving} onChange={(event) => choose(event.target.value)} />}</Field>
            {error ? <Note tone="x" icon="alert" role="alert" action={<Button variant="soft" small onClick={() => void editor.load()}>Load again</Button>}>{error}</Note> : null}
            {loaded ? (
              <>
                <div><p className="adm-num adm-big">{span(start, end)}</p><p className="adm-mut adm-sm">{longDate(date)}, {usesDefault && !dirty ? 'regular hours' : dirty ? 'not saved yet' : 'saved for this date'}</p></div>
                <HoursSlider start={start} end={end} disabled={locked} onChange={editor.edit} />
                <div className="adm-pair">
                  <Field label="Opens">{(props) => <input {...props} type="time" disabled={locked} value={start} onChange={(event) => editor.edit({ start: event.target.value })} />}</Field>
                  <Field label="Closes" error={dirty ? wrong : ''}>{(props) => <input {...props} type="time" disabled={locked} value={end} onChange={(event) => editor.edit({ end: event.target.value })} />}</Field>
                </div>
                <Button variant="soft" disabled={locked || (start === REGULAR.start && end === REGULAR.end)} onClick={() => editor.edit(REGULAR)}>Use the regular hours</Button>
                {unavailable ? <Note tone="w" icon="alert">{isSunday(date) ? 'Nobody can book on a Sunday, whatever the hours are.' : 'This date is closed for new bookings, whatever the hours are.'}</Note> : null}
                {existingBookings ? <Note>{existingBookings === 1 ? '1 visit is' : `${existingBookings} visits are`} already on this date. The new hours must still cover {existingBookings === 1 ? 'it' : 'them'}.</Note> : null}
              </>
            ) : loading ? <Loading what="the hours of this date" rows={4} /> : null}
          </form>
        </section>
      </div>

      <section className="adm-later">
        <div className="adm-between">
          <h2 className="adm-h2">What residents will see</h2>
          <label className="adm-inline">Preview date <input type="date" className="adm-in" value={previewDate} onChange={(event) => { if (event.target.value) setPreviewDate(event.target.value) }} /></label>
        </div>
        <Preview date={previewDate} source={preview} />
      </section>
    </>
  )
}
