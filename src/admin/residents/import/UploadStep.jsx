/** Step 1: choose a file, by dropping it here or by looking for it. */
import { useRef, useState } from 'react'
import Icon from '../../../admin-ui/Icon.jsx'
import { Button, Note } from '../../../admin-ui/parts.jsx'
import { megabytes } from './importData.js'
import Templates from './Templates.jsx'

export default function UploadStep({ info, sending, error, onChoose, onCancel }) {
  const input = useRef(null)
  const [over, setOver] = useState(false)
  const drop = (event) => {
    event.preventDefault()
    setOver(false)
    if (!sending && event.dataTransfer.files.length) onChoose([...event.dataTransfer.files])
  }
  return (
    <div className="adm-form">
      <div className="adm-drop" data-over={over || undefined} onDrop={drop} onDragLeave={() => setOver(false)}
        onDragOver={(event) => { event.preventDefault(); setOver(!sending) }}>
        {sending ? (
          <div role="status" className="adm-sending">
            <b>{sending.percent === 100 ? 'Reading the file…' : `Sending ${sending.name}…`}</b>
            <progress max="100" value={sending.percent === 100 ? undefined : sending.percent ?? undefined} aria-label="Progress" />
            <p>{sending.percent === 100 ? 'A long list can take up to a minute.' : 'Keep this page open.'}</p>
            <Button variant="soft" icon="x" onClick={onCancel}>Cancel</Button>
          </div>
        ) : (
          <>
            <Icon name="doc" />
            <b>Drop the file here</b>
            <p>Excel (.xlsx or .xls), Word (.docx), PDF, ODS, CSV, TSV or text (.txt), up to {megabytes(info.max_bytes)}</p>
            <p>Excel is the most reliable. A PDF works only when its text can be selected; a scan or a photo does not.</p>
            <Button onClick={() => input.current.click()}>Choose a file</Button>
            <input ref={input} type="file" className="adm-sr" tabIndex={-1} aria-label="Resident list" accept={info.extensions.map((name) => `.${name}`).join(',')}
              onChange={(event) => { const files = [...event.target.files]; event.target.value = ''; if (files.length) onChoose(files) }} />
          </>
        )}
      </div>
      {error ? <Note tone="x" icon="alert" role="alert"><b>The file was not opened.</b> {error}</Note> : null}
      <Note>
        <b>Nothing is saved to the masterlist.</b> The file is only read. It is never stored in the database or shown to anyone else, and the server removes it when you leave this page or stop using it.
      </Note>
      <Templates />
    </div>
  )
}
