/** One request, in full: who, what, the fee, the paper, its history, and what to do next. */
import { useCallback, useState } from 'react'
import { capital, dayTime, manilaNow } from '../../admin-ui/format.js'
import { Dialog, Drawer } from '../../admin-ui/overlays.jsx'
import { Button, Note, Person } from '../../admin-ui/parts.jsx'
import { read } from '../../admin-ui/serverData.js'
import { useSource } from '../../admin-ui/useSource.js'
import CertificatePreview from './CertificatePreview.jsx'
import DocumentStatusHistory from './DocumentStatusHistory.jsx'
import { canPay, nextStage, paymentOf, peso, REQUEST_STATUS, requester, stagesFrom } from './documentWorkflow.js'
import { PaymentPill, StatusPill } from './RequestParts.jsx'
import { useDocumentBlob } from './useDocumentBlob.js'

const PDFS = {
  'barangay clearance': 'clearance', certification: 'certification', 'barangay certification': 'certification',
  'certificate of indigency': 'indigency', 'barangay business clearance': 'business-clearance',
}

function Steps({ status }) {
  const stages = stagesFrom(['pending', 'approved'].includes(status))
  const reached = stages.indexOf(status)
  return (
    <ol className="adm-steps">
      {stages.map((stage, index) => (
        <li key={stage} data-done={index <= reached || undefined} data-past={index < reached || undefined} aria-current={index === reached ? 'step' : undefined}>{REQUEST_STATUS[stage][0]}</li>
      ))}
    </ol>
  )
}

/** The real PDF, made by the server from the official form. */
function Paper({ request, kind }) {
  const pdf = useDocumentBlob(`/admin/document-request/${request.id}/${kind}-pdf`, 'application/pdf', 'PDF unavailable')
  const image = useDocumentBlob(`/admin/document-request/${request.id}/clearance-preview`, 'image/svg+xml', 'Preview unavailable')
  const print = async () => {
    const url = pdf.url || await pdf.generate()
    if (pdf.owns(url)) window.open(url, '_blank', 'noopener,noreferrer')
  }
  return (
    <>
      <div className="adm-row adm-paper">
        {kind === 'clearance' ? <Button variant="soft" busy={image.loading} onClick={image.generate}>{image.loading ? 'Making the preview' : 'Preview clearance'}</Button> : null}
        <Button variant="soft" icon="doc" busy={pdf.loading} onClick={pdf.generate}>{pdf.loading ? 'Making the PDF' : 'Preview PDF'}</Button>
        <Button variant="soft" disabled={pdf.loading} onClick={print}>Print</Button>
      </div>
      {image.error || pdf.error ? <Note tone="x" icon="alert" role="alert">{pdf.error || image.error}</Note> : null}
      {image.url ? (
        <Dialog wide title="Barangay Clearance preview" onClose={image.clear}>
          <object className="adm-svgdoc" data={image.url} type="image/svg+xml" aria-label="Barangay Clearance preview"><img src={image.url} alt="Barangay Clearance preview" /></object>
        </Dialog>
      ) : null}
      {pdf.url ? (
        <Dialog wide title={`${request.document_type} PDF`} onClose={pdf.clear} footer={(
          <>
            <a className="adm-btn adm-btn-soft" href={pdf.url} target="_blank" rel="noreferrer">Open PDF</a>
            <Button onClick={print}>Print</Button>
          </>
        )}>
          <object className="adm-pdf" data={pdf.url} type="application/pdf" aria-label={`${request.document_type} PDF`}>This browser cannot show the PDF here. Use Open PDF.</object>
        </Dialog>
      ) : null}
    </>
  )
}

function Facts({ request, today, fee }) {
  const type = String(request.document_type ?? '').toLowerCase()
  const known = paymentOf(request) !== null
  const rows = [
    ['Document', request.document_type],
    ['Purpose', request.purpose || 'Not given'],
    ['Fee', known ? peso(request.amount_centavos) : fee.error ? 'Could not be loaded' : 'Loading…'],
    ['Payment', known ? <><PaymentPill request={request} />{request.receipt_number ? ` ${request.receipt_number}` : ''}</> : fee.error ? <button type="button" className="adm-textlink" onClick={fee.reload}>Try again</button> : 'Loading…'],
    ['Requested', `${capital(dayTime(request.created_at, today)) || 'Unknown'}, ${request.request_source === 'walk_in' ? 'walk-in' : 'online'}`],
    request.processed_at && ['Processed', capital(dayTime(request.processed_at, today))],
    ['Phone', request.user_phone || 'Not given'],
    ['Email', request.user_email || 'Not given'],
    request.admin_notes && request.status !== 'rejected' && ['Staff note', request.admin_notes],
    ...(type === 'barangay business clearance' && request.business_application_type ? [
      ['Application', capital(String(request.business_application_type))], ['Business', request.business_name], ['Located at', request.business_location],
      ['Owner or manager', request.owner_manager], ['Postal address', request.postal_address],
    ] : []),
  ].filter(Boolean)
  return <dl className="adm-kv">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
}

export default function RequestDrawer({ request: listed, onClose, onDecide, onPay, onStale }) {
  const today = manilaNow().date
  const [status, setStatus] = useState(listed.status)
  // The list may not know the fee, and a receipt recorded a moment ago is only known here.
  const load = useCallback((signal) => read(`/document/${listed.id}`, undefined, signal), [listed.id])
  const fee = useSource(load)
  const request = {
    ...listed,
    ...(fee.data ? { amount_centavos: fee.data.fee?.amount_centavos ?? null } : {}),
    receipt_number: listed.receipt_number || fee.data?.receipt?.receipt_number,
  }
  const stale = status !== listed.status
  const kind = PDFS[String(request.document_type ?? '').toLowerCase()]
  const next = nextStage(request)
  const payFirst = request.status === 'ready_for_pickup' && canPay(request)

  return (
    <Drawer title={`Request ${request.id}`} onClose={onClose} footer={next || canPay(request) ? (
      <>
        {canPay(request) ? <Button variant={payFirst ? 'primary' : 'soft'} icon="cash" disabled={stale} onClick={() => (payFirst ? onDecide(request, 'released') : onPay(request))}>Record payment</Button> : null}
        {next && !payFirst ? <Button icon="check" disabled={stale} onClick={() => onDecide(request, next.to)}>{next.verb}</Button> : null}
      </>
    ) : null}>
      <div className="adm-between">
        <Person name={requester(request)} detail={[request.resident_purok && `Purok ${String(request.resident_purok).replace(/^\s*purok\s*/i, '')}`, request.resident_code].filter(Boolean).join(', ')} />
        <StatusPill status={status} />
      </div>
      {stale ? <Note tone="w" icon="alert" role="alert" action={<Button variant="soft" small onClick={onStale}>Refresh</Button>}>The status changed since this list was loaded. Refresh before taking action.</Note> : null}
      {request.status === 'rejected'
        ? <Note tone="x" icon="x"><b>Reason given</b><br />{request.admin_notes || 'No reason was recorded.'}</Note>
        : <Steps status={status} />}
      <Facts request={request} today={today} fee={fee} />
      <div className="adm-certwrap">
        <CertificatePreview type={request.document_type} name={requester(request)} purok={request.resident_purok} purpose={request.purpose}
          business={{ kind: request.business_application_type, name: request.business_name, location: request.business_location, owner: request.owner_manager, address: request.postal_address }} />
        {kind && request.resident_id ? <Paper request={request} kind={kind} /> : null}
      </div>
      <DocumentStatusHistory requestId={request.id} onCurrentStatus={setStatus} />
    </Drawer>
  )
}
