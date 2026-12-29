/** One ID beside what the resident typed and the masterlist, with the decision. */
import { useCallback, useLayoutEffect, useState } from 'react'
import { ErrorState, Loading } from '../../admin-ui/data.jsx'
import { Button, Note } from '../../admin-ui/parts.jsx'
import { problem } from '../../admin-ui/serverData.js'
import { useShell } from '../../admin-ui/shell.js'
import { useSource } from '../../admin-ui/useSource.js'
import { ApproveDialog, RejectDialog } from './CaseDialogs.jsx'
import CaseDrawer from './CaseDrawer.jsx'
import { Comparison, IdReading, Photos, RiskPill, StagePill } from './CaseParts.jsx'
import { beginReview, compare, isOpen, loadCase, matchText, personOf, recordOf } from './verificationData.js'

/** Letters typed in a field, held keys, shortcuts and anything open on top are not decisions. */
const ignored = (event) => event.repeat || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey
  || event.target.closest?.('input, select, textarea, [contenteditable]') || document.querySelector('dialog[open], .adm-menu, .adm-alerts')

/** Give it a `key` per ID check. `onSkip` is left out when there is nothing to skip to. */
export default function ReviewPanel({ id, onDecided, onSkip, onChanged }) {
  const { toast } = useShell()
  const load = useCallback((signal) => loadCase(id, signal), [id])
  const { data, error, reload } = useSource(load)
  const [open, setOpen] = useState('')
  const [starting, setStarting] = useState(false)
  const log = data?.verification
  const deciding = Boolean(log && isOpen(log))
  const name = log ? personOf({ ...log, submitted_name: data.submission?.submitted_name }) : ''
  const record = data ? recordOf(data) : null

  useLayoutEffect(() => {
    const press = (event) => {
      if (ignored(event)) return
      const key = event.key.toLowerCase()
      if (key === 'arrowright' && onSkip) onSkip()
      else if (key === 'a' && deciding) setOpen('approve')
      else if (key === 'r' && deciding) setOpen('reject')
      else return
      event.preventDefault()
    }
    document.addEventListener('keydown', press)
    return () => document.removeEventListener('keydown', press)
  }, [deciding, onSkip])

  const start = async () => {
    setStarting(true)
    try {
      await beginReview(log)
      toast(`${name} is marked as under review.`)
    } catch (failure) {
      toast(problem(failure), { problem: true })
    }
    setStarting(false)
    void reload()
    onChanged()
  }
  const refused = (message) => {
    setOpen('')
    toast(message, { problem: true })
    void reload()
    onChanged()
  }
  const dialog = { detail: data, onRefused: refused, onClose: () => setOpen('') }

  return (
    <div className="adm-rev">
      {error ? <div className="adm-whole"><ErrorState what="This ID check" message={error} onRetry={reload} /></div> : null}
      {!data && !error ? <div className="adm-whole"><Loading what="ID check" rows={5} /></div> : null}
      {data ? (
        <>
          <Photos log={log} marks={compare(data.submission, record).some((row) => row.result === 'differs')} />
          <section>
            <div className="adm-between">
              <h2 className="adm-h2">{name}</h2>
              <span className="adm-row"><StagePill status={log.verification_status} /><RiskPill level={log.risk_level} /></span>
            </div>
            {data.submission ? <Comparison submission={data.submission} record={record} /> : <Note>This older registration has no typed details on record. Look at the photo and the masterlist yourself.</Note>}
            <IdReading reading={log.id_reading} submission={data.submission} />
            <p className="adm-mut adm-sm">{matchText(data)}</p>
            <div className="adm-decide">
              {deciding ? (
                <>
                  <Button icon="check" onClick={() => setOpen('approve')}>Approve</Button>
                  <Button variant="danger" icon="x" onClick={() => setOpen('reject')}>Reject</Button>
                </>
              ) : null}
              {onSkip ? <Button variant="soft" icon="right" onClick={onSkip}>{deciding ? 'Skip' : 'Next'}</Button> : null}
            </div>
            <div className="adm-row adm-links">
              <button type="button" className="adm-textlink" onClick={() => setOpen('details')}>All details and history</button>
              {log.verification_status === 'pending' ? <button type="button" className="adm-textlink" disabled={starting} onClick={start}>Mark as under review</button> : null}
            </div>
          </section>
          {open === 'approve' ? <ApproveDialog {...dialog} onReject={() => setOpen('reject')} onDone={() => { setOpen(''); onDecided(`${name} was approved.`) }} /> : null}
          {open === 'reject' ? <RejectDialog {...dialog} onDone={() => { setOpen(''); onDecided(`${name}’s ID was rejected.`) }} /> : null}
          {open === 'details' ? <CaseDrawer id={id} onClose={() => setOpen('')} onChanged={() => { void reload(); onChanged() }} /> : null}
        </>
      ) : null}
    </div>
  )
}
