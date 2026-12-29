/** Step 5: exactly what will be saved, one confirmation, and what came of it. */
import { useCallback, useState } from 'react'
import { ErrorState, Loading } from '../../../admin-ui/data.jsx'
import { Button, Note } from '../../../admin-ui/parts.jsx'
import { problem } from '../../../admin-ui/serverData.js'
import { capital } from '../../../admin-ui/format.js'
import { useSource } from '../../../admin-ui/useSource.js'
import { count, downloadResult, findResult, importResidents, loadSummary, reasonOf } from './importData.js'
import ReviewFiles from './ReviewFiles.jsx'

const Facts = ({ items }) => <dl className="adm-kv adm-facts">{items.map(([label, value, note]) => <div key={label}><dt>{label}</dt><dd>{typeof value === 'number' ? value.toLocaleString() : value}{note ? <small className="adm-under">{note}</small> : null}</dd></div>)}</dl>

export default function ConfirmStep({ id, unit, onSaving, onDone, onGone, onBack }) {
  const load = useCallback(() => loadSummary(id).catch((error) => { if (error.gone) onGone(); throw error }), [id, onGone])
  const { data: summary, error, busy: comparing, reload } = useSource(load, false)
  const [ticked, setTicked] = useState(false)
  const [keepName, setKeepName] = useState(true)
  const [saving, setSaving] = useState(false)
  /** { text, kind }: '' try again, 'stale' compare again, 'unknown' nobody knows yet whether it was saved. */
  const [failed, setFailed] = useState(null)

  const compareAgain = () => { setTicked(false); setFailed(null); void reload() }
  const run = async () => {
    if (saving) return
    setSaving(true)
    onSaving(true)
    setFailed(null)
    const { reference } = summary
    try {
      onDone(await importResidents(id, summary, keepName && Boolean(summary.history_name)))
      return
    } catch (failure) {
      const reason = reasonOf(failure)
      const answered = Boolean(failure.response) || Boolean(failure.gone)
      if (reason === 'stale') setFailed({ kind: 'stale', text: problem(failure) })
      else if (answered && !failure.gone && reason !== 'unknown') setFailed({ kind: '', text: problem(failure) })
      else {
        // The answer was lost, or the server restarted. The reference tells whether the import was saved.
        try {
          const result = await findResult(reference)
          if (result) { onDone(result); return }
          if (failure.gone) { onGone(); return }
          setFailed({ kind: 'unknown', text: 'The answer of the server did not arrive. No finished import was found so far, but it may still be running.' })
        } catch {
          setFailed({ kind: 'unknown', text: reason === 'unknown' ? problem(failure) : 'The connection was lost, so it is not known yet whether the residents were saved.' })
        }
      }
    }
    setSaving(false)
    onSaving(false)
  }

  if (error) return <div className="adm-form"><ErrorState what="The final check" message={error} onRetry={reload} /><div><Button variant="soft" onClick={onBack}>Back to the review</Button></div></div>
  if (!summary || comparing) return <><p className="adm-mut">Comparing with the masterlist as it is now.</p><Loading what="the final check" rows={5} /></>
  const { counts } = summary
  const ready = Boolean(summary.code)
  return (
    <div className="adm-form">
      <p className="adm-mut">This was compared with the masterlist just now. Check it before you import.</p>
      <div className="adm-panel">
        <Facts items={[
          ['File', summary.file], ...(unit[0] === 'list' ? [] : [[capital(unit[summary.sheets.length === 1 ? 0 : 1]), summary.sheets.join(', ')]]), ['Residents reviewed', counts.reviewed],
          ['New residents to import', counts.adding, [counts.edited ? `${count(counts.edited, 'row was', 'rows were')} corrected.` : '', counts.distinct ? `${count(counts.distinct, 'was', 'were')} confirmed as another person.` : '', counts.no_birthdate ? `${count(counts.no_birthdate, 'row has', 'rows have')} no birthdate.` : ''].filter(Boolean).join(' ')],
          ['Already on the masterlist', counts.existing, counts.existing ? 'Their records stay as they are.' : ''], ['Repeated rows skipped', counts.skipped], ['Excluded rows', counts.excluded],
          ...(counts.held ? [['Held for separate review', counts.held, 'Approved before as not on the masterlist. Not imported.']] : []),
          ...(counts.left_out ? [['Rows that are not residents', counts.left_out, 'Such as headings and totals.']] : []),
          ['Unresolved', counts.open],
        ]} />
      </div>
      <ReviewFiles id={id} disabled={saving} onGone={onGone} />
      {!ready ? <Note tone="w" icon="alert" role="alert"><b>{counts.open ? `${count(counts.open, 'row needs', 'rows need')} a decision.` : 'There is nobody new to import.'}</b> {counts.open ? 'The masterlist may have changed since you decided. Go back to the review.' : 'Everybody in the list is on the masterlist already, or was skipped or excluded.'}</Note> : (
        <>
          <Note tone="w" icon="info"><b>This cannot be undone with one button.</b> The new residents are added to the official masterlist together. When something goes wrong while saving, nobody is added.</Note>
          <label className="adm-check"><input type="checkbox" checked={ticked} disabled={saving} onChange={(event) => setTicked(event.target.checked)} /><span>I checked this summary. Add {count(counts.adding, 'new resident', 'new residents')} to the masterlist.</span></label>
          {summary.history_name ? <label className="adm-check"><input type="checkbox" checked={keepName} disabled={saving} onChange={(event) => setKeepName(event.target.checked)} /><span>Keep the file name in the import history<small className="adm-under">It is kept as “{summary.history_name}”. Remove the check when it names a person. The file itself is never kept.</small></span></label> : null}
        </>
      )}
      {failed ? (
        <Note tone={failed.kind === '' ? 'x' : 'w'} icon="alert" role="alert">
          {failed.text}{failed.kind === 'unknown' ? ' You can check safely: nobody is added twice.' : ''}
          {failed.kind ? <div className="adm-next"><Button small variant="line" busy={saving} onClick={failed.kind === 'stale' ? compareAgain : run}>{failed.kind === 'stale' ? 'Compare again' : 'Check the result'}</Button></div> : null}
        </Note>
      ) : null}
      {saving ? <p role="status"><b>Saving the residents…</b> <span className="adm-mut">This can take a minute. Keep this page open.</span></p> : null}
      <div className="adm-between">
        <Button variant="soft" disabled={saving} onClick={onBack}>Back to the review</Button>
        <Button busy={saving} disabled={!ready || !ticked || Boolean(failed?.kind)} onClick={run}>Import {count(counts.adding, 'resident', 'residents')}</Button>
      </div>
    </div>
  )
}

const moment = (value) => new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'long', timeStyle: 'short' }).format(new Date(value))
export function DownloadResult({ reference }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async () => {
    setBusy(true)
    setError('')
    try { await downloadResult(reference) } catch (failure) { setError(problem(failure)) }
    setBusy(false)
  }
  return <><Button variant="line" icon="down" busy={busy} onClick={run}>Download result</Button>{error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}</>
}

export function ImportResult({ result, onOpen, onAgain, onHistory }) {
  return (
    <div className="adm-form">
      <Note tone="a" icon="check" role="status"><b>{count(result.imported, 'resident was', 'residents were')} added to the masterlist.</b> Keep the import reference in case somebody asks about it later.</Note>
      <div className="adm-panel">
        <Facts items={[
          ['Status', result.status === 'completed' ? 'Completed' : result.status], ['Import reference', result.reference], ['Date and time', moment(result.saved_at)], ['Administrator', result.administrator],
          ['Imported', result.imported], ['Already on the masterlist', result.existing, result.existing ? 'Not changed.' : ''], ['Repeated rows skipped', result.skipped], ['Excluded rows', result.excluded],
          ...(result.held ? [['Held for separate review', result.held, 'Approved before as not on the masterlist. Review their records separately.']] : []),
        ]} />
      </div>
      <div className="adm-row"><Button onClick={onOpen}>Open the masterlist</Button><Button variant="soft" onClick={onAgain}>Import another file</Button><Button variant="line" icon="clock" onClick={onHistory}>Import history</Button><DownloadResult reference={result.reference} /></div>
    </div>
  )
}
