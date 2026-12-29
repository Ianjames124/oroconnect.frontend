/** One visit: who comes, when and why, and what staff can still do with it. */
import { useCallback, useState } from 'react'
import { clockTime, dayTime, longDate, manilaNow } from '../../admin-ui/format.js'
import { ConfirmDialog, Drawer } from '../../admin-ui/overlays.jsx'
import { Avatar, Button, Note } from '../../admin-ui/parts.jsx'
import ReasonDialog from '../../admin-ui/ReasonDialog.jsx'
import { problem } from '../../admin-ui/serverData.js'
import { useSource } from '../../admin-ui/useSource.js'
import { loadResident, phone, purokOf } from '../residents/residentData.js'
import { changeVisit, statusOf, visitor } from './visitData.js'
import { VisitPill } from './VisitParts.jsx'

const ASK = {
  approved: ['Confirm this visit?', 'Confirm visit', 'was confirmed'],
  completed: ['Mark this visit as completed?', 'Mark as completed', 'was completed'],
  cancelled: ['Cancel this visit?', 'Cancel visit', 'was cancelled'],
}
const REASONS = ['The office is closed on that day', 'Please bring the missing papers first', 'This does not need a visit']

/** `onChanged(message, options)`: the visit changed, or turned out to be different from what was shown. */
export default function VisitDrawer({ visit, onClose, onChanged }) {
  const [asking, setAsking] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const residentId = visit.resident_id
  const contact = useSource(useCallback((signal) => (residentId ? loadResident(residentId, signal) : Promise.resolve({})), [residentId]), false)
  const status = statusOf(visit)
  const name = visitor(visit)
  const time = clockTime(visit.start_time)
  const now = manilaNow()
  const ahead = `${visit.date} ${visit.start_time}` > `${now.date} ${now.time}`
  const ask = (next) => { setError(''); setAsking(next) }
  const [title, confirm, done] = ASK[asking] ?? []

  const change = async () => {
    setBusy(true)
    setError('')
    try {
      await changeVisit(visit, asking)
      onChanged(`The visit of ${name} ${done}.`)
    } catch (failure) {
      if (failure.response?.status === 409) { onChanged(problem(failure), { problem: true }); return }
      setError(problem(failure))
      setBusy(false)
    }
  }

  const where = [purokOf(contact.data?.purok), phone(contact.data?.contact_number)].filter(Boolean).join(', ')
  const facts = [
    ['Purpose', visit.reason || 'Not given'],
    ['With', visit.official_name_snapshot ? [visit.official_name_snapshot, visit.official_position_snapshot].filter(Boolean).join(', ') : 'Not recorded for this visit'],
    visit.user_email && ['Email', visit.user_email],
    visit.rejection_reason && ['Reason given', visit.rejection_reason],
    ['Booked', [visit.request_source === 'walk_in' ? 'At the counter' : 'In the app', dayTime(visit.created_at, now.date)].filter(Boolean).join(', ')],
    ['Visit number', visit.id],
  ].filter(Boolean)

  return (
    <Drawer title="Appointment" onClose={onClose} footer={status === 'pending' ? (
      <>
        <Button variant="soft" onClick={() => ask('cancelled')}>Cancel visit</Button>
        <Button variant="danger" onClick={() => ask('rejected')}>Reject</Button>
        <Button icon="check" onClick={() => ask('approved')}>Confirm visit</Button>
      </>
    ) : status === 'approved' ? (
      <>
        <Button variant="danger" onClick={() => ask('cancelled')}>Cancel visit</Button>
        <Button icon="check" onClick={() => ask('completed')}>Mark as completed</Button>
      </>
    ) : null}>
      <div className="adm-between">
        <span className="adm-who"><Avatar name={name} /><span>{name}{where ? <small>{where}</small> : contact.busy ? <small>Loading contact details…</small> : null}</span></span>
        <VisitPill visit={visit} />
      </div>
      {contact.error ? <Note tone="x" icon="alert" role="alert" action={<Button variant="soft" small onClick={contact.reload}>Try again</Button>}>The contact details could not be loaded. {contact.error}</Note> : null}
      <div><p className="adm-num adm-big">{time}{visit.end_time ? ` to ${clockTime(visit.end_time)}` : ''}</p><p className="adm-mut">{longDate(visit.date)}, {visit.date.slice(0, 4)}</p></div>
      <dl className="adm-kv">{facts.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
      {asking === 'rejected' ? (
        <ReasonDialog title="Reject this visit?" confirm="Reject" danger help="The resident sees this in the app." reasons={REASONS} save={(reason) => changeVisit(visit, 'rejected', reason)}
          onDone={() => onChanged(`The visit of ${name} was rejected.`)} onRefused={(message) => onChanged(message, { problem: true })} onClose={() => setAsking('')}>
          <p><b>{name}</b> asked for {longDate(visit.date)} at {time}. This cannot be undone.</p>
        </ReasonDialog>
      ) : asking ? (
        <ConfirmDialog title={title} confirm={confirm} danger={asking === 'cancelled'} busy={busy} onConfirm={change} onClose={() => setAsking('')}>
          {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
          <p><b>{name}</b>, {longDate(visit.date)} at {time}. The resident gets a notice in the app. {asking === 'approved' ? '' : 'This cannot be undone.'}</p>
          {asking === 'completed' && ahead ? <p className="adm-problem">This visit has not started yet.</p> : null}
          {asking === 'cancelled' ? <p>The time becomes free for someone else.</p> : null}
        </ConfirmDialog>
      ) : null}
    </Drawer>
  )
}
