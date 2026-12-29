/** One message of the delivery log: every try, what the provider answered, and sending it again. */
import { useCallback, useState } from 'react'
import { EmptyState, ErrorState, Loading } from '../../admin-ui/data.jsx'
import { capital, dayTime, manilaNow } from '../../admin-ui/format.js'
import { ConfirmDialog, Drawer } from '../../admin-ui/overlays.jsx'
import { Button, Note, Person } from '../../admin-ui/parts.jsx'
import { problem } from '../../admin-ui/serverData.js'
import { useSource } from '../../admin-ui/useSource.js'
import { canResend, channelOf, failureReason, kindOf, loadTries, resend, textKept } from './messageData.js'
import ResultPill from './ResultPill.jsx'

/** `onSent(message, problem)`: it was sent again, whatever the provider answered. */
export default function MessageDrawer({ row, onClose, onSent }) {
  const { data: tries, error, reload } = useSource(useCallback((signal) => loadTries(row.id, signal), [row.id]), false)
  const [asking, setAsking] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const today = manilaNow().date
  const last = tries?.at(-1)
  const doubt = uncertain || last?.delivery_state === 'unknown'

  const again = async () => {
    if (busy) return
    setBusy(true)
    setFailure('')
    try {
      const result = await resend(last.id, doubt)
      const accepted = result?.status === 'success'
      onSent(accepted ? 'Sent again. The provider accepted it.'
        : result?.payload_json?.state === 'unknown' ? 'Sent again, but it is not certain that it arrived.'
          : 'The provider did not accept it this time either.', !accepted)
      void reload()
      setAsking(false)
      setUncertain(false)
    } catch (caught) {
      if (caught.response?.data?.data?.uncertain_delivery && !doubt) setUncertain(true)
      else {
        setFailure(problem(caught))
        setAsking(false)
        if (caught.response?.status === 409) void reload()
      }
    }
    setBusy(false)
  }

  return (
    <Drawer title="Message" onClose={onClose} footer={last && canResend(last) ? <Button icon="undo" onClick={() => { setFailure(''); setAsking(true) }}>Send again</Button> : null}>
      <div className="adm-between"><Person name={row.user_name || row.recipient} detail={row.user_name ? row.recipient : ''} />{last ? <ResultPill row={last} /> : null}</div>
      {failure ? <Note tone="x" icon="alert" role="alert">{failure}</Note> : null}
      <dl className="adm-kv">
        <div><dt>Message</dt><dd>{row.message || '–'}</dd></div>
        <div><dt>Channel</dt><dd>{channelOf(row)}</dd></div>
        {kindOf(row) ? <div><dt>Kind</dt><dd>{kindOf(row)}</dd></div> : null}
      </dl>
      {error ? <ErrorState what="This message" message={error} onRetry={reload} /> : !tries ? <Loading what="the message" rows={3} />
        : !tries.length ? <EmptyState title="No tries recorded">The log keeps no more about this message.</EmptyState> : (
          <section>
            <h3 className="adm-h3">{tries.length > 1 ? `Tried ${tries.length} times` : 'Tried once'}</h3>
            <ol className="adm-hist">
              {tries.map((step) => (
                <li key={step.id}>
                  <span className="adm-between">{capital(dayTime(step.created_at, today))}<ResultPill row={step} /></span>
                  {step.status === 'failed' && step.delivery_state !== 'dispatching' ? <span>{failureReason(step)}</span> : null}
                  {step.provider_response ? <small className="adm-answer">Provider answer: {String(step.provider_response).slice(0, 2000)}</small> : null}
                </li>
              ))}
            </ol>
            {doubt ? <Note tone="w" icon="alert">The provider never confirmed this email. It may have arrived or not, and OroConnect does not send it again by itself.</Note> : null}
            {last.status === 'failed' && last.type !== 'email' ? <p className="adm-mut">Only email can be sent again.</p> : null}
            {last.status === 'failed' && last.type === 'email' && Number(last.retry_count) >= Number(last.max_retries) ? <p className="adm-mut">It was already tried again {last.max_retries} times, which is the most allowed.</p> : null}
            {last.payload_json ? <details className="adm-details"><summary>Technical details</summary><pre className="adm-pre">{JSON.stringify({ number: last.id, try_again_of: last.retry_of_id, ...last.payload_json }, null, 2)}</pre></details> : null}
          </section>
        )}
      {asking ? (
        <ConfirmDialog title={doubt ? 'It may already have arrived' : 'Send this email again?'} confirm={doubt ? 'Send it anyway' : 'Send again'} busy={busy} onConfirm={again} onClose={() => setAsking(false)}>
          {doubt ? <p>Ask the resident first, or they may get it twice.</p> : null}
          <p><b>{row.message}</b> goes to {last.recipient} right away.</p>
          {textKept(tries) ? null : <p>The log did not keep the text of this email, so only its title is sent. A login or reset code no longer works; the resident should ask for a new one.</p>}
        </ConfirmDialog>
      ) : null}
    </Drawer>
  )
}
