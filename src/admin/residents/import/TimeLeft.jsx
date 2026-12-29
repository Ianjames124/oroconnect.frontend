/** Warns before the server forgets the file, and offers to keep it open or to save the corrections first. */
import { useEffect, useState } from 'react'
import { Button, Note } from '../../../admin-ui/parts.jsx'
import { problem } from '../../../admin-ui/serverData.js'
import { downloadReview, idleFor, keepOpen } from './importData.js'

const WARN_MS = 5 * 60000
/** `until`: when it closes whatever happens. `reviewing`: there is a list to download. */
export default function TimeLeft({ id, idleMinutes, until, reviewing, onGone }) {
  const [now, setNow] = useState(Date.now)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    const look = () => setNow(Date.now())
    const timer = setInterval(look, 10000)
    // A sleeping computer stops the timer.
    document.addEventListener('visibilitychange', look)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look) }
  }, [])

  const ends = until - now
  const idle = idleMinutes * 60000 - idleFor()
  const left = Math.min(ends, idle)
  const run = async (what, work) => {
    if (busy) return
    setBusy(what)
    setError('')
    try { await work(); setNow(Date.now()) } catch (failure) { if (failure.gone) { onGone(); return } setError(problem(failure)) }
    setBusy('')
  }
  if (left > WARN_MS) return null
  const minutes = Math.ceil(left / 60000)
  const soon = minutes <= 0 ? 'now' : `in ${minutes === 1 ? 'about a minute' : `about ${minutes} minutes`}`
  return (
    <Note tone="w" icon="clock" role="alert" className="adm-banner">
      <b>The server closes this file {soon}.</b> {ends <= idle ? 'A file can stay open for a few hours at most.' : 'It was not used for a while.'} {reviewing ? 'Corrections and decisions that are not imported by then are lost. Download the corrected list to keep them.' : 'After that it must be sent again.'}
      <div className="adm-row adm-next">
        {ends > idle ? <Button small busy={busy === 'keep'} onClick={() => run('keep', () => keepOpen(id))}>Keep working</Button> : null}
        {reviewing ? <Button small variant="line" icon="down" busy={busy === 'file'} onClick={() => run('file', () => downloadReview(id, 'corrected'))}>Download corrected list</Button> : null}
      </div>
      {error ? <p role="status">{error}</p> : null}
    </Note>
  )
}
