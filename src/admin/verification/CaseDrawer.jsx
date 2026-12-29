/** Everything on record about one ID check, and what can be done with an account approved by name only. */
import { useCallback, useState } from 'react'
import { ErrorState, Loading } from '../../admin-ui/data.jsx'
import { capital, dayTime, manilaNow } from '../../admin-ui/format.js'
import { Drawer } from '../../admin-ui/overlays.jsx'
import { Button, Note, Person } from '../../admin-ui/parts.jsx'
import { useShell } from '../../admin-ui/shell.js'
import { useSource } from '../../admin-ui/useSource.js'
import { birthDate, fullName, phone, purokOf } from '../residents/residentData.js'
import { AccountPill, Facts } from '../residents/ResidentParts.jsx'
import { AccountDialog } from './CaseDialogs.jsx'
import { IdReading, Photos, RiskPill, StagePill } from './CaseParts.jsx'
import { ID_NAMES, differencesOf, loadCase, matchText, personOf, recordFacts, took } from './verificationData.js'

const DONE = { review_started: 'Review started', approved: 'Approved', rejected: 'Rejected', suspended: 'Account suspended', reinstated: 'Account restored', link_released: 'Masterlist record released' }
const given = (value) => value || 'Not given'

export default function CaseDrawer({ id, onClose, onChanged }) {
  const { toast } = useShell()
  const today = manilaNow().date
  const when = (moment) => (moment ? capital(dayTime(moment, today)) : '')
  const load = useCallback((signal) => loadCase(id, signal), [id])
  const { data, error, reload } = useSource(load)
  const [action, setAction] = useState(null)
  const { verification: log, submission: typed, matched_resident: matched, candidates, review_logs: history } = data ?? {}
  const automatic = log?.verification_status === 'auto_approved'
  const suspended = log?.account_verification_status === 'suspended'
  const name = log ? personOf({ ...log, submitted_name: typed?.submitted_name }) : ''

  const settle = (message, options) => {
    setAction(null)
    toast(message, options)
    void reload()
    onChanged()
  }

  return (
    <Drawer title="ID check" onClose={onClose} footer={automatic ? (
      <>
        {suspended && log.matched_resident_id ? <Button variant="danger" onClick={() => setAction('release')}>Release record</Button> : null}
        {suspended ? (log.matched_resident_id ? <Button onClick={() => setAction('reinstate')}>Restore account</Button> : null)
          : <Button variant="danger" onClick={() => setAction('suspend')}>Suspend account</Button>}
      </>
    ) : null}>
      {error ? <ErrorState what="This ID check" message={error} onRetry={reload} /> : null}
      {!data && !error ? <Loading what="ID check" rows={6} /> : null}
      {data ? (
        <>
          <Person name={name} detail={log.user_email} />
          <div className="adm-row"><StagePill status={log.verification_status} /><RiskPill level={log.risk_level} /></div>
          {automatic ? <Note tone="w">Approved because the name matched the masterlist. No one checked an ID, a face or a live photo.</Note> : null}
          {suspended && !log.matched_resident_id ? <Note tone="x" icon="alert">This account is suspended and no longer linked to a resident, so it cannot be restored here.</Note> : null}
          {log.has_selfie || log.has_government_id ? <Photos log={log} /> : null}
          <section>
            <h3 className="adm-h3">What the resident typed</h3>
            {typed ? (
              <Facts rows={[
                ['Name', given(typed.submitted_name || fullName(typed))], ['First name', given(typed.first_name)], ['Middle name', given(typed.middle_name)],
                ['Last name', given(typed.last_name)], ['Suffix', given(typed.suffix)], ['Birth date', given(birthDate(typed.birthdate))],
                ['Place of birth', given(typed.place_of_birth)], ['Gender', given(typed.gender)], ['House number', given(typed.house_no)],
                ['Purok', given(purokOf(typed.purok))], ['Address', given(typed.address)], ['Email', given(typed.email)], ['Mobile', given(phone(typed.phone_number))],
                ['ID type', ID_NAMES[log.government_id_type] ?? 'Not given'], ['ID number', given(typed.submitted_id_number)],
              ]} />
            ) : <p className="adm-mut">This older registration has no typed details on record.</p>}
            <IdReading reading={log.id_reading} submission={typed} />
          </section>
          <section>
            <h3 className="adm-h3">Masterlist</h3>
            <p>{matchText(data)}</p>
            {log.masterlist_match_reason ? <p className="adm-mut adm-sm">{log.masterlist_match_reason}</p> : null}
            <ul>
              {matched ? <li className="adm-line"><span>{fullName(matched)}<small className="adm-under">Record {matched.id}, linked to this account{matched.record_source === 'registration' ? ', not official' : ''}</small></span></li> : null}
              {candidates.filter((person) => person.id !== matched?.id).map((person) => (
                <li key={person.id} className="adm-line"><span>{fullName(person)}<small className="adm-under">{[recordFacts(person), differencesOf(person)].filter(Boolean).join(', ')}</small></span></li>
              ))}
            </ul>
          </section>
          <section>
            <h3 className="adm-h3">Review</h3>
            <Facts rows={[
              ['Sent', given(when(log.created_at))],
              log.account_verification_status && ['Account', <AccountPill key="a" status={log.account_verification_status} />],
              ['Live photo', Number(log.liveness_passed) === 1 ? 'Taken in the app, which does not prove who it is' : 'Not recorded'],
              log.failure_reason && ['Reason', log.failure_reason],
              log.verification_notes && ['System note', log.verification_notes],
              ['Decided', when(log.reviewed_at) || 'Not yet'],
              took(log.approval_turnaround_minutes) && ['Took', took(log.approval_turnaround_minutes)],
              log.review_notes && ['Staff note', log.review_notes],
            ]} />
          </section>
          <section>
            <h3 className="adm-h3">History</h3>
            {history.length ? (
              <ol className="adm-hist">
                {[...history].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).map((event) => (
                  <li key={event.id}>{DONE[event.action] ?? capital(String(event.action ?? 'Changed').replaceAll('_', ' '))}<small>{when(event.created_at)}</small>{event.notes ? <small>{event.notes}</small> : null}</li>
                ))}
              </ol>
            ) : <p className="adm-mut">No staff member has reviewed this yet.</p>}
          </section>
        </>
      ) : null}
      {action ? (
        <AccountDialog action={action} account={{ user_id: log.user_id, name, email: log.user_email, resident_id: log.matched_resident_id }}
          onClose={() => setAction(null)} onDone={settle} onRefused={(message) => settle(message, { problem: true })} />
      ) : null}
    </Drawer>
  )
}
