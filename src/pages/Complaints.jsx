/** Complaints: a list to pick from beside the one that is open; on a phone, one after the other. */
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { EmptyState, ListState } from '../admin-ui/data.jsx'
import { capital, dayWord, manilaNow } from '../admin-ui/format.js'
import { useIntent } from '../admin-ui/intent.js'
import { Button, Chips, PageHead, SearchBox, Select } from '../admin-ui/parts.jsx'
import { useShell } from '../admin-ui/shell.js'
import { useSource } from '../admin-ui/useSource.js'
import ComplaintDetail from '../admin/complaints/ComplaintDetail.jsx'
import ComplaintDialog from '../admin/complaints/ComplaintDialog.jsx'
import { COMPLAINT_STATUS, filer, findComplaint, loadComplaints, statusOf } from '../admin/complaints/complaintData.js'
import { ComplaintPill } from '../admin/complaints/ComplaintParts.jsx'
import '../admin/complaints/complaints.css'

const STEP = 30

export default function Complaints() {
  const intent = useIntent()
  const { toast, refreshCounts } = useShell()
  const source = useSource(loadComplaints)
  const [search, setSearch] = useState(intent?.q ?? '')
  const [status, setStatus] = useState('all')
  const [category, setCategory] = useState('all')
  const [date, setDate] = useState('')
  const [picked, setPicked] = useState(intent?.complaint ?? null)
  const [open, setOpen] = useState(Boolean(intent?.complaint))
  const [limit, setLimit] = useState(STEP)
  const [drafts, setDrafts] = useState({})
  const [filing, setFiling] = useState(intent?.open === 'new')
  const listRef = useRef(null)
  const detail = useRef(null)

  const rows = source.data ?? []
  const today = manilaNow().date
  const near = rows.filter((row) => (category === 'all' || row.category === category) && (!date || row.day === date) && findComplaint(row, search))
  const found = near.filter((row) => status === 'all' || statusOf(row) === status)
  const filtered = Boolean(search.trim() || date) || status !== 'all' || category !== 'all'
  // The open one stays open when its new stage takes it out of the list.
  const current = rows.find((row) => String(row.id) === String(picked)) ?? found[0]
  const shown = found.slice(0, Math.max(limit, found.indexOf(current) + 1))
  const categories = [...new Set(rows.map((row) => row.category).filter(Boolean))].sort((a, b) => a.localeCompare(b))
  const tally = (key) => (source.data ? near.filter((row) => statusOf(row) === key).length : null)

  const filter = (change) => (value) => { change(value); setPicked(null); setOpen(false); setLimit(STEP) }
  const clear = () => { setSearch(''); setStatus('all'); setCategory('all'); setDate(''); setPicked(null); setOpen(false) }
  const draft = (id, text) => setDrafts((before) => ({ ...before, [id]: text }))

  // On a phone the complaint takes the place of the list, so the keyboard and screen reader move with it.
  useEffect(() => {
    if (open && window.matchMedia?.('(max-width: 820px)').matches) detail.current?.focus()
  }, [open, picked])
  const back = () => {
    flushSync(() => { setPicked(current?.id ?? null); setOpen(false) })
    listRef.current?.querySelector('[aria-current]')?.focus()
  }

  const reload = () => { refreshCounts(); return source.reload() }
  const changed = (message, { problem = false, sent = false } = {}) => {
    setPicked(current.id)
    if (sent) draft(current.id, '')
    toast(message, { problem })
    void reload()
  }
  const filed = (complaint) => {
    setFiling(false)
    clear()
    setPicked(complaint.id)
    setOpen(true)
    toast(`Complaint ${complaint.id} was recorded.`)
    void reload()
  }

  return (
    <>
      <PageHead title="Complaints" actions={<Button icon="plus" onClick={() => setFiling(true)}>Record a complaint</Button>}>Read, reply and move each one from received to resolved.</PageHead>
      <div className="adm-bar">
        <SearchBox label="Search resident or complaint" value={search} onChange={filter(setSearch)} />
        <Select label="Category" value={category} onChange={filter(setCategory)} options={[['all', 'All categories'], ...categories.map((name) => [name, name])]} />
        <input type="date" className="adm-in" aria-label="Date" value={date} onChange={(event) => filter(setDate)(event.target.value)} />
        <Chips label="Status" value={status} onChange={filter(setStatus)} options={[
          { value: 'all', label: 'All', count: source.data ? near.length : null },
          ...Object.entries(COMPLAINT_STATUS).filter(([key]) => key !== 'rejected' || rows.some((row) => statusOf(row) === key)).map(([value, [label]]) => ({ value, label, count: tally(value) })),
        ]} />
      </div>
      <ListState what="Complaints" loading={!source.data} error={source.error} count={current ? 1 : 0} filtered={filtered} onRetry={source.reload} onClear={clear}
        empty={<EmptyState title="No complaints">When a resident sends one, it appears here.</EmptyState>}>
        {current ? (
          <div className="adm-inbox" data-open={open || undefined}>
            <ul className="adm-inlist" ref={listRef} aria-label="Complaints">
              {shown.map((row) => (
                <li key={row.id}>
                  <button type="button" aria-current={row === current || undefined} onClick={() => { setPicked(row.id); setOpen(true) }}>
                    <span className="adm-between"><b className="adm-strong">{row.category || 'Complaint'}</b><span className="adm-mut adm-sm">{capital(dayWord(row.created_at, today))}</span></span>
                    <span className="adm-clip">{[row.subject, row.complaint_text].filter(Boolean).join(': ')}</span>
                    <span className="adm-between adm-infoot"><ComplaintPill complaint={row} /><span className="adm-mut adm-sm">{filer(row)}</span></span>
                  </button>
                </li>
              ))}
              {found.length > shown.length ? <li className="adm-inmore"><Button variant="soft" onClick={() => setLimit(shown.length + STEP)}>Show more ({found.length - shown.length} left)</Button></li> : null}
              {found.length ? null : <li className="adm-pnote">Nothing else matches.</li>}
            </ul>
            <section className="adm-indetail" ref={detail} tabIndex={-1} aria-label={`${current.category || 'Complaint'} from ${filer(current)}`}>
              <button type="button" className="adm-textlink adm-inback" onClick={back}>All complaints</button>
              <ComplaintDetail key={`${current.id} ${current.revision}`} complaint={current} draft={drafts[current.id] ?? ''} onDraft={(text) => draft(current.id, text)} onChanged={changed} />
            </section>
          </div>
        ) : null}
      </ListState>
      {filing ? <ComplaintDialog onClose={() => setFiling(false)} onFiled={filed} /> : null}
    </>
  )
}
