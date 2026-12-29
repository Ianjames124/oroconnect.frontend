/** Reports, first tab: who changed what. */
import { useCallback, useEffect, useState } from 'react'
import { DataTable, EmptyState, ListState, Pager } from '../admin-ui/data.jsx'
import { capital, dayTime, manilaNow } from '../admin-ui/format.js'
import { Button, Note, PageHead, Pill, SearchBox, Select, Stats } from '../admin-ui/parts.jsx'
import { useSource } from '../admin-ui/useSource.js'
import ActivityDrawer from '../admin/reports/ActivityDrawer.jsx'
import { actorOf, areaOf, AREAS, detailOf, loadActivity, loadActivityTotals, NO_FILTERS, whatOf } from '../admin/reports/reportData.js'

const SIZES = [10, 20, 50, 100].map((size) => [String(size), `${size} a page`])

export default function ActivityLogs() {
  const today = manilaNow().date
  const [typed, setTyped] = useState('')
  const [filters, setFilters] = useState(NO_FILTERS)
  const [only, setOnly] = useState('')
  const [page, setPage] = useState(1)
  const [size, setSize] = useState('10')
  const [opened, setOpened] = useState(null)
  const totals = useSource(loadActivityTotals)
  const log = useSource(useCallback((signal) => loadActivity(filters, page, Number(size), signal), [filters, page, size]))

  const change = (next) => { setFilters((before) => ({ ...before, ...next })); setPage(1) }
  const clear = () => { setTyped(''); setOnly(''); change(NO_FILTERS) }
  // The server does the searching, so wait until the person pauses.
  useEffect(() => {
    const search = typed.trim()
    if (search === filters.search) return undefined
    const timer = setTimeout(() => { setFilters((before) => ({ ...before, search })); setPage(1) }, 300)
    return () => clearTimeout(timer)
  }, [typed, filters.search])

  /** From the open action to all others like it; other filters would only hide some of them. */
  const showOnly = (filter) => {
    setTyped('')
    setOnly(filter.actor_id ? `Only by ${actorOf(opened)}` : `Only “${whatOf(opened)}”`)
    change({ ...NO_FILTERS, ...filter })
    setOpened(null)
  }

  return (
    <>
      <PageHead title="Activity log">Who changed what, newest first. Times are Asia/Manila.</PageHead>
      {totals.error ? <Note tone="x" icon="alert" role="alert" className="adm-banner" action={<Button variant="soft" small onClick={totals.reload}>Try again</Button>}>The totals could not be loaded. {totals.error}</Note> : null}
      <Stats items={[[totals.data?.today.toLocaleString(), 'today'], [totals.data?.week.toLocaleString(), 'in the last 7 days'], [totals.data?.total.toLocaleString(), 'in total']]} />
      <div className="adm-bar">
        <SearchBox label="Search action or person" value={typed} onChange={setTyped} />
        <Select label="Area" value={filters.module} onChange={(module) => change({ module })} options={[['', 'Every area'], ...Object.entries(AREAS)]} />
        <label className="adm-date">From <input type="date" className="adm-in" value={filters.date_from} max={filters.date_to || today} onChange={(event) => change({ date_from: event.target.value })} /></label>
        <label className="adm-date">To <input type="date" className="adm-in" value={filters.date_to} min={filters.date_from || undefined} max={today} onChange={(event) => change({ date_to: event.target.value })} /></label>
        {Object.values(filters).some(Boolean) ? <Button variant="soft" icon={only ? 'x' : undefined} aria-label={only ? `${only}. Clear filters` : undefined} onClick={clear}>{only || 'Clear filters'}</Button> : null}
      </div>
      <ListState what="The activity log" loading={!log.data} error={log.error} count={log.data?.total} filtered={Object.values(filters).some(Boolean)} onRetry={log.reload} onClear={clear}
        empty={<EmptyState title="Nothing logged yet">Every change you make in OroConnect is written here.</EmptyState>}>
        <div aria-busy={log.busy || undefined}>
          <DataTable caption="Activity" rows={log.data?.rows ?? []} onOpen={setOpened} openLabel={(item) => `Open ${whatOf(item)}, ${detailOf(item) || `log ${item.id}`}`} columns={[
            { key: 'what', title: 'What happened', cell: (item) => <>{whatOf(item)}{detailOf(item) ? <span className="adm-clip">{detailOf(item)}</span> : null}</> },
            { key: 'by', title: 'By', cell: actorOf },
            { key: 'area', title: 'Area', cell: (item) => <Pill>{areaOf(item)}</Pill> },
            { key: 'when', title: 'When', cell: (item) => capital(dayTime(item.created_at, today)) },
          ]} />
        </div>
        <div className="adm-paging">
          <Pager page={page} pageSize={Number(size)} total={log.data?.total ?? 0} onPage={setPage} />
          <Select label="Rows on a page" value={size} onChange={(next) => { setSize(next); setPage(1) }} options={SIZES} />
        </div>
      </ListState>
      {opened ? <ActivityDrawer item={opened} onOnly={showOnly} onClose={() => setOpened(null)} /> : null}
    </>
  )
}
