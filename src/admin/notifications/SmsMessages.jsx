/** Messages, SMS tab: every text message, what became of it, the credits left, and sending a failed one again. */
import { useCallback, useRef, useState } from 'react'
import { DataTable, EmptyState, ListState, Pager } from '../../admin-ui/data.jsx'
import { capital, dayTime, manilaNow } from '../../admin-ui/format.js'
import { ConfirmDialog, Drawer } from '../../admin-ui/overlays.jsx'
import { Button, Note, PageHead, Person, Pill, Select, Stats } from '../../admin-ui/parts.jsx'
import { problem } from '../../admin-ui/serverData.js'
import { useShell } from '../../admin-ui/shell.js'
import { useSource } from '../../admin-ui/useSource.js'
import { loadSms, loadSmsStatus, resendSms, SMS_PAGE, smsKind, smsReason, smsResult, smsWarning } from '../messages/smsData.js'
import '../messages/messages.css'

const NONE = { status: '', type: '' }
const Result = ({ row }) => {
  const [label, tone, icon] = smsResult(row)
  return <Pill tone={tone} icon={icon}>{label}</Pill>
}

export default function SmsMessages() {
  const { toast } = useShell()
  const today = manilaNow().date
  const [filters, setFilters] = useState(NONE)
  const [page, setPage] = useState(1)
  const [opened, setOpened] = useState(null)
  const [asking, setAsking] = useState(false)
  const [uncertain, setUncertain] = useState(false)
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)

  const status = useSource(loadSmsStatus)
  const log = useSource(useCallback((signal) => loadSms(filters, page, signal), [filters, page]))
  const filter = (key) => (value) => { setFilters((before) => ({ ...before, [key]: value })); setPage(1) }
  const clear = () => { setFilters(NONE); setPage(1) }
  const close = () => { setOpened(null); setAsking(false); setUncertain(false) }

  const row = opened && (log.data?.rows.find((one) => one.id === opened.id) ?? opened)
  const doubt = uncertain || row?.status === 'unknown'
  const again = async () => {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    try {
      await resendSms(row.id, doubt)
      toast('Back in the queue. It goes out within a minute.')
      close()
      void log.reload()
    } catch (error) {
      if (error.response?.data?.data?.uncertain_delivery && !doubt) setUncertain(true)
      else {
        toast(problem(error), { problem: true })
        setAsking(false)
        void log.reload()
      }
    }
    lock.current = false
    setBusy(false)
  }

  const sums = log.data?.totals
  const warning = status.data && smsWarning(status.data)
  return (
    <>
      <PageHead title="SMS">
        Text messages sent to residents through Semaphore. Accepted means Semaphore took it. Delivered means it reached the mobile network, not that it was read.
      </PageHead>
      {status.error ? <Note tone="x" icon="alert" role="alert" className="adm-banner" action={<Button variant="soft" small onClick={status.reload}>Try again</Button>}>The SMS service could not be checked. {status.error}</Note> : null}
      {warning ? <Note tone={warning[0]} icon="alert" className="adm-banner">{warning[1]}</Note> : null}
      <Stats items={[
        [sums?.total.toLocaleString(), 'messages'], [sums && (sums.pending + sums.processing).toLocaleString(), 'waiting'], [sums?.accepted.toLocaleString(), 'accepted'],
        [sums?.delivered.toLocaleString(), 'delivered'], [sums?.failed.toLocaleString(), 'failed'], [sums?.unknown.toLocaleString(), 'not certain'],
        [status.data?.account?.credits?.toLocaleString(), 'credits left'],
      ]} />
      <section className="adm-section">
        <div className="adm-bar">
          <Select label="Result" value={filters.status} onChange={filter('status')} options={[['', 'Every result'], ['pending', 'Waiting'], ['accepted', 'Accepted'], ['delivered', 'Delivered'], ['failed', 'Failed'], ['unknown', 'Not certain'], ['cancelled', 'Not needed']]} />
          <Select label="About" value={filters.type} onChange={filter('type')} options={[['', 'Everything'], ['registration', 'Registrations'], ['appointment', 'Appointments'], ['document', 'Documents'], ['complaint', 'Complaints'], ['test', 'Test messages']]} />
          {filters.status || filters.type ? <Button variant="soft" onClick={clear}>Clear filters</Button> : null}
        </div>
        <ListState what="Text messages" loading={!log.data} error={log.error} count={log.data?.total} filtered={Boolean(filters.status || filters.type)} onRetry={log.reload} onClear={clear}
          empty={<EmptyState title="No text messages yet">They are listed here when a registration, appointment, document request or complaint changes.</EmptyState>}>
          <div aria-busy={log.busy || undefined}>
            <DataTable caption="Text messages" rows={log.data?.rows ?? []} onOpen={setOpened} openLabel={(one) => `Open the text message to ${one.user_name || one.recipient}`} columns={[
              { key: 'who', title: 'Recipient', cell: (one) => <Person name={one.user_name || one.recipient} detail={one.user_name ? one.recipient : ''} /> },
              { key: 'kind', title: 'About', cell: smsKind },
              { key: 'when', title: 'Date and time', cell: (one) => capital(dayTime(one.sent_at ?? one.created_at, today)) },
              { key: 'result', title: 'Result', cell: (one) => <><Result row={one} />{smsReason(one) ? <span className="adm-clip">{smsReason(one)}</span> : null}</> },
            ]} />
          </div>
          <Pager page={page} pageSize={SMS_PAGE} total={log.data?.total ?? 0} onPage={setPage} />
        </ListState>
      </section>
      {row ? (
        <Drawer title="Text message" onClose={close} footer={row.can_retry ? <Button icon="undo" onClick={() => setAsking(true)}>Send again</Button> : null}>
          <div className="adm-between"><Person name={row.user_name || row.recipient} detail={row.user_name ? row.recipient : ''} /><Result row={row} /></div>
          <p className="adm-full">{row.message}</p>
          <dl className="adm-kv">
            <div><dt>About</dt><dd>{smsKind(row)}{row.related_id ? `, number ${row.related_id}` : ''}</dd></div>
            <div><dt>Queued</dt><dd>{capital(dayTime(row.created_at, today))}</dd></div>
            {row.sent_at ? <div><dt>Accepted</dt><dd>{capital(dayTime(row.sent_at, today))}</dd></div> : null}
            {row.delivered_at ? <div><dt>Delivered</dt><dd>{capital(dayTime(row.delivered_at, today))}</dd></div> : null}
            <div><dt>Tries</dt><dd>{row.attempt_count}</dd></div>
            {row.provider_message_id ? <div><dt>Semaphore number</dt><dd>{row.provider_message_id}</dd></div> : null}
            {row.error ? <div><dt>{row.status === 'cancelled' ? 'Why' : 'Problem'}</dt><dd>{smsReason(row)}<small className="adm-answer adm-clip">{row.error}</small></dd></div> : null}
          </dl>
          {row.status === 'unknown' ? <Note tone="w" icon="alert">Nobody can say whether Semaphore took this message. It may have arrived, so OroConnect does not send it again by itself.</Note> : null}
          {asking ? (
            <ConfirmDialog title={doubt ? 'It may already have arrived' : 'Send this text again?'} confirm={doubt ? 'Send it anyway' : 'Send again'} busy={busy} onConfirm={again} onClose={() => { setAsking(false); setUncertain(false) }}>
              {doubt ? <p>Ask the resident or look in Semaphore first, or they may get it twice.</p> : null}
              <p>It goes to the mobile number now in the resident’s profile and uses one SMS credit.</p>
            </ConfirmDialog>
          ) : null}
        </Drawer>
      ) : null}
    </>
  )
}
