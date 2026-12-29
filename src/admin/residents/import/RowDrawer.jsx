/** One row of the file: what is wrong with it, what it was compared with, and what can be done about it. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { ErrorState, Loading } from '../../../admin-ui/data.jsx'
import { ConfirmDialog, Drawer } from '../../../admin-ui/overlays.jsx'
import { Button, Field, Note, Pill } from '../../../admin-ui/parts.jsx'
import { problem } from '../../../admin-ui/serverData.js'
import { useSource } from '../../../admin-ui/useSource.js'
import { MASTERLIST_STATUS } from '../residentData.js'
import { changeRow, ISO, loadReviewRow, ROW_STATUS, rowName, where, written } from './importData.js'

const TONE = { info: ['Note', 'a', 'info'], check: ['Check', 'w', 'eye'], compare: ['Compare', 'w', 'eye'], hidden: ['Decide', 'w', 'eyeoff'], match: ['Compare', 'w', 'users'], unofficial: ['Compare', 'w', 'users'], duplicate: ['Repeated', 'w', 'list'] }
export const Status = ({ status }) => { const [label, tone, icon] = ROW_STATUS[status]; return <Pill tone={tone} icon={icon}>{label}</Pill> }

/** Both sides next to each other. A difference is said in words as well, not only shown in colour. */
function Compared({ title, note, left, right, labels }) {
  const fields = Object.keys(right).filter((field) => left[field] || right[field])
  const plain = (value) => (value ?? '').trim().toLocaleLowerCase()
  return (
    <div className="adm-compare">
      <p><b>{title}</b>{note ? <small className="adm-under">{note}</small> : null}</p>
      <table>
        <thead><tr><th scope="col"><span className="adm-sr">Detail</span></th><th scope="col">This row</th><th scope="col">{title.startsWith('Row') ? 'That row' : 'On the masterlist'}</th></tr></thead>
        <tbody>
          {fields.map((field) => {
            const same = plain(left[field]) === plain(right[field])
            return (
              <tr key={field} data-differs={same ? undefined : ''}>
                <th scope="row">{labels[field] ?? field}{same ? null : <small>Differs</small>}</th>
                {[left, right].map((side, index) => <td key={index}>{side[field] ? written(field, side[field]) : <span className="adm-mut">Not given</span>}</td>)}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function Correct({ row, fields, busy, error, onSave, onCancel, onDirty }) {
  const start = Object.fromEntries(fields.map(({ key }) => [key, row.values[key] ?? '']))
  const unreadable = Boolean(start.birthdate) && !ISO.test(start.birthdate)
  const [form, setForm] = useState(() => ({ ...start, birthdate: unreadable ? '' : start.birthdate }))
  const [blank, setBlank] = useState(false)
  const changed = Object.fromEntries(fields.flatMap(({ key }) => {
    if (key === 'birthdate' && unreadable && !form.birthdate) return blank ? [[key, '']] : []
    return form[key].trim() === start[key] ? [] : [[key, form[key]]]
  }))
  const dirty = Object.keys(changed).length > 0
  useEffect(() => { onDirty(dirty); return () => onDirty(false) }, [dirty, onDirty])
  const element = useRef(null)
  // The comparison above can be long. Start at what is wrong.
  useEffect(() => {
    const first = element.current.querySelector('[aria-invalid="true"]') ?? element.current.querySelector('input')
    first?.focus({ preventScroll: true })
    first?.scrollIntoView?.({ block: 'center' })
  }, [])
  const wrong = (key) => row.issues.filter(({ tag, field }) => field === key && (tag === 'invalid' || tag === 'missing')).map(({ text }) => text).join(' ')
  const change = (key, value) => setForm((now) => ({ ...now, [key]: value }))
  return (
    <form ref={element} className="adm-form" noValidate onSubmit={(event) => { event.preventDefault(); if (dirty && !busy) onSave(changed) }}>
      {row.values.full_name ? <p className="adm-mut">Name in the file: <b>{row.values.full_name}</b></p> : null}
      <div className="adm-pair">
        {fields.map(({ key, label }) => (
          <Field key={key} label={label} error={wrong(key)} help={key === 'birthdate' && unreadable ? `In the file: ${start.birthdate}` : undefined}>
            {(props) => {
              const common = { ...props, name: key, disabled: busy, value: form[key], onChange: (event) => change(key, event.target.value) }
              if (key === 'masterlist_status') {
                return (
                  <select {...common}>
                    <option value="">Not given (Active)</option>
                    {start[key] && !MASTERLIST_STATUS[start[key]] ? <option value={start[key]}>{start[key]}</option> : null}
                    {Object.entries(MASTERLIST_STATUS).map(([value, [text]]) => <option key={value} value={value}>{text}</option>)}
                  </select>
                )
              }
              return <input {...common} type={key === 'birthdate' ? 'date' : 'text'} autoComplete="off" maxLength={key === 'birthdate' ? undefined : 2000} />
            }}
          </Field>
        ))}
      </div>
      {unreadable && !form.birthdate ? <label className="adm-check"><input type="checkbox" checked={blank} disabled={busy} onChange={(event) => setBlank(event.target.checked)} /><span>The real birthdate is not known. Leave it blank.</span></label> : null}
      {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
      <div className="adm-row"><Button type="submit" busy={busy} disabled={!dirty}>Save the correction</Button><Button variant="soft" disabled={busy} onClick={onCancel}>Cancel</Button></div>
    </form>
  )
}

/** `onChanged` gets the server's answer. `onNext` opens another row that needs a decision, when there is one. */
export default function RowDrawer({ id, n, fields, onChanged, onNext, onGone, onClose }) {
  const load = useCallback((signal) => loadReviewRow(id, n, signal).catch((error) => { if (error.gone) onGone(); throw error }), [id, n, onGone])
  const { data, error, reload } = useSource(load, false)
  const [changed, setChanged] = useState(null)
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState('')
  const [failed, setFailed] = useState('')
  const [asking, setAsking] = useState('')
  const dirty = useRef(false)
  const onDirty = useCallback((value) => { dirty.current = value }, [])
  const row = changed ?? data

  const act = async (action, values) => {
    if (busy) return
    setBusy(action)
    setFailed('')
    try {
      const answer = await changeRow(id, n, action, values)
      // Every row of a PDF is looked at, so the next one opens by itself.
      const goOn = action === 'confirm' && row.tags.includes('compare') && answer.row.status !== 'open'
      setChanged(answer.row)
      setEditing(false)
      onChanged(answer)
      if (goOn) onNext(n)
    } catch (failure) {
      if (failure.gone) onGone()
      else setFailed(problem(failure))
    } finally {
      setBusy('')
      setAsking('')
    }
  }
  /** Asks first when something was typed that is not saved yet. */
  const leave = (then) => () => { if (dirty.current) setAsking(then); else if (then === 'next') onNext(n); else if (then === 'close') onClose(); else setEditing(false) }
  const button = (action, label, variant = 'soft', onClick = () => act(action)) => <Button key={action} variant={variant} busy={busy === action} disabled={Boolean(busy)} onClick={onClick}>{label}</Button>

  if (!row) return <Drawer title="Row of the file" onClose={onClose}>{error ? <ErrorState what="The row" message={error} onRetry={reload} /> : <Loading what="the row" rows={4} />}</Drawer>
  const { can, matches } = row
  const labels = { ...Object.fromEntries(fields.map(({ key, label }) => [key, label])), masterlist_status: 'Residency status' }
  const given = fields.filter(({ key }) => row.values[key])
  const actions = [
    can.distinct && button('distinct', 'This is another person', 'primary', () => setAsking('distinct')),
    can.skip && button('skip', 'Skip this repeated row', 'primary'),
    can.confirm && button('confirm', row.tags.includes('compare') ? 'I compared it, it is all right' : 'I checked it, it is right', 'primary'),
    can.include && button('include', row.status === 'open' ? 'Include this row' : 'Restore this row', 'primary'),
    can.undo_skip && button('undo_skip', 'Do not skip it'),
    can.undo_distinct && button('undo_distinct', 'Take back “another person”'),
    matches && <Button key="edit" variant="line" icon="edit" disabled={Boolean(busy)} onClick={() => { setFailed(''); setEditing(true) }}>Correct this row</Button>,
    can.exclude && button('exclude', 'Exclude this row'),
    can.reset && button('reset', 'Back to what the file says', 'line'),
  ].filter(Boolean)
  return (
    <Drawer title={row.status === 'left_out' ? 'Row that was left out' : rowName(row)} busy={Boolean(busy)} onClose={leave('close')} footer={(
      <><Button variant="line" disabled={Boolean(busy)} onClick={leave('next')}>Next row to decide</Button><Button variant="soft" disabled={Boolean(busy)} onClick={leave('close')}>Close</Button></>
    )}>
      <div className="adm-row" role="status"><Status status={row.status} /><span className="adm-mut">{where(row)}</span></div>
      {row.left_out ? <p><b>{row.left_out}.</b> {row.status === 'left_out' ? 'It is not imported. If it is a resident, restore it.' : ''}</p> : null}
      {row.issues.length ? (
        <section>
          <h3 className="adm-h3">What to look at</h3>
          <ul className="adm-issues">
            {row.issues.map(({ tag, text, action }) => {
              const [label, tone, icon] = TONE[tag] ?? ['Correct', 'x', 'alert']
              return <li key={tag + text}><Pill tone={tone} icon={icon}>{label}</Pill><span>{text}{action ? <small className="adm-under">{action}</small> : null}</span></li>
            })}
          </ul>
        </section>
      ) : null}
      {!editing && failed ? <Note tone="x" icon="alert" role="alert">{failed}</Note> : null}
      {!editing && actions.length ? <div className="adm-row">{actions}</div> : null}
      {matches?.total ? (
        <section className="adm-form">
          <h3 className="adm-h3">Compared with</h3>
          {matches.records.map((record) => <Compared key={record.id} title={`Resident on record, number ${record.id}`} labels={labels} left={{ ...row.values, masterlist_status: row.values.masterlist_status || 'active' }} right={record.values}
            note={[record.official ? 'Official masterlist record.' : 'Approved earlier as not on the masterlist.', record.linked ? 'Linked to an account.' : ''].join(' ')} />)}
          {matches.rows.map((other) => <Compared key={other.n} title={other.place} labels={labels} left={row.values} right={other.values} />)}
          {matches.total > matches.records.length + matches.rows.length ? <p className="adm-mut">Showing {matches.records.length + matches.rows.length} of {matches.total}.</p> : null}
        </section>
      ) : null}
      <section className="adm-form">
        <h3 className="adm-h3">{editing ? 'Correct this row' : row.status === 'left_out' ? 'What the row says' : 'This row'}</h3>
        {editing ? <Correct row={row} fields={fields} busy={busy === 'edit'} error={failed} onDirty={onDirty} onSave={(values) => act('edit', values)} onCancel={leave('edit')} /> : (
          <>
            <dl className="adm-kv">
              {row.values.full_name ? <div><dt>{row.left_out ? 'Text' : 'Name in the file'}</dt><dd>{row.values.full_name}</dd></div> : null}
              {given.map(({ key, label }) => (
                <div key={key}><dt>{label}</dt><dd>{written(key, row.values[key])}{row.edited.includes(key) ? <small className="adm-under">Corrected. In the file: {row.original[key] || 'nothing'}</small> : null}</dd></div>
              ))}
              {(row.blank ?? []).filter((key) => labels[key] && !row.edited.includes(key)).map((key) => <div key={key}><dt>{labels[key]}</dt><dd><span className="adm-mut">Nothing was read</span></dd></div>)}
              {row.edited.filter((key) => !row.values[key]).map((key) => <div key={key}><dt>{labels[key]}</dt><dd><span className="adm-mut">Blank</span><small className="adm-under">Corrected. In the file: {row.original[key]}</small></dd></div>)}
            </dl>
          </>
        )}
      </section>
      {asking === 'distinct' ? <ConfirmDialog title="Confirm another person?" confirm="Yes, another person" busy={busy === 'distinct'} onConfirm={() => act('distinct')} onClose={() => setAsking('')}><p>Only confirm this when you compared them and know that these are different people. {rowName(row)} is then added as a new resident. The records on the masterlist stay as they are.</p></ConfirmDialog>
        : asking ? <ConfirmDialog title="Leave without saving?" confirm="Leave without saving" onConfirm={() => { dirty.current = false; setAsking(''); if (asking === 'next') onNext(n); else if (asking === 'close') onClose(); else setEditing(false) }} onClose={() => setAsking('')}>What you typed for this row is not saved yet.</ConfirmDialog> : null}
    </Drawer>
  )
}
