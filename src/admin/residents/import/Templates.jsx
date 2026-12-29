/** Files to start from: an empty one to fill in, and invented examples. They hold no real resident. */
import { useState } from 'react'
import { Button, Note } from '../../../admin-ui/parts.jsx'
import { problem } from '../../../admin-ui/serverData.js'
import { downloadTemplate } from './importData.js'

const FILES = [
  ['masterlist-template.xlsx', 'Empty template', 'For Excel, with instructions. The best way to start a new list.', 'Download template'],
  ['masterlist-template.csv', 'Empty template as CSV', 'For other programs. Excel can remove the zeros of a code such as 00042 in it.', 'Download CSV'],
  ['masterlist-sample.xlsx', 'Example of a finished list', 'Invented residents, written the right way.', 'Download example'],
  ['masterlist-practice.xlsx', 'Practice list with mistakes', 'Invented residents with repeated rows, unclear dates and missing details, to practice the review.', 'Download practice list'],
]
export default function Templates() {
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const download = async (name) => {
    if (busy) return
    setBusy(name)
    setError('')
    try { await downloadTemplate(name) } catch (failure) { setError(problem(failure)) }
    setBusy('')
  }
  return (
    <section>
      <h3 className="adm-h3">Templates and examples</h3>
      <ul className="adm-questions">
        {FILES.map(([name, title, text, action], index) => (
          <li key={name} className="adm-line">
            <span><b>{title}</b><small className="adm-under">{text}</small></span>
            <Button small variant={index ? 'line' : 'soft'} icon="down" busy={busy === name} onClick={() => download(name)}>{action}</Button>
          </li>
        ))}
      </ul>
      {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
    </section>
  )
}
