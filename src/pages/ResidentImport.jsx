/**
 * Residents, import: reads a resident list from a file, lets an administrator review and correct it, and adds the new
 * residents after one confirmation. Until then nothing is saved: the server keeps the file and the corrections in its
 * memory for this administrator only, until this page is left.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ErrorState, Loading } from '../admin-ui/data.jsx'
import { ConfirmDialog } from '../admin-ui/overlays.jsx'
import { Button, Note, PageHead } from '../admin-ui/parts.jsx'
import { problem } from '../admin-ui/serverData.js'
import { useSource } from '../admin-ui/useSource.js'
import ColumnsStep from '../admin/residents/import/ColumnsStep.jsx'
import ConfirmStep, { ImportResult } from '../admin/residents/import/ConfirmStep.jsx'
import { closeFile, FIRST_VIEW, fileSize, isPdf, loadInfo, refuseFile, unitOf, uploadFile } from '../admin/residents/import/importData.js'
import ImportHelp from '../admin/residents/import/ImportHelp.jsx'
import ReviewStep from '../admin/residents/import/ReviewStep.jsx'
import SheetsStep from '../admin/residents/import/SheetsStep.jsx'
import TimeLeft from '../admin/residents/import/TimeLeft.jsx'
import UploadStep from '../admin/residents/import/UploadStep.jsx'
import '../admin/residents/residents.css'
import '../admin/residents/import/import.css'

const HISTORY = '/residents/import/history'
const STEPS = ['Choose a file', 'Choose worksheets', 'Match the columns', 'Review the residents', 'Final check']
const timeOf = (moment) => (moment ? new Date(moment).toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' }) : 'later today')

/** Worksheets that clearly list residents are ticked beforehand; hidden and unclear ones are left to the person. */
function firstPick(sheets) {
  const usable = sheets.filter((sheet) => !sheet.problem && sheet.filled_rows)
  return Object.fromEntries(sheets.map((sheet) => [sheet.index, { on: usable.includes(sheet) && (usable.length === 1 || (sheet.header_sure && !sheet.hidden)), like: null,
    // Its first row is probably a resident, not the column names, so nothing is chosen for a table that seems to go on from another one.
    row: sheet.continues == null ? sheet.header_row : null, place: sheet.header_place, pages: null }]))
}

const BACK = Symbol('the page before this one')
/**
 * Asks before a link, the Back button or closing the tab throws the work away.
 * While it is active, the browser history holds this page twice, so that Back stays here and the question can be asked.
 */
function useLeaving(active) {
  const navigate = useNavigate()
  const [target, setTarget] = useState(null)
  const twice = useRef(false)
  useEffect(() => {
    const addSecond = () => { window.history.pushState(window.history.state, ''); twice.current = true }
    if (active && !twice.current) addSecond()
    const back = () => {
      if (!twice.current) return
      twice.current = false
      if (active) { addSecond(); setTarget(BACK) } else window.history.back()
    }
    window.addEventListener('popstate', back)
    if (!active) return () => window.removeEventListener('popstate', back)

    const closing = (event) => { event.preventDefault() }
    const click = (event) => {
      const link = event.target.closest?.('a[href]')
      if (!link || link.target === '_blank' || link.origin !== window.location.origin || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
      if (link.getAttribute('href').startsWith('#')) return
      event.preventDefault()
      event.stopPropagation()
      setTarget(link.pathname + link.search)
    }
    window.addEventListener('beforeunload', closing)
    document.addEventListener('click', click, true)
    return () => {
      window.removeEventListener('popstate', back)
      window.removeEventListener('beforeunload', closing)
      document.removeEventListener('click', click, true)
    }
  }, [active])
  const leave = (to) => {
    const second = twice.current
    twice.current = false
    setTarget(null)
    // The first page of a tab has nothing before it.
    if (to === BACK && window.history.state?.idx > 0) window.history.go(second ? -2 : -1)
    else navigate(to === BACK ? '/residents' : to, { replace: second })
  }
  return [target, setTarget, leave]
}

export default function ResidentImport() {
  const info = useSource(loadInfo, false)
  const [step, setStep] = useState(0)
  const [opened, setOpened] = useState(null) // the server's answer to the upload
  const [picked, setPicked] = useState({})
  const [mappings, setMappings] = useState({})
  const [plan, setPlan] = useState(null)
  const [other, setOther] = useState(null) // other columns than the review was made with
  const [view, setView] = useState(FIRST_VIEW)
  const [worked, setWorked] = useState(false) // there are corrections or decisions that can be lost
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState(null)
  const [sending, setSending] = useState(null)
  const [error, setError] = useState('')
  const [gone, setGone] = useState(false)
  const [replacing, setReplacing] = useState(false)
  const [helping, setHelping] = useState(false)
  const file = useRef(null)
  const request = useRef(null)
  const openId = useRef(null)
  const heading = useRef(null)
  const [target, setTarget, leave] = useLeaving((Boolean(opened) && !result) || Boolean(sending))

  useEffect(() => () => {
    request.current?.abort()
    if (openId.current) void closeFile(openId.current)
  }, [])

  const toHeading = () => requestAnimationFrame(() => { heading.current?.focus({ preventScroll: true }); heading.current?.scrollIntoView?.({ block: 'center' }) })
  const go = (next) => { setStep(next); toHeading() }

  /** `again`: the same file, after the server forgot it. The choices made so far are kept. */
  const send = async (chosen, again = false, separator = again ? opened?.separator?.used : undefined) => {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setError('')
    setSending({ name: chosen.name, percent: 0 })
    try {
      const answer = await uploadFile(chosen, { separator, signal: controller.signal, onProgress: (percent) => setSending({ name: chosen.name, percent }) })
      if (controller.signal.aborted) { void closeFile(answer.id); return }
      file.current = chosen
      openId.current = answer.id
      setOpened(answer)
      setGone(false)
      setWorked(false)
      setView(FIRST_VIEW)
      if (again) { if (step > 3) go(3) } else {
        setPicked(firstPick(answer.sheets))
        setMappings({})
        setPlan(null)
        go(1)
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure?.code === 'ECONNABORTED' ? 'Reading the file took too long. Try again, or divide the list over more files.' : problem(failure))
    } finally {
      request.current = null
      setSending(null)
    }
  }
  const choose = (files) => {
    const refused = files.length > 1 ? 'Choose one file at a time.' : refuseFile(files[0], info.data)
    if (refused) setError(refused)
    else void send(files[0])
  }
  const startOver = () => {
    if (openId.current) void closeFile(openId.current)
    openId.current = null
    file.current = null
    setOpened(null)
    setResult(null)
    setWorked(false)
    setGone(false)
    setError('')
    setReplacing(false)
    go(0)
  }
  const forgotten = useCallback(() => { openId.current = null; setSaving(false); setGone(true) }, [])
  const review = (sheets) => { setPlan(sheets); setWorked(false); setView(FIRST_VIEW); setOther(null); go(3) }
  const matched = (sheets) => {
    if (JSON.stringify(sheets) === JSON.stringify(plan)) go(3)
    else if (worked) setOther(sheets)
    else review(sheets)
  }
  const imported = (done) => {
    if (openId.current) void closeFile(openId.current)
    openId.current = null
    setSaving(false)
    setResult(done)
    toHeading()
  }
  const chosen = (opened?.sheets ?? []).filter((sheet) => picked[sheet.index]?.on).map(({ index, name, pages }) => ({ index, name, row: picked[index].row, pages: String(picked[index].pages ?? pages) === String(pages) ? undefined : picked[index].pages, like: picked[index].like === null ? null : { index: picked[index].like, row: picked[picked[index].like].row } }))

  const unit = unitOf(opened?.file)
  const pdf = isPdf(opened?.file)

  let body = null
  if (info.error) body = <ErrorState what="The import page" message={info.error} onRetry={info.reload} />
  else if (!info.data) body = <Loading what="the import page" />
  else if (result) body = <ImportResult result={result} onOpen={() => leave('/residents')} onAgain={startOver} onHistory={() => leave(HISTORY)} />
  else if (gone) {
    body = (
      <div className="adm-form">
        <Note tone="w" icon="clock" role="alert"><b>The server no longer has this file.</b> For privacy it is removed when it has not been used for a while, and it is also lost when the server restarts. No resident was added. Send it again to continue with the same worksheets and columns.{worked ? ' The corrections and decisions you made in the review are lost and must be made again. If you downloaded the corrected list, choose that file instead.' : ''}</Note>
        {error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null}
        <div className="adm-row"><Button busy={Boolean(sending)} onClick={() => send(file.current, true)}>Send it again</Button><Button variant="soft" disabled={Boolean(sending)} onClick={startOver}>Choose another file</Button></div>
      </div>
    )
  } else if (step === 0 || !opened) body = <UploadStep info={info.data} sending={sending} error={error} onChoose={choose} onCancel={() => request.current?.abort()} />
  else if (step === 1) {
    body = <SheetsStep key={opened.id} id={opened.id} unit={unit} sheets={opened.sheets} notes={opened.notes} pdf={pdf} separator={opened.separator} sending={Boolean(sending)} error={error} onSeparator={(used) => send(file.current, false, used)} picked={picked} onGone={forgotten} onBack={() => setReplacing(true)} onNext={() => go(2)}
      onPick={(index, change) => setPicked((before) => ({ ...before, [index]: { ...before[index], ...change } }))} />
  } else if (step === 2) {
    body = <ColumnsStep id={opened.id} unit={unit} sheets={chosen} fields={info.data.fields} mappings={mappings} onGone={forgotten} onBack={() => go(1)}
      onMatch={(key, mapping) => setMappings((before) => ({ ...before, [key]: mapping }))} onNext={matched} />
  } else if (step === 3) {
    body = <ReviewStep id={opened.id} unit={unit} pdf={pdf} sheets={plan} fields={info.data.fields.filter(({ key }) => key !== 'full_name')} endsAt={timeOf(opened.ends_at)} idleMinutes={opened.idle_minutes} view={view} onView={setView}
      onWorked={setWorked} onGone={forgotten} onBack={() => go(2)} onNext={() => go(4)} />
  } else body = <ConfirmStep id={opened.id} unit={unit} onSaving={setSaving} onDone={imported} onGone={forgotten} onBack={() => go(3)} />
  const lost = worked ? 'The file is removed from the server, and the corrections and decisions you made are lost.' : 'The file is removed from the server, and the choices you made are lost.'

  const away = (to) => ((opened && !result) || sending ? setTarget(to) : leave(to))
  const stepTwo = unit[0] === 'worksheet' ? STEPS[1] : unit[0] === 'table' ? 'Choose tables' : 'Check the rows'

  return (
    <>
      <PageHead title="Import masterlist" actions={(
        <>
          <Button variant="line" icon="info" onClick={() => setHelping(true)}>Instructions</Button>
          <Button variant="line" icon="clock" onClick={() => away(HISTORY)}>Import history</Button>
          <Button variant="line" icon="left" onClick={() => away('/residents')}>Back to the masterlist</Button>
        </>
      )}>
        Read a resident list from Excel, Word, a PDF or a text file, review it, and add the new residents. The masterlist changes only after you confirm.
      </PageHead>
      <ol className="adm-steps">
        {STEPS.map((label, index) => (
          <li key={label} aria-current={index === step && !result ? 'step' : undefined} data-done={index < step || Boolean(result) || undefined}>
            <span aria-hidden="true">{index < step || result ? '✓' : index + 1}</span>{index === 1 ? stepTwo : label}{index < step || result ? <span className="adm-sr">, done</span> : null}
          </li>
        ))}
      </ol>
      {opened ? (
        <div className="adm-between adm-filebar">
          <span><b>{opened.file.name}</b> <span className="adm-mut">{fileSize(opened.file.size)}</span></span>
          {step > 0 && !result ? <Button variant="line" small disabled={saving} onClick={() => setReplacing(true)}>Replace the file</Button> : null}
        </div>
      ) : null}
      <h2 ref={heading} tabIndex={-1} className="adm-h2 adm-stephead">{result ? 'Import complete' : `Step ${step + 1}: ${step === 1 ? stepTwo : STEPS[step]}`}</h2>
      {opened && !result && !gone && !saving ? <TimeLeft key={`time-${opened.id}`} id={opened.id} idleMinutes={opened.idle_minutes} until={opened.until} reviewing={step >= 3} onGone={forgotten} /> : null}
      {body}
      {helping ? <ImportHelp onClose={() => setHelping(false)} /> : null}
      {replacing ? <ConfirmDialog title="Choose another file?" confirm="Choose another file" onConfirm={startOver} onClose={() => setReplacing(false)}>{lost} The masterlist does not change.</ConfirmDialog> : null}
      {other ? <ConfirmDialog title="Review the list again?" confirm="Review again" onConfirm={() => review(other)} onClose={() => setOther(null)}>You changed what the columns hold, so the list is read again. The corrections and decisions you made in the review are lost.</ConfirmDialog> : null}
      {target ? <ConfirmDialog title="Leave the import?" confirm="Leave" onConfirm={() => leave(target)} onClose={() => setTarget(null)}>{saving ? 'The residents are being saved right now. Leaving does not stop that, but you will not see the result here.' : `${lost} The masterlist does not change.`}</ConfirmDialog> : null}
    </>
  )
}
