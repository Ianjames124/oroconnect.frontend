/** Details residents typed when they registered that are still blank on the masterlist. */
import { useState } from 'react'
import { ErrorState, Loading, Pager } from '../../admin-ui/data.jsx'
import { Button, IconButton, Person } from '../../admin-ui/parts.jsx'
import ReasonDialog from '../../admin-ui/ReasonDialog.jsx'
import { useShell } from '../../admin-ui/shell.js'
import { useSource } from '../../admin-ui/useSource.js'
import { canFill, decideSuggestion, fieldName, fieldValue, loadSuggestions } from './verificationData.js'

const PAGE_SIZE = 5
const REASONS = { true: ['The resident confirmed this', 'It matches the ID'], false: ['The detail is wrong', 'It could not be confirmed'] }

export default function Suggestions() {
  const { toast } = useShell()
  const { data, error, reload } = useSource(loadSuggestions)
  const [page, setPage] = useState(1)
  const [asking, setAsking] = useState(null)
  const current = Math.min(page, Math.max(1, Math.ceil((data?.length ?? 0) / PAGE_SIZE)))
  const settle = (message, options) => { setAsking(null); toast(message, options); void reload() }
  const { suggestion, accept } = asking ?? {}
  const text = (row) => `${fieldName(row.field_name)}: ${fieldValue(row.field_name, row.proposed_value)}`

  return (
    <section aria-labelledby="adm-suggested">
      <h2 id="adm-suggested" className="adm-h2">Fill in missing details</h2>
      <p className="adm-mut adm-sm">Residents typed these when they registered. Only blank fields are filled. Names and puroks never change this way.</p>
      {error ? <ErrorState what="Missing details" message={error} onRetry={reload} /> : !data ? <Loading what="missing details" rows={3} />
        : !data.length ? <p className="adm-mut">There is nothing to fill in.</p> : (
          <>
            <ul>
              {data.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE).map((row) => {
                const name = row.resident_name || 'Resident'
                return (
                  <li key={row.id} className="adm-line">
                    <Person name={name} detail={canFill(row) ? text(row) : `${text(row)}. The masterlist already says ${fieldValue(row.field_name, row.previous_value)}.`} />
                    {canFill(row) ? <Button small aria-label={`Fill in ${fieldName(row.field_name)} for ${name}`} onClick={() => setAsking({ suggestion: row, accept: true })}>Fill in</Button> : null}
                    <IconButton icon="x" label={`Dismiss ${fieldName(row.field_name)} for ${name}`} onClick={() => setAsking({ suggestion: row, accept: false })} />
                  </li>
                )
              })}
            </ul>
            {data.length > PAGE_SIZE ? <Pager page={current} pageSize={PAGE_SIZE} total={data.length} onPage={setPage} /> : null}
          </>
        )}
      {asking ? (
        <ReasonDialog title={accept ? 'Fill in this detail?' : 'Dismiss this detail?'} confirm={accept ? 'Fill in' : 'Dismiss'} danger={!accept} help="Only staff see this." reasons={REASONS[accept]}
          save={(reason) => decideSuggestion(suggestion, accept, reason)} onClose={() => setAsking(null)} onRefused={(message) => settle(message, { problem: true })}
          onDone={() => settle(accept ? `${fieldName(suggestion.field_name)} was filled in for ${suggestion.resident_name}.` : 'The suggestion was dismissed.')}>
          <Person name={suggestion.resident_name || 'Resident'} detail={text(suggestion)} />
          <p>{accept ? 'It is written on the masterlist, where it is blank now.' : 'The masterlist stays as it is, and this is not suggested again.'}</p>
        </ReasonDialog>
      ) : null}
    </section>
  )
}
