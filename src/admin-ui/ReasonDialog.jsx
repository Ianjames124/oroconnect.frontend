/** Asks for a reason before something that is written in the records. Look: admin.css. */
import { useState } from 'react'
import { Dialog } from './overlays.jsx'
import { Button, Field, Note } from './parts.jsx'
import { problem } from './serverData.js'

/**
 * `save(reason)` does the work and returns a promise; `ready` is false while something else is still to be chosen.
 * `onRefused(message)`: the server says that what is on the screen is out of date (409).
 */
export default function ReasonDialog({ title, children, confirm, danger = false, label = 'Reason', help, missing = 'Write the reason.', reasons = [], max = 1000, ready = true, save, onDone, onRefused, onClose }) {
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    setChecked(true)
    if (!reason.trim() || !ready) return
    setBusy(true)
    setError('')
    try {
      onDone(await save(reason.trim()))
    } catch (failure) {
      if (failure.response?.status === 409 && onRefused) { onRefused(problem(failure)); return }
      setError(problem(failure))
      setBusy(false)
    }
  }

  return (
    <Dialog title={title} busy={busy} onClose={onClose} footer={(
      <>
        <Button variant="soft" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button type="submit" form="adm-reason" variant={danger ? 'danger' : 'primary'} busy={busy}>{confirm}</Button>
      </>
    )}>
      <form id="adm-reason" className="adm-form" noValidate onSubmit={submit}>
        {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
        {typeof children === 'function' ? children({ busy, checked }) : children}
        <Field label={label} help={help} error={checked && !reason.trim() ? missing : ''}>
          {(props) => <textarea {...props} maxLength={max} disabled={busy} value={reason} onChange={(event) => setReason(event.target.value)} />}
        </Field>
        {reasons.length ? (
          <div className="adm-chips" role="group" aria-label="Common reasons">
            {reasons.map((text) => <button key={text} type="button" className="adm-chip" disabled={busy} onClick={() => setReason(text)}>{text}</button>)}
          </div>
        ) : null}
      </form>
    </Dialog>
  )
}
