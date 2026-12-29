/** Messages, first tab: posts for residents, with a picture of how they look on a phone. */
import { useEffect, useRef, useState } from 'react'
import { DataTable, EmptyState, ListState, Pager } from '../admin-ui/data.jsx'
import { capital, dayWord, manilaNow } from '../admin-ui/format.js'
import { useIntent } from '../admin-ui/intent.js'
import { Dialog } from '../admin-ui/overlays.jsx'
import { Button, Chips, Field, IconButton, Note, PageHead, SearchBox, Switch } from '../admin-ui/parts.jsx'
import { problem } from '../admin-ui/serverData.js'
import { useShell } from '../admin-ui/shell.js'
import { useSource } from '../admin-ui/useSource.js'
import { ANNOUNCEMENT_LIMIT, isShowing, loadAnnouncements, saveAnnouncement, showAnnouncement } from '../admin/messages/messageData.js'
import '../admin/messages/messages.css'

const PAGE_SIZE = 8
const EMPTY = { title: '', message: '' }

function Phone({ draft, posts }) {
  const drafted = draft.title.trim() || draft.message.trim()
  return (
    <section className="adm-phone" aria-label="How residents see it">
      <div>
        <div className="adm-phonetop">Barangay 34 Oro Site<small>Notices for residents</small></div>
        {drafted ? <article data-new=""><b>{draft.title || 'Title'}</b>{draft.message.slice(0, 260)}{draft.message.length > 260 ? '…' : ''}</article> : null}
        {posts?.slice(0, 2).map((post) => <article key={post.id}><b>{post.title}</b>{String(post.message).slice(0, 260)}{String(post.message).length > 260 ? '…' : ''}</article>)}
        {posts && !posts.length && !drafted ? <article>No notices right now.</article> : null}
      </div>
    </section>
  )
}

export default function Announcements() {
  const intent = useIntent()
  const { toast } = useShell()
  const source = useSource(loadAnnouncements)
  // What is being written is kept for each announcement, so that editing one never loses a new one.
  const [drafts, setDrafts] = useState({})
  const [editing, setEditing] = useState(null)
  const [checked, setChecked] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState('')
  const [switching, setSwitching] = useState([])
  const [search, setSearch] = useState(intent?.q ?? '')
  const [show, setShow] = useState('all')
  const [page, setPage] = useState(1)
  const [reading, setReading] = useState(null)
  const form = useRef(null)

  const rows = source.data ?? []
  const today = manilaNow().date
  const key = editing?.id ?? 'new'
  const draft = drafts[key] ?? editing ?? EMPTY
  const write = (field) => (event) => setDrafts((before) => ({ ...before, [key]: { title: draft.title, message: draft.message, [field]: event.target.value } }))
  const forget = (id) => setDrafts((before) => ({ ...before, [id]: undefined }))

  const near = rows.filter((row) => `${row.title} ${row.message}`.toLowerCase().includes(search.trim().toLowerCase()))
  const found = near.filter((row) => show === 'all' || (show === 'on') === isShowing(row))
  const count = (test) => (source.data ? near.filter(test).length : null)
  const at = Math.min(page, Math.max(1, Math.ceil(found.length / PAGE_SIZE)))

  const focusTitle = () => {
    form.current?.scrollIntoView?.({ block: 'center' })
    form.current?.querySelector('input')?.focus({ preventScroll: true })
  }
  useEffect(() => { if (intent?.open === 'new') focusTitle() }, [intent])

  const edit = (row) => { setReading(null); setEditing(row); setChecked(false); setFailure(''); focusTitle() }
  const cancel = () => { forget(key); setEditing(null); setChecked(false); setFailure('') }
  const submit = async (event) => {
    event.preventDefault()
    if (saving) return
    setChecked(true)
    setFailure('')
    const title = draft.title.trim()
    const message = draft.message.trim()
    if (!title || !message) return
    setSaving(true)
    try {
      await saveAnnouncement(editing?.id, { title, message })
      toast(editing ? 'The changes were saved.' : 'Published. Residents can see it now.')
      cancel()
      void source.reload()
    } catch (error) {
      setFailure(problem(error))
    }
    setSaving(false)
  }
  const change = async (row, on, undoing = false) => {
    if (switching.includes(row.id)) return
    setSwitching((ids) => [...ids, row.id])
    try {
      await showAnnouncement(row.id, on)
      await source.reload()
      toast(on ? `Residents can see “${row.title}” now.` : `“${row.title}” is hidden now.`, undoing ? {} : { undo: () => change(row, !on, true) })
    } catch (error) {
      toast(problem(error), { problem: true })
    }
    setSwitching((ids) => ids.filter((id) => id !== row.id))
  }
  const filter = (set) => (value) => { set(value); setPage(1) }

  return (
    <>
      <PageHead title="Announcements">Active posts show on every resident’s OroConnect home screen and on the public website.</PageHead>
      <div className="adm-wide">
        <form className="adm-form" ref={form} noValidate onSubmit={submit}>
          <h2 className="adm-h2">{editing ? 'Edit announcement' : 'New announcement'}</h2>
          {failure ? <Note tone="x" icon="alert" role="alert">{failure}</Note> : null}
          <Field label="Title" error={checked && !draft.title.trim() ? 'Write a title.' : ''}>
            {(props) => <input {...props} maxLength={160} autoComplete="off" placeholder="Barangay hall closure" value={draft.title} onChange={write('title')} />}
          </Field>
          <Field label="Message" help={`${draft.message.length.toLocaleString()} of 5,000 characters`} error={checked && !draft.message.trim() ? 'Write the message.' : ''}>
            {(props) => <textarea {...props} className="adm-in adm-tall" maxLength={5000} placeholder="What should residents know or do?" value={draft.message} onChange={write('message')} />}
          </Field>
          <div className="adm-row">
            <Button type="submit" icon="horn" busy={saving}>{editing ? 'Save changes' : 'Publish'}</Button>
            <Button variant="soft" disabled={saving} onClick={cancel}>{editing ? 'Cancel edit' : 'Clear'}</Button>
          </div>
        </form>
        <Phone draft={draft} posts={source.data?.filter((row) => isShowing(row) && row.id !== editing?.id)} />
      </div>
      <section className="adm-section">
        <h2 className="adm-h2">All announcements</h2>
        <div className="adm-bar">
          <SearchBox label="Search announcements" value={search} onChange={filter(setSearch)} />
          <Chips label="Show" value={show} onChange={filter(setShow)} options={[
            { value: 'all', label: 'All', count: count(() => true) }, { value: 'on', label: 'Active', count: count(isShowing) }, { value: 'off', label: 'Hidden', count: count((row) => !isShowing(row)) },
          ]} />
        </div>
        <ListState what="Announcements" loading={!source.data} error={source.error} count={found.length} filtered={Boolean(search.trim()) || show !== 'all'} onRetry={source.reload} onClear={() => { setSearch(''); setShow('all') }}
          empty={<EmptyState title="No announcements yet">Write one above and residents will see it right away.</EmptyState>}>
          <div className="adm-posts">
            <DataTable caption="Announcements" rows={found.slice((at - 1) * PAGE_SIZE, at * PAGE_SIZE)} onOpen={setReading} openLabel={(row) => `Read “${row.title}”`} columns={[
              { key: 'title', title: 'Title', cell: (row) => <>{row.title}<span className="adm-clip">{row.message}</span></> },
              { key: 'posted', title: 'Posted', cell: (row) => capital(dayWord(row.created_at, today)) },
              { key: 'showing', title: 'Showing', cell: (row) => <Switch label={`Show “${row.title}”`} checked={isShowing(row)} disabled={switching.includes(row.id)} onChange={(on) => change(row, on)} /> },
              { key: 'edit', title: <span className="adm-sr">Edit</span>, end: true, cell: (row) => <IconButton icon="edit" label={`Edit “${row.title}”`} onClick={() => edit(row)} /> },
            ]} />
          </div>
          <Pager page={at} pageSize={PAGE_SIZE} total={found.length} onPage={setPage} />
          {rows.length >= ANNOUNCEMENT_LIMIT ? <p className="adm-mut adm-sm">Only the latest {ANNOUNCEMENT_LIMIT} announcements are listed.</p> : null}
        </ListState>
      </section>
      {reading ? (
        <Dialog title={reading.title} onClose={() => setReading(null)} footer={<><Button variant="soft" onClick={() => setReading(null)}>Close</Button><Button icon="edit" onClick={() => edit(reading)}>Edit</Button></>}>
          <p className="adm-full">{reading.message}</p>
          <p className="adm-mut adm-sm">Posted {dayWord(reading.created_at, today)}. {isShowing(reading) ? 'Residents can see it.' : 'It is hidden from residents.'}</p>
        </Dialog>
      ) : null}
    </>
  )
}
