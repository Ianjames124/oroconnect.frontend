/** Deciding on a request and recording its payment. Neither can be undone, so both ask first. */
import { useState } from 'react'
import { Dialog } from '../../admin-ui/overlays.jsx'
import { Button, Field, Note, Person } from '../../admin-ui/parts.jsx'
import { problem } from '../../admin-ui/serverData.js'
import { isJustTheFee, peso, requester, shortType } from './documentWorkflow.js'
import { decide, recordPayment } from './requestData.js'

const NOTICE = 'This cannot be undone. If the resident has an account, they get a notice in the app.'
const DECISIONS = {
  approved: { title: 'Accept this request?', confirm: 'Accept', text: 'It will wait in Accepted until someone starts it.' },
  in_progress: { title: 'Start this request?', confirm: 'Start', text: 'It will move to In progress.' },
  ready_for_pickup: { title: 'Ready for pickup?', confirm: 'Mark ready', text: 'Do this when the paper is printed and signed. The notice asks the resident to bring a valid ID.' },
  released: { title: 'Release this document?', confirm: 'Release', text: 'Do this when the resident has the paper in hand. This is the last step.' },
}

export function DecisionDialog({ request, to, onDone, onRefused, onClose }) {
  const { title, confirm, text } = DECISIONS[to]
  const [notes, setNotes] = useState(request.admin_notes ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await decide(request, to, notes.trim())
      onDone()
    } catch (failure) {
      // Someone else changed it, or a receipt is missing: what is on the screen is out of date.
      if (failure.response?.status === 409) { onRefused(problem(failure)); return }
      setError(problem(failure))
      setBusy(false)
    }
  }

  return (
    <Dialog title={title} busy={busy} onClose={onClose} footer={(
      <>
        <Button variant="soft" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button type="submit" form="adm-decision" busy={busy}>{confirm}</Button>
      </>
    )}>
      <form id="adm-decision" className="adm-form" noValidate onSubmit={submit}>
        {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
        <Person name={requester(request)} detail={`${request.document_type}, request ${request.id}`} />
        <p>{text} {NOTICE}</p>
        <Field label="Staff note (optional)" help="Only staff see this.">
          {(props) => <textarea {...props} maxLength={2000} disabled={busy} value={notes} onChange={(event) => setNotes(event.target.value)} />}
        </Field>
      </form>
    </Dialog>
  )
}

export function PaymentDialog({ request, onDone, onClose }) {
  const [reference, setReference] = useState('')
  const [wrong, setWrong] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    if (!reference.trim()) { setWrong('Write the number on the printed receipt.'); return }
    if (isJustTheFee(reference, request.amount_centavos)) {
      setWrong(`That is the amount. Write the number on the printed receipt. If the receipt number really is ${reference.trim()}, write “No. ${reference.trim()}”.`)
      return
    }
    setBusy(true)
    setError('')
    try {
      onDone(await recordPayment(request, reference.trim()))
    } catch (failure) {
      setError(problem(failure))
      setBusy(false)
    }
  }

  return (
    <Dialog title="Record payment" busy={busy} onClose={onClose} footer={(
      <>
        <Button variant="soft" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button type="submit" form="adm-payment" busy={busy}>Save receipt</Button>
      </>
    )}>
      <form id="adm-payment" className="adm-form" noValidate onSubmit={submit}>
        {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
        <div className="adm-between">
          <Person name={requester(request)} detail={`${shortType(request.document_type)}, request ${request.id}`} />
          <b className="adm-num adm-amount">{peso(request.amount_centavos)}</b>
        </div>
        <Field label="Printed receipt number" help="Copy it from the paper receipt, not the amount. OroConnect then gives the payment its own receipt number."
          error={wrong}>
          {(props) => <input {...props} maxLength={64} autoComplete="off" disabled={busy} value={reference} onChange={(event) => { setReference(event.target.value); setWrong('') }} />}
        </Field>
        <p className="adm-mut adm-sm">{NOTICE}</p>
      </form>
    </Dialog>
  )
}
