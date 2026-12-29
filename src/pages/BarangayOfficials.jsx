/** Appointments, fourth tab: the officials residents can book a visit with. */
import { useState } from 'react'
import { DataTable, EmptyState, ListState } from '../admin-ui/data.jsx'
import { Dialog } from '../admin-ui/overlays.jsx'
import { Button, Field, IconButton, Note, PageHead, Person, Switch } from '../admin-ui/parts.jsx'
import { problem, send } from '../admin-ui/serverData.js'
import { useShell } from '../admin-ui/shell.js'
import { useSource } from '../admin-ui/useSource.js'
import '../admin/appointments/appointments.css'
import { loadOfficials } from '../admin/appointments/visitData.js'

const yes = (value) => Boolean(Number(value))
const formOf = (official) => ({
  full_name: official?.full_name ?? '', position: official?.position ?? '',
  is_active: official ? yes(official.is_active) : true, appointment_eligible: official ? yes(official.appointment_eligible) : true,
})
/** The revision tells the server which version was on the screen, so nobody else's change is overwritten. */
const update = (official, changes) => send('/admin/officials/update', { ...formOf(official), ...changes, id: Number(official.id), expected_revision: official.revision })

function OfficialDialog({ official, onSaved, onClose }) {
  const [form, setForm] = useState(() => formOf(official))
  const [checked, setChecked] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (changes) => setForm({ ...form, ...changes })

  const submit = async (event) => {
    event.preventDefault()
    if (busy) return
    setChecked(true)
    const body = { ...form, full_name: form.full_name.trim(), position: form.position.trim() }
    if (!body.full_name || !body.position) return
    setBusy(true)
    setError('')
    try {
      if (official) await update(official, body)
      else await send('/admin/officials/create', body)
      onSaved(`${body.full_name} was ${official ? 'saved' : 'added'}.`)
    } catch (failure) {
      setError(problem(failure))
      setBusy(false)
    }
  }

  return (
    <Dialog title={official ? 'Edit official' : 'Add official'} busy={busy} onClose={onClose} footer={(
      <>
        <Button variant="soft" disabled={busy} onClick={onClose}>Cancel</Button>
        <Button type="submit" form="adm-official" busy={busy}>{official ? 'Save changes' : 'Add official'}</Button>
      </>
    )}>
      <form id="adm-official" className="adm-form" noValidate onSubmit={submit}>
        {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
        <Field label="Full name" help="As residents and past visits should show it, for example Hon. Juana D. Santos." error={checked && !form.full_name.trim() ? 'Write the name.' : ''}>
          {(props) => <input {...props} maxLength={200} autoComplete="off" disabled={busy} value={form.full_name} onChange={(event) => set({ full_name: event.target.value })} />}
        </Field>
        <Field label="Position" error={checked && !form.position.trim() ? 'Write the position.' : ''}>
          {(props) => <input {...props} maxLength={100} autoComplete="off" placeholder="Barangay Kagawad" disabled={busy} value={form.position} onChange={(event) => set({ position: event.target.value })} />}
        </Field>
        <div className="adm-between"><span className="adm-strong">In office</span><Switch label="In office" checked={form.is_active} disabled={busy} onChange={(is_active) => set({ is_active })} /></div>
        <div className="adm-between"><span className="adm-strong">Takes visits<small className="adm-under">Residents can choose them when they book.</small></span><Switch label="Takes visits" checked={form.appointment_eligible} disabled={busy} onChange={(appointment_eligible) => set({ appointment_eligible })} /></div>
      </form>
    </Dialog>
  )
}

export default function BarangayOfficials() {
  const { toast } = useShell()
  const source = useSource(loadOfficials)
  const [editing, setEditing] = useState(null)
  const [busy, setBusy] = useState(false)
  const rows = source.data ?? []

  const change = async (official, changes, message, undo) => {
    setBusy(true)
    try {
      const { official: now } = await update(official, changes)
      toast(message, undo && now?.revision ? { undo: () => void change(now, undo.changes, undo.message) } : undefined)
    } catch (failure) {
      toast(problem(failure), { problem: true })
    }
    await source.reload()
    setBusy(false)
  }
  const flip = (official, field, on, text) => change(official, { [field]: on }, `${official.full_name} ${text(on)}.`, { changes: { [field]: !on }, message: `${official.full_name} ${text(!on)}.` })

  return (
    <>
      <PageHead title="Officials" actions={<Button icon="plus" onClick={() => setEditing('new')}>Add official</Button>}>
        Residents choose from this list when they book. Past appointments keep the name and position they were made with.
      </PageHead>
      <ListState what="Officials" loading={!source.data} error={source.error} count={rows.length} onRetry={source.reload}
        empty={<EmptyState title="No officials yet">Residents can only book when someone here takes visits.</EmptyState>}>
        <div className="adm-people">
          <DataTable caption="Officials" rows={rows} columns={[
            { key: 'name', title: 'Official', cell: (row) => <Person name={row.full_name} detail={row.position} /> },
            { key: 'in', title: 'In office', cell: (row) => <><Switch label={`${row.full_name}: in office`} checked={yes(row.is_active)} disabled={busy} onChange={(on) => flip(row, 'is_active', on, (value) => (value ? 'is in office' : 'is no longer in office'))} /><span className="adm-switchname" aria-hidden="true">In office</span></> },
            { key: 'takes', title: 'Takes visits', cell: (row) => <><Switch label={`${row.full_name}: takes visits`} checked={yes(row.is_active) && yes(row.appointment_eligible)} disabled={busy || !yes(row.is_active)} onChange={(on) => flip(row, 'appointment_eligible', on, (value) => (value ? 'takes visits' : 'takes no visits now'))} /><span className="adm-switchname" aria-hidden="true">Takes visits</span></> },
            { key: 'edit', title: <span className="adm-sr">Edit</span>, end: true, cell: (row) => <IconButton icon="edit" label={`Edit ${row.full_name}`} onClick={() => setEditing(row)} /> },
          ]} />
        </div>
      </ListState>
      {editing ? <OfficialDialog official={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={(message) => { setEditing(null); toast(message); void source.reload() }} /> : null}
    </>
  )
}
