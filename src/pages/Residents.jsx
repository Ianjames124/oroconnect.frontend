/** Residents, first tab: everyone on the barangay's masterlist, with or without an OroConnect account. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DataTable, EmptyState, ListState, Pager } from '../admin-ui/data.jsx'
import { useIntent } from '../admin-ui/intent.js'
import { Button, PageHead, Person, Pill, SearchBox, Select } from '../admin-ui/parts.jsx'
import { problem } from '../admin-ui/serverData.js'
import { useShell } from '../admin-ui/shell.js'
import { useSource } from '../admin-ui/useSource.js'
import { downloadMasterlist, findResident, loadResidents, MASTERLIST_STATUS, nameOf, phone, purokOf, statusOf } from '../admin/residents/residentData.js'
import ResidentDrawer from '../admin/residents/ResidentDrawer.jsx'
import ResidentForm from '../admin/residents/ResidentForm.jsx'
import { MasterlistPill } from '../admin/residents/ResidentParts.jsx'

const PAGE_SIZE = 8
const load = (signal) => loadResidents({}, signal)
const linked = (row) => row.user_id != null
const byName = (a, b) => nameOf(a).localeCompare(nameOf(b))
const SORTS = {
  az: ['Name A to Z', byName],
  za: ['Name Z to A', (a, b) => byName(b, a)],
  purok: ['By purok', (a, b) => purokOf(a.purok).localeCompare(purokOf(b.purok), undefined, { numeric: true }) || byName(a, b)],
}

export default function Residents() {
  const navigate = useNavigate()
  const intent = useIntent()
  const { toast } = useShell()
  const source = useSource(load)
  const [search, setSearch] = useState(intent?.q ?? '')
  const [account, setAccount] = useState('all')
  const [status, setStatus] = useState('all')
  const [sort, setSort] = useState('az')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState(intent?.open === 'new' ? null : intent?.resident ?? null)
  const [adding, setAdding] = useState(intent?.open === 'new')
  const [downloading, setDownloading] = useState(false)

  const rows = source.data ?? []
  const count = (test) => (source.data ? ` (${rows.filter(test).length.toLocaleString()})` : '')
  const found = rows.filter((row) => (account === 'all' || linked(row) === (account === 'linked'))
    && (status === 'all' || statusOf(row) === status) && (!search.trim() || findResident(row, search))).sort(SORTS[sort][1])
  const current = Math.min(page, Math.max(1, Math.ceil(found.length / PAGE_SIZE)))
  const filter = (change) => (value) => { change(value); setPage(1) }

  const download = async () => {
    setDownloading(true)
    try {
      const saved = await downloadMasterlist()
      toast(saved ? `Downloaded ${Number(saved).toLocaleString()} active residents.` : 'The list of active residents was downloaded.')
    } catch (error) {
      toast(problem(error), { problem: true })
    }
    setDownloading(false)
  }

  return (
    <>
      <PageHead title="Resident masterlist" actions={(
        <>
          <Button variant="line" icon="down" busy={downloading} onClick={download}>Download list</Button>
          <Button variant="line" icon="doc" onClick={() => navigate('/residents/import')}>Import masterlist</Button>
          <Button variant="line" icon="clock" onClick={() => navigate('/residents/import/history')}>Import history</Button>
          <Button icon="plus" onClick={() => setAdding(true)}>Add resident</Button>
        </>
      )}>
        {source.data ? `${rows.length.toLocaleString()} ${rows.length === 1 ? 'person' : 'people'} on record, ${rows.filter((row) => statusOf(row) === 'active').length.toLocaleString()} active. ` : ''}
        A resident doesn’t need an OroConnect account to be listed.
      </PageHead>
      <div className="adm-bar">
        <SearchBox label="Search name, email or number" value={search} onChange={filter(setSearch)} />
        <Select label="Account" value={account} onChange={filter(setAccount)} options={[['all', 'With or without account'], ['linked', `Has an account${count(linked)}`], ['none', `No account${count((row) => !linked(row))}`]]} />
        <Select label="Status" value={status} onChange={filter(setStatus)} options={[['all', 'Any status'], ...Object.entries(MASTERLIST_STATUS).map(([key, [label]]) => [key, `${label}${count((row) => statusOf(row) === key)}`])]} />
        <Select label="Order" value={sort} onChange={filter(setSort)} options={Object.entries(SORTS).map(([key, [label]]) => [key, label])} />
      </div>
      <ListState what="The masterlist" loading={!source.data} error={source.error} count={found.length} filtered={Boolean(search.trim()) || account !== 'all' || status !== 'all'} onRetry={source.reload}
        onClear={() => { setSearch(''); setAccount('all'); setStatus('all'); setPage(1) }}
        empty={<EmptyState title="No residents yet" action={<Button icon="plus" onClick={() => setAdding(true)}>Add resident</Button>}>Add the first person on the barangay’s masterlist.</EmptyState>}>
        <DataTable caption="Residents on the masterlist" rows={found.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)} onOpen={setOpen} openLabel={(row) => `Open ${nameOf(row)}`} columns={[
          { key: 'name', title: 'Resident', cell: (row) => <Person name={nameOf(row)} detail={row.account_email || row.address} /> },
          { key: 'purok', title: 'Purok', cell: (row) => purokOf(row.purok) || <span className="adm-mut">Not given</span> },
          { key: 'mobile', title: 'Mobile', cell: (row) => phone(row.contact_number) || (row.account_phone ? <>{phone(row.account_phone)}<small className="adm-under">From the account</small></> : <span className="adm-mut">Not given</span>) },
          { key: 'account', title: 'Account', cell: (row) => <>{linked(row) ? <Pill>Linked</Pill> : <span className="adm-mut">None</span>}{row.account_is_demo || row.has_demo_association ? <small className="adm-under">Demo, login disabled</small> : null}</> },
          { key: 'status', title: 'Status', cell: (row) => <MasterlistPill resident={row} /> },
        ]} />
        <Pager page={current} pageSize={PAGE_SIZE} total={found.length} onPage={setPage} />
      </ListState>
      {open ? <ResidentDrawer key={open.id} resident={open} onClose={() => setOpen(null)} onChanged={source.reload} /> : null}
      {adding ? (
        <ResidentForm onClose={() => setAdding(false)} onSaved={(made) => {
          setAdding(false)
          toast(`${made ? nameOf(made) : 'The resident'} was added to the masterlist.`)
          void source.reload()
        }} />
      ) : null}
    </>
  )
}
