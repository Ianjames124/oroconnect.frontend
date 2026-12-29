/** Documents, third tab: what residents can ask for and what it costs. */
import { useState } from 'react'
import { DataTable, ErrorState, ListState, Loading } from '../admin-ui/data.jsx'
import { Dialog } from '../admin-ui/overlays.jsx'
import { Button, Field, Note, PageHead, Pill, SearchBox, Select, Switch } from '../admin-ui/parts.jsx'
import { list, problem, read, send } from '../admin-ui/serverData.js'
import { useShell } from '../admin-ui/shell.js'
import { useSource } from '../admin-ui/useSource.js'
import '../admin/documents/documents.css'
import { peso } from '../admin/documents/documentWorkflow.js'

const load = (signal) => read('/admin/document-types', undefined, signal)
  .then((data) => ({ types: list(data.document_types), supported: list(data.supported_services) }))
const isOn = (type) => Number(type.is_active) === 1
const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase()

function FeeText({ type }) {
  return <>{peso(type.fee_centavos)}{type.fee_policy_ref ? <small className="adm-under">Under {type.fee_policy_ref}</small> : null}</>
}

/** Edits a type, or adds one of the supported services that is missing (`type` without an id). */
function TypeDialog({ type, onSaved, onClose }) {
  const adding = !type.id
  const before = type.fee_centavos == null ? '' : String(type.fee_centavos / 100)
  const [description, setDescription] = useState(type.description ?? '')
  const [fee, setFee] = useState(before)
  const [policy, setPolicy] = useState('')
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const valid = /^\d{1,7}(\.\d{1,2})?$/.test(fee.trim())
  const centavos = valid ? Math.round(Number(fee) * 100) : null
  const feeChanged = fee.trim() === '' ? before !== '' : centavos !== (type.fee_centavos ?? null)

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    setChecked(true)
    if (feeChanged && (!valid || !policy.trim())) return
    setBusy(true)
    setError('')
    let saved = false
    try {
      if (adding) await send('/admin/document-type/create', { name: type.name, description: description.trim() })
      else if (description.trim() !== (type.description ?? '')) await send('/admin/document-type/update', { id: type.id, description: description.trim() })
      saved = true
      if (feeChanged) await send('/admin/document-type/fee', { document_type: type.name, amount_centavos: centavos, policy_ref: policy.trim() })
      onSaved(`${type.name} ${adding ? 'added' : 'saved'}.${feeChanged ? ' Requests already made keep their old fee.' : ''}`)
    } catch (failure) {
      if (saved && adding) { onSaved(`${type.name} was added, but its fee was not saved. ${problem(failure)}`, true); return }
      setError(`${saved ? 'The fee was not saved. ' : ''}${problem(failure)}`)
      setBusy(false)
    }
  }

  return (
    <Dialog title={type.name} busy={busy} onClose={onClose} footer={(
      <>
        <Button variant="soft" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button type="submit" form="adm-type" busy={busy}>{adding ? 'Add document' : 'Save changes'}</Button>
      </>
    )}>
      <form id="adm-type" className="adm-form" noValidate onSubmit={submit}>
        {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
        <Field label="Description">
          {(props) => <textarea {...props} maxLength={2000} disabled={busy} value={description} onChange={(event) => setDescription(event.target.value)} />}
        </Field>
        <div className="adm-pair">
          <Field label="Fee in pesos" help="Enter 0 for free." error={checked && feeChanged && !valid ? 'Enter an amount such as 0, 70 or 70.50.' : ''}>
            {(props) => <input {...props} inputMode="decimal" autoComplete="off" disabled={busy} value={fee} onChange={(event) => setFee(event.target.value)} />}
          </Field>
          {feeChanged ? (
            <Field label="Policy reference" help="The ordinance or resolution that sets the new fee." error={checked && !policy.trim() ? 'A new fee needs its policy reference.' : ''}>
              {(props) => <input {...props} maxLength={120} autoComplete="off" disabled={busy} value={policy} onChange={(event) => setPolicy(event.target.value)} />}
            </Field>
          ) : null}
        </div>
      </form>
    </Dialog>
  )
}

function Service({ type, busy, onToggle, onEdit }) {
  if (!type.id) {
    return (
      <section className="adm-fee" data-off="" aria-label={type.name}>
        <div><h2 className="adm-h2">{type.name}</h2><p className="adm-mut">Not set up yet, so residents cannot ask for it.</p></div>
        <div className="adm-row"><Button icon="plus" onClick={() => onEdit(type)}>Add document</Button></div>
      </section>
    )
  }
  return (
    <section className="adm-fee" data-off={isOn(type) ? undefined : ''} aria-label={type.name}>
      <div><h2 className="adm-h2">{type.name}</h2><p className="adm-mut">{type.description || 'No description yet.'}</p></div>
      <div><b className="adm-num">{peso(type.fee_centavos)}</b>{type.fee_policy_ref ? <div className="adm-mut adm-sm">Under {type.fee_policy_ref}</div> : null}</div>
      <div className="adm-between">
        <span className="adm-row"><Switch label={`Open for new requests: ${type.name}`} checked={isOn(type)} disabled={busy} onChange={(on) => onToggle(type, on)} /><span className="adm-sm">{isOn(type) ? 'Open for requests' : 'Hidden from residents'}</span></span>
        <Button variant="line" small aria-label={`Edit ${type.name}`} onClick={() => onEdit(type)}>Edit</Button>
      </div>
    </section>
  )
}

function OlderTypes({ types, busy, onToggle, onEdit }) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const found = types.filter((type) => (status === 'all' || isOn(type) === (status === 'on'))
    && `${type.name} ${type.description ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()))
  return (
    <section className="adm-olds">
      <h2 className="adm-h2">Older document types</h2>
      {types.length > 5 ? <div className="adm-bar">
        <SearchBox label="Search older types" value={search} onChange={setSearch} />
        <Select label="Status" value={status} onChange={setStatus} options={[['all', 'Any status'], ['on', 'Active'], ['off', 'Inactive']]} />
      </div> : null}
      <ListState what="Older document types" count={found.length} filtered onClear={() => { setSearch(''); setStatus('all') }}>
        <DataTable caption="Older document types" rows={found} columns={[
          { key: 'name', title: 'Document', cell: (type) => <><b className="adm-strong">{type.name}</b><small className="adm-under">{type.description}</small></> },
          { key: 'fee', title: 'Last fee', cell: (type) => <FeeText type={type} /> },
          { key: 'on', title: 'Status', cell: (type) => <span className="adm-row"><Switch label={`Active: ${type.name}`} checked={isOn(type)} disabled={busy} onChange={(on) => onToggle(type, on)} /><Pill>{isOn(type) ? 'Active' : 'Inactive'}</Pill></span> },
          { key: 'edit', title: <span className="adm-sr">Action</span>, end: true, cell: (type) => <Button variant="soft" small aria-label={`Edit ${type.name}`} onClick={() => onEdit(type)}>Edit</Button> },
        ]} />
      </ListState>
    </section>
  )
}

export default function DocumentTypes() {
  const { toast } = useShell()
  const source = useSource(load)
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)
  const { data, error, reload } = source

  const toggle = async (type, on, undoing = false) => {
    setBusy(true)
    try {
      await send('/admin/document-type/status', { id: type.id, is_active: on })
      toast(`${type.name} is now ${on ? 'open for requests' : 'hidden from residents'}.`, undoing ? undefined : { undo: () => void toggle(type, !on, true) })
    } catch (failure) {
      toast(problem(failure), { problem: true })
    }
    await reload()
    setBusy(false)
  }

  const isSupported = (type) => data.supported.some((name) => same(name, type.name))
  const older = data ? data.types.filter((type) => !isSupported(type)) : []

  return (
    <>
      <PageHead title="Types and fees">What residents can ask for, and what each paper costs. Requests already made keep the price they were given.</PageHead>
      {data ? (
        <>
          <div className="adm-fees">
            {data.supported.map((name) => <Service key={name} type={data.types.find((type) => same(type.name, name)) ?? { name }} busy={busy} onToggle={toggle} onEdit={setEditing} />)}
          </div>
          <Note className="adm-feenote">OroConnect prints these documents only. Older document types stay readable in past requests but can’t be requested again.</Note>
          {older.length ? <OlderTypes types={older} busy={busy} onToggle={toggle} onEdit={setEditing} /> : null}
        </>
      ) : error ? <ErrorState what="Document types" message={error} onRetry={reload} /> : <Loading what="document types" rows={4} />}
      {editing ? <TypeDialog type={editing} onClose={() => setEditing(null)} onSaved={(message, failed) => { setEditing(null); toast(message, { problem: failed }); void reload() }} /> : null}
    </>
  )
}
