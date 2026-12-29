/** What can be downloaded during the review: a report for correcting the original file, and the list as it is now. */
import { useState } from 'react'
import { Button, Note } from '../../../admin-ui/parts.jsx'
import { problem } from '../../../admin-ui/serverData.js'
import { downloadReview } from './importData.js'

export default function ReviewFiles({ id, disabled, onGone }) {
  const [details, setDetails] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const download = async (kind) => {
    if (busy) return
    setBusy(kind)
    setError('')
    try { await downloadReview(id, kind, details) } catch (failure) { if (failure.gone) { onGone(); return } setError(problem(failure)) }
    setBusy('')
  }
  return (
    <section>
      <h3 className="adm-h3">Download for your records</h3>
      <ul className="adm-questions">
        <li className="adm-line">
          <span>
            <b>Report of what was found</b>
            <small className="adm-under">An Excel file with every repeated, conflicting, incomplete, excluded or skipped row, and where it is in your file.</small>
            <label className="adm-check"><input type="checkbox" checked={details} disabled={Boolean(busy)} onChange={(event) => setDetails(event.target.checked)} /><span>Include names, birthdates, addresses and codes</span></label>
          </span>
          <Button small variant="line" icon="down" busy={busy === 'report'} disabled={disabled} onClick={() => download('report')}>Download report</Button>
        </li>
        <li className="adm-line">
          <span><b>Corrected list</b><small className="adm-under">All residents in the file with your corrections, to continue another day. Choose it again as the file to import. What still needs a decision is asked again. It holds personal information.</small></span>
          <Button small variant="line" icon="down" busy={busy === 'corrected'} disabled={disabled} onClick={() => download('corrected')}>Download corrected list</Button>
        </li>
      </ul>
      {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
    </section>
  )
}
