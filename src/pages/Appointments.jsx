/** Appointments, first tab: the visits of a week, or all of them in a list. */
import { useState } from 'react'
import { DataTable, EmptyState, ErrorState, ListState, Loading, Pager } from '../admin-ui/data.jsx'
import { addDays, capital, clockTime, dayWord, longDate, manilaNow, shortDate } from '../admin-ui/format.js'
import { useIntent } from '../admin-ui/intent.js'
import { Button, Chips, IconButton, Note, PageHead, Person, SearchBox, Segmented } from '../admin-ui/parts.jsx'
import { useShell } from '../admin-ui/shell.js'
import { useSource } from '../admin-ui/useSource.js'
import '../admin/appointments/appointments.css'
import BookDialog from '../admin/appointments/BookDialog.jsx'
import { closedOn, findVisit, isSunday, loadNotices, loadVisits, statusOf, VISIT_STATUS, visitor, weekOf, words } from '../admin/appointments/visitData.js'
import VisitCalendar from '../admin/appointments/VisitCalendar.jsx'
import VisitDrawer from '../admin/appointments/VisitDrawer.jsx'
import { VisitPill } from '../admin/appointments/VisitParts.jsx'

const PAGE_SIZE = 10
const count = (number, one, many) => `${number.toLocaleString()} ${number === 1 ? one : many}`

export default function Appointments() {
  const intent = useIntent()
  const { toast, refreshCounts } = useShell()
  const source = useSource(loadVisits)
  const notices = useSource(loadNotices)
  const today = manilaNow().date
  const [view, setView] = useState(intent?.q ? 'list' : 'week')
  const [day, setDay] = useState(intent?.visit?.date ?? intent?.date ?? today)
  const [search, setSearch] = useState(intent?.q ?? '')
  const [status, setStatus] = useState('all')
  const [date, setDate] = useState('')
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState(intent?.visit?.id ?? null)
  const [booking, setBooking] = useState(intent?.open === 'new' ? today : null)

  const { data, error } = source
  const days = weekOf(day)
  const inWeek = view === 'week'
  const all = data ?? []
  const shown = inWeek ? all.filter((visit) => days.includes(visit.date)) : date ? all.filter((visit) => visit.date === date) : all
  const matches = (visit) => (status === 'all' || statusOf(visit) === status) && findVisit(visit, search)
  const found = shown.filter(matches)
  const filtered = status !== 'all' || Boolean(search.trim())
  const elsewhere = inWeek && search.trim() && !found.length ? all.filter(matches).length : 0
  const newest = inWeek ? [] : [...found].reverse()
  const current = Math.min(page, Math.max(1, Math.ceil(found.length / PAGE_SIZE)))
  const open = openId == null ? null : all.find((visit) => String(visit.id) === String(openId))

  const chips = [{ value: 'all', label: 'All', count: data ? shown.length : null }, ...Object.entries(VISIT_STATUS)
    // Only bookings from before visits were confirmed at once can still wait for an answer.
    .filter(([key]) => key !== 'pending' || status === key || all.some((visit) => statusOf(visit) === key))
    .map(([value, [label]]) => ({ value, label, count: data ? shown.filter((visit) => statusOf(visit) === value).length : null }))]

  const filter = (change) => (value) => { change(value); setPage(1) }
  const clear = () => { setSearch(''); setStatus('all'); setDate(''); setPage(1) }
  const list = (onDate) => { setView('list'); setDate(onDate); setPage(1) }
  const reload = () => { refreshCounts(); return source.reload() }
  const canBook = (value) => value >= today && !isSunday(value)

  const changed = (message, options) => { setOpenId(null); toast(message, options); void reload() }
  const booked = (visit, resident, asked) => {
    const on = String(visit.appointment_date).slice(0, 10)
    setBooking(null)
    clear()
    setView('week')
    setDay(on)
    setOpenId(visit.id)
    toast(`Booked: ${resident.display_name || resident.account_name || 'the resident'}, ${longDate(on)} at ${clockTime(visit.start_time)}.${on === asked ? '' : ` ${capital(dayWord(asked, today))} had no free time.`}`)
    void reload()
  }

  return (
    <>
      <PageHead title="Appointments" actions={(
        <>
          <Segmented label="View" value={view} onChange={(next) => { setView(next); setDate(''); setPage(1) }} options={[{ value: 'week', label: 'Week', icon: 'cal' }, { value: 'list', label: 'List', icon: 'more' }]} />
          {inWeek ? (
            <div className="adm-weeknav">
              <IconButton icon="left" label="Previous week" onClick={() => setDay(addDays(day, -7))} />
              <Button variant="line" onClick={() => setDay(today)}>This week</Button>
              <IconButton icon="right" label="Next week" onClick={() => setDay(addDays(day, 7))} />
            </div>
          ) : null}
          <Button icon="plus" onClick={() => setBooking(inWeek && canBook(day) ? day : today)}>Book</Button>
        </>
      )}>
        {inWeek ? `${words(days[0], { month: 'long', day: 'numeric' })} to ${words(days[6], { month: 'long', day: 'numeric', year: 'numeric' })}. Choose an open day to book.` : 'Every visit on record, the latest first.'}
      </PageHead>
      <div className="adm-bar">
        <SearchBox label="Search resident or purpose" value={search} onChange={filter(setSearch)} />
        {inWeek ? null : <label className="adm-inline">Date <input type="date" className="adm-in" value={date} onChange={(event) => filter(setDate)(event.target.value)} /></label>}
        <Chips label="Status" value={status} onChange={filter(setStatus)} options={chips} />
      </div>
      {inWeek && notices.error ? (
        <Note className="adm-older" tone="x" icon="alert" role="alert" action={<Button variant="soft" small onClick={notices.reload}>Try again</Button>}>
          Closures could not be loaded, so a closed day may look open here. {notices.error}
        </Note>
      ) : null}
      {elsewhere ? <Note className="adm-older" action={<Button variant="soft" small onClick={() => list('')}>Show in the list</Button>}>Nothing matches in this week, but {count(elsewhere, 'visit does', 'visits do')} on other dates.</Note> : null}
      {inWeek ? (
        error ? <ErrorState what="Appointments" message={error} onRetry={source.reload} />
          : !data ? <Loading what="appointments" rows={8} />
            : (
              <VisitCalendar days={days} day={day} today={today} visits={found} filtered={filtered} closed={(value) => closedOn(value, notices.data)} canBook={canBook}
                onDay={setDay} onOpen={(visit) => setOpenId(visit.id)} onBook={setBooking} onMore={list} />
            )
      ) : (
        <ListState what="Appointments" loading={!data} error={error} count={found.length} filtered={filtered || Boolean(date)} onRetry={source.reload} onClear={clear}
          empty={<EmptyState title="No appointments yet">Visits appear here as soon as a resident books one.</EmptyState>}>
          <DataTable caption="Appointments" rows={newest.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)} onOpen={(visit) => setOpenId(visit.id)}
            openLabel={(visit) => `Open the visit of ${visitor(visit)} on ${shortDate(visit.date)} at ${clockTime(visit.start_time)}`} columns={[
              { key: 'name', title: 'Resident', cell: (visit) => <Person name={visitor(visit)} detail={visit.user_email} /> },
              { key: 'time', title: 'Date and time', cell: (visit) => <>{capital(dayWord(visit.date, today))}<small className="adm-under">{clockTime(visit.start_time)}</small></> },
              { key: 'why', title: 'Purpose', cell: (visit) => <>{visit.reason}{visit.official_name_snapshot ? <small className="adm-under">With {visit.official_name_snapshot}</small> : null}</> },
              { key: 'status', title: 'Status', cell: (visit) => <><VisitPill visit={visit} />{visit.request_source === 'walk_in' ? <small className="adm-under">Booked at the counter</small> : null}</> },
            ]} />
          <Pager page={current} pageSize={PAGE_SIZE} total={found.length} onPage={setPage} />
        </ListState>
      )}
      {open && !booking ? <VisitDrawer key={open.id} visit={open} onClose={() => setOpenId(null)} onChanged={changed} /> : null}
      {booking ? <BookDialog date={booking} onClose={() => setBooking(null)} onBooked={booked} /> : null}
    </>
  )
}
