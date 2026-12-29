/**
 * Today: what is waiting, who is coming, and how requests are moving.
 * Every part loads and fails on its own (see admin-ui/today/todayData.js).
 */
import '../admin-ui/today/today.css'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorState, Loading } from '../admin-ui/data.jsx'
import { manilaNow } from '../admin-ui/format.js'
import LineChart from '../admin-ui/LineChart.jsx'
import { Chips, Stats } from '../admin-ui/parts.jsx'
import DayHero from '../admin-ui/today/DayHero.jsx'
import { loadAnnouncements, loadHours, loadRequests, loadTodo, loadTotals, loadTrend, loadVisits } from '../admin-ui/today/todayData.js'
import { Announcements, DoNext, LatestRequests, Part, RequestSplit, VisitDrawer, VisitList } from '../admin-ui/today/TodayParts.jsx'
import { useSource } from '../admin-ui/useSource.js'
import { useAuth } from '../context/useAuth.jsx'

const RANGES = [7, 14, 30].map((days) => ({ value: days, label: `${days} days` }))

function useManilaNow() {
  const [now, setNow] = useState(() => manilaNow())
  useEffect(() => {
    const timer = setInterval(() => setNow((old) => {
      const next = manilaNow()
      return next.time === old.time && next.date === old.date ? old : next
    }), 15000)
    return () => clearInterval(timer)
  }, [])
  return now
}

const some = (count, one, many) => (count ? `${count.toLocaleString()} ${count === 1 ? one : many}` : '')

/** "Waiting for you: …", from the numbers that are known. */
function waitingText({ data }) {
  if (!data) return ''
  const parts = [
    some(data.requests?.total, 'document request', 'document requests'),
    some(data.checks?.total, 'ID check', 'ID checks'),
    some(data.complaints?.total, 'complaint', 'complaints'),
    some(data.visits?.total, 'visit to confirm', 'visits to confirm'),
  ].filter(Boolean)
  if (!parts.length) return data.failed.length ? '' : 'Nothing is waiting for you.'
  return `Waiting for you: ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]}.`
}

const withDetail = (label, ...details) => [label, ...details.filter(Boolean)].join(', ')
const shown = (count) => count?.toLocaleString()

function totalItems(totals, requests) {
  const { residents, linked, verified, visits, confirmed, complaints } = totals ?? {}
  return [
    [shown(residents), withDetail('residents', linked != null && `${shown(linked)} with accounts`, verified != null && `${shown(verified)} verified`)],
    [shown(requests?.counts.all), 'document requests'],
    [shown(visits), withDetail('appointments', confirmed != null && `${shown(confirmed)} confirmed`)],
    [shown(complaints?.all), withDetail('complaints', complaints && `${complaints.fresh} new, ${complaints.handled} being handled, ${complaints.done} resolved`)],
  ]
}

export default function Dashboard() {
  const { user } = useAuth()
  const now = useManilaNow()
  const today = now.date
  const [range, setRange] = useState(7)
  const [visit, setVisit] = useState(null)

  const visits = useSource(useCallback((signal) => loadVisits(today, signal), [today]))
  const hours = useSource(useCallback((signal) => loadHours(today, signal), [today]))
  const todo = useSource(useCallback((signal) => loadTodo(today, signal), [today]))
  const requests = useSource(loadRequests)
  const announcements = useSource(loadAnnouncements)
  const trend = useSource(useCallback((signal) => loadTrend(range, today, signal), [range, today]))
  const totals = useSource(loadTotals)

  const reloadWork = () => { void todo.reload(); void requests.reload() }

  return (
    <>
      <DayHero name={user?.name || 'Admin'} now={now} waiting={waitingText(todo)} visits={visits} hours={hours} onVisit={setVisit} />

      <div className="adm-two adm-sec">
        <Part title="Do next" what="Tasks" source={todo} rows={6}>
          {(data) => <DoNext todo={data} reload={reloadWork} today={today} />}
        </Part>
        <div className="adm-stack">
          <Part title="Document requests" what="Document requests" source={requests} side={<Link className="adm-textlink" to="/documents">Open board</Link>}>
            {(data) => <RequestSplit counts={data.counts} />}
          </Part>
          <Part title="Showing to residents" what="Announcements" source={announcements} rows={2} side={<Link className="adm-textlink" to="/announcements">Edit</Link>}>
            {(rows) => <Announcements rows={rows} today={today} />}
          </Part>
        </div>
      </div>

      <section className="adm-sec">
        <div className="adm-sechead">
          <h2 className="adm-h2">Service requests by day</h2>
          <Chips label="Days to show" value={range} onChange={setRange} options={RANGES} />
        </div>
        {trend.data ? (
          <LineChart what="Service requests by day" days={trend.data.days} today={today} busy={trend.busy} series={[
            { name: 'Documents', colour: 'var(--c1)', values: trend.data.documents },
            { name: 'Appointments', colour: 'var(--c2)', values: trend.data.appointments },
            { name: 'Complaints', colour: 'var(--c3)', values: trend.data.complaints },
          ]} />
        ) : trend.error ? <ErrorState what="Service requests" message={trend.error} onRetry={trend.reload} /> : <Loading what="service requests" rows={4} />}
      </section>

      <div className="adm-two adm-sec">
        <Part title="Latest document requests" what="Latest requests" source={requests} rows={6}>
          {(data) => <LatestRequests rows={data.latest} today={today} />}
        </Part>
        <Part title="Visits today" what="Visits" source={visits} side={<Link className="adm-textlink" to="/appointments">Open calendar</Link>}>
          {(rows) => <VisitList rows={rows} onOpen={setVisit} />}
        </Part>
      </div>

      <section className="adm-sec" aria-label="Totals" aria-busy={totals.busy || undefined}>
        <Stats items={totalItems(totals.data, requests.data)} />
        {totals.error || totals.data?.failed ? (
          <p className="adm-mut" role="alert">Some totals could not be loaded. <button type="button" className="adm-textlink" onClick={totals.reload}>Try again</button></p>
        ) : null}
      </section>

      {visit ? <VisitDrawer visit={visit} onClose={() => setVisit(null)} /> : null}
    </>
  )
}
