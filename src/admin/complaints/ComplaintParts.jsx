import { useCallback, useState } from 'react'
import BlobImage from '../../admin-ui/BlobImage.jsx'
import { Dialog } from '../../admin-ui/overlays.jsx'
import { Button, Pill } from '../../admin-ui/parts.jsx'
import { useSource } from '../../admin-ui/useSource.js'
import { COMPLAINT_STATUS, loadPhoto, stagesOf, statusOf } from './complaintData.js'

export function ComplaintPill({ complaint }) {
  const status = statusOf(complaint)
  const [label, tone, icon] = COMPLAINT_STATUS[status] ?? [status || 'Unknown']
  return <Pill tone={tone} icon={icon}>{label}</Pill>
}

export function Stages({ complaint }) {
  const status = statusOf(complaint)
  const stages = stagesOf(complaint)
  const at = stages.indexOf(status)
  if (at < 0) return <ComplaintPill complaint={complaint} />
  return (
    <ol className="adm-steps" aria-label="Stages">
      {stages.map((stage, index) => (
        <li key={stage} data-done={index <= at || undefined} data-passed={index < at || undefined} aria-current={index === at ? 'step' : undefined}>{COMPLAINT_STATUS[stage][0]}</li>
      ))}
    </ol>
  )
}

/** The photo sent with a complaint. Only a signed-in administrator can load it. */
export function ComplaintPhoto({ id }) {
  const { data, error, reload } = useSource(useCallback((signal) => loadPhoto(id, signal), [id]), false)
  const [large, setLarge] = useState(false)
  if (error) return <p className="adm-proof" role="alert">{error} <Button variant="line" small onClick={reload}>Try again</Button></p>
  if (!data) return <p className="adm-proof" role="status">Loading the photo…</p>
  return (
    <>
      <button type="button" className="adm-proof" aria-label="Enlarge the photo" onClick={() => setLarge(true)}><BlobImage blob={data} alt="Photo sent with this complaint" /></button>
      {large ? <Dialog wide title="Photo" onClose={() => setLarge(false)}><BlobImage blob={data} alt="Photo sent with this complaint" className="adm-proofbig" /></Dialog> : null}
    </>
  )
}
