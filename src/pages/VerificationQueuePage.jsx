/** Residents, second tab: comparing uploaded IDs with the masterlist and deciding on them. */
import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { EmptyState, ListState } from '../admin-ui/data.jsx'
import { useIntent } from '../admin-ui/intent.js'
import { Avatar, PageHead, SearchBox, Select } from '../admin-ui/parts.jsx'
import { useShell } from '../admin-ui/shell.js'
import { useSource } from '../admin-ui/useSource.js'
import AutoApprovals from '../admin/verification/AutoApprovals.jsx'
import ReviewPanel from '../admin/verification/ReviewPanel.jsx'
import Suggestions from '../admin/verification/Suggestions.jsx'
import { loadQueue, loadStageCounts, matchesCheck, personOf, RISK, STAGE } from '../admin/verification/verificationData.js'
import '../admin/residents/residents.css'

const SHOWN = 50
const WAITING = ['open', 'pending', 'under_review']
const byDate = (a, b) => String(a.created_at).localeCompare(String(b.created_at))
const SORTS = { urgent: ['Most urgent first'], new: ['Newest first', (a, b) => byDate(b, a)], old: ['Oldest first', byDate] }

/** Everyone in line, as a strip that scrolls sideways and keeps the chosen person in sight. */
function Queue({ rows, chosen, onPick }) {
  const strip = useRef(null)
  const [shown, setShown] = useState(SHOWN)
  const until = Math.max(shown, rows.findIndex((row) => row.id === chosen) + 1)
  useLayoutEffect(() => {
    const box = strip.current
    const button = box?.querySelector('[aria-pressed="true"]')
    if (!button) return
    const outer = box.getBoundingClientRect()
    const inner = button.getBoundingClientRect()
    if (inner.left < outer.left) box.scrollLeft -= outer.left - inner.left + 12
    else if (inner.right > outer.right) box.scrollLeft += inner.right - outer.right + 12
  }, [chosen])
  return (
    <div ref={strip} className="adm-queue adm-scroll" role="group" aria-label="People in line">
      {rows.slice(0, until).map((row) => (
        <button key={row.id} type="button" aria-pressed={row.id === chosen} onClick={() => onPick(row.id)}><Avatar name={personOf(row)} />{personOf(row)}</button>
      ))}
      {rows.length > until ? <button type="button" onClick={() => setShown(until + SHOWN)}>&nbsp;Show {Math.min(SHOWN, rows.length - until)} more of {(rows.length - until).toLocaleString()}</button> : null}
    </div>
  )
}

export default function VerificationQueuePage() {
  const intent = useIntent()
  const { toast, refreshCounts } = useShell()
  const [stage, setStage] = useState('open')
  const [risk, setRisk] = useState('all')
  const [sort, setSort] = useState('urgent')
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState(intent?.check ?? null)
  // Decided a moment ago: they leave the line at once, before the new list has arrived.
  const [decided, setDecided] = useState([])
  const load = useCallback((signal) => loadQueue(stage, signal), [stage])
  const source = useSource(load)
  const totals = useSource(loadStageCounts)
  const { reload: reloadList } = source
  const { reload: reloadTotals } = totals

  const refresh = useCallback(() => {
    void refreshCounts()
    void reloadList()
    void reloadTotals()
  }, [refreshCounts, reloadList, reloadTotals])

  const rows = (source.data ?? []).filter((row) => (risk === 'all' || row.risk_level === risk) && (!search.trim() || matchesCheck(row, search))
    && !(WAITING.includes(stage) && decided.includes(row.id)))
  if (SORTS[sort][1]) rows.sort(SORTS[sort][1])
  const index = Math.max(0, rows.findIndex((row) => row.id === picked))
  const chosen = rows[index]?.id
  const next = rows.length > 1 ? rows[(index + 1) % rows.length].id : null
  const skip = useCallback(() => setPicked(next), [next])
  const label = (key, text) => (totals.data ? `${text} (${totals.data[key].toLocaleString()})` : text)

  const done = (message) => {
    toast(message)
    setDecided((now) => [...now, chosen])
    setPicked(next)
    refresh()
  }

  return (
    <>
      <PageHead title="ID verification">Compare the uploaded ID with the masterlist, then decide. Press A to approve, R to reject, or the right arrow to skip.</PageHead>
      <div className="adm-bar">
        <SearchBox label="Search name or email" value={search} onChange={setSearch} />
        <Select label="Stage" value={stage} onChange={setStage} options={[['open', label('open', 'To decide')], ...Object.entries(STAGE).map(([key, [text]]) => [key, label(key, text)]), ['all', label('all', 'Any stage')]]} />
        <Select label="Risk" value={risk} onChange={setRisk} options={[['all', 'Any risk'], ...Object.entries(RISK).map(([key, [text]]) => [key, text])]} />
        <Select label="Order" value={sort} onChange={setSort} options={Object.entries(SORTS).map(([key, [text]]) => [key, text])} />
      </div>
      <ListState what="ID checks" loading={!source.data} error={source.error} count={rows.length} filtered={Boolean(search.trim()) || risk !== 'all' || stage !== 'open'} onRetry={source.reload}
        onClear={() => { setSearch(''); setRisk('all'); setStage('open') }}
        empty={<EmptyState title="No IDs to check">When a resident uploads an ID, it opens here ready to compare.</EmptyState>}>
        <Queue rows={rows} chosen={chosen} onPick={setPicked} />
        {chosen ? <ReviewPanel key={chosen} id={chosen} onDecided={done} onSkip={next ? skip : null} onChanged={refresh} /> : null}
      </ListState>
      <div className="adm-half adm-below">
        <AutoApprovals />
        <Suggestions />
      </div>
    </>
  )
}
