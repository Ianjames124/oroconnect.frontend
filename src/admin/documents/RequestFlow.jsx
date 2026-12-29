/**
 * Everything that opens on top of a list of requests: the request itself, a decision, a payment.
 * `flow`: { request, decision: { request, to }, payment: { request, release }, moving: { id, to } }
 * `moving` lets the board show a card in its new column while the server is asked.
 */
import { useShell } from '../../admin-ui/shell.js'
import { ask, REQUEST_STATUS, requester } from './documentWorkflow.js'
import { DecisionDialog, PaymentDialog } from './RequestDialogs.jsx'
import RequestDrawer from './RequestDrawer.jsx'

export default function RequestFlow({ flow, setFlow, reload }) {
  const { toast, refreshCounts } = useShell()
  const { request, decision, payment } = flow

  const refresh = () => {
    void refreshCounts()
    return reload()
  }

  const decided = async () => {
    const moving = { id: decision.request.id, to: decision.to }
    setFlow({ moving })
    toast(`${requester(decision.request)} moved to ${REQUEST_STATUS[moving.to][0]}.`)
    await refresh()
    setFlow((now) => (now.moving === moving ? { ...now, moving: null } : now))
  }

  const refused = (message) => {
    setFlow({})
    toast(message, { problem: true })
    void refresh()
  }

  const paid = (receipt) => {
    const settled = { ...payment.request, receipt_number: receipt }
    // Paying was the missing step before releasing, so carry on with that.
    setFlow(payment.release ? { decision: { request: settled, to: 'released' }, moving: flow.moving } : { request: request ? settled : null })
    toast(`Payment recorded as ${receipt}.`)
    void refresh()
  }

  const cancel = () => setFlow((now) => ({ ...now, decision: null, payment: null, moving: null }))

  return (
    <>
      {request ? (
        <RequestDrawer key={request.id} request={request} onClose={() => setFlow({})}
          onDecide={(current, to) => setFlow((now) => ({ ...now, ...ask(current, to) }))}
          onPay={(current) => setFlow((now) => ({ ...now, payment: { request: current } }))}
          onStale={() => { setFlow({}); void refresh() }} />
      ) : null}
      {payment ? <PaymentDialog request={payment.request} onDone={paid} onClose={cancel} /> : null}
      {decision ? <DecisionDialog request={decision.request} to={decision.to} onDone={decided} onRefused={refused} onClose={cancel} /> : null}
    </>
  )
}
