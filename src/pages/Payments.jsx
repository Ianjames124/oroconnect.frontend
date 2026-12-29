/** Documents, second tab: what was paid, what still has to be, and recording a receipt. */
import { useCallback, useState } from 'react'
import { DataTable, EmptyState, ListState, Pager } from '../admin-ui/data.jsx'
import { Button, Chips, PageHead, Person, SearchBox, Select, Stats } from '../admin-ui/parts.jsx'
import { number, read } from '../admin-ui/serverData.js'
import { useSource } from '../admin-ui/useSource.js'
import '../admin/documents/documents.css'
import { canPay, matches, paymentOf, peso, REQUEST_STATUS, requester, shortType } from '../admin/documents/documentWorkflow.js'
import RequestFlow from '../admin/documents/RequestFlow.jsx'
import { OlderNote, PaymentPill, StatusPill } from '../admin/documents/RequestParts.jsx'
import { useRequests } from '../admin/documents/useRequests.js'

const PAGE_SIZE = 10
const DAYS = 365
const loadCollected = (signal) => read('/admin/statistics/financial', { days: DAYS }, signal)
  .then((data) => ({ total: number(data.total_centavos), receipts: number(data.receipts_issued) }))
const requests = (count) => `${count.toLocaleString()} request${count === 1 ? '' : 's'}`
const money = (centavos) => (centavos === 0 ? '₱0' : peso(centavos))

export default function Payments() {
  const source = useRequests()
  const collected = useSource(loadCollected)
  const [search, setSearch] = useState('')
  const [payment, setPayment] = useState('all')
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [flow, setFlow] = useState({})
  const { reload: reloadList } = source
  const { reload: reloadCollected } = collected
  const reload = useCallback(() => Promise.all([reloadList(), reloadCollected()]), [reloadList, reloadCollected])

  // Without the fees this page has nothing true to say, so that counts as a failure.
  const data = source.data?.feesFailed ? null : source.data
  const error = source.error || (source.data?.feesFailed ? 'The fees and payments did not arrive.' : '')
  const due = data?.rows.filter(canPay)
  const ready = due?.filter((row) => row.status === 'ready_for_pickup').length
  const found = (data?.rows ?? []).filter((row) => (payment === 'all' || paymentOf(row) === payment)
    && (status === 'all' || row.status === status) && (!search.trim() || matches(row, search)))
  const current = Math.min(page, Math.max(1, Math.ceil(found.length / PAGE_SIZE)))
  const filter = (change) => (value) => { change(value); setPage(1) }

  return (
    <>
      <PageHead title="Payments">Record the official receipt when a resident pays at the counter.</PageHead>
      <Stats items={[
        [collected.data ? money(collected.data.total) : null, collected.data ? `collected on ${requests(collected.data.receipts)} in the last ${DAYS} days` : collected.error ? 'collected, could not be loaded' : 'collected'],
        [due ? money(due.reduce((sum, row) => sum + Number(row.amount_centavos), 0)) : null, due ? `still to collect on ${requests(due.length)}${ready ? `, ${ready} ready for pickup` : ''}` : 'still to collect'],
      ]} />
      <div className="adm-bar">
        <SearchBox label="Search resident, email or receipt" value={search} onChange={filter(setSearch)} />
        <Select label="Request status" value={status} onChange={filter(setStatus)} options={[['all', 'Every status'], ...['approved', 'in_progress', 'ready_for_pickup', 'released', 'rejected', 'pending'].map((key) => [key, REQUEST_STATUS[key][0]])]} />
        <Chips label="Payment" value={payment} onChange={filter(setPayment)} options={[{ value: 'all', label: 'All' }, { value: 'unpaid', label: 'Unpaid' }, { value: 'paid', label: 'Paid' }, { value: 'free', label: 'Free' }]} />
      </div>
      <OlderNote source={source} open />
      <ListState what="Payments" loading={!data} error={data ? '' : error} count={found.length} filtered={Boolean(search.trim()) || payment !== 'all' || status !== 'all'} onRetry={source.reload}
        onClear={() => { setSearch(''); setPayment('all'); setStatus('all'); setPage(1) }}
        empty={<EmptyState title="No payments yet">Fees show here once a document is requested.</EmptyState>}>
        <DataTable caption="Document requests and their payments" rows={found.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE)} columns={[
          { key: 'who', title: 'Resident', cell: (row) => <Person name={requester(row)} detail={`Request ${row.id}`} /> },
          { key: 'type', title: 'Document', cell: (row) => shortType(row.document_type) },
          { key: 'status', title: 'Request', cell: (row) => <StatusPill status={row.status} /> },
          { key: 'fee', title: 'Fee', cell: (row) => peso(row.amount_centavos) },
          { key: 'payment', title: 'Payment', cell: (row) => <><PaymentPill request={row} />{row.receipt_number ? <small className="adm-under">{row.receipt_number}</small> : null}</> },
          { key: 'action', title: <span className="adm-sr">Action</span>, end: true, cell: (row) => (canPay(row)
            ? <Button small variant={row.status === 'ready_for_pickup' ? 'primary' : 'line'} aria-label={`Record payment for request ${row.id}, ${requester(row)}`} onClick={() => setFlow({ payment: { request: row } })}>Record payment</Button>
            : <Button small variant="soft" aria-label={`View request ${row.id}, ${requester(row)}`} onClick={() => setFlow({ request: row })}>View</Button>) },
        ]} />
        <Pager page={current} pageSize={PAGE_SIZE} total={found.length} onPage={setPage} />
      </ListState>
      <RequestFlow flow={flow} setFlow={setFlow} reload={reload} />
    </>
  )
}
