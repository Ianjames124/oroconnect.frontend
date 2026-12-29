/** Documents, first tab: the requests as a board of stages or as a list. */
import { useEffect, useRef, useState } from 'react'
import { DataTable, EmptyState, ErrorState, ListState, Loading, Pager } from '../../admin-ui/data.jsx'
import { capital, dayWord, manilaNow } from '../../admin-ui/format.js'
import { useIntent } from '../../admin-ui/intent.js'
import { Button, Note, PageHead, Person, SearchBox, Segmented, Select } from '../../admin-ui/parts.jsx'
import { useShell } from '../../admin-ui/shell.js'
import { ask, matches, nextStage, REQUEST_STATUS, requester, shortType, stagesFrom } from './documentWorkflow.js'
import './documents.css'
import RequestFlow from './RequestFlow.jsx'
import { OlderNote, PaymentPill, StatusPill } from './RequestParts.jsx'
import { useRequests } from './useRequests.js'
import WalkInDialog from './WalkInDialog.jsx'

const CARDS = 6
const PAGE_SIZE = 10
const TODO = ['pending', 'approved', 'in_progress']
const label = (status) => REQUEST_STATUS[status][0]

function Card({ request, today, moving, onOpen, onMove, onDrag }) {
  const next = nextStage(request)
  const name = requester(request)
  return (
    <article className="adm-card" data-card={request.id} data-moving={moving || undefined} draggable={Boolean(next) && !moving}
      onDragStart={(event) => { event.dataTransfer.setData('text/plain', String(request.id)); event.dataTransfer.effectAllowed = 'move'; onDrag(request) }}
      onDragEnd={() => onDrag(null)}>
      <button type="button" className="adm-cardname" aria-label={`Open request ${request.id}, ${name}`} onClick={() => onOpen(request)}>{name}</button>
      <p>{shortType(request.document_type)}<br /><span className="adm-mut">{request.purpose}</span></p>
      <div className="adm-cardfoot">
        <span className="adm-mut">{capital(dayWord(request.created_at, today))}</span>
        {['ready_for_pickup', 'released'].includes(request.status) ? <PaymentPill request={request} /> : request.status === 'pending' ? <StatusPill status="pending" /> : null}
        {next && !moving ? <button type="button" className="adm-textlink" aria-label={`${next.verb}: request ${request.id}, ${name}`} onClick={() => onMove(request, next.to)}>{next.verb}</button> : null}
      </div>
    </article>
  )
}

function Board({ stages, rows, countOf, today, moving, onOpen, onMove, onAll, onWrong }) {
  const [dragged, setDragged] = useState(null)
  const [over, setOver] = useState(null)
  const target = dragged && nextStage(dragged)?.to
  const drag = (request) => { setDragged(request); setOver(null) }

  return (
    <div className="adm-board">
      {stages.map((stage) => {
        // Old records that were never accepted wait in the Accepted column, with an Accept button.
        const cards = rows.filter((row) => row.status === stage)
        const waiting = stage === 'approved' ? rows.filter((row) => row.status === 'pending') : []
        const all = [...waiting, ...cards]
        const count = countOf(stage) + (stage === 'approved' ? countOf('pending') : 0)
        const home = dragged && (dragged.status === stage || (dragged.status === 'pending' && stage === 'approved' && target !== stage))
        return (
          <section key={stage} className="adm-stage" aria-label={`${label(stage)}, ${count}`} data-target={target === stage || undefined} data-over={over === stage && target === stage ? '' : undefined}
            onDragOver={(event) => { if (dragged && !home) { event.preventDefault(); setOver(stage) } }}
            onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOver(null) }}
            onDrop={(event) => {
              event.preventDefault()
              if (!dragged) return
              if (target === stage) onMove(dragged, stage, true)
              else onWrong(dragged)
              drag(null)
            }}>
            <h2>{label(stage)}<span>{count.toLocaleString()}</span></h2>
            {all.slice(0, CARDS).map((request) => (
              <Card key={request.id} request={request} today={today} moving={moving?.id === request.id} onOpen={onOpen} onMove={onMove} onDrag={drag} />
            ))}
            {all.length ? null : <p className="adm-mut adm-none">{stage === 'in_progress' ? 'No one is waiting.' : 'No requests here.'}</p>}
            {count > CARDS ? <button type="button" className="adm-textlink" onClick={() => onAll(stage)}>See all {countOf(stage).toLocaleString()}<span className="adm-sr"> {label(stage)}</span></button> : null}
            {waiting.length && count > CARDS ? <button type="button" className="adm-textlink adm-second" onClick={() => onAll('pending')}>Pending {countOf('pending')}</button> : null}
          </section>
        )
      })}
    </div>
  )
}

export default function RequestBoard() {
  const intent = useIntent()
  const { toast, refreshCounts } = useShell()
  const source = useRequests()
  const [view, setView] = useState(intent?.q ? 'list' : 'board')
  const [search, setSearch] = useState(intent?.q ?? '')
  const [type, setType] = useState('all')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [flow, setFlow] = useState(() => (intent?.request ? { request: intent.request } : {}))
  const [walkIn, setWalkIn] = useState(intent?.open === 'new')
  const today = manilaNow().date
  const { data } = source
  const { moving } = flow

  const filter = (change) => (value) => { change(value); setPage(1) }
  const show = (next, only) => { setView(next); setStatus(only); setPage(1) }
  const clear = () => { setSearch(''); setType('all'); setStatus('all'); setPage(1) }

  // A card that was dropped, or is being saved, already stands in its new column.
  const rows = (data?.rows ?? []).map((row) => (moving?.id === row.id ? { ...row, status: moving.to } : row))
  const filtered = Boolean(search.trim()) || type !== 'all'
  const found = rows.filter((row) => (type === 'all' || row.document_type === type) && (!search.trim() || matches(row, search)))
  // Without a filter the server's own totals also cover requests that are not loaded.
  const before = data?.rows.find((row) => row.id === moving?.id)?.status
  const countOf = (key) => (filtered || data.complete
    ? found.filter((row) => row.status === key).length
    : Number(data.counts[key] ?? 0) + (before && before !== key && moving.to === key ? 1 : 0) - (before === key && moving.to !== key ? 1 : 0))
  const listed = found.filter((row) => status === 'all' || (status === 'queue' ? TODO.includes(row.status) : row.status === status))
  const current = Math.min(page, Math.max(1, Math.ceil(listed.length / PAGE_SIZE)))
  const types = [...new Set(rows.map((row) => row.document_type))].filter(Boolean).sort()

  // After a move the button that was pressed is gone; keep the keyboard on the same request.
  const last = useRef(null)
  useEffect(() => {
    if (moving) last.current = moving.id
    else if (last.current && !flow.decision && !flow.payment) {
      if (document.activeElement === document.body) document.querySelector(`[data-card="${last.current}"] button`)?.focus()
      last.current = null
    }
  }, [moving, flow])

  return (
    <>
      <PageHead title="Request board" actions={(
        <>
          <Segmented label="View" value={view} onChange={(next) => show(next, 'all')} options={[{ value: 'board', label: 'Board', icon: 'board' }, { value: 'list', label: 'List', icon: 'more' }]} />
          <Button icon="plus" onClick={() => setWalkIn(true)}>Walk-in request</Button>
        </>
      )}>
        Drag a request to the next stage, or open it to see the paper and record payment.
      </PageHead>
      <div className="adm-bar">
        <SearchBox label="Search resident, purpose or number" value={search} onChange={filter(setSearch)} />
        <Select label="Document type" value={type} onChange={filter(setType)} options={[['all', 'All documents'], ...types.map((name) => [name, name])]} />
        {view === 'list' ? (
          <Select label="Status" value={status} onChange={filter(setStatus)} options={[['all', 'Every status'], ['queue', 'Still to do'], ...['approved', 'in_progress', 'ready_for_pickup', 'released', 'rejected', 'pending'].map((key) => [key, label(key)])]} />
        ) : data?.counts.rejected ? <Button variant="line" onClick={() => show('list', 'rejected')}>Rejected ({countOf('rejected')})</Button> : null}
      </div>
      <OlderNote source={source} open />
      {data?.feesFailed ? <Note tone="x" icon="alert" role="alert" className="adm-older" action={<Button variant="soft" small busy={source.busy} onClick={source.reload}>Try again</Button>}>Fees and payments could not be loaded, so they are not shown.</Note> : null}

      {view === 'list' ? (
        <ListState what="Document requests" loading={!data} error={data ? '' : source.error} count={listed.length} filtered={filtered || status !== 'all'} onRetry={source.reload} onClear={clear}
          empty={<EmptyState title="No document requests" action={<Button variant="gold" icon="plus" onClick={() => setWalkIn(true)}>New walk-in request</Button>}>Requests from residents and the front desk land here.</EmptyState>}>
          <DataTable caption="Document requests" rows={listed.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)} onOpen={(row) => setFlow({ request: row })} openLabel={(row) => `Open request ${row.id}, ${requester(row)}`}
            columns={[
              { key: 'who', title: 'Resident', cell: (row) => <Person name={requester(row)} detail={`Request ${row.id}`} /> },
              { key: 'type', title: 'Document', cell: (row) => shortType(row.document_type) },
              { key: 'purpose', title: 'Purpose', cell: (row) => row.purpose },
              { key: 'status', title: 'Status', cell: (row) => <StatusPill status={row.status} /> },
              { key: 'when', title: 'Requested', cell: (row) => <>{capital(dayWord(row.created_at, today))}{row.request_source === 'walk_in' ? <small className="adm-under">Walk-in</small> : null}</> },
            ]} />
          <Pager page={current} pageSize={PAGE_SIZE} total={listed.length} onPage={setPage} />
        </ListState>
      ) : data ? (
        filtered && !found.length
          ? <EmptyState title="Nothing matches" action={<Button variant="soft" onClick={clear}>Clear filters</Button>}>Try a shorter search or clear the filters.</EmptyState>
          : <Board stages={stagesFrom(data.rows.some((row) => ['pending', 'approved'].includes(row.status)))} rows={found} countOf={countOf} today={today} moving={moving} onOpen={(row) => setFlow({ request: row })} onAll={(stage) => show('list', stage)}
              onMove={(row, to, dropped) => setFlow({ ...ask(row, to), moving: dropped ? { id: row.id, to } : null })}
              onWrong={(row) => toast(`Requests move forward one stage at a time. The next stage for ${requester(row)} is ${label(nextStage(row).to)}.`, { problem: true })} />
      ) : source.error ? <ErrorState what="Document requests" message={source.error} onRetry={source.reload} /> : <Loading what="document requests" />}

      <RequestFlow flow={flow} setFlow={setFlow} reload={source.reload} />
      {walkIn ? (
        <WalkInDialog resident={intent?.resident} onClose={() => setWalkIn(false)} onCreated={(resident, made) => {
          setWalkIn(false)
          toast(`${made.name} requested for ${resident.display_name || resident.account_name || 'the resident'}.`)
          void refreshCounts()
          void source.reload()
        }} />
      ) : null}
    </>
  )
}
