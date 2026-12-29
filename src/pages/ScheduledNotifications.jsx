/** Messages, third tab: emails kept for later. The server says whether it sends them by itself. */
import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { DataTable, EmptyState, ListState, Pager } from '../admin-ui/data.jsx'
import { addDays, capital, manilaNow } from '../admin-ui/format.js'
import { ConfirmDialog, Dialog } from '../admin-ui/overlays.jsx'
import { Button, Chips, Field, Note, PageHead, SearchBox } from '../admin-ui/parts.jsx'
import ResidentPicker from '../admin-ui/ResidentPicker.jsx'
import { problem } from '../admin-ui/serverData.js'
import { useShell } from '../admin-ui/shell.js'
import { useSource } from '../admin-ui/useSource.js'
import { channelOf, loadScheduled, manilaMoment, schedule, subjectOf, textOf, wanted } from '../admin/messages/messageData.js'
import '../admin/messages/messages.css'
import ResultPill from '../admin/messages/ResultPill.jsx'

const PAGE_SIZE = 8
const blank = (date) => ({ to: '', subject: '', message: '', date, time: '08:00' })

function problems({ to, subject, message, date, time }) {
  const moment = date && time ? manilaMoment(date, time).getTime() : NaN
  return {
    to: /^\S+@\S+\.\S+$/.test(to.trim()) ? '' : 'Write a full email address.',
    subject: subject.trim() ? '' : 'Write a subject.',
    message: message.trim() ? '' : 'Write the message.',
    date: date ? '' : 'Choose a date.',
    time: !time ? 'Choose a time.' : moment <= Date.now() ? 'Choose a time that is still to come.' : '',
  }
}

export default function ScheduledNotifications() {
  const navigate = useNavigate()
  const { toast } = useShell()
  const source = useSource(loadScheduled)
  const today = manilaNow().date
  const [form, setForm] = useState(() => blank(addDays(today, 1)))
  const [picking, setPicking] = useState(false)
  const [checked, setChecked] = useState(false)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failure, setFailure] = useState('')
  const [search, setSearch] = useState('')
  const [channel, setChannel] = useState('all')
  const [page, setPage] = useState(1)
  const [opened, setOpened] = useState(null)
  const lock = useRef(false)

  const dispatch = source.data?.dispatch === true
  const wrong = problems(form)
  const error = (key) => (checked ? wrong[key] : '')
  const write = (key) => (event) => setForm((before) => ({ ...before, [key]: event.target.value }))
  const when = wanted(form.date && form.time ? manilaMoment(form.date, form.time) : null, today)

  const submit = (event) => {
    event.preventDefault()
    setChecked(true)
    setFailure('')
    if (!Object.values(problems(form)).some(Boolean)) setAsking(true)
  }
  const save = async () => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try {
      await schedule({ ...form, to: form.to.trim(), subject: form.subject.trim(), message: form.message.trim() })
      toast(dispatch ? `Saved. It goes out ${when}.` : 'Saved. It does not send by itself.')
      setForm(blank(addDays(today, 1)))
      setChecked(false)
      void source.reload()
    } catch (caught) {
      setFailure(problem(caught))
    }
    lock.current = false
    setBusy(false)
    setAsking(false)
  }
  const copy = async (text, what) => {
    try {
      await navigator.clipboard.writeText(text)
      toast(`${what} copied.`)
    } catch {
      toast('The browser did not allow copying. Select the text and copy it yourself.', { problem: true })
    }
  }

  const rows = source.data?.rows ?? []
  const near = rows.filter((row) => [subjectOf(row), textOf(row), row.recipient].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  const found = near.filter((row) => channel === 'all' || row.type === channel)
  const count = (type) => (source.data ? near.filter((row) => type === 'all' || row.type === type).length : null)
  const at = Math.min(page, Math.max(1, Math.ceil(found.length / PAGE_SIZE)))
  const filter = (set) => (value) => { set(value); setPage(1) }

  return (
    <>
      <PageHead title="Scheduled messages" actions={<Button variant="line" icon="clock" onClick={() => navigate('/notifications')}>Delivery log</Button>}>Prepare a message and note when it should go out.</PageHead>
      {dispatch ? <Note className="adm-banner">Messages go out by themselves at the time you choose. Saved messages can’t be edited or cancelled.</Note> : (
        <Note tone="w" icon="alert" className="adm-banner"><b>These do not send by themselves yet.</b> Saving keeps the message and the time you want. Someone still has to send it. Saved messages can’t be edited or cancelled.</Note>
      )}
      <form className="adm-wide" noValidate onSubmit={submit}>
        <section className="adm-form">
          {failure ? <Note tone="x" icon="alert" role="alert">{failure}</Note> : null}
          <div className="adm-f">
            <div className="adm-chips" role="group" aria-label="Channel">
              <button type="button" className="adm-chip" aria-pressed="true">Email</button>
              <button type="button" className="adm-chip" aria-pressed="false" disabled aria-describedby="adm-nosms">SMS</button>
            </div>
            <small id="adm-nosms">SMS cannot be scheduled here. Text messages go out by themselves when something changes; see the SMS tab.</small>
          </div>
          <Field label="Send to (email)" error={error('to')}>
            {(props) => <input {...props} type="email" maxLength={255} autoComplete="off" placeholder="name@example.com" value={form.to} onChange={write('to')} />}
          </Field>
          {picking ? (
            <ResidentPicker linked="Must have an OroConnect account, because that is where the email address comes from." value={null}
              onChange={(resident) => {
                if (!resident) return
                if (resident.account_email) setForm((before) => ({ ...before, to: resident.account_email }))
                else toast('That resident has no email address on record.', { problem: true })
                setPicking(false)
              }} />
          ) : <div><Button variant="line" small icon="users" onClick={() => setPicking(true)}>Choose a resident</Button></div>}
          <Field label="Subject" error={error('subject')}>
            {(props) => <input {...props} maxLength={200} autoComplete="off" value={form.subject} onChange={write('subject')} />}
          </Field>
          <Field label="Message" error={error('message')}>
            {(props) => <textarea {...props} className="adm-in adm-tall" maxLength={10000} value={form.message} onChange={write('message')} />}
          </Field>
        </section>
        <section className="adm-fill adm-form">
          <h2 className="adm-h2">When</h2>
          <div className="adm-pair">
            <Field label="Date" error={error('date')}>{(props) => <input {...props} type="date" min={today} value={form.date} onChange={write('date')} />}</Field>
            <Field label="Time" error={error('time')}>{(props) => <input {...props} type="time" value={form.time} onChange={write('time')} />}</Field>
          </div>
          <div className="adm-chips">
            {[['Tomorrow, 8 AM', 1], ['In a week, 8 AM', 7]].map(([label, days]) => (
              <button key={label} type="button" className="adm-chip" onClick={() => setForm((before) => ({ ...before, date: addDays(today, days), time: '08:00' }))}>{label}</button>
            ))}
          </div>
          <Button type="submit">Save message</Button>
        </section>
      </form>
      <section className="adm-section">
        <h2 className="adm-h2">Saved messages</h2>
        <div className="adm-bar">
          <SearchBox label="Search saved messages" value={search} onChange={filter(setSearch)} />
          <Chips label="Channel of saved messages" value={channel} onChange={filter(setChannel)} options={[['all', 'All'], ['email', 'Email'], ['sms', 'SMS']].map(([value, label]) => ({ value, label, count: count(value) }))} />
        </div>
        <ListState what="Saved messages" loading={!source.data} error={source.error} count={found.length} filtered={Boolean(search.trim()) || channel !== 'all'} onRetry={source.reload} onClear={() => { setSearch(''); setChannel('all') }}
          empty={<EmptyState title="No saved messages">Fill in the form above to keep one here.</EmptyState>}>
          <DataTable caption="Saved messages" rows={found.slice((at - 1) * PAGE_SIZE, at * PAGE_SIZE)} onOpen={setOpened} openLabel={(row) => `Open “${subjectOf(row)}” to ${row.recipient}`} columns={[
            { key: 'message', title: 'Message', cell: (row) => <>{subjectOf(row)}{textOf(row) ? <span className="adm-clip">{textOf(row)}</span> : null}</> },
            { key: 'to', title: 'To', cell: (row) => row.recipient },
            { key: 'channel', title: 'Channel', cell: channelOf },
            { key: 'wanted', title: 'Wanted', cell: (row) => capital(wanted(row.scheduled_for, today)) },
            { key: 'status', title: 'Status', cell: (row) => <ResultPill row={row} /> },
          ]} />
          <Pager page={at} pageSize={PAGE_SIZE} total={found.length} onPage={setPage} />
          {source.data && source.data.total > rows.length ? <p className="adm-mut adm-sm">Only {rows.length} of {source.data.total.toLocaleString()} saved messages are listed.</p> : null}
        </ListState>
      </section>
      {asking ? (
        <ConfirmDialog title="Save this message?" confirm="Save message" busy={busy} onConfirm={save} onClose={() => setAsking(false)}>
          <p><b>{form.subject.trim()}</b> to {form.to.trim()}, wanted {when}.</p>
          <p>{dispatch ? 'It goes out by itself at that time.' : 'It does not send by itself.'} OroConnect cannot edit or cancel it afterwards.</p>
        </ConfirmDialog>
      ) : null}
      {opened ? (
        <Dialog title={subjectOf(opened)} onClose={() => setOpened(null)} footer={(
          <>
            <Button variant="soft" onClick={() => copy(opened.recipient, 'Address')}>Copy address</Button>
            <Button variant="soft" onClick={() => copy(`To: ${opened.recipient}\nChannel: ${channelOf(opened)}\nWanted: ${wanted(opened.scheduled_for, today)}\nSubject: ${subjectOf(opened)}\n\n${textOf(opened)}`, 'Message')}>Copy message</Button>
          </>
        )}>
          <dl className="adm-kv">
            <div><dt>To</dt><dd>{opened.recipient}</dd></div>
            <div><dt>Channel</dt><dd>{channelOf(opened)}</dd></div>
            <div><dt>Wanted</dt><dd>{capital(wanted(opened.scheduled_for, today))}</dd></div>
            <div><dt>Status</dt><dd><ResultPill row={opened} /></dd></div>
          </dl>
          {opened.delivery_state === 'unknown' ? <Note tone="w" icon="alert">The provider never confirmed this email. It may have arrived or not, and OroConnect does not send it again by itself.</Note> : null}
          <p className="adm-full">{textOf(opened) || 'The text was not kept.'}</p>
        </Dialog>
      ) : null}
    </>
  )
}
