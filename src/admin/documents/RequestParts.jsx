/** Small pieces shared by the Request board and Payments. */
import { Button, Note, Pill } from '../../admin-ui/parts.jsx'
import { PAYMENT, paymentOf, REQUEST_STATUS } from './documentWorkflow.js'

export function StatusPill({ status }) {
  const [label, tone, icon] = REQUEST_STATUS[status] ?? [String(status ?? 'Unknown')]
  return <Pill tone={tone} icon={icon}>{label}</Pill>
}

/** Nothing while the fee is not known: an unknown fee must not read as free or unpaid. */
export function PaymentPill({ request }) {
  const state = paymentOf(request)
  if (!state) return null
  const [label, tone, icon] = PAYMENT[state]
  return <Pill tone={tone} icon={icon}>{label}</Pill>
}

/** Says which requests are shown when there are more than were loaded. */
export function OlderNote({ source, open }) {
  const { data, busy, older } = source
  if (!data || data.complete) return null
  return (
    <Note className="adm-older" action={<Button variant="soft" small busy={busy} onClick={older}>Load older requests</Button>}>
      Showing the latest requests{open ? ' and all that are still open' : ''}: {data.rows.length.toLocaleString()} of {data.total.toLocaleString()}. Search looks through these.
    </Note>
  )
}
