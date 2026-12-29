/** Deciding an ID check, and suspending, restoring or releasing an account. Residents are told, so all of them ask first. */
import { useEffect, useState } from 'react'
import { Dialog } from '../../admin-ui/overlays.jsx'
import { Button, Field, Note, Person, Pill } from '../../admin-ui/parts.jsx'
import ReasonDialog from '../../admin-ui/ReasonDialog.jsx'
import { problem } from '../../admin-ui/serverData.js'
import { birthDate, fullName, purokOf } from '../residents/residentData.js'
import { accountAction, approve, blockedBecause, differencesOf, ID_NAMES, likeness, matchText, needsConfirming, personOf, recordFacts, reject, searchRecords } from './verificationData.js'

const REASON_MAX = 100
const who = ({ verification, submission }) => personOf({ ...verification, submitted_name: submission?.submitted_name })
const idName = (log) => ID_NAMES[log.government_id_type] ?? 'Government ID'

/** Finds a record that is not listed. `onFound(records)` gets what the server found, [] while there is nothing. */
function RecordSearch({ log, disabled, onFound }) {
  const [text, setText] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [state, setState] = useState({ q: '', count: 0, error: '' })
  const q = text.trim()

  useEffect(() => {
    if (!q) { onFound([]); return undefined }
    const controller = new AbortController()
    const timer = setTimeout(() => {
      searchRecords(log, q, controller.signal).then(
        (records) => { if (!controller.signal.aborted) { onFound(records); setState({ q, count: records.length, error: '' }) } },
      ).catch((failure) => { if (!controller.signal.aborted) { onFound([]); setState({ q, count: 0, error: problem(failure) }) } })
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [log, q, attempt, onFound])

  const message = !q ? '' : state.q !== q ? 'Searching…' : state.error ? `The search failed. ${state.error}` : state.count ? '' : `No record matches “${q}”.`
  return (
    // Enter searches; it must not send the form.
    <div onKeyDown={(event) => { if (event.key === 'Enter' && event.target.type === 'search') event.preventDefault() }}>
      <Field label="Find another record" help="Name or resident code. Every record is searched, also inactive ones.">
        {(props) => <input {...props} type="search" autoComplete="off" maxLength={120} disabled={disabled} value={text} onChange={(event) => setText(event.target.value)} />}
      </Field>
      <div role="status" className="adm-mut adm-sm">{message}{state.error && state.q === q ? <> <button type="button" className="adm-textlink" onClick={() => { setState({ q: '', count: 0, error: '' }); setAttempt(attempt + 1) }}>Try again</button></> : null}</div>
    </div>
  )
}

const NEW = 'new'
/**
 * Approving always says who the login belongs to: a masterlist record, or someone who is not on it. Nothing is chosen
 * beforehand. The server checks all of it again. `onReject` goes to the rejection; closing keeps the case pending.
 */
export function ApproveDialog({ detail, onDone, onRefused, onReject, onClose }) {
  const { verification: log, submission, candidates, linked_resident: own } = detail
  const [choice, setChoice] = useState(null)
  const [found, setFound] = useState([])
  const [confirmed, setConfirmed] = useState(false)
  const [notes, setNotes] = useState('')
  const [missing, setMissing] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const record = choice === NEW ? null : choice
  // An account that has a record keeps it; anyone else can be any free record on the masterlist.
  const listed = own ? [own] : candidates
  const others = found.filter((person) => !listed.some(({ id }) => id === person.id))
  const extra = record && ![...listed, ...others].some(({ id }) => id === record.id) ? [record, ...others] : others
  const ask = record && !own && needsConfirming(record)
    ? `I compared them. ${fullName(record)}, record ${record.id}, is the same person${differencesOf(record) ? `, although ${differencesOf(record)}` : ''}.`
    : choice === NEW && candidates.length ? `I compared ${candidates.length === 1 ? 'the record' : `all ${candidates.length} records`} listed above. This is someone else.` : ''

  const choose = (value) => { setChoice(value); setConfirmed(false); setMissing('') }
  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    if (!choice) { setMissing('Choose who this is first.'); return }
    if (ask && !confirmed) { setMissing('Confirm that you compared them.'); return }
    setBusy(true)
    setError('')
    try {
      await approve(log, { record, confirmed, others: choice === NEW ? candidates : [] }, notes.trim())
      onDone()
    } catch (failure) {
      if (failure.response?.status === 409) { onRefused(problem(failure)); return }
      setError(problem(failure))
      setBusy(false)
    }
  }
  const option = (person) => {
    const blocked = own ? '' : blockedBecause(person)
    const [label, tone, icon] = likeness(person)
    const text = (
      <span>
        <b className="adm-strong">{fullName(person)}</b> <Pill tone={tone} icon={icon}>{label}</Pill>
        <small className="adm-under">{own ? `Record ${person.id}, already linked to this account` : recordFacts(person)}</small>
        {differencesOf(person) ? <small className="adm-under">Check: {differencesOf(person)}.</small> : null}
        {blocked ? <small className="adm-under">Cannot be chosen. {blocked}</small> : null}
      </span>
    )
    if (blocked) return <div key={person.id} className="adm-choice adm-choice-off">{text}</div>
    return <label key={person.id} className="adm-choice"><input type="radio" name="adm-record" checked={record?.id === person.id} disabled={busy} onChange={() => choose(person)} />{text}</label>
  }

  return (
    <Dialog title="Approve this resident?" busy={busy} onClose={onClose} footer={(
      <>
        <Button variant="soft" disabled={busy} onClick={onClose}>Keep pending</Button>
        <Button variant="danger" disabled={busy} onClick={onReject}>Reject instead</Button>
        <Button type="submit" form="adm-approve" icon="check" busy={busy}>Approve</Button>
      </>
    )}>
      <form id="adm-approve" className="adm-form" noValidate onSubmit={submit}>
        {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
        <Person name={who(detail)} detail={[submission?.birthdate ? `Typed birth date: ${birthDate(submission.birthdate)}` : 'No birth date typed', purokOf(submission?.purok), log.user_email].filter(Boolean).join(', ')} />
        <p>They can use OroConnect right away and get an email about it. OroConnect does not check if an ID is genuine, so look at the photo first.</p>
        <fieldset className="adm-choices">
          <legend>Who is this on the masterlist?</legend>
          {listed.length ? <div className="adm-choices" role="group" aria-label="Records that look alike">{listed.map(option)}</div>
            : <p className="adm-mut adm-sm">No record has this name or a similar one.</p>}
          {own ? null : (
            <>
              <RecordSearch log={log} disabled={busy} onFound={setFound} />
              {extra.length ? <div className="adm-choices adm-choices-many" role="group" aria-label="Records found">{extra.map(option)}</div> : null}
              {submission ? (
                <label className="adm-choice">
                  <input type="radio" name="adm-record" checked={choice === NEW} disabled={busy} onChange={() => choose(NEW)} />
                  <span><b className="adm-strong">Not on the masterlist</b><small className="adm-under">Makes a new record from what they typed, marked as not official.</small></span>
                </label>
              ) : null}
            </>
          )}
        </fieldset>
        {ask ? <label className="adm-check"><input type="checkbox" checked={confirmed} disabled={busy} onChange={(event) => { setConfirmed(event.target.checked); setMissing('') }} /><span>{ask}</span></label> : null}
        {missing ? <p className="adm-problem" role="alert">{missing}</p> : null}
        <Field label="Staff note (optional)" help="Only staff see this.">
          {(props) => <textarea {...props} maxLength={2000} disabled={busy} value={notes} onChange={(event) => setNotes(event.target.value)} />}
        </Field>
      </form>
    </Dialog>
  )
}

export function RejectDialog({ detail, onDone, onRefused, onClose }) {
  const { verification: log } = detail
  return (
    <ReasonDialog title="Reject this ID?" confirm="Reject" danger max={REASON_MAX} help={`The resident gets this in an email. Up to ${REASON_MAX} characters.`}
      missing="Write the reason. The resident will see it." reasons={['The ID photo is not clear', 'The ID is expired', 'The name does not match the ID', 'Please visit the barangay office']}
      save={(reason) => reject(log, reason)} onDone={onDone} onRefused={onRefused} onClose={onClose}>
      <Person name={who(detail)} detail={idName(log)} />
      <p>{matchText(detail)}</p>
    </ReasonDialog>
  )
}

const ACTIONS = {
  suspend: {
    title: 'Suspend this account?', confirm: 'Suspend', danger: true, done: 'was suspended.',
    text: 'They cannot use OroConnect until the account is restored. Its history and its place on the masterlist stay as they are.',
    reasons: ['Someone else says this is their name', 'The details do not match the masterlist', 'Please bring a valid ID to the barangay office'],
  },
  reinstate: { title: 'Restore this account?', confirm: 'Restore', done: 'can use OroConnect again.', text: 'They can use OroConnect again right away.', reasons: ['ID checked at the barangay office', 'Suspended by mistake'] },
  release: {
    title: 'Release the masterlist record?', confirm: 'Release', danger: true, done: 'is no longer linked to a resident.',
    text: 'The account stays suspended and loses its link, so the right person can use this record. An account without a record cannot be restored here.',
    reasons: ['This account belongs to someone else'],
  },
}

/** `account`: { user_id, name, email, resident_id } */
export function AccountDialog({ account, action, onDone, onRefused, onClose }) {
  const { done, text, ...rest } = ACTIONS[action]
  return (
    <ReasonDialog {...rest} help="The resident can see this in their account history." save={(reason) => accountAction(account, action, reason)}
      onDone={() => onDone(`${account.name || 'The account'} ${done}`)} onRefused={onRefused} onClose={onClose}>
      <Person name={account.name || 'Resident'} detail={account.email} />
      <p>{text}</p>
    </ReasonDialog>
  )
}
