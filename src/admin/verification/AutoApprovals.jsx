/** Accounts approved because their name matched the masterlist, with a way to freeze one that is in doubt. */
import { useState } from 'react'
import { ErrorState, Loading, Pager } from '../../admin-ui/data.jsx'
import { dayWord, manilaNow } from '../../admin-ui/format.js'
import { Button, Person } from '../../admin-ui/parts.jsx'
import { useShell } from '../../admin-ui/shell.js'
import { useSource } from '../../admin-ui/useSource.js'
import { AccountDialog } from './CaseDialogs.jsx'
import CaseDrawer from './CaseDrawer.jsx'
import { loadAutoApprovals } from './verificationData.js'

const PAGE_SIZE = 5

export default function AutoApprovals() {
  const { toast } = useShell()
  const { data, error, reload } = useSource(loadAutoApprovals)
  const [page, setPage] = useState(1)
  const [asking, setAsking] = useState(null)
  const [open, setOpen] = useState(null)
  const today = manilaNow().date
  const current = Math.min(page, Math.max(1, Math.ceil((data?.length ?? 0) / PAGE_SIZE)))
  const settle = (message, options) => { setAsking(null); toast(message, options); void reload() }

  return (
    <section aria-labelledby="adm-auto">
      <h2 id="adm-auto" className="adm-h2">Approved automatically</h2>
      <p className="adm-mut adm-sm">These matched the masterlist by name only. No one checked an ID, a face or a live photo. Suspending freezes the account and keeps its history.</p>
      {error ? <ErrorState what="Automatic approvals" message={error} onRetry={reload} /> : !data ? <Loading what="automatic approvals" rows={3} />
        : !data.length ? <p className="adm-mut">No account was approved by name only.</p> : (
          <>
            <ul>
              {data.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((account) => {
                const suspended = account.verification_status === 'suspended'
                const name = account.name || account.email || 'Resident'
                return (
                  <li key={account.verification_log_id ?? account.user_id} className="adm-line">
                    <button type="button" className="adm-rowbtn" aria-label={`Open the ID check of ${name}`} onClick={() => setOpen(account.verification_log_id)}>
                      <Person name={name} detail={`${suspended ? 'Suspended, approved' : 'Approved'} ${dayWord(account.approved_at, today)}`} />
                    </button>
                    {suspended
                      ? account.resident_id == null ? <span className="adm-mut adm-sm">No longer linked</span> : <Button small aria-label={`Restore ${name}`} onClick={() => setAsking({ account, action: 'reinstate' })}>Restore</Button>
                      : <Button variant="soft" small aria-label={`Suspend ${name}`} onClick={() => setAsking({ account, action: 'suspend' })}>Suspend</Button>}
                  </li>
                )
              })}
            </ul>
            {data.length > PAGE_SIZE ? <Pager page={current} pageSize={PAGE_SIZE} total={data.length} onPage={setPage} /> : null}
          </>
        )}
      {asking ? <AccountDialog {...asking} onClose={() => setAsking(null)} onDone={settle} onRefused={(message) => settle(message, { problem: true })} /> : null}
      {open ? <CaseDrawer id={open} onClose={() => setOpen(null)} onChanged={reload} /> : null}
    </section>
  )
}
