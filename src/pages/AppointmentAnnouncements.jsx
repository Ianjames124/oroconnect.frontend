/** Appointments, third tab: dates nobody can book, and notes for people who do. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { EmptyState, ErrorState, ListState, Loading, Pager } from '../admin-ui/data.jsx'
import { longDate, manilaNow } from '../admin-ui/format.js'
import { ConfirmDialog } from '../admin-ui/overlays.jsx'
import { Button, Chips, Field, IconButton, Note, PageHead, SearchBox, Select } from '../admin-ui/parts.jsx'
import { problem, send } from '../admin-ui/serverData.js'
import { useShell } from '../admin-ui/shell.js'
import { useSource } from '../admin-ui/useSource.js'
import '../admin/appointments/appointments.css'
import MonthCalendar from '../admin/appointments/MonthCalendar.jsx'
import { isSunday, loadNotices, moveMonth, NOTICE_TYPE, words } from '../admin/appointments/visitData.js'
import { NoticePill } from '../admin/appointments/VisitParts.jsx'

const PAGE_SIZE = 8
const CHOICES = [{ value: 'info', label: 'Note only' }, { value: 'warning', label: 'Warning' }, { value: 'unavailable', label: 'Block bookings' }]

function AddNotice({ date, notices, onAdded }) {
  const navigate = useNavigate()
  const [type, setType] = useState('info')
  const [message, setMessage] = useState('')
  const [checked, setChecked] = useState(false)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState(null)
  const blocks = type === 'unavailable'
  const there = notices.filter((notice) => notice.date === date)

  const submit = (event) => {
    event.preventDefault()
    setChecked(true)
    setFailure(null)
    if (message.trim()) setAsking(true)
  }
  const add = async () => {
    setBusy(true)
    try {
      await send('/appointment/announcement/create', { date, message: message.trim(), type })
      onAdded(blocks ? `Nobody can book ${longDate(date)} now.` : `Added to ${longDate(date)}.`)
    } catch (error) {
      setFailure({ text: problem(error), booked: error.response?.status === 409 })
      setBusy(false)
      setAsking(false)
    }
  }

  return (
    <section>
      <form className="adm-form" noValidate onSubmit={submit}>
        <h2 className="adm-h2">{longDate(date)}{date.slice(0, 4) === manilaNow().date.slice(0, 4) ? '' : `, ${date.slice(0, 4)}`}</h2>
        {isSunday(date) ? <p className="adm-mut">Sundays are always closed.</p> : null}
        {there.length ? <ul>{there.map((notice) => <li key={notice.id} className="adm-line"><span>{notice.message}</span><NoticePill type={notice.type} /></li>)}</ul> : null}
        {failure ? (
          <Note tone="x" icon="alert" role="alert" action={failure.booked ? <Button variant="soft" small onClick={() => navigate('/appointments', { state: { intent: { date } } })}>See that day</Button> : null}>{failure.text}</Note>
        ) : null}
        <div className="adm-f">
          <span>What happens</span>
          <Chips label="What happens" value={type} onChange={setType} options={CHOICES} />
          <small>{blocks ? 'Residents can’t book this date.' : 'Residents see the message and can still book.'}</small>
        </div>
        <Field label="Message" error={checked && !message.trim() ? 'Write the message.' : ''}>
          {(props) => <textarea {...props} maxLength={1000} placeholder="Barangay Captain on leave, front desk only" value={message} onChange={(event) => setMessage(event.target.value)} />}
        </Field>
        <Button type="submit">Add to this date</Button>
      </form>
      {asking ? (
        <ConfirmDialog title={blocks ? 'Block this date?' : 'Add this message?'} confirm={blocks ? 'Block bookings' : 'Add message'} danger={blocks} busy={busy} onConfirm={add} onClose={() => setAsking(false)}>
          <p><b>{longDate(date)}</b>: {message.trim()}</p>
          <p>OroConnect cannot change or remove it afterwards.{blocks ? ' Nobody will be able to book this date.' : ''}</p>
        </ConfirmDialog>
      ) : null}
    </section>
  )
}

export default function AppointmentAnnouncements() {
  const { toast } = useShell()
  const source = useSource(loadNotices)
  const today = manilaNow().date
  const [date, setDate] = useState(today)
  const [month, setMonth] = useState(today.slice(0, 7))
  const [added, setAdded] = useState(0)
  const [search, setSearch] = useState('')
  const [type, setType] = useState('all')
  const [when, setWhen] = useState('next')
  const [page, setPage] = useState(1)

  const notices = source.data ?? []
  const next = notices.filter((notice) => notice.date >= today)
  const found = (when === 'next' ? next : when === 'past' ? notices.filter((notice) => notice.date < today) : notices)
    .filter((notice) => (type === 'all' || notice.type === type) && `${notice.message} ${notice.date} ${words(notice.date, { weekday: 'long', month: 'long', day: 'numeric' })}`.toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a, b) => (when === 'next' ? 1 : -1) * (a.date.localeCompare(b.date) || Number(a.id) - Number(b.id)))
  const current = Math.min(page, Math.max(1, Math.ceil(found.length / PAGE_SIZE)))
  const filter = (change) => (value) => { change(value); setPage(1) }

  return (
    <>
      <PageHead title="Closures and notices">Pick a date, then block it or leave a note for anyone booking.</PageHead>
      {source.error ? <ErrorState what="Closures and notices" message={source.error} onRetry={source.reload} /> : !source.data ? <Loading what="closures and notices" rows={6} /> : (
        <>
          <div className="adm-closecols">
            <section aria-label="Month">
              <div className="adm-between">
                <h2 className="adm-h2" aria-live="polite">{words(`${month}-15`, { month: 'long', year: 'numeric' })}</h2>
                <span className="adm-row">
                  <IconButton icon="left" label="Previous month" onClick={() => setMonth(moveMonth(month, -1))} />
                  <IconButton icon="right" label="Next month" onClick={() => setMonth(moveMonth(month, 1))} />
                </span>
              </div>
              <MonthCalendar month={month} today={today} value={date} notices={notices} onChange={setDate} />
            </section>
            <AddNotice key={`${date} ${added}`} date={date} notices={notices} onAdded={(message) => { setAdded(added + 1); toast(message); void source.reload() }} />
          </div>
          <section className="adm-later">
            <h2 className="adm-h2">All dates</h2>
            {notices.length ? (
              <div className="adm-bar adm-datebar">
                <SearchBox label="Search messages" value={search} onChange={filter(setSearch)} />
                <Select label="When" value={when} onChange={filter(setWhen)} options={[['next', `From today on (${next.length})`], ['past', `Past dates (${notices.length - next.length})`], ['all', `All (${notices.length})`]]} />
                <Select label="Type" value={type} onChange={filter(setType)} options={[['all', 'Any type'], ...Object.entries(NOTICE_TYPE).map(([key, [label]]) => [key, label])]} />
              </div>
            ) : null}
            <ListState what="Closures and notices" count={found.length} filtered={notices.length > 0 && !(when === 'next' && !next.length && type === 'all' && !search.trim())}
              onClear={() => { setSearch(''); setType('all'); setWhen('all'); setPage(1) }}
              empty={<EmptyState title={notices.length ? 'Nothing from today on' : 'No closures or notices'}>Every open day follows the regular hours.</EmptyState>}>
              <ul>
                {found.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((notice) => (
                  <li key={notice.id} className="adm-line">
                    <span><b className="adm-strong">{words(notice.date, { weekday: 'short', month: 'short', day: 'numeric', ...(notice.date.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }) })}</b><span className="adm-under">{notice.message}</span></span>
                    <NoticePill type={notice.type} />
                  </li>
                ))}
              </ul>
              <Pager page={current} pageSize={PAGE_SIZE} total={found.length} onPage={setPage} />
            </ListState>
          </section>
        </>
      )}
    </>
  )
}
