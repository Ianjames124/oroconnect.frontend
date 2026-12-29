/** Changes many rows at once. The server first counts what would happen, and nothing changes before that is confirmed. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Dialog } from '../../../admin-ui/overlays.jsx'
import { Button, Field, Note } from '../../../admin-ui/parts.jsx'
import { problem } from '../../../admin-ui/serverData.js'
import { changeRows, count } from './importData.js'

/** `task`: { title, confirm, change, says(effect), asksPurok, danger } */
export default function BulkDialog({ id, revision, task, onDone, onGone, onClose }) {
  const [purok, setPurok] = useState('')
  const [overwrite, setOverwrite] = useState(false)
  const [effect, setEffect] = useState(null)
  const [busy, setBusy] = useState(!task.asksPurok)
  const [error, setError] = useState('')
  const current = useRef(true)
  useEffect(() => { current.current = true; return () => { current.current = false } }, [])

  const run = useCallback((dry, more) => changeRows(id, revision, { ...task.change, ...more }, dry).then((answer) => {
    if (!current.current) return
    if (dry) { setEffect(answer.effect); setBusy(false) } else onDone(answer)
  }, (failure) => {
    if (failure.gone) onGone()
    else if (current.current) { setError(problem(failure)); setBusy(false) }
  }), [id, revision, task, onDone, onGone])
  useEffect(() => { if (!task.asksPurok) void run(true) }, [task, run])
  const start = (dry, more) => { setBusy(true); setError(''); void run(dry, more) }

  const more = task.asksPurok ? { value: purok.trim(), overwrite } : undefined
  const asking = Boolean(task.asksPurok) && !effect
  const next = () => { if (!busy) start(asking, more) }
  return (
    <Dialog title={task.title} busy={busy && Boolean(effect)} onClose={onClose} footer={(
      <>
        <Button variant="soft" disabled={busy && Boolean(effect)} onClick={onClose}>Cancel</Button>
        <Button type="submit" form="adm-bulk" variant={task.danger ? 'danger' : 'primary'} busy={busy} disabled={asking ? !purok.trim() : !effect?.affected}>{asking ? 'Count the rows' : task.confirm}</Button>
      </>
    )}>
      <form id="adm-bulk" className="adm-form" onSubmit={(event) => { event.preventDefault(); next() }}>
        {asking ? <Field label="Purok" help="As it should be on the masterlist, for example 3">{(props) => <input {...props} autoFocus autoComplete="off" maxLength={100} value={purok} onChange={(event) => setPurok(event.target.value)} />}</Field> : null}
        <div role="status">
          {effect ? <p><b>{effect.affected ? task.says(effect, purok.trim()) : 'No row would change.'}</b></p> : busy ? <p className="adm-mut">Counting the rows…</p> : null}
        </div>
        {effect && task.asksPurok && effect.different ? (
          <label className="adm-check">
            <input type="checkbox" checked={overwrite} disabled={busy} onChange={(event) => { setOverwrite(event.target.checked); start(true, { value: purok.trim(), overwrite: event.target.checked }) }} />
            <span>Also replace the purok of {count(effect.different, 'row that has another one', 'rows that have another one')}.{overwrite ? '' : ' Without this, they stay as they are.'}</span>
          </label>
        ) : null}
        {effect?.unusable ? <Note tone="w" icon="alert"><b>{count(effect.unusable, 'birthdate does', 'birthdates do')} not fit this order</b> and will still need correcting. If there are many, the other order may be the right one.</Note> : null}
        {effect?.affected ? <p className="adm-mut">Only this review changes. The masterlist does not.</p> : null}
        {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
      </form>
    </Dialog>
  )
}
