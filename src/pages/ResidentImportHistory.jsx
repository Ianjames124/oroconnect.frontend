/** Residents, import history: every masterlist import that was saved. Only what was recorded at that time. */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DataTable, EmptyState, ListState, Pager } from '../admin-ui/data.jsx'
import { capital, dayTime, manilaNow } from '../admin-ui/format.js'
import { Drawer } from '../admin-ui/overlays.jsx'
import { Button, Note, PageHead, Pill, SearchBox } from '../admin-ui/parts.jsx'
import { useSource } from '../admin-ui/useSource.js'
import { DownloadResult } from '../admin/residents/import/ConfirmStep.jsx'
import { count, HISTORY_SIZE, loadHistory } from '../admin/residents/import/importData.js'
import { Facts } from '../admin/residents/ResidentParts.jsx'
import '../admin/residents/residents.css'
import '../admin/residents/import/import.css'

const NONE = { search: '', from: '', to: '' }
const UNKNOWN = <span className="adm-mut">Not recorded</span>
const known = (value) => (value === null ? UNKNOWN : value.toLocaleString())
const records = (ranges) => ranges.map(([from, to]) => (from === to ? `${from}` : `${from} to ${to}`)).join(', ')

function Entry({ entry, today, onClose }) {
  return (
    <Drawer title={entry.reference ?? 'Import without a reference'} onClose={onClose}>
      <Facts rows={[
        ['When', capital(dayTime(entry.saved_at, today))], ['Administrator', known(entry.administrator)], ['Status', <Pill key="done" tone="k" icon="check">Completed</Pill>],
        ['Done with', entry.source === 'website' ? 'This website' : 'The import program on a computer'], ['File', known(entry.file_name)], ['Kind of file', known(entry.file_format?.toUpperCase() ?? null)],
      ]} />
      <section>
        <h3 className="adm-h3">Residents</h3>
        <Facts rows={[
          ['Imported', known(entry.imported)], ['Already listed', known(entry.existing)], ['Repeated, skipped', known(entry.skipped)], ['Excluded', known(entry.excluded)], ['Held for review', known(entry.held)],
          ['Rows corrected', known(entry.corrected)], ['Confirmed as other people', known(entry.confirmed)], ['Record numbers', entry.records.length ? records(entry.records) : UNKNOWN],
        ]} />
      </section>
      <Note>Only an import that was finished is kept here. One that was stopped or failed added nobody.</Note>
      {entry.reference ? <div className="adm-row"><DownloadResult reference={entry.reference} /></div> : null}
    </Drawer>
  )
}

export default function ResidentImportHistory() {
  const navigate = useNavigate()
  const today = manilaNow().date
  const [typed, setTyped] = useState('')
  const [filters, setFilters] = useState(NONE)
  const [page, setPage] = useState(1)
  const [opened, setOpened] = useState(null)
  const { data, error, busy, reload } = useSource(useCallback((signal) => loadHistory(filters, page, signal), [filters, page]))
  const change = (next) => { setFilters((before) => ({ ...before, ...next })); setPage(1) }
  const clear = () => { setTyped(''); change(NONE) }
  useEffect(() => {
    const search = typed.trim()
    if (search === filters.search) return undefined
    const timer = setTimeout(() => { setFilters((before) => ({ ...before, search })); setPage(1) }, 300)
    return () => clearTimeout(timer)
  }, [typed, filters.search])
  const filtered = Object.values(filters).some(Boolean)

  return (
    <>
      <PageHead title="Import history" actions={(
        <>
          <Button variant="line" icon="left" onClick={() => navigate('/residents')}>Back to the masterlist</Button>
          <Button icon="doc" onClick={() => navigate('/residents/import')}>Import masterlist</Button>
        </>
      )}>Every finished masterlist import, newest first. Times are Philippine time.</PageHead>
      <div className="adm-bar">
        <SearchBox label="Search reference, administrator or file" value={typed} onChange={setTyped} />
        <label className="adm-date">From <input type="date" className="adm-in" value={filters.from} max={filters.to || today} onChange={(event) => change({ from: event.target.value })} /></label>
        <label className="adm-date">To <input type="date" className="adm-in" value={filters.to} min={filters.from || undefined} max={today} onChange={(event) => change({ to: event.target.value })} /></label>
        {filtered ? <Button variant="soft" onClick={clear}>Clear filters</Button> : null}
      </div>
      <ListState what="The import history" loading={!data} error={error} count={data?.total} filtered={filtered} onRetry={reload} onClear={clear}
        empty={<EmptyState title="No imports yet">Every finished masterlist import is listed here.</EmptyState>}>
        <div aria-busy={busy || undefined}>
          <DataTable caption="Imports" rows={data?.rows ?? []} onOpen={setOpened} openLabel={(entry) => `Open ${entry.reference ?? 'import'}, ${dayTime(entry.saved_at, today)}`} columns={[
            { key: 'when', title: 'When', cell: (entry) => <>{capital(dayTime(entry.saved_at, today))}<small className="adm-under">{entry.reference ?? 'No reference recorded'}</small></> },
            { key: 'by', title: 'Administrator', cell: (entry) => known(entry.administrator) },
            { key: 'file', title: 'File', cell: (entry) => <>{known(entry.file_name)}{entry.file_format ? <small className="adm-under">{entry.file_format.toUpperCase()}</small> : null}</> },
            { key: 'result', title: 'Result', cell: (entry) => <><Pill tone="k" icon="check">Completed</Pill><small className="adm-under">{entry.imported === null ? 'Number not recorded' : `${count(entry.imported, 'resident', 'residents')} imported`}</small></> },
          ]} />
        </div>
        <Pager page={page} pageSize={HISTORY_SIZE} total={data?.total ?? 0} onPage={setPage} />
      </ListState>
      {opened ? <Entry entry={opened} today={today} onClose={() => setOpened(null)} /> : null}
    </>
  )
}
