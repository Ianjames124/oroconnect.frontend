/** Messages, second tab: every email handed to the provider, and what became of it. Text messages: SmsMessages.jsx. */
import { useCallback, useEffect, useState } from 'react'
import Bars from '../../admin-ui/Bars.jsx'
import { csv, saveCsv } from '../../admin-ui/csv.js'
import { DataTable, EmptyState, ErrorState, ListState, Loading, Pager } from '../../admin-ui/data.jsx'
import { capital, dayTime, manilaNow } from '../../admin-ui/format.js'
import { useIntent } from '../../admin-ui/intent.js'
import LineChart from '../../admin-ui/LineChart.jsx'
import { Button, Note, PageHead, Person, SearchBox, Segmented, Select, Stats } from '../../admin-ui/parts.jsx'
import { problem } from '../../admin-ui/serverData.js'
import { useShell } from '../../admin-ui/shell.js'
import { useSource } from '../../admin-ui/useSource.js'
import MessageDrawer from '../messages/MessageDrawer.jsx'
import { loadFailures, loadLog, loadPerDay, loadTotals, loadWholeLog, LOG_COLUMNS, LOG_PAGE } from '../messages/messageData.js'
import '../messages/messages.css'
import ResultPill from '../messages/ResultPill.jsx'

const NONE = { search: '', status: '', date: '' }

export default function NotificationAnalytics() {
  const intent = useIntent()
  const { toast } = useShell()
  const today = manilaNow().date
  const [range, setRange] = useState('14')
  const [typed, setTyped] = useState(intent?.q ?? '')
  const [filters, setFilters] = useState({ ...NONE, search: (intent?.q ?? '').trim() })
  const [page, setPage] = useState(1)
  const [opened, setOpened] = useState(null)
  const [exporting, setExporting] = useState(false)

  const totals = useSource(loadTotals)
  const perDay = useSource(useCallback((signal) => loadPerDay(Number(range), today, signal), [range, today]))
  const failures = useSource(loadFailures)
  const log = useSource(useCallback((signal) => loadLog(filters, page, signal), [filters, page]))

  // The server does the searching, so wait until the person pauses.
  useEffect(() => {
    const search = typed.trim()
    if (search === filters.search) return undefined
    const timer = setTimeout(() => { setFilters((before) => ({ ...before, search })); setPage(1) }, 300)
    return () => clearTimeout(timer)
  }, [typed, filters.search])

  const filter = (key) => (value) => { setFilters((before) => ({ ...before, [key]: value })); setPage(1) }
  const clear = () => { setTyped(''); setFilters(NONE); setPage(1) }
  const filtered = Object.values(filters).some(Boolean)
  const all = [totals, perDay, failures, log]

  const save = async () => {
    setExporting(true)
    try {
      const { rows, total } = await loadWholeLog(filters)
      if (!rows.length) toast('Nothing matches, so there is nothing to export.', { problem: true })
      else {
        saveCsv(`delivery-log-${today}`, csv([LOG_COLUMNS.map(([name]) => name), ...rows.map((row) => LOG_COLUMNS.map(([, value]) => value(row)))]))
        toast(rows.length < total ? `Exported the latest ${rows.length.toLocaleString()} of ${total.toLocaleString()} messages.` : `Exported ${rows.length.toLocaleString()} ${rows.length === 1 ? 'message' : 'messages'}.`)
      }
    } catch (error) {
      toast(problem(error), { problem: true })
    }
    setExporting(false)
  }
  const sent = (message, bad) => {
    toast(message, { problem: bad })
    for (const source of all) void source.reload()
  }

  const { data: sums } = totals
  return (
    <>
      <PageHead title="Delivery log" actions={<Button variant="line" icon="down" busy={exporting} onClick={save}>Export log</Button>}>
        Every email OroConnect handed to the provider. Accepted means the provider took it, not that the resident read it. Text messages are in the SMS tab.
      </PageHead>
      {totals.error ? <Note tone="x" icon="alert" role="alert" className="adm-banner" action={<Button variant="soft" small onClick={totals.reload}>Try again</Button>}>The totals could not be loaded. {totals.error}</Note> : null}
      <Stats items={[
        [sums?.total.toLocaleString(), 'messages'], [sums?.accepted, 'accepted by the provider'], [sums?.failed.toLocaleString(), 'failed or not certain'],
        [sums?.today.toLocaleString(), 'today'],
      ]} />
      <div className="adm-wide">
        <section>
          <div className="adm-between"><h2 className="adm-h2">Messages per day</h2>
            <Segmented label="Days to show" value={range} onChange={setRange} options={[{ value: '7', label: '7 days' }, { value: '14', label: '14 days' }]} /></div>
          {perDay.error ? <ErrorState what="Messages per day" message={perDay.error} onRetry={perDay.reload} /> : !perDay.data ? <Loading what="messages per day" rows={4} /> : (
            <LineChart what="Messages per day" days={perDay.data.days} today={today} busy={perDay.busy}
              series={[{ name: 'Email', colour: 'var(--c2)', values: perDay.data.email }]} />
          )}
        </section>
        <section className="adm-form">
          <h2 className="adm-h2">Failures by reason</h2>
          {failures.error ? <ErrorState what="Failures" message={failures.error} onRetry={failures.reload} /> : !failures.data ? <Loading what="failures" rows={3} />
            : failures.data.reasons.length ? <Bars items={failures.data.reasons} colour="var(--c3)" /> : <p className="adm-mut">No failures.</p>}
          {failures.data && failures.data.read < failures.data.total ? <p className="adm-mut adm-sm">Counted from the latest {failures.data.read} of {failures.data.total.toLocaleString()} failures.</p> : null}
        </section>
      </div>
      <section className="adm-section">
        <div className="adm-bar">
          <SearchBox label="Search recipient or message" value={typed} onChange={setTyped} />
          <Select label="Result" value={filters.status} onChange={filter('status')} options={[['', 'Every result'], ['success', 'Accepted'], ['failed', 'Failed or not certain'], ['uncertain', 'Not certain only']]} />
          <input type="date" className="adm-in" aria-label="Date" value={filters.date} max={today} onChange={(event) => filter('date')(event.target.value)} />
          {filtered ? <Button variant="soft" onClick={clear}>Clear filters</Button> : null}
        </div>
        <ListState what="Messages" loading={!log.data} error={log.error} count={log.data?.total} filtered={filtered} onRetry={log.reload} onClear={clear}
          empty={<EmptyState title="No messages yet">Emails are listed here as they go out.</EmptyState>}>
          <div aria-busy={log.busy || undefined}>
            <DataTable caption="Messages" rows={log.data?.rows ?? []} onOpen={setOpened} openLabel={(row) => `Open the message to ${row.user_name || row.recipient}`} columns={[
              { key: 'who', title: 'Recipient', cell: (row) => <Person name={row.user_name || row.recipient} detail={row.user_name ? row.recipient : ''} /> },
              { key: 'message', title: 'Message', cell: (row) => row.message },
              { key: 'sent', title: 'Sent', cell: (row) => capital(dayTime(row.created_at, today)) },
              { key: 'result', title: 'Result', cell: (row) => <ResultPill row={row} /> },
            ]} />
          </div>
          <Pager page={page} pageSize={LOG_PAGE} total={log.data?.total ?? 0} onPage={setPage} />
        </ListState>
      </section>
      {opened ? <MessageDrawer key={opened.id} row={opened} onClose={() => setOpened(null)} onSent={sent} /> : null}
    </>
  )
}
