/** One week of visits: a grid of seven days on wide screens, one day at a time on narrow ones (appointments.css chooses). */
import { EmptyState } from '../../admin-ui/data.jsx'
import { clockTime, longDate } from '../../admin-ui/format.js'
import Icon from '../../admin-ui/Icon.jsx'
import { Button } from '../../admin-ui/parts.jsx'
import { isOff, minutes, statusOf, VISIT_STATUS, visitor, words } from './visitData.js'
import { VisitPill } from './VisitParts.jsx'

const label = (visit) => `${clockTime(visit.start_time)}, ${visitor(visit)}, ${visit.reason || 'no purpose given'}, ${VISIT_STATUS[statusOf(visit)]?.[0] ?? visit.status}`

/** Visits at the same time: one is shown, the kept one before cancelled ones, and the rest are counted. */
function byTime(visits) {
  const times = new Map()
  for (const visit of visits) times.set(visit.start_time, [...(times.get(visit.start_time) ?? []), visit])
  return [...times.values()].map((group) => [...group].sort((a, b) => isOff(a) - isOff(b)))
}

function WeekGrid({ days, today, visits, closed, canBook, onOpen, onBook, onMore }) {
  const timed = visits.filter((visit) => minutes(visit.start_time) !== null)
  const first = Math.min(8, ...timed.map((visit) => Math.floor(minutes(visit.start_time) / 60)))
  const last = Math.max(17, ...timed.map((visit) => Math.ceil((minutes(visit.end_time) ?? minutes(visit.start_time) + 30) / 60)))
  const hours = Array.from({ length: last - first }, (_, index) => first + index)
  return (
    <div className="adm-week" style={{ '--hours': hours.length }}>
      <div className="adm-weekhours" aria-hidden="true">{hours.map((hour) => <span key={hour}>{clockTime(`${hour}:00`).replace(':00', '')}</span>)}</div>
      {days.map((day) => {
        const shut = closed(day)
        return (
          <section key={day} className="adm-weekday" aria-label={longDate(day)} data-today={day === today || undefined} data-off={shut ? '' : undefined}>
            <h2>{words(day, { weekday: 'short' })}<b>{Number(day.slice(8))}</b></h2>
            <div>
              {shut ? <p>{shut}</p> : canBook(day) ? <button type="button" className="adm-weekadd" aria-label={`Book a visit on ${longDate(day)}`} title="Book a visit on this day" onClick={() => onBook(day)} /> : null}
              {byTime(timed.filter((visit) => visit.date === day)).map(([visit, ...more]) => {
                const from = minutes(visit.start_time)
                const status = statusOf(visit)
                return (
                  <div key={visit.id} className="adm-visit" style={{ '--at': (from - first * 60) / 30, '--long': Math.max(1, ((minutes(visit.end_time) ?? from + 30) - from) / 30) }}>
                    <button type="button" data-status={status} aria-label={label(visit)} title={label(visit)} onClick={() => onOpen(visit)}>
                      <span><b>{visitor(visit)}</b>{status === 'completed' || status === 'pending' ? <Icon name={VISIT_STATUS[status][2]} /> : null}</span>
                      <small>{clockTime(visit.start_time)}, {visit.reason}</small>
                    </button>
                    {more.length ? <button type="button" className="adm-visitmore" aria-label={`${more.length} more at ${clockTime(visit.start_time)}, ${longDate(day)}`} onClick={() => onMore(day)}>+{more.length}</button> : null}
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}
    </div>
  )
}

function DayAgenda({ days, day, visits, filtered, closed, canBook, onDay, onOpen, onBook }) {
  const rows = visits.filter((visit) => visit.date === day)
  const shut = closed(day)
  return (
    <div className="adm-agenda">
      <div className="adm-days" role="group" aria-label="Day">
        {days.map((item) => (
          <button key={item} type="button" aria-pressed={item === day} aria-label={longDate(item)} onClick={() => onDay(item)}>{words(item, { weekday: 'short' })}<b>{Number(item.slice(8))}</b></button>
        ))}
      </div>
      {rows.length ? (
        <>
          {shut ? <p className="adm-mut">{shut === 'Closed' ? 'Closed for new bookings.' : `Closed for new bookings: ${shut}`}</p> : null}
          <ul>
            {rows.map((visit) => (
              <li key={visit.id}>
                <button type="button" className="adm-agendabtn" aria-label={label(visit)} onClick={() => onOpen(visit)}>
                  <b>{clockTime(visit.start_time)}</b><span>{visitor(visit)}<small className="adm-under">{visit.reason}</small></span><VisitPill visit={visit} />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : filtered ? <EmptyState title="Nothing matches on this day">Try another day, or clear the search.</EmptyState>
        : shut ? <EmptyState title="Closed">{shut === 'Closed' ? 'Sunday is never open for visits.' : shut}</EmptyState>
          : <EmptyState title="No visits this day" action={canBook(day) ? <Button variant="soft" icon="plus" onClick={() => onBook(day)}>Book a visit</Button> : null} />}
    </div>
  )
}

/** `closed(date)` gives the reason a date is closed, or ''. `canBook(date)` is false for dates that have passed. */
export default function VisitCalendar(props) {
  return <><WeekGrid {...props} /><DayAgenda {...props} /></>
}
