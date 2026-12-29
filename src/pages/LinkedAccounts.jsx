/** Residents, third tab: which login belongs to which person on the masterlist. */
import { useState } from 'react'
import { DataTable, EmptyState, ListState, Pager } from '../admin-ui/data.jsx'
import { capital, dayWord, manilaNow } from '../admin-ui/format.js'
import { useIntent } from '../admin-ui/intent.js'
import { Button, Note, PageHead, Person, SearchBox } from '../admin-ui/parts.jsx'
import { useShell } from '../admin-ui/shell.js'
import { useSource } from '../admin-ui/useSource.js'
import { findResident, loadResidents, nameOf, purokOf } from '../admin/residents/residentData.js'
import ResidentDrawer from '../admin/residents/ResidentDrawer.jsx'
import { AccountPill } from '../admin/residents/ResidentParts.jsx'
import { AccountDialog } from '../admin/verification/CaseDialogs.jsx'
import CaseDrawer from '../admin/verification/CaseDrawer.jsx'
import { loadAutoApprovals } from '../admin/verification/verificationData.js'

const PAGE_SIZE = 8
const load = (signal) => loadResidents({ linked: true }, signal).then((rows) => rows.filter((row) => row.user_id != null).sort((a, b) => nameOf(a).localeCompare(nameOf(b))))

export default function LinkedAccounts() {
  const intent = useIntent()
  const { toast } = useShell()
  const source = useSource(load)
  const approvals = useSource(loadAutoApprovals)
  const [search, setSearch] = useState(intent?.q ?? '')
  const [page, setPage] = useState(1)
  const [resident, setResident] = useState(null)
  const [check, setCheck] = useState(null)
  const [asking, setAsking] = useState(null)
  const today = manilaNow().date

  const automatic = new Map((approvals.data ?? []).map((account) => [Number(account.user_id), account]))
  const unlinked = (approvals.data ?? []).filter((account) => account.resident_id == null)
  const rows = (source.data ?? []).map((row) => ({ ...row, approval: automatic.get(Number(row.user_id)) }))
  const found = search.trim() ? rows.filter((row) => findResident(row, search)) : rows
  const current = Math.min(page, Math.max(1, Math.ceil(found.length / PAGE_SIZE)))
  const reload = () => { void source.reload(); void approvals.reload() }
  const settle = (message, options) => { setAsking(null); toast(message, options); reload() }

  return (
    <>
      <PageHead title="Linked accounts">Each OroConnect login should point to one person on the masterlist.</PageHead>
      {unlinked.length ? (
        <section className="adm-fill adm-unlinked" aria-labelledby="adm-unlinked">
          <h2 id="adm-unlinked" className="adm-h2">Not linked</h2>
          <ul>
            {unlinked.map((account) => (
              <li key={account.user_id} className="adm-line">
                <span>{account.email || account.name || 'Unknown login'}<small className="adm-under">{account.name ? `${account.name}, ` : ''}released from the masterlist</small></span>
                <AccountPill status={account.verification_status} />
                <Button variant="line" small aria-label={`Open the ID check of ${account.name || account.email}`} onClick={() => setCheck(account.verification_log_id)}>Open</Button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {approvals.error ? (
        <Note className="adm-older" tone="x" icon="alert" role="alert" action={<Button variant="soft" small onClick={approvals.reload}>Try again</Button>}>
          Automatic approvals could not be loaded, so accounts cannot be suspended or restored right now. {approvals.error}
        </Note>
      ) : null}
      <div className="adm-bar"><SearchBox label="Search email or resident" value={search} onChange={(value) => { setSearch(value); setPage(1) }} /></div>
      <ListState what="Linked accounts" loading={!source.data} error={source.error} count={found.length} filtered={Boolean(search.trim())} onRetry={source.reload} onClear={() => { setSearch(''); setPage(1) }}
        empty={<EmptyState title="No linked accounts">Links appear after residents sign up and are verified.</EmptyState>}>
        <DataTable caption="Logins and the residents they belong to" rows={found.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)} onOpen={setResident} openLabel={(row) => `Open ${nameOf(row)}`} columns={[
          { key: 'name', title: 'Resident', cell: (row) => <Person name={nameOf(row)} detail={purokOf(row.purok)} /> },
          { key: 'login', title: 'Login', cell: (row) => row.account_email || <span className="adm-mut">Not known</span> },
          {
            key: 'account', title: 'Account', cell: (row) => (
              <>
                <AccountPill status={row.approval?.verification_status ?? row.verification_status} />
                {row.approval ? <small className="adm-under">{capital(['approved by name only', dayWord(row.approval.approved_at, today)].filter(Boolean).join(', '))}</small> : null}
              </>
            ),
          },
          {
            key: 'action', title: <span className="adm-sr">Action</span>, end: true, cell: (row) => (!row.approval ? null : (
              <span className="adm-row adm-end">
                <Button variant="line" small aria-label={`ID check of ${nameOf(row)}`} onClick={() => setCheck(row.approval.verification_log_id)}>ID check</Button>
                {row.approval.verification_status === 'suspended'
                  ? <Button small aria-label={`Restore ${nameOf(row)}`} onClick={() => setAsking({ account: row.approval, action: 'reinstate' })}>Restore</Button>
                  : <Button variant="soft" small aria-label={`Suspend ${nameOf(row)}`} onClick={() => setAsking({ account: row.approval, action: 'suspend' })}>Suspend</Button>}
              </span>
            )),
          },
        ]} />
        <Pager page={current} pageSize={PAGE_SIZE} total={found.length} onPage={setPage} />
      </ListState>
      {resident ? <ResidentDrawer key={resident.id} resident={resident} onClose={() => setResident(null)} onChanged={reload} /> : null}
      {check ? <CaseDrawer key={check} id={check} onClose={() => setCheck(null)} onChanged={reload} /> : null}
      {asking ? <AccountDialog {...asking} onClose={() => setAsking(null)} onDone={settle} onRefused={(message) => settle(message, { problem: true })} /> : null}
    </>
  )
}
