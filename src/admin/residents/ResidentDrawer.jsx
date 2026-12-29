/** One resident, in full: details, account, requests, visits and verification code, with editing. */
import { useCallback, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ErrorState, Loading } from '../../admin-ui/data.jsx'
import { capital, clockTime, dayWord, manilaNow } from '../../admin-ui/format.js'
import { Drawer } from '../../admin-ui/overlays.jsx'
import { Avatar, Button, Pill } from '../../admin-ui/parts.jsx'
import { list, read } from '../../admin-ui/serverData.js'
import { useShell } from '../../admin-ui/shell.js'
import { useSource } from '../../admin-ui/useSource.js'
import { shortType } from '../documents/documentWorkflow.js'
import { StatusPill } from '../documents/RequestParts.jsx'
import { birthDate, loadResident, MASTERLIST_STATUS, nameOf, phone, purokOf, statusOf } from './residentData.js'
import ResidentForm from './ResidentForm.jsx'
import { AccountPill, Facts, MasterlistPill } from './ResidentParts.jsx'
import ResidentStatusDialog from './ResidentStatusDialog.jsx'
import VerificationCodePanel from './VerificationCodePanel.jsx'
import './residents.css'

const SHOWN = 5
const VISIT_STATUS = { pending: ['To confirm', 'w'], approved: ['Confirmed', 'a'], completed: ['Completed', 'k'], rejected: ['Declined', 'x'], cancelled: ['Cancelled', 'x'] }

/** The latest few of a resident's requests or visits. */
function Activity({ title, id, what, children }) {
  const load = useCallback((signal) => read(`/admin/residents/${id}/${what}`, undefined, signal).then((data) => list(data[what])), [id, what])
  const { data, error, reload } = useSource(load)
  return (
    <section>
      <h3 className="adm-h3">{title}</h3>
      {error ? <p role="alert" className="adm-mut">These could not be loaded. {error} <button type="button" className="adm-textlink" onClick={reload}>Try again</button></p>
        : !data ? <p role="status" className="adm-mut">Loading…</p>
          : !data.length ? <p className="adm-mut">None yet.</p>
            : <ul>{data.slice(0, SHOWN).map((row) => <li key={row.id} className="adm-line">{children(row)}</li>)}</ul>}
      {data?.length > SHOWN ? <p className="adm-mut adm-sm adm-more">And {data.length - SHOWN} older</p> : null}
    </section>
  )
}

function Details({ resident }) {
  const extra = [
    ['House number', resident.house_no], ['Place of birth', resident.place_of_birth], ['Gender', resident.gender], ['Civil status', resident.civil_status],
    ['Nationality', resident.nationality], ['Occupation', resident.occupation], ['Education', resident.educational_attainment],
    ['Height', resident.height], ['Weight', resident.weight && [resident.weight, resident.weight_unit].filter(Boolean).join(' ')], ['Resident code', resident.resident_code],
  ].filter(([, value]) => value)
  const linked = resident.user_id != null
  // The official record comes first; the account's number is only shown, never copied into it.
  const accountPhone = phone(resident.account_phone)
  return (
    <Facts rows={[
      ['Born', birthDate(resident.birthdate) || 'Not given'],
      ['Mobile', phone(resident.contact_number) || (accountPhone ? `${accountPhone}, from the account` : 'Not given')],
      ['Email', resident.account_email || 'Not given'],
      ['Address', resident.address || 'Not given'],
      ['Account', linked ? <>Linked to a login <AccountPill status={resident.verification_status} /></> : 'None'],
      (resident.account_is_demo || resident.has_demo_association) && ['Demo', 'Demo account, its login is disabled'],
      ['Status', <MasterlistPill key="status" resident={resident} />],
      ...extra,
    ]} />
  )
}

/** `resident`: the row it was opened from, shown until the full record arrives. */
export default function ResidentDrawer({ resident: listed, onClose, onChanged }) {
  const navigate = useNavigate()
  const { toast } = useShell()
  const today = manilaNow().date
  const load = useCallback((signal) => loadResident(listed.id, signal), [listed.id])
  const record = useSource(load)
  // The record as it was when the form opened: a refresh in the background must not swap it.
  const [editing, setEditing] = useState(null)
  const [changing, setChanging] = useState(null)
  const resident = record.data ?? listed

  const changed = (message) => {
    setEditing(null)
    setChanging(null)
    toast(message)
    void record.reload()
    onChanged()
  }
  const refused = (message) => {
    setChanging(null)
    toast(message, { problem: true })
    void record.reload()
  }

  return (
    <Drawer title="Resident" onClose={onClose} footer={(
      <>
        <Button variant="soft" disabled={!record.data} onClick={() => setChanging(record.data)}>Change status</Button>
        <Button variant="soft" icon="edit" disabled={!record.data} onClick={() => setEditing(record.data)}>Edit details</Button>
        {statusOf(resident) === 'active' ? <Button icon="doc" onClick={() => navigate('/documents', { state: { intent: { open: 'new', resident } } })}>Request a document</Button> : null}
      </>
    )}>
      <div className="adm-headline">
        <Avatar name={nameOf(resident)} large />
        <div><h3 className="adm-h2">{nameOf(resident)}</h3><p className="adm-mut">{purokOf(resident.purok) || 'No purok on record'}</p></div>
      </div>
      {record.data ? <Details resident={record.data} />
        : record.error ? <ErrorState what="This resident" message={record.error} onRetry={record.reload} /> : <Loading what="resident" rows={5} />}
      <Activity title="Requests" id={listed.id} what="documents">
        {(row) => (
          <>
            <span>{shortType(row.document_type)}<small className="adm-under">{[capital(dayWord(row.created_at, today)), row.purpose].filter(Boolean).join(', ')}</small></span>
            <StatusPill status={row.status} />
          </>
        )}
      </Activity>
      <Activity title="Visits" id={listed.id} what="appointments">
        {(row) => {
          const [label, tone] = VISIT_STATUS[row.status] ?? [capital(String(row.status ?? 'Unknown').replaceAll('_', ' '))]
          return (
            <>
              <span>{row.purpose || row.reason || 'Visit'}<small className="adm-under">{[capital(dayWord(row.appointment_date, today)), clockTime(row.start_time)].filter(Boolean).join(', ')}</small></span>
              <Pill tone={tone}>{label}</Pill>
            </>
          )
        }}
      </Activity>
      <VerificationCodePanel key={listed.id} residentId={listed.id} />
      {editing ? <ResidentForm resident={editing} onClose={() => setEditing(null)} onSaved={() => changed(`${nameOf(editing)}’s details were saved.`)} /> : null}
      {changing ? <ResidentStatusDialog resident={changing} onClose={() => setChanging(null)} onRefused={refused} onDone={(status) => changed(`${nameOf(changing)} is now ${MASTERLIST_STATUS[status][0].toLowerCase()}.`)} /> : null}
    </Drawer>
  )
}
