/** Step 3: what each column holds. The suggestions come from the column names and can all be changed. */
import { useCallback } from 'react'
import { ErrorState, Loading } from '../../../admin-ui/data.jsx'
import { Button, Note, Pill } from '../../../admin-ui/parts.jsx'
import { useSource } from '../../../admin-ui/useSource.js'
import { columnName, groupSheets, loadColumns, matchColumn, missingFields, namesMatched, suggestedMapping } from './importData.js'

const joined = (words) => words.join(', ').replace(/, ([^,]*)$/, ' and $1')

function Group({ unit, group, several, fields, mapping, onMatch }) {
  const owner = (field) => group.columns.find(({ index }) => mapping[index] === field)
  const missing = missingFields(mapping, fields)
  const named = namesMatched(mapping)
  const others = missing.filter(({ key }) => key !== 'first_name' && key !== 'last_name')
  return (
    <section className="adm-form">
      {several ? <h3 className="adm-h3">{joined(group.sheets.map(({ name }) => name))}</h3> : null}
      <table className="adm-tb adm-match">
        <caption className="adm-sr">Columns and what they hold</caption>
        <thead><tr><th scope="col">Column in the file</th><th scope="col">Examples</th><th scope="col">Holds</th></tr></thead>
        <tbody>
          {group.columns.map((column) => {
            const { index, title, hidden, samples, filled, suggestion, sure } = column
            const letter = columnName(unit, column)
            const field = mapping[index] ?? ''
            const name = title || 'No name'
            return (
              <tr key={index}>
                <td><b>{name}</b><small className="adm-under">Column {letter}{filled ? '' : ', empty'}</small>{hidden ? <Pill icon="eyeoff">Hidden in the file</Pill> : null}</td>
                <td className="adm-samples">{samples.length ? samples.map((sample) => <span key={sample}>{sample}</span>) : <span className="adm-mut">Nothing</span>}</td>
                <td>
                  <select className="adm-in" aria-label={`What column ${letter}, ${name}, holds`} value={field} onChange={(event) => onMatch(matchColumn(mapping, index, event.target.value))}>
                    <option value="">Do not use</option>
                    {fields.map(({ key, label }) => {
                      const other = owner(key)
                      return <option key={key} value={key}>{label}{other && other.index !== index ? ` (now column ${columnName(unit, other)})` : ''}</option>
                    })}
                  </select>
                  {field && field === suggestion && !sure ? <Pill tone="w" icon="eye">Please check this match</Pill> : null}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {!named ? <Note tone="x" icon="alert" role="status"><b>The names are not matched yet.</b> Match the first name and the last name, or one column with the full name.</Note> : null}
      {named && others.length ? <Note tone="w" icon="alert" role="status"><b>{joined(others.map(({ label }) => label))} {others.length > 1 ? 'are' : 'is'} not matched.</b> The masterlist needs {others.length > 1 ? 'them' : 'it'} for every resident. You can also fill it in during the review.</Note> : null}
      {Object.values(mapping).includes('full_name') ? <Note>A full name is divided into first, middle and last name. When the division is not certain, the review asks you to check it.</Note> : null}
    </section>
  )
}

export default function ColumnsStep({ id, unit, sheets, fields, mappings, onMatch, onGone, onNext, onBack }) {
  // The worksheets and rows are settled in the step before, so this list does not change while the step is open.
  const wanted = JSON.stringify(sheets)
  const load = useCallback((signal) => Promise.all(JSON.parse(wanted).map(async (sheet) => ({ ...sheet, columns: await loadColumns(id, sheet, signal) })))
    .catch((error) => { if (error.gone) onGone(); throw error }), [id, wanted, onGone])
  const { data, error, reload } = useSource(load, false)
  if (error) return <ErrorState what="The columns" message={error} onRetry={reload} />
  if (!data) return <Loading what="the columns" />

  const groups = groupSheets(data)
  const mappingOf = (group) => mappings[group.key] ?? suggestedMapping(group.columns)
  const next = () => onNext(groups.flatMap((group) => group.sheets.map(({ index, row, pages }) => ({
    index, header_row: row, ...(pages ? { pages } : {}), columns: Object.entries(mappingOf(group)).map(([column, field]) => ({ index: Number(column), field })),
  }))).sort((a, b) => a.index - b.index))
  return (
    <div className="adm-form adm-groups">
      <p className="adm-mut">Check what each column holds. Columns set to “Do not use” are ignored.</p>
      {groups.map((group) => <Group key={group.key} unit={unit} group={group} several={data.length > 1} fields={fields} mapping={mappingOf(group)} onMatch={(mapping) => onMatch(group.key, mapping)} />)}
      <div className="adm-between">
        <Button variant="soft" onClick={onBack}>Back to {unit[0] === 'list' ? 'the rows' : unit[1]}</Button>
        <Button disabled={!groups.every((group) => namesMatched(mappingOf(group)))} onClick={next}>Review the residents</Button>
      </div>
    </div>
  )
}
