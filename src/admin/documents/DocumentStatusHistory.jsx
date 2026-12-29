import { useCallback, useEffect } from 'react'
import { Button, Note } from '../../admin-ui/parts.jsx'
import { capital, dayTime, manilaNow } from '../../admin-ui/format.js'
import { read } from '../../admin-ui/serverData.js'
import { useSource } from '../../admin-ui/useSource.js'
import { REQUEST_STATUS } from './documentWorkflow.js'

/** What happened to the request, newest first. It also learns whether someone else has changed it meanwhile. */
export default function DocumentStatusHistory({ requestId, onCurrentStatus }) {
  const load = useCallback(async (signal) => {
    const history = await read('/admin/documents/history', { request_id: requestId }, signal)
    if (String(history.request_id) !== String(requestId) || typeof history.current_status !== 'string' || !Array.isArray(history.history)) {
      throw new Error('Could not load status history for this request.')
    }
    return history
  }, [requestId])
  const { data, error, busy, reload } = useSource(load)
  useEffect(() => { if (data) onCurrentStatus?.(data.current_status) }, [data, onCurrentStatus])
  const today = manilaNow().date

  return (
    <section aria-label="Document status history">
      <div className="adm-between"><h3 className="adm-h3">History</h3>{data ? <button type="button" className="adm-textlink" disabled={busy} onClick={reload}>Refresh history</button> : null}</div>
      {busy && !data ? <p role="status" className="adm-mut">Loading status history…</p> : null}
      {error ? <Note tone="x" icon="alert" role="alert" action={<Button variant="soft" small onClick={reload}>Retry status history</Button>}>{error}</Note> : null}
      {data?.history.length === 0 ? <p className="adm-mut">No recorded status history is available for this request.</p> : null}
      {data?.history.length ? (
        <ol className="adm-hist">
          {[...data.history].reverse().map((event) => (
            <li key={String(event.id)}>
              {(REQUEST_STATUS[String(event.status).toLowerCase()] ?? [event.status])[0]}
              <small>{capital(dayTime(event.created_at, today)) || 'Time unavailable'}</small>
            </li>
          ))}
        </ol>
      ) : null}
      {data?.history.length && !data.history_matches_current_status ? <Note tone="w">Some status changes may not have been recorded. The current status is shown above.</Note> : null}
    </section>
  )
}
