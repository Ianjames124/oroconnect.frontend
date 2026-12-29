/** Step 2: which worksheets hold residents, and which row holds the column names. */
import { useCallback, useState } from 'react'
import { ErrorState, Loading, Pager } from '../../../admin-ui/data.jsx'
import { Button, Note, Pill, Select } from '../../../admin-ui/parts.jsx'
import { useSource } from '../../../admin-ui/useSource.js'
import { loadRows, RAW_ROWS, SEPARATORS } from './importData.js'

const capital = (words) => words.charAt(0).toUpperCase() + words.slice(1)

/** `first`: the table before this one that has column names and as many columns, if any. */
function RawRows({ id, unit, sheet, first, picked, onHeader, onGone }) {
  const { row: headerRow, like } = picked
  const [page, setPage] = useState(Math.ceil((headerRow || 1) / RAW_ROWS))
  const load = useCallback((signal) => loadRows(id, sheet.index, page, signal).catch((error) => { if (error.gone) onGone(); throw error }), [id, sheet.index, page, onGone])
  const { data, error, reload } = useSource(load, false)
  if (error) return <ErrorState what={`The ${unit}`} message={error} onRetry={reload} />
  if (!data) return <Loading what={`the ${unit}`} rows={4} />
  return (
    <fieldset className="adm-choices">
      <legend>Which row holds the column names?</legend>
      {first ? <label className="adm-check"><input type="radio" name={`header-${sheet.index}`} checked={headerRow === 0 && like !== null} onChange={() => onHeader(0, first.index)} /><span>None. This table goes on from {first.name}, with the same columns.</span></label> : null}
      <label className="adm-check"><input type="radio" name={`header-${sheet.index}`} checked={headerRow === 0 && like === null} onChange={() => onHeader(0)} /><span>None. The first row is already a resident.</span></label>
      <div className="adm-raw" tabIndex={0} role="region" aria-label={`Rows of ${sheet.name}`}>
        <table>
          <tbody>
            {data.rows.map(({ row, place, cells }) => (
              <tr key={row} data-picked={row === headerRow || undefined}>
                <th scope="row">
                  <label><input type="radio" name={`header-${sheet.index}`} checked={row === headerRow} disabled={!cells.some((cell) => cell.trim())} onChange={() => onHeader(row, null, place)} />{capital(place ?? `row ${row}`)}</label>
                </th>
                {Array.from({ length: data.columns }, (_, index) => <td key={index}>{cells[index] ?? ''}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} pageSize={RAW_ROWS} total={data.total} onPage={setPage} />
    </fieldset>
  )
}

/** Only for a table that goes on over more pages of a PDF. */
function Pages({ sheet, pages, onChange }) {
  const [first, last] = sheet.pages
  const [from, to] = pages ?? sheet.pages
  const options = (start, end) => Array.from({ length: end - start + 1 }, (_, index) => [String(start + index), `Page ${start + index}`])
  return (
    <div className="adm-row adm-pages" role="group" aria-label={`Pages of ${sheet.name}`}>
      <span>Read from</span>
      <Select label={`First page of ${sheet.name}`} value={String(from)} onChange={(value) => onChange([Number(value), Math.max(Number(value), to)])} options={options(first, last)} />
      <span>to</span>
      <Select label={`Last page of ${sheet.name}`} value={String(to)} onChange={(value) => onChange([from, Number(value)])} options={options(from, last)} />
    </div>
  )
}

function Separator({ separator, busy, onChange }) {
  return (
    <div className="adm-panel adm-sheetcard">
      <div className="adm-between">
        <span><b>What stands between two details?</b><small className="adm-under">{separator.sure ? 'Found in the file. Change it only when the rows below look wrong.' : 'This is not certain. Look at the rows below, and choose another one when they look wrong.'}</small></span>
        <Select label="What stands between two details" value={separator.used} onChange={(value) => { if (!busy) onChange(value) }} options={SEPARATORS} />
      </div>
    </div>
  )
}

export default function SheetsStep({ id, unit: [unit, units], sheets, notes = [], pdf, separator, sending, error, picked, onPick, onSeparator, onGone, onNext, onBack }) {
  const [looking, setLooking] = useState(() => (sheets.find((sheet) => picked[sheet.index].on && !sheet.header_sure) ?? (separator && !separator.sure ? sheets[0] : null))?.index ?? null)
  const chosen = sheets.filter((sheet) => picked[sheet.index].on)
  const waiting = chosen.filter((sheet) => picked[sheet.index].row === null)
  return (
    <div className="adm-form">
      {separator ? <Separator separator={separator} busy={sending} onChange={onSeparator} /> : null}
      {sending ? <p role="status">Reading the file again…</p> : null}
      {error ? <Note tone="x" icon="alert" role="alert"><b>The file was not read again.</b> {error}</Note> : null}
      {unit === 'list' ? null : <p className="adm-mut">Choose every {unit} that lists residents. {sheets.length > 1 ? 'They can be looked over together.' : ''}</p>}
      {pdf ? <Note tone="w" icon="eye"><b>A PDF only shows where letters are, not which cell they belong to.</b> Compare the rows below with the PDF itself. If you have the Excel file this list was made from, use that instead.</Note> : null}
      {notes.length ? <Note tone="w" icon="alert"><b>Not everything in the file was read.</b><ul>{notes.map((note) => <li key={note}>{note}</li>)}</ul></Note> : null}
      {sheets.map((sheet) => {
        const { on, row, like, place, pages } = picked[sheet.index]
        const first = sheets[sheet.continues ?? -1] ?? null
        const off = Boolean(sheet.problem) || !sheet.filled_rows
        const open = on && looking === sheet.index
        return (
          <section key={sheet.index} className="adm-panel adm-sheetcard">
            <div className="adm-between">
              <label className="adm-check">
                <input type="checkbox" checked={on} disabled={off} onChange={(event) => {
                  onPick(sheet.index, { on: event.target.checked })
                  if (event.target.checked && !sheet.header_sure) setLooking(sheet.index)
                }} />
                <span><b>{sheet.name}</b>{sheet.title ? <small className="adm-under">Below “{sheet.title}”</small> : null}{sheet.pages ? <small className="adm-under">{sheet.pages[0] === sheet.pages[1] ? `Page ${sheet.pages[0]}` : `Pages ${sheet.pages[0]} to ${sheet.pages[1]}`}</small> : null}<small className="adm-under">{sheet.problem ? 'Cannot be used' : sheet.filled_rows ? `${sheet.filled_rows.toLocaleString()} filled ${sheet.filled_rows === 1 ? 'row' : 'rows'}` : 'Empty'}</small></span>
              </label>
              {sheet.hidden ? <Pill icon="eyeoff">Hidden in the file</Pill> : null}
            </div>
            {sheet.problem ? <p className="adm-mut">{sheet.problem}</p> : null}
            {on ? (sheet.notes ?? []).map((note) => <Note key={note} tone="w" icon="alert">{note}</Note>) : null}
            {on && sheet.pages && sheet.pages[0] < sheet.pages[1] ? <Pages sheet={sheet} pages={pages} onChange={(next) => onPick(sheet.index, { pages: next })} /> : null}
            {on ? (
              <div className="adm-between">
                <span>{row ? <>Column names: <b>{place ?? `row ${row}`}</b></> : row === null ? <b>Choose where the column names are.</b> : <>Column names: <b>{like === null ? 'none' : `those of ${sheets[like].name}`}</b></>}</span>
                <Button variant="soft" small aria-expanded={open} onClick={() => setLooking(open ? null : sheet.index)}>{open ? 'Close' : 'Look at the rows'}</Button>
              </div>
            ) : null}
            {on && !sheet.header_sure ? <Note tone="w" icon="alert">The column names were not recognised here. {first ? `It may go on from ${first.name}, which has as many columns. Look at the rows and choose.` : `Check that the right row is chosen, and that this ${unit} lists residents.`}</Note> : null}
            {open ? <RawRows id={id} unit={unit} sheet={sheet} first={first} picked={picked[sheet.index]} onGone={onGone} onHeader={(next, from = null, at) => onPick(sheet.index, { row: next, like: from, place: at })} /> : null}
          </section>
        )
      })}
      <div className="adm-between">
        <Button variant="soft" onClick={onBack}>Choose another file</Button>
        <Button disabled={!chosen.length || waiting.length > 0 || sending} onClick={onNext}>{chosen.length > 1 ? `Continue with ${chosen.length} ${units}` : 'Continue'}</Button>
      </div>
      {!chosen.length ? <p className="adm-mut" role="status">Choose at least one {unit} to continue.</p> : waiting.length ? <p className="adm-mut" role="status">Choose where the column names of {waiting.map(({ name }) => name).join(', ')} are to continue.</p> : null}
    </div>
  )
}
