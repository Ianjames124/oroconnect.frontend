/** The lists of the Today page. Look: today.css. */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../api/axios.js'
import { REQUEST_STATUS, requester, statusMutation } from '../../admin/documents/documentWorkflow.js'
import { EmptyState, ErrorState, Loading } from '../data.jsx'
import { capital, clockTime, dayWord } from '../format.js'
import Icon from '../Icon.jsx'
import { ConfirmDialog, Drawer } from '../overlays.jsx'
import { Avatar, Button, Note, Person, Pill } from '../parts.jsx'
import { useShell } from '../shell.js'

const ID_NAMES = { national_id: 'PhilSys National ID', drivers_license: 'driver’s license', postal_id: 'postal ID' }
const RISKS = { low_risk: 'Low risk', medium_risk: 'Medium risk', high_risk: 'High risk' }
const VISIT_STATUS = { pending: ['To confirm', 'w'], approved: ['Confirmed', 'a'], completed: ['Completed', 'k'] }
const visitIntent = (visit) => ({ visit: { id: visit.id, date: String(visit.appointment_date).slice(0, 10) } })

const sent = (moment, today, word = 'sent') => { const day = dayWord(moment, today); return day ? `${word} ${day}` : '' }
const line = (...parts) => capital(parts.filter(Boolean).join(', '))

/** A part of the page: shows its data, or that it is loading, or that it failed. */
export function Part({ title, what, source, rows = 3, side, children }) {
  return (
    <section>
      <div className="adm-sechead"><h2 className="adm-h2">{title}</h2>{side}</div>
      {source.data ? children(source.data) : source.error
        ? <ErrorState what={what} message={source.error} onRetry={source.reload} />
        : <Loading what={what.toLowerCase()} rows={rows} />}
    </section>
  )
}

function Task({ icon, tone, title, detail, children }) {
  return (
    <li>
      <span className={`adm-ico adm-tone-${tone}`}><Icon name={icon} /></span>
      <div><b>{title}</b><small>{detail}</small></div>
      <div className="adm-row">{children}</div>
    </li>
  )
}

export function DoNext({ todo, reload, today }) {
  const navigate = useNavigate()
  const { toast, refreshCounts } = useShell()
  const [starting, setStarting] = useState(null)
  const [busy, setBusy] = useState(false)
  const open = (path, q, request) => navigate(path, q ? { state: { intent: { q, request } } } : undefined)

  const start = async () => {
    setBusy(true)
    try {
      const { data } = await api.post(`/admin/documents/${starting.id}/update-status`, statusMutation(starting, 'status', 'in_progress'))
      if (data?.success !== true) throw new Error(data?.message)
      toast(`${starting.document_type} for ${requester(starting)} is now in progress.`)
    } catch (error) {
      toast(error.response?.data?.message || 'The request was not started. Check the connection and try again.', { problem: true })
    }
    // Also after a refusal: the list may show an older status than the server has.
    setBusy(false)
    setStarting(null)
    reload()
    void refreshCounts()
  }

  const { checks, requests, complaints, visits, failed } = todo
  const none = ![checks, requests, complaints, visits].some((part) => part?.rows.length)

  return (
    <>
      {failed.length ? (
        <Note tone="x" icon="alert" role="alert" action={<Button variant="soft" small onClick={reload}>Try again</Button>}>
          Could not load: {failed.join(', ')}. This list is not complete.
        </Note>
      ) : null}
      {none && !failed.length ? (
        <EmptyState title="All caught up" action={<Button variant="gold" icon="plus" onClick={() => navigate('/documents', { state: { intent: { open: 'new' } } })}>New walk-in request</Button>}>
          New requests, IDs and complaints will line up here.
        </EmptyState>
      ) : null}
      {none ? null : (
        <ul className="adm-todo">
          {checks?.rows.map((check) => (
            <Task key={`check-${check.id}`} icon="id" tone={check.risk_level === 'high_risk' ? 'x' : 'a'}
              title={`Check ${check.submitted_name || check.account_name || check.user_name || 'a resident'}’s ${ID_NAMES[check.government_id_type] ?? 'ID'}`}
              detail={line(RISKS[check.risk_level], sent(check.created_at, today))}>
              <Button variant="soft" small aria-label={`Review ID of ${check.submitted_name || check.user_name || 'a resident'}`} onClick={() => navigate('/verification-queue', { state: { intent: { check: check.id } } })}>Review ID</Button>
            </Task>
          ))}
          {requests?.rows.map((request) => (
            <Task key={`request-${request.id}`} icon="doc" tone="w" title={`${request.document_type} for ${requester(request)}`}
              detail={line(request.purpose, sent(request.created_at, today, 'waiting since'))}>
              {request.status === 'approved' ? <Button small aria-label={`Start ${request.document_type} for ${requester(request)}`} onClick={() => setStarting(request)}>Start</Button> : null}
              <Button variant="soft" small aria-label={`Open ${request.document_type} for ${requester(request)}`} onClick={() => open('/documents', requester(request), request)}>Open</Button>
            </Task>
          ))}
          {complaints?.rows.map((complaint) => (
            <Task key={`complaint-${complaint.id}`} icon="chat" tone="x" title={`${complaint.category || 'New'} complaint from ${complaint.user_name || 'a resident'}`}
              detail={line(sent(complaint.created_at, today), complaint.response ? '' : 'no reply yet')}>
              <Button variant="soft" small aria-label={`Open the complaint from ${complaint.user_name || 'a resident'}`} onClick={() => navigate('/complaints', { state: { intent: { complaint: complaint.id } } })}>Open</Button>
            </Task>
          ))}
          {visits?.rows.map((visit) => (
            <Task key={`visit-${visit.id}`} icon="cal" tone="a" title={`${visit.user_name || 'A resident'} asks for ${clockTime(visit.start_time)}, ${dayWord(visit.appointment_date, today)}`}
              detail={line(visit.reason, visit.official_name_snapshot && `with ${visit.official_name_snapshot}`)}>
              <Button variant="soft" small aria-label={`Open the visit of ${visit.user_name || 'a resident'}`} onClick={() => navigate('/appointments', { state: { intent: visitIntent(visit) } })}>Open</Button>
            </Task>
          ))}
        </ul>
      )}
      {starting ? (
        <ConfirmDialog title="Start this request?" confirm="Start" busy={busy} onConfirm={start} onClose={() => setStarting(null)}>
          <p><b>{starting.document_type}</b> for <b>{requester(starting)}</b> will move to In progress. This cannot be undone. If the resident has an account, they get a notice in the app.</p>
        </ConfirmDialog>
      ) : null}
    </>
  )
}

const PARTS = [
  ['pending', 'Pending', 'var(--mut)'], ['approved', 'Accepted', 'var(--c1)'], ['in_progress', 'In progress', 'var(--c2)'],
  ['ready_for_pickup', 'Ready for pickup', 'var(--c4)'], ['released', 'Released', 'var(--c5)'], ['rejected', 'Rejected', 'var(--c3)'],
]

export function RequestSplit({ counts }) {
  // "Pending" and "Accepted" only exist on older records.
  const parts = PARTS.filter(([key]) => !['pending', 'approved'].includes(key) || counts[key])
  return (
    <>
      {counts.all ? (
        <div className="adm-split" aria-hidden="true">
          {parts.map(([key, , colour]) => (counts[key] ? <i key={key} style={{ flexGrow: counts[key], background: colour }} /> : null))}
        </div>
      ) : <p className="adm-mut">No document requests yet.</p>}
      <dl className="adm-splitkey">
        {parts.map(([key, label, colour]) => <div key={key}><dt><i style={{ background: colour }} />{label}</dt><dd>{counts[key]}</dd></div>)}
      </dl>
    </>
  )
}

export function LatestRequests({ rows, today }) {
  const navigate = useNavigate()
  if (!rows.length) return <EmptyState title="No document requests yet">Requests from residents and walk-ins will show here.</EmptyState>
  return (
    <ul className="adm-lines2">
      {rows.map((request) => {
        const [label, tone] = REQUEST_STATUS[request.status] ?? [request.status, '']
        return (
          <li key={request.id}>
            <button type="button" className="adm-linebtn" onClick={() => navigate('/documents', { state: { intent: { q: requester(request), request } } })}>
              <Person name={requester(request)} detail={line(request.document_type, sent(request.created_at, today))} />
              <Pill tone={tone}>{label}</Pill>
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export function VisitList({ rows, onOpen }) {
  if (!rows.length) return <p className="adm-mut">No visits booked today.</p>
  return (
    <ul className="adm-lines2">
      {rows.map((visit) => (
        <li key={visit.id}>
          <button type="button" className="adm-linebtn" onClick={() => onOpen(visit)}>
            <span className="adm-time">{clockTime(visit.start_time)}</span>
            <span className="adm-linetext"><b>{visit.user_name || 'Resident'}</b><small>{visit.reason}</small></span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function Announcements({ rows, today }) {
  if (!rows.length) return <p className="adm-mut">No active announcements. Residents see an empty notice board.</p>
  return (
    <ul className="adm-lines2">
      {rows.slice(0, 3).map((item) => <li key={item.id} className="adm-linetext"><b>{item.title}</b><small>{line(sent(item.created_at, today, 'posted'))}</small></li>)}
      {rows.length > 3 ? <li className="adm-mut">And {rows.length - 3} more</li> : null}
    </ul>
  )
}

export function VisitDrawer({ visit, onClose }) {
  const navigate = useNavigate()
  const [label, tone] = VISIT_STATUS[visit.status] ?? [visit.status, '']
  return (
    <Drawer title="Visit" onClose={onClose} footer={<Button onClick={() => navigate('/appointments', { state: { intent: visitIntent(visit) } })}>Open in calendar</Button>}>
      <div className="adm-row"><Avatar name={visit.user_name} large /><div><h3 className="adm-h3">{visit.user_name || 'Resident'}</h3><Pill tone={tone}>{label}</Pill></div></div>
      <dl className="adm-facts">
        <div><dt>Time</dt><dd>Today, {clockTime(visit.start_time)}{visit.end_time ? ` to ${clockTime(visit.end_time)}` : ''}</dd></div>
        <div><dt>Reason</dt><dd>{visit.reason || 'Not given'}</dd></div>
        <div><dt>Official</dt><dd>{visit.official_name_snapshot || 'Not assigned'}{visit.official_position_snapshot ? <small>{visit.official_position_snapshot}</small> : null}</dd></div>
      </dl>
    </Drawer>
  )
}
