/**
 * Finds one active resident on the masterlist. The server does the searching, so everyone can be found.
 * `linked`: only those with an OroConnect account; the text says why.
 */
import { useEffect, useId, useState } from 'react'
import { Avatar, Button } from './parts.jsx'
import { list, problem, read } from './serverData.js'

const nameOf = (resident) => resident.display_name || resident.account_name || 'Unnamed resident'
const detailOf = (resident) => [resident.purok && `Purok ${String(resident.purok).replace(/^\s*purok\s*/i, '')}`, resident.resident_code, resident.user_id ? 'has an account' : 'no account'].filter(Boolean).join(', ')

export default function ResidentPicker({ value, onChange, disabled, linked = '' }) {
  const id = useId()
  const [text, setText] = useState(value ? nameOf(value) : '')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [found, setFound] = useState({ q: '', rows: [], error: '' })
  const q = text.trim()

  useEffect(() => {
    if (!q || value) return undefined
    const controller = new AbortController()
    const timer = setTimeout(() => {
      read('/residents', { search: q, masterlist_status: 'active', page_size: 8, ...(linked ? { linked: true } : {}) }, controller.signal).then(
        (data) => { if (!controller.signal.aborted) { setFound({ q, rows: list(data.residents), error: '' }); setActive(0) } },
      ).catch((error) => { if (!controller.signal.aborted) setFound({ q, rows: [], error: problem(error) }) })
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [q, value, attempt, linked])

  const searching = found.q !== q
  const showing = open && q && !value
  const rows = searching || found.error ? [] : found.rows
  const pick = (resident) => { onChange(resident); setText(nameOf(resident)); setOpen(false) }

  const keys = (event) => {
    if (!showing) return
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false) }
    else if (event.key === 'Enter') { event.preventDefault(); if (rows[active]) pick(rows[active]) }
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (rows.length) setActive((active + (event.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length)
    }
  }

  return (
    <div className="adm-f">
      <label htmlFor={id}>Resident</label>
      <input id={id} className="adm-in" role="combobox" autoComplete="off" maxLength={120} disabled={disabled} placeholder="Type a name or resident code"
        aria-autocomplete="list" aria-expanded={Boolean(showing && rows.length)} aria-controls={`${id}-l`} aria-describedby={`${id}-h`}
        aria-activedescendant={showing && rows[active] ? `${id}-${rows[active].id}` : undefined}
        value={text} onKeyDown={keys} onFocus={() => setOpen(true)}
        onChange={(event) => { setText(event.target.value); setOpen(true); if (value) onChange(null) }} />
      <small id={`${id}-h`}>{value ? `Selected: ${detailOf(value)}` : linked || 'Must be an active resident on the masterlist.'}</small>
      <div className="adm-pickbox" hidden={!showing}>
        <ul id={`${id}-l`} role="listbox" aria-label="Residents found">
          {rows.map((resident, index) => (
            <li key={resident.id} id={`${id}-${resident.id}`} role="option" aria-selected={index === active} className="adm-hit"
              onPointerMove={() => setActive(index)} onClick={() => pick(resident)}>
              <Avatar name={nameOf(resident)} /><span>{nameOf(resident)}<small>{detailOf(resident)}</small></span>
            </li>
          ))}
        </ul>
        <div role="status">
          {searching ? <p className="adm-pnote">Searching…</p> : found.error
            ? <p className="adm-pnote">The search failed. {found.error} <Button variant="soft" small onClick={() => { setFound({ q: '', rows: [], error: '' }); setAttempt(attempt + 1) }}>Try again</Button></p>
            : rows.length ? null : <p className="adm-pnote">No active resident{linked ? ' with an account' : ''} matches “{q}”.</p>}
        </div>
      </div>
    </div>
  )
}
