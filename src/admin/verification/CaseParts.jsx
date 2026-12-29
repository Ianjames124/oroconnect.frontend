/** Pieces of one ID check, shared by the review panel and the drawer. */
import { useCallback, useState } from 'react'
import BlobImage from '../../admin-ui/BlobImage.jsx'
import { capital, dayWord, manilaNow } from '../../admin-ui/format.js'
import { Dialog } from '../../admin-ui/overlays.jsx'
import { Button, Note, Pill, Segmented } from '../../admin-ui/parts.jsx'
import { useSource } from '../../admin-ui/useSource.js'
import { compare, idDifferences, ID_NAMES, loadPhoto, RISK, STAGE } from './verificationData.js'

export function StagePill({ status }) {
  const [label, tone, icon] = STAGE[status] ?? [String(status ?? 'Unknown').replaceAll('_', ' ')]
  return <Pill tone={tone} icon={icon}>{label}</Pill>
}

export function RiskPill({ level }) {
  const [label, tone, icon] = RISK[level] ?? ['Risk unknown']
  return <Pill tone={tone} icon={icon}>{label}</Pill>
}

function Photo({ id, kind, name }) {
  const load = useCallback((signal) => loadPhoto(id, kind, signal), [id, kind])
  const { data, error, reload } = useSource(load, false)
  const [large, setLarge] = useState(false)
  if (error) return <div className="adm-photo" role="alert"><p>{error}<br /><Button variant="line" small onClick={reload}>Try again</Button></p></div>
  if (!data) return <div className="adm-photo" role="status"><p>Loading the photo…</p></div>
  return (
    <>
      <button type="button" className="adm-photo" aria-label={`Enlarge: ${name}`} onClick={() => setLarge(true)}><BlobImage blob={data} alt={name} /></button>
      {large ? <Dialog wide title={name} onClose={() => setLarge(false)}><BlobImage blob={data} alt={name} className="adm-bigphoto" /></Dialog> : null}
    </>
  )
}

/** The photos the resident sent: the ID, and the selfie when there is one. */
export function Photos({ log, marks = false }) {
  const [kind, setKind] = useState(log.has_government_id || !log.has_selfie ? 'id-image' : 'selfie')
  const has = kind === 'selfie' ? log.has_selfie : log.has_government_id
  const type = ID_NAMES[log.government_id_type] ?? 'Government ID'
  const sent = dayWord(log.created_at, manilaNow().date)
  return (
    <section>
      {has ? <Photo key={`${log.id} ${kind}`} id={log.id} kind={kind} name={kind === 'selfie' ? 'Selfie' : type} /> : <div className="adm-photo"><p>No photo of the ID was sent.</p></div>}
      <div className="adm-between">
        <p className="adm-mut adm-sm">{has ? `${kind === 'selfie' ? 'Selfie' : type}, uploaded ${sent}.` : `${capital(sent)}.`}{marks ? ' Yellow marks what differs from the masterlist.' : ''}</p>
        {log.has_selfie && log.has_government_id ? <Segmented label="Photo" value={kind} onChange={setKind} options={[{ value: 'id-image', label: 'ID' }, { value: 'selfie', label: 'Selfie' }]} /> : null}
      </div>
    </section>
  )
}

/** What the app read from the ID, only where it differs from what was typed. */
export function IdReading({ reading, submission }) {
  const differences = idDifferences(submission, reading)
  if (!differences) return null
  const source = reading.source === 'qr' ? 'the QR code of this ID' : 'the words on this ID'
  if (!differences.length) return <p className="adm-mut adm-sm">The app read {source}, and it agrees with what the resident typed. This does not prove that the ID is real.</p>
  return (
    <Note tone="w" icon="alert">
      The app read {source}, and it differs from what the resident typed. Reading can make mistakes, so check the photo.
      <ul>
        {differences.map(({ label, read, typed }) => <li key={label}>{label}: the ID says “{read}”, {typed ? <>the resident typed “{typed}”</> : 'the resident left it blank'}.</li>)}
      </ul>
    </Note>
  )
}

const RESULT = { same: ['Match', 'k', 'check'], differs: ['Check', 'w', 'alert'] }

/** What the resident typed, line by line beside the masterlist. */
export function Comparison({ submission, record }) {
  return (
    <ul className="adm-cmp">
      {compare(submission, record).map(({ label, typed, official, result }) => {
        const [word, tone, icon] = RESULT[result] ?? []
        return (
          <li key={label}>
            <span>{label}</span>
            <span>
              {typed ? result === 'differs' ? <mark>{typed}</mark> : typed : <span className="adm-mut">Not typed</span>}
              <small className="adm-under">{!record ? 'No record to compare with' : result === 'same' ? 'Same on the masterlist' : official ? `Masterlist: ${official}` : 'Blank on the masterlist'}</small>
            </span>
            {word ? <Pill tone={tone} icon={icon}>{word}</Pill> : null}
          </li>
        )
      })}
    </ul>
  )
}
