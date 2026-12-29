/** Adds a resident to the masterlist, or changes the details of one. It never creates a login. */
import { useEffect, useRef, useState } from 'react'
import { Dialog } from '../../admin-ui/overlays.jsx'
import { Button, Field, Note } from '../../admin-ui/parts.jsx'
import { problem } from '../../admin-ui/serverData.js'
import { createResident, MASTERLIST_STATUS, updateResident } from './residentData.js'

const REQUIRED = ['first_name', 'last_name', 'purok', 'address']
/** The official name and purok are fixed once a resident is on record. */
const PROTECTED = ['first_name', 'middle_name', 'last_name', 'suffix', 'purok']
const SECTIONS = [
  ['Who they are', [
    ['first_name', 'First name'], ['middle_name', 'Middle name'], ['last_name', 'Last name'], ['suffix', 'Suffix'],
    ['birthdate', 'Birth date', 'date'], ['place_of_birth', 'Place of birth'], ['gender', 'Gender'], ['civil_status', 'Civil status'],
  ]],
  ['Where they live', [
    ['house_no', 'House number'], ['purok', 'Purok'], ['address', 'Address', 'long'], ['contact_number', 'Mobile number', 'tel'],
  ]],
  ['More details', [
    ['nationality', 'Nationality'], ['occupation', 'Occupation'], ['educational_attainment', 'Education'], ['resident_code', 'Resident code'],
    ['height', 'Height'], ['weight', 'Weight', 'number'], ['weight_unit', 'Weight unit'],
  ]],
]
const FIELDS = SECTIONS.flatMap(([, fields]) => fields.map(([name]) => name))

function initial(resident) {
  const values = Object.fromEntries(FIELDS.map((name) => [name, String(resident?.[name] ?? '')]))
  return { ...values, birthdate: values.birthdate.slice(0, 10), masterlist_status: resident?.masterlist_status ?? 'active' }
}

export default function ResidentForm({ resident, onSaved, onClose }) {
  const editing = Boolean(resident)
  const [form, setForm] = useState(() => initial(resident))
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [namesake, setNamesake] = useState(null)
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const body = useRef(null)

  // Bring the first thing to correct into view; the form is longer than the screen.
  useEffect(() => {
    if (attempt) (body.current?.querySelector('[aria-invalid="true"]') ?? body.current?.querySelector('[data-first]'))?.focus()
  }, [attempt])

  const change = (name, value) => {
    setForm((now) => ({ ...now, [name]: value }))
    setErrors((now) => ({ ...now, [name]: undefined }))
    // A confirmed namesake counts for exactly the details it was confirmed for.
    setReason('')
  }

  const save = async (duplicateReason) => {
    if (busy) return
    const empty = editing ? [] : REQUIRED.filter((name) => !form[name].trim())
    setErrors(Object.fromEntries(empty.map((name) => [name, 'This is needed for a new resident.'])))
    if (empty.length) { setAttempt((now) => now + 1); return }
    setBusy(true)
    setError('')
    try {
      const saved = editing ? await updateResident(resident, form) : await createResident(form, duplicateReason)
      onSaved(saved?.resident ?? null)
    } catch (failure) {
      const data = failure.response?.data?.data
      const fields = data?.errors ?? {}
      const extra = [fields._form, fields.update_token].filter(Boolean).join(' ')
      setErrors(fields)
      setError([problem(failure), extra].filter(Boolean).join(' '))
      setNamesake(data?.duplicate_warning ? { ...data.candidate, count: Number(data.candidate_count) || 1 } : null)
      setReason('')
      setBusy(false)
      setAttempt((now) => now + 1)
    }
  }

  const control = ([name, label, type = 'text']) => {
    const locked = editing && PROTECTED.includes(name)
    const needed = !editing && REQUIRED.includes(name)
    return (
      <Field key={name} label={label} error={errors[name]} help={locked ? 'Protected, it cannot be changed here' : needed ? 'Needed' : undefined}>
        {(props) => {
          const common = { ...props, name, value: form[name], readOnly: locked, disabled: busy, 'aria-required': needed || undefined, onChange: (event) => change(name, event.target.value) }
          return type === 'long' ? <textarea {...common} rows={2} /> : <input {...common} type={type} autoComplete="off" {...(type === 'number' ? { min: 0, step: 0.01 } : {})} />
        }}
      </Field>
    )
  }

  return (
    <Dialog wide title={editing ? 'Edit details' : 'Add resident'} busy={busy} onClose={onClose} footer={(
      <>
        <Button variant="soft" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button type="submit" form="adm-resident" busy={busy}>{editing ? 'Save changes' : 'Add resident'}</Button>
      </>
    )}>
      <form id="adm-resident" ref={body} className="adm-sections" noValidate onSubmit={(event) => { event.preventDefault(); void save('') }}>
        {error ? (
          <Note tone={namesake ? 'w' : 'x'} icon="alert" role="alert" tabIndex={-1} data-first>
            {error}
            {namesake ? (
              <div className="adm-form adm-namesake">
                <p>
                  <b>{namesake.name || 'A resident'}</b> is already on the masterlist
                  {namesake.masterlist_status ? `, ${MASTERLIST_STATUS[namesake.masterlist_status]?.[0].toLowerCase() ?? namesake.masterlist_status}` : ''}
                  {namesake.count > 1 ? `, and ${namesake.count - 1} more with the same name` : ''}. If this is another person, say how you know. That record stays as it is.
                </p>
                <Field label="Why this is another person" error={errors.duplicate_reason}>
                  {(props) => (
                    <select {...props} disabled={busy} value={reason} onChange={(event) => { setReason(event.target.value); setErrors((now) => ({ ...now, duplicate_reason: undefined })) }}>
                      <option value="">Choose a reason</option>
                      <option value="different_person_same_name">A different person with the same name</option>
                      <option value="distinct_resident_records_reviewed">I compared the records, they are two people</option>
                    </select>
                  )}
                </Field>
                <div className="adm-row"><Button variant="line" disabled={!reason} busy={busy} onClick={() => save(reason)}>Add as another person</Button></div>
              </div>
            ) : null}
          </Note>
        ) : null}
        {SECTIONS.map(([title, fields]) => (
          <section key={title}>
            <h3 className="adm-h3">{title}</h3>
            <div className="adm-pair">
              {fields.map(control)}
              {!editing && title === 'More details' ? (
                <Field label="Masterlist status">
                  {(props) => (
                    <select {...props} disabled={busy} value={form.masterlist_status} onChange={(event) => change('masterlist_status', event.target.value)}>
                      {Object.entries(MASTERLIST_STATUS).map(([key, [label]]) => <option key={key} value={key}>{label}</option>)}
                    </select>
                  )}
                </Field>
              ) : null}
            </div>
          </section>
        ))}
      </form>
    </Dialog>
  )
}
