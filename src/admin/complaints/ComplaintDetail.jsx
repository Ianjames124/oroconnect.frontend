/** One complaint: what was said, what the office answered, and what staff can do next. */
import { useCallback, useState } from 'react'
import { capital, dayTime, manilaNow } from '../../admin-ui/format.js'
import { ConfirmDialog } from '../../admin-ui/overlays.jsx'
import { Avatar, Button, Field, Note } from '../../admin-ui/parts.jsx'
import ReasonDialog from '../../admin-ui/ReasonDialog.jsx'
import { problem } from '../../admin-ui/serverData.js'
import { useSource } from '../../admin-ui/useSource.js'
import { loadResident, phone, purokOf } from '../residents/residentData.js'
import { close, CLOSE_MAX, filer, move, reply, replyAndStart, resolve, statusOf } from './complaintData.js'
import { ComplaintPhoto, Stages } from './ComplaintParts.jsx'

const CLOSING = ['Resolved and confirmed', 'Duplicate complaint', 'Not a barangay matter', 'Resident withdrew it']
/** What a confirmed button does: [title, button, what happens, work, message] */
const ASK = {
  start: ['Reply and start work?', 'Reply and start work', 'The complaint moves to In progress.', replyAndStart, 'The reply was sent and work has started.'],
  resolve: ['Reply and resolve?', 'Reply and resolve', 'The complaint moves to Resolved, with this as the outcome.', resolve, 'The complaint was resolved.'],
  begin: ['Start work without a reply?', 'Start work', 'The complaint moves to In progress.', (complaint) => move(complaint, 'in_progress'), 'Work has started.'],
}

/** `onChanged(message, options)`: something was saved, or the complaint turned out to be different from what was shown. */
export default function ComplaintDetail({ complaint, draft, onDraft, onChanged }) {
  const [checked, setChecked] = useState(false)
  const [asking, setAsking] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const residentId = complaint.resident_id
  const contact = useSource(useCallback((signal) => (residentId ? loadResident(residentId, signal) : Promise.resolve({})), [residentId]), false)
  const status = statusOf(complaint)
  const name = filer(complaint)
  const text = draft.trim()
  const fresh = status === 'received' || status === 'under_review'
  const working = status === 'in_progress'
  const main = fresh ? 'start' : working ? 'resolve' : ''
  const where = [purokOf(contact.data?.purok), phone(contact.data?.contact_number)].filter(Boolean).join(', ') || complaint.user_email

  const run = async (work, message, sends) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await work(complaint, text)
      onChanged(message, { sent: sends })
    } catch (failure) {
      if (failure.response?.status === 409 || failure.replied) onChanged(problem(failure), { problem: true, sent: failure.replied })
      else setError(problem(failure))
    }
    setBusy(false)
    setAsking('')
  }
  const submit = (event) => {
    event.preventDefault()
    setChecked(true)
    setError('')
    if (!text) return
    if (main) setAsking(main)
    else void run(reply, 'The reply was sent.', true)
  }
  const replyOnly = () => {
    setChecked(true)
    if (text) void run(reply, 'The reply was sent.', true)
  }
  const [title, confirm, effect, work, done] = ASK[asking] ?? []
  const refused = (message) => onChanged(message, { problem: true })

  return (
    <>
      <div className="adm-between">
        <span className="adm-who"><Avatar name={name} /><span>{name}{where ? <small>{where}</small> : null}</span></span>
        <span className="adm-mut adm-sm">{capital(dayTime(complaint.created_at, manilaNow().date))}</span>
      </div>
      {contact.error ? <Note tone="x" icon="alert" role="alert" action={<Button variant="soft" small onClick={contact.reload}>Try again</Button>}>The contact details could not be loaded. {contact.error}</Note> : null}
      <Stages complaint={complaint} />
      <div>
        <h2 className="adm-h2">{complaint.subject || complaint.category || 'Complaint'}</h2>
        <p className="adm-mut adm-sm">{capital([complaint.subject && complaint.category, `complaint ${complaint.id}`, complaint.request_source === 'walk_in' && 'told at the counter'].filter(Boolean).join(', '))}</p>
      </div>
      <div className="adm-form">
        <div className="adm-bub"><p>{complaint.complaint_text}</p>{complaint.image ? <ComplaintPhoto key={complaint.id} id={complaint.id} /> : null}</div>
        {complaint.response ? (
          <div className="adm-bub adm-bub-us"><p>{complaint.response}</p>
            <small>Reply from the barangay{status === 'closed' ? '' : <> <button type="button" className="adm-textlink" disabled={busy} onClick={() => onDraft(complaint.response)}>Edit this reply</button></>}</small>
          </div>
        ) : null}
        {complaint.resolution ? <div className="adm-bub adm-bub-us"><p>{complaint.resolution}</p><small>How it was resolved</small></div> : null}
        {complaint.closure_reason ? <p className="adm-mut">Closed: {complaint.closure_reason}</p> : null}
      </div>
      {status === 'closed' ? <p className="adm-mut">This complaint is closed, so nothing more can be added.</p> : (
        <>
          <form className="adm-form" noValidate onSubmit={submit}>
            {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
            <Field label="Reply" error={checked && !text ? 'Write the reply first.' : ''}
              help={complaint.response ? 'The resident sees this in the app. A new reply takes the place of the last one.' : 'The resident sees this in the app.'}>
              {(props) => <textarea {...props} maxLength={5000} placeholder="Tell the resident what happens next" disabled={busy} value={draft} onChange={(event) => onDraft(event.target.value)} />}
            </Field>
            <div className="adm-row">
              <Button type="submit" busy={busy && !asking}>{main ? ASK[main][1] : 'Send reply'}</Button>
              {main ? <Button variant="soft" disabled={busy} onClick={replyOnly}>Reply only</Button> : null}
            </div>
          </form>
          <div className="adm-other">
            <span className="adm-mut adm-sm">Without a reply:</span>
            {fresh ? <Button variant="line" small disabled={busy} onClick={() => setAsking('begin')}>Start work</Button> : null}
            {fresh ? <Button variant="line" small disabled={busy} onClick={() => setAsking('outcome')}>Resolve now</Button> : null}
            <Button variant="line" small disabled={busy} onClick={() => setAsking('close')}>Close complaint</Button>
          </div>
        </>
      )}
      {asking === 'outcome' ? (
        <ReasonDialog title="Resolve this complaint?" confirm="Resolve" label="How it was resolved" missing="Write how it was resolved." max={5000} help="The resident sees this in the app."
          save={(reason) => resolve(complaint, reason)} onDone={() => onChanged('The complaint was resolved.')} onRefused={refused} onClose={() => setAsking('')}>
          <p>The complaint of <b>{name}</b> moves straight to Resolved. This cannot be undone.</p>
        </ReasonDialog>
      ) : asking === 'close' ? (
        <ReasonDialog title="Close this complaint?" confirm="Close complaint" danger label="Reason for closing" max={CLOSE_MAX} reasons={CLOSING} help={`Up to ${CLOSE_MAX} characters. The resident can see it.`}
          save={(reason) => close(complaint, reason)} onDone={() => onChanged('The complaint was closed.')} onRefused={refused} onClose={() => setAsking('')}>
          <p>{status === 'resolved' ? '' : 'It has not been resolved yet. '}Nobody can reply to the complaint of <b>{name}</b> after this, and it cannot be opened again.</p>
        </ReasonDialog>
      ) : asking ? (
        <ConfirmDialog title={title} confirm={confirm} busy={busy} onConfirm={() => run(work, done, asking !== 'begin')} onClose={() => setAsking('')}>
          {asking === 'begin' ? null : <p className="adm-bub adm-bub-us">{text}</p>}
          <p>{effect} This cannot be undone. {name} gets a notice in the app.</p>
        </ConfirmDialog>
      ) : null}
    </>
  )
}
