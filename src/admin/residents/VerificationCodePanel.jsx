/**
 * Barangay verification code for one resident on the masterlist.
 *
 * The administrator checks the resident's ID in person, then gives them a one-time code. The server
 * returns the code exactly once; it lives only in this component's state, is never written to storage,
 * and is gone as soon as the drawer closes or another resident is opened.
 */
import { useCallback, useState } from 'react'
import { ErrorState } from '../../admin-ui/data.jsx'
import { capital, dayTime, manilaNow } from '../../admin-ui/format.js'
import { Button, Note, Pill } from '../../admin-ui/parts.jsx'
import { problem, read, send } from '../../admin-ui/serverData.js'
import { useSource } from '../../admin-ui/useSource.js'

const STATES = {
  none: ['No code yet'], active: ['Active', 'k', 'check'], used: ['Used', 'a', 'check'], expired: ['Expired', 'w', 'clock'], revoked: ['Cancelled', 'x', 'x'],
}

function Check({ checked, onChange, disabled, children }) {
  return <label className="adm-check"><input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} /><span>{children}</span></label>
}

/** Give it a `key` per resident, so that nothing of one resident is kept for the next. */
export default function VerificationCodePanel({ residentId }) {
  const load = useCallback((signal) => read(`/admin/residents/${residentId}/verification-code`, undefined, signal), [residentId])
  const { data: info, error: loadError, reload } = useSource(load)
  const [checked, setChecked] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [issued, setIssued] = useState(null)
  const [copied, setCopied] = useState(false)
  const [revoking, setRevoking] = useState(false)
  const today = manilaNow().date
  const when = (moment) => capital(dayTime(moment, today))

  const act = async (path, body, done) => {
    setBusy(true)
    setError('')
    try {
      done(await send(path, body))
      setRevoking(false)
      await reload()
    } catch (failure) {
      setError(problem(failure))
    } finally {
      setBusy(false)
    }
  }
  const issue = () => act(`/admin/residents/${residentId}/verification-code`, {
    id_checked_in_person: true, replace: info.status.state === 'active',
    ...(info.birthdate_missing ? { birthdate_warning_acknowledged: true } : {}),
  }, (code) => { setIssued(code); setChecked(false); setAcknowledged(false); setCopied(false) })
  const revoke = () => act(`/admin/residents/${residentId}/verification-code/revoke`, {}, () => setIssued(null))
  const copy = () => navigator.clipboard.writeText(issued.code).then(() => setCopied(true), () => setError('The code could not be copied. Write it down instead.'))

  const status = info?.status
  const [label, tone, icon] = STATES[status?.state] ?? ['Unknown']
  const active = status?.state === 'active'
  const moment = { active: ['until', status?.expires_at], used: ['on', status?.used_at], revoked: ['on', status?.revoked_at] }[status?.state]

  return (
    <section aria-label="Verification code" className="adm-form">
      <div className="adm-between">
        <h3 className="adm-h3">Verification code</h3>
        {info ? <span data-testid="code-state" className="adm-moment"><Pill tone={tone} icon={icon}>{label}</Pill>{moment?.[1] ? <span className="adm-mut adm-sm"> {when(moment[1])}</span> : null}</span> : null}
      </div>
      <p className="adm-mut adm-sm">With this one-time code the resident is approved at once when they register. Give it only after checking their ID in person.</p>
      {issued ? (
        <div className="adm-fill adm-code" role="status">
          <p>Give this code to {issued.resident_name} now. <b>It cannot be shown again.</b></p>
          <output className="adm-num" data-testid="issued-code">{issued.code}</output>
          <div className="adm-between"><span className="adm-mut adm-sm">Works until {when(issued.expires_at)}</span><Button variant="line" small icon={copied ? 'check' : undefined} onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button></div>
        </div>
      ) : null}
      {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
      {loadError ? <ErrorState what="The code" message={loadError} onRetry={reload} /> : null}
      {!info && !loadError ? <p role="status" className="adm-mut">Loading verification code…</p> : null}
      {info && !info.can_issue ? <p>{info.cannot_issue_reason}</p> : null}
      {info?.can_issue ? (
        <>
          <Check checked={checked} disabled={busy} onChange={setChecked}>I checked this resident’s government ID in person. They are who this record says.</Check>
          {info.birthdate_missing ? (
            <>
              <Note tone="w" icon="alert">This record has no birth date, so only the code and the name can be checked when they register.</Note>
              <Check checked={acknowledged} disabled={busy} onChange={setAcknowledged}>I know that this record has no birth date.</Check>
            </>
          ) : null}
          <div className="adm-row">
            <Button variant="line" disabled={!checked || (info.birthdate_missing && !acknowledged)} busy={busy} onClick={issue}>{active ? 'Replace code' : 'Give a code'}</Button>
            {active ? revoking
              ? <Button variant="danger" disabled={busy} onClick={revoke}>Yes, cancel the code</Button>
              : <Button variant="soft" disabled={busy} onClick={() => setRevoking(true)}>Cancel code</Button> : null}
          </div>
        </>
      ) : null}
    </section>
  )
}
