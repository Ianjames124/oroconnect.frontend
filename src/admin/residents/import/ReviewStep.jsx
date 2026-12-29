/** Step 4: every resident in the file, compared with the masterlist, and everything that somebody must decide. */
import { useCallback, useEffect, useRef, useState } from 'react'
import { EmptyState, ListState, Pager } from '../../../admin-ui/data.jsx'
import { Button, Chips, Note, Person, SearchBox, Select, Stats } from '../../../admin-ui/parts.jsx'
import { useSource } from '../../../admin-ui/useSource.js'
import { purokOf } from '../residentData.js'
import BulkDialog from './BulkDialog.jsx'
import { count, FIRST_VIEW, loadReviewRows, PAGE_SIZE, ROW_REASONS, ROW_STATUS, rowName, startReview, where, written } from './importData.js'
import ReviewFiles from './ReviewFiles.jsx'
import RowDrawer, { Status } from './RowDrawer.jsx'

const capital = (word) => word.charAt(0).toUpperCase() + word.slice(1)
const ORDER = { mdy: 'month/day/year', dmy: 'day/month/year' }
const NOBODY = { all: false, rows: new Set() }
const CONFIRM_AT_ONCE = 100

/** Things about many rows that one answer can settle. Each is counted and confirmed before it happens. */
function Questions({ pdf, unit, counts, sheets, onTask, onShow }) {
  const several = sheets.length > 1
  const repeated = counts.duplicate - counts.skipped
  const questions = [
    ...sheets.filter(({ dates }) => dates && (dates.chosen || dates.mdy || dates.dmy)).map(({ index, name, dates }) => (
      <li key={`date-${index}`} className="adm-line">
        <span>
          <b>{dates.chosen ? `Birthdates in ${name} are read as ${ORDER[dates.chosen]}.` : `In what order are the birthdates in ${name}?`}</b>
          <small className="adm-under">{count(dates.numeric, 'birthdate is', 'birthdates are')} written like {dates.examples.join(' or ')}. {dates.mdy.toLocaleString()} {dates.mdy === 1 ? 'fits' : 'fit'} month/day/year and {dates.dmy.toLocaleString()} {dates.dmy === 1 ? 'fits' : 'fit'} day/month/year.</small>
          {dates.mixed && unit === 'worksheet' ? <small className="adm-under">Other birthdates in this {unit} are real Excel dates. Excel may have exchanged the day and the month in some of them, so compare a few with the original list.</small> : null}
        </span>
        <span className="adm-row">
          {['mdy', 'dmy'].filter((format) => format !== dates.chosen).map((format) => (
            <Button key={format} small variant={dates.chosen ? 'line' : 'soft'} onClick={() => onTask({
              title: `Read birthdates as ${ORDER[format]}?`, confirm: 'Read them this way', change: { action: 'date_format', sheet: index, format },
              says: ({ affected }) => `${count(affected, 'birthdate', 'birthdates')} in ${name} will be read as ${ORDER[format]}.`,
            })}>{format === 'mdy' ? 'Month first' : 'Day first'}</Button>
          ))}
        </span>
      </li>
    )),
    ...sheets.filter(({ without_purok: without }) => without > 0).map(({ index, name, without_purok: without }) => (
      <li key={`purok-${index}`} className="adm-line">
        <span><b>{count(without, 'resident', 'residents')} {several ? `in ${name} ` : ''}{without === 1 ? 'has' : 'have'} no purok.</b><small className="adm-under">When the whole {unit} is one purok, you can fill it in at once.</small></span>
        <Button small variant="soft" onClick={() => onTask(purokTask({ sheet: index }, `Set the purok for ${name}`))}>Set the purok</Button>
      </li>
    )),
    ...[['hidden', 'hidden in the file'], ['filtered', 'hidden by a filter in the file']].filter(([kind]) => counts[`undecided_${kind}`] > 0).map(([kind, words]) => {
      const many = counts[`undecided_${kind}`]
      const task = (include) => ({ title: include ? 'Include these rows?' : 'Exclude these rows?', confirm: include ? 'Include them' : 'Exclude them', change: { action: 'hidden', kind, include }, says: ({ affected }) => `${count(affected, 'row', 'rows')} ${words} will be ${include ? 'included' : 'excluded'}.` })
      return (
        <li key={kind} className="adm-line">
          <span><b>{count(many, 'row is', 'rows are')} {words}.</b><small className="adm-under">{kind === 'filtered' ? 'A filter only hides rows, and those people are still in the file.' : 'Somebody may have hidden them for a reason. A filter inside an Excel table looks the same here.'} Decide whether they belong to the list.</small></span>
          <span className="adm-row"><Button small variant="line" onClick={() => onShow('hidden')}>Show</Button><Button small variant="soft" onClick={() => onTask(task(true))}>Include</Button><Button small variant="soft" onClick={() => onTask(task(false))}>Exclude</Button></span>
        </li>
      )
    }),
    repeated > 0 ? (
      <li key="repeated" className="adm-line">
        <span><b>{count(repeated, 'row repeats', 'rows repeat')} another row.</b><small className="adm-under">The first one stays in the list.{pdf ? ' In a PDF, open each one and skip it there.' : ''}</small></span>
        <span className="adm-row"><Button small variant="line" onClick={() => onShow('duplicate')}>Show</Button>{pdf ? null : <Button small variant="soft" onClick={() => onTask({ title: 'Skip the repeated rows?', confirm: 'Skip them', change: { action: 'skip_duplicates' }, says: ({ affected }) => `${count(affected, 'repeated row', 'repeated rows')} will be skipped.` })}>Skip them</Button>}</span>
      </li>
    ) : null,
  ].filter(Boolean)
  return questions.length ? <section><h3 className="adm-h3">Settle many rows at once</h3><ul className="adm-questions">{questions}</ul></section> : null
}
const purokTask = (target, title) => ({
  title, confirm: 'Set the purok', asksPurok: true, change: { action: 'purok', target, overwrite: false },
  says: ({ affected }, purok) => `${count(affected, 'row gets', 'rows get')} purok “${purok}”.`,
})

function Selected({ pdf, selection, total, target, onTask, onClear }) {
  const many = selection.all ? total : selection.rows.size
  if (!many) return null
  const change = (action) => () => onTask({
    title: action === 'exclude' ? 'Exclude these rows?' : 'Restore these rows?', confirm: action === 'exclude' ? 'Exclude them' : 'Restore them', change: { action, target },
    says: ({ affected }) => `${count(affected, 'row', 'rows')} will be ${action === 'exclude' ? 'excluded. You can restore them later' : 'part of the list again'}.`,
  })
  return (
    <div className="adm-fill adm-between adm-selected" role="group" aria-label="Selected rows">
      <b role="status">{count(many, 'row', 'rows')} selected</b>
      <span className="adm-row">
        <Button small variant="line" onClick={() => onTask(purokTask(target, 'Set the purok for the selected rows'))}>Set the purok</Button>
        {/* Only for rows that were ticked one by one. Whether two people are the same, and whether a PDF was read right, is decided per row. */}
        {!pdf && !selection.all && many <= CONFIRM_AT_ONCE ? <Button small variant="line" onClick={() => onTask({ title: 'Mark as checked?', confirm: 'Mark as checked', change: { action: 'confirm', target }, says: ({ affected }) => `You checked the formulas, merged cells and names of ${count(affected, 'row', 'rows')}, and they are right.` })}>Mark as checked</Button> : null}
        <Button small variant="line" onClick={change('include')}>Restore</Button>
        <Button small variant="line" onClick={change('exclude')}>Exclude</Button>
        <Button small variant="line" onClick={onClear}>Clear selection</Button>
      </span>
    </div>
  )
}

export default function ReviewStep({ id, unit, pdf, sheets, fields, endsAt, idleMinutes, view, onView, onWorked, onGone, onBack, onNext }) {
  const [typed, setTyped] = useState(view.search)
  const [seen, setSeen] = useState(null)
  const [selection, setSelection] = useState(NOBODY)
  const [task, setTask] = useState(null)
  const [open, setOpen] = useState(null)
  const [noMore, setNoMore] = useState(false)
  const typing = useRef(0)
  const started = useRef(null)
  useEffect(() => () => clearTimeout(typing.current), [])

  const load = useCallback(async () => {
    try {
      if (started.current !== id) { onWorked((await startReview(id, sheets)).revision > 0); started.current = id }
      const data = await loadReviewRows(id, view)
      const last = Math.max(1, Math.ceil(data.total / PAGE_SIZE))
      // The page that was open can be gone after a change.
      if (view.page > last) onView({ ...view, page: last })
      setSeen(data)
      return data
    } catch (error) {
      if (error.gone) onGone()
      throw error
    }
  }, [id, sheets, view, onView, onWorked, onGone])
  const { data: fresh, error, busy, reload } = useSource(load, false)
  // While the next page is on its way, the last one stays on screen.
  const data = error ? null : fresh ?? seen
  const { counts } = data ?? {}

  const look = (change) => { setSelection(NOBODY); onView({ ...view, page: 1, ...change }) }
  const search = (text) => {
    setTyped(text)
    clearTimeout(typing.current)
    typing.current = setTimeout(() => look({ search: text.trim() }), 350)
  }
  const show = (filter) => { clearTimeout(typing.current); setTyped(''); look({ search: '', filter }) }
  const clear = () => { clearTimeout(typing.current); setTyped(''); setSelection(NOBODY); onView(FIRST_VIEW) }
  const changed = useCallback((answer) => {
    onWorked(true)
    setNoMore(false)
    setSeen((before) => ({ ...before, revision: answer.revision, counts: answer.counts, sheets: answer.sheets }))
    void reload()
  }, [onWorked, reload])
  const done = useCallback((answer) => { setTask(null); setSelection(NOBODY); changed(answer) }, [changed])
  const next = async (after) => {
    try {
      const { rows } = await loadReviewRows(id, { search: '', filter: 'open', page: 1 })
      const other = rows.find(({ n }) => n > after) ?? rows.find(({ n }) => n !== after)
      setOpen(other?.n ?? null)
      setNoMore(!other)
    } catch (failure) {
      if (failure.gone) onGone(); else setOpen(null)
    }
  }

  const rows = data?.rows ?? []
  const ticked = (row) => selection.all || selection.rows.has(row.n)
  const tick = (which, on) => setSelection((before) => {
    const kept = new Set(before.all ? rows.map(({ n }) => n) : before.rows)
    for (const { n } of which) { if (on) kept.add(n); else kept.delete(n) }
    return { all: false, rows: kept }
  })
  const wholePage = rows.length > 0 && rows.every(ticked)
  const target = selection.all ? { search: view.search, filter: view.filter, ...(view.sheet === undefined ? {} : { in_sheet: view.sheet }) } : { rows: [...selection.rows] }
  const option = (value, label) => ({ value, label, count: counts?.[value].toLocaleString() })
  const waiting = counts?.open ?? 0

  return (
    <div className="adm-form">
      <Note><b>Nothing is saved yet.</b> Settle the rows that need a decision. The masterlist changes only after you confirm in the next step. Corrections are kept while this file stays open: until {endsAt}, or until it was not used for {idleMinutes} minutes.</Note>
      {pdf ? <Note tone="w" icon="eye"><b>This list was read from a PDF, so every row must be compared with it.</b> Open the rows one by one and confirm each. A value can be wrong without any sign, above all in a cramped table. Rows with a known doubt are under “To check in the file”. Look at “Not a resident” too: nobody on your list should be there.</Note> : null}
      {!data && !error ? <p className="adm-mut">Comparing every row with the masterlist. A long list can take a minute.</p> : null}
      {counts ? (
        <>
          <Stats items={[[counts.total.toLocaleString(), 'Residents in the file'], [waiting.toLocaleString(), 'Need a decision'], [counts.ready.toLocaleString(), 'Ready to import'], [counts.existing.toLocaleString(), 'Already on the masterlist'], [(counts.skipped + counts.excluded).toLocaleString(), 'Skipped or excluded']]} />
          <Questions pdf={pdf} unit={unit[0]} counts={counts} sheets={data.sheets} onTask={setTask} onShow={show} />
          {counts.held ? <Note tone="w" icon="clock" action={<Button small variant="line" onClick={() => show('held')}>Show</Button>}><b>{count(counts.held, 'person was', 'people were')} approved before as not on the masterlist.</b> They are not imported and nothing is joined. Review their records separately.</Note> : null}
        </>
      ) : null}
      <section className="adm-form">
        <h3 className="adm-h3">All rows</h3>
        <div className="adm-bar">
          <SearchBox label="Search the rows" value={typed} onChange={search} />
          {data?.sheets.length > 1 ? <Select label={capital(unit[0])} value={view.sheet ?? ''} onChange={(value) => look({ sheet: value === '' ? undefined : Number(value) })} options={[['', `All ${unit[1]}`], ...data.sheets.map(({ index, name }) => [index, name])]} /> : null}
        </div>
        {counts ? (
          <>
            <Chips label="Result" value={view.filter} onChange={(filter) => look({ filter })} options={[option('all', 'All residents'), ...Object.entries(ROW_STATUS).map(([value, [label]]) => option(value, label))]} />
            <div>
              <p className="adm-mut adm-chiphead" id="adm-reasons">Or by what was found</p>
              <Chips label="What was found" value={view.filter} onChange={(filter) => look({ filter })} options={ROW_REASONS.filter(([value], index) => index < 6 || counts[value] > 0).map(([value, label]) => option(value, label))} />
            </div>
          </>
        ) : null}
        <ListState what="The review" loading={!data} error={error} count={data?.total} filtered={Boolean(view.search) || view.filter !== 'all' || view.sheet !== undefined} onRetry={reload} onClear={clear}
          empty={<EmptyState title="No residents found" action={<Button variant="soft" onClick={onBack}>Back to the columns</Button>}>Check the row with the column names, and what each column holds.</EmptyState>}>
          <div className="adm-review" aria-busy={busy}>
            <table className="adm-tb">
              <caption className="adm-sr">Residents in the file</caption>
              <thead>
                <tr>
                  <th scope="col"><label className="adm-tick"><input type="checkbox" checked={wholePage} onChange={(event) => tick(rows, event.target.checked)} /><span className="adm-sr">Select the rows on this page</span></label></th>
                  <th scope="col">Resident</th><th scope="col">Birthdate</th><th scope="col">Address</th><th scope="col">Result</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.n} data-open="" onClick={(event) => { if (!event.target.closest('button, input, label')) setOpen(row.n) }}>
                    <td><label className="adm-tick"><input type="checkbox" checked={ticked(row)} onChange={(event) => tick([row], event.target.checked)} /><span className="adm-sr">Select {rowName(row)}, {where(row)}</span></label></td>
                    <td>
                      <button type="button" className="adm-rowbtn" aria-label={`Open ${rowName(row)}, ${where(row)}`} onClick={() => setOpen(row.n)}>
                        {row.status === 'left_out' ? <span className="adm-mut">{row.values.full_name || 'Empty'}<small className="adm-under">{where(row)}</small></span> : <Person name={rowName(row)} detail={[where(row), row.values.resident_code].filter(Boolean).join(' · ')} />}
                      </button>
                    </td>
                    <td>{row.status === 'left_out' ? '' : row.values.birthdate ? written('birthdate', row.values.birthdate) : <span className="adm-mut">Not given</span>}</td>
                    <td>{row.status === 'left_out' ? '' : <>{row.values.address || <span className="adm-mut">Not given</span>}{row.values.purok ? <small className="adm-under">{purokOf(row.values.purok)}</small> : null}</>}</td>
                    <td><Status status={row.status} />{row.left_out || row.issues.length ? <small className="adm-under">{row.left_out || row.issues[0].text}{row.issues.length > 1 ? ` And ${row.issues.length - 1} more.` : ''}</small> : null}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {wholePage && !selection.all && (data?.total ?? 0) > rows.length ? <p><Button small variant="line" onClick={() => setSelection({ all: true, rows: new Set() })}>Select all {data.total.toLocaleString()} rows of this list</Button></p> : null}
            <Pager page={view.page} pageSize={PAGE_SIZE} total={data?.total ?? 0} onPage={(page) => onView({ ...view, page })} />
          </div>
        </ListState>
        <Selected pdf={pdf} selection={selection} total={data?.total ?? 0} target={target} onTask={setTask} onClear={() => setSelection(NOBODY)} />
      </section>
      {counts ? <ReviewFiles id={id} disabled={busy} onGone={onGone} /> : null}
      {noMore ? <Note tone="a" icon="check" role="status">No other row needs a decision.</Note> : null}
      <div className="adm-between">
        <Button variant="soft" onClick={onBack}>Back to the columns</Button>
        <span className="adm-row">
          {counts && (waiting > 0 || !counts.ready) ? <span className="adm-mut" id="adm-wait">{waiting > 0 ? `${count(waiting, 'row still needs', 'rows still need')} a decision.` : 'There is nobody new to import.'}</span> : null}
          <Button aria-describedby={waiting > 0 ? 'adm-wait' : undefined} disabled={!counts || busy || waiting > 0 || !counts.ready} onClick={onNext}>Continue to the final check</Button>
        </span>
      </div>
      {task ? <BulkDialog id={id} revision={data.revision} task={task} onDone={done} onGone={onGone} onClose={() => setTask(null)} /> : null}
      {open ? <RowDrawer key={open} id={id} n={open} fields={fields} onChanged={changed} onNext={next} onGone={onGone} onClose={() => setOpen(null)} /> : null}
    </div>
  )
}
