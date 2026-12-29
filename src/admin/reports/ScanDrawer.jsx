/** One scan: what was read from the ID. The full text is only loaded when a scan is opened. */
import { useCallback } from 'react'
import { ErrorState, Loading } from '../../admin-ui/data.jsx'
import { capital, dayTime, manilaNow } from '../../admin-ui/format.js'
import { Drawer } from '../../admin-ui/overlays.jsx'
import { Button, Person, Pill } from '../../admin-ui/parts.jsx'
import { useShell } from '../../admin-ui/shell.js'
import { useSource } from '../../admin-ui/useSource.js'
import { birthDate } from '../residents/residentData.js'
import { Facts } from '../residents/ResidentParts.jsx'
import { CONFIDENCE, idName, loadScan, scanName, seconds } from './reportData.js'

export const ScanPill = ({ scan }) => (scan.status === 'success' ? <Pill tone="k" icon="check">Read</Pill> : <Pill tone="x" icon="x">Failed</Pill>)

/** `scans`: the list it was opened from, newest first; `onMove(scan)` opens another one. */
export default function ScanDrawer({ scan, scans, onMove, onClose }) {
  const { toast } = useShell()
  const { data: loaded, error, reload } = useSource(useCallback((signal) => loadScan(scan.id, signal), [scan.id]), false)
  // While the next scan loads, the previous person’s details must not stay under the new name.
  const data = String(loaded?.id) === String(scan.id) ? loaded : null
  const at = scans.findIndex((one) => one.id === scan.id)
  const [newer, older] = [scans[at - 1], at < 0 ? undefined : scans[at + 1]]

  const copy = async (what, text) => {
    try {
      await navigator.clipboard.writeText(text)
      toast(`${what} copied.`)
    } catch {
      toast('The browser did not allow copying. Select the text and copy it instead.', { problem: true })
    }
  }
  const facts = () => {
    const known = Object.entries(data).filter(([key]) => !['raw_text', 'image_path'].includes(key))
    return JSON.stringify(Object.fromEntries(known), null, 2)
  }

  return (
    <Drawer title="ID scan" onClose={onClose} footer={(
      <>
        <Button variant="soft" disabled={!newer} onClick={() => onMove(newer)}>Newer</Button>
        <Button variant="soft" disabled={!older} onClick={() => onMove(older)}>Older</Button>
      </>
    )}>
      <div className="adm-between"><Person name={scanName(scan)} detail={idName(scan.id_type)} /><ScanPill scan={scan} /></div>
      {error ? <ErrorState what="This scan" message={error} onRetry={reload} /> : !data ? <Loading what="the scan" rows={6} /> : (
        <>
          <section>
            <h3 className="adm-h3">Read from the ID</h3>
            <Facts rows={[
              ['Name', data.extracted_name || 'Not read'], ['Birth date', birthDate(data.extracted_birthdate) || 'Not read'],
              ['Address', data.extracted_address || 'Not read'], ['ID number', data.extracted_id_number || 'Not read'],
            ]} />
          </section>
          <section>
            <h3 className="adm-h3">Scan</h3>
            <Facts rows={[
              ['Scanned', capital(dayTime(data.created_at, manilaNow().date))],
              ['Confidence', CONFIDENCE[data.confidence] ? `${CONFIDENCE[data.confidence][0]}: ${CONFIDENCE[data.confidence][1].toLowerCase()}` : 'Not known'],
              ['Time taken', seconds(data.processing_time_ms) || 'Not known'],
              ['Account', scan.account_email || 'None yet, the ID was scanned while registering'],
              ['Scan number', data.id],
            ]} />
          </section>
          {data.raw_text ? <details className="adm-details"><summary>Show all the text that was read</summary><pre className="adm-pre adm-full">{data.raw_text}</pre></details> : <p className="adm-mut">No text was read.</p>}
          <div className="adm-row">
            {data.raw_text ? <Button variant="soft" onClick={() => copy('Text', data.raw_text)}>Copy text</Button> : null}
            <Button variant="soft" onClick={() => copy('Details', facts())}>Copy details</Button>
          </div>
        </>
      )}
    </Drawer>
  )
}
