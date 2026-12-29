/** Writes down a complaint that a resident tells at the counter. */
import { useRef, useState } from 'react'
import { Dialog } from '../../admin-ui/overlays.jsx'
import { Button, Field, Note } from '../../admin-ui/parts.jsx'
import ResidentPicker from '../../admin-ui/ResidentPicker.jsx'
import { problem } from '../../admin-ui/serverData.js'
import { CATEGORIES, fileComplaint, PHOTO_MAX, PHOTO_TYPES } from './complaintData.js'

const photoProblem = (photo) => (!photo ? '' : !PHOTO_TYPES.includes(photo.type) ? 'Choose a JPEG, PNG or WebP photo.' : photo.size > PHOTO_MAX ? 'Choose a photo of at most 4 MB.' : '')

/** `onFiled(complaint, resident)` */
export default function ComplaintDialog({ onClose, onFiled }) {
  const [resident, setResident] = useState(null)
  const [category, setCategory] = useState('')
  const [subject, setSubject] = useState('')
  const [text, setText] = useState('')
  const [photo, setPhoto] = useState(null)
  const [checked, setChecked] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const lock = useRef(false)

  const submit = async (event) => {
    event.preventDefault()
    if (lock.current) return
    setChecked(true)
    if (!resident || !category || !text.trim() || photoProblem(photo)) return
    lock.current = true
    setSaving(true)
    setError('')
    try {
      onFiled(await fileComplaint({ resident, category, subject: subject.trim(), text: text.trim(), photo }), resident)
    } catch (failure) {
      setError(problem(failure))
      lock.current = false
      setSaving(false)
    }
  }

  return (
    <Dialog title="Record a complaint" busy={saving} onClose={onClose} footer={(
      <>
        <Button variant="soft" disabled={saving} onClick={onClose}>Cancel</Button>
        <Button type="submit" form="adm-complaint" busy={saving}>Record complaint</Button>
      </>
    )}>
      <form id="adm-complaint" className="adm-form" noValidate onSubmit={submit}>
        {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
        <div>
          <ResidentPicker linked="Must have an OroConnect account, because complaints are kept on it." value={resident} onChange={setResident} disabled={saving} />
          {checked && !resident ? <p className="adm-problem" role="alert">Choose a resident from the list.</p> : null}
        </div>
        <Field label="Category" error={checked && !category ? 'Choose a category.' : ''}>
          {(props) => (
            <select {...props} disabled={saving} value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">Choose a category</option>
              {CATEGORIES.map((name) => <option key={name}>{name}</option>)}
            </select>
          )}
        </Field>
        <Field label="Title (optional)">
          {(props) => <input {...props} maxLength={180} autoComplete="off" placeholder="Streetlight out in Purok 4" disabled={saving} value={subject} onChange={(event) => setSubject(event.target.value)} />}
        </Field>
        <Field label="What happened" error={checked && !text.trim() ? 'Write what the resident said.' : ''}>
          {(props) => <textarea {...props} maxLength={5000} disabled={saving} value={text} onChange={(event) => setText(event.target.value)} />}
        </Field>
        <Field label="Photo (optional)" help="JPEG, PNG or WebP, at most 4 MB." error={photoProblem(photo)}>
          {(props) => <input {...props} type="file" accept={PHOTO_TYPES.join(',')} disabled={saving} onChange={(event) => setPhoto(event.target.files?.[0] ?? null)} />}
        </Field>
      </form>
    </Dialog>
  )
}
