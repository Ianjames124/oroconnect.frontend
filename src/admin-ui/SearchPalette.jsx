/** Ctrl K: find a resident, request, visit, page or action without leaving the keyboard. */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import api from '../api/axios.js'
import Icon from './Icon.jsx'
import { clockTime, manilaNow, shortDate } from './format.js'
import { Avatar } from './parts.jsx'
import { ADMIN_ACTIONS, ADMIN_PAGES } from './sections.js'
import { useModal } from './useModal.js'

const REQUEST_STATUS = { pending: 'pending', approved: 'accepted', in_progress: 'in progress', ready_for_pickup: 'ready for pickup', released: 'released', rejected: 'rejected' }
const residentName = (row) => row.display_name || row.account_name || 'Unnamed resident'

async function list(url, params, signal, key) {
  const { data } = await api.get(url, { params, signal })
  if (data?.success !== true || !Array.isArray(data.data?.[key])) throw new Error('Invalid search response')
  return data.data[key]
}

const SOURCES = [
  {
    title: 'Residents',
    find: (q, signal) => list('/residents', { search: q, page_size: 5 }, signal, 'residents'),
    hit: (row) => ({ key: `r${row.id}`, avatar: residentName(row), title: residentName(row), detail: row.purok ? `Purok ${String(row.purok).replace(/^purok\s*/i, '')}` : '', to: '/residents', intent: { q: residentName(row), resident: row } }),
  },
  {
    title: 'Requests',
    find: (q, signal) => list('/admin/documents/queue', { status: 'all', q, page: 1, per_page: 4 }, signal, 'requests'),
    hit: (row, q) => {
      const name = row.resident_name || row.user_name || 'Resident'
      return { key: `d${row.id}`, icon: 'doc', title: `Request ${row.id}, ${row.document_type}`, detail: `${name}, ${REQUEST_STATUS[row.status] ?? row.status}`, to: '/documents', intent: { q, request: row } }
    },
  },
  {
    title: 'Visits',
    // The server lists the latest first; the soonest visits from today on are the useful ones.
    find: async (q, signal) => (await list('/appointments', { search: q, from: manilaNow().date, page_size: 100 }, signal, 'items'))
      .sort((a, b) => `${a.appointment_date} ${a.start_time}`.localeCompare(`${b.appointment_date} ${b.start_time}`)).slice(0, 3),
    hit: (row) => ({ key: `a${row.id}`, icon: 'cal', title: [row.user_name || 'Resident', row.reason].filter(Boolean).join(', '), detail: `${shortDate(row.appointment_date)}, ${clockTime(row.start_time)}`, to: '/appointments', intent: { visit: { id: row.id, date: String(row.appointment_date).slice(0, 10) } } }),
  },
]

export default function SearchPalette({ onClose, onGo }) {
  const dialog = useModal(onClose)
  const listId = useId()
  const results = useRef(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  // { q, groups: [{ title, hits } | { title, failed }] } for the last search that finished.
  const [found, setFound] = useState({ q: '', groups: [] })
  const [attempt, setAttempt] = useState(0)
  const q = query.trim()
  const searching = q.length >= 2 && found.q !== q

  useEffect(() => {
    if (q.length < 2) return undefined
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      const settled = await Promise.allSettled(SOURCES.map((source) => source.find(q, controller.signal)))
      if (controller.signal.aborted) return
      setFound({ q, groups: settled.map((result, index) => ({
        title: SOURCES[index].title,
        failed: result.status === 'rejected',
        hits: result.status === 'fulfilled' ? result.value.map((row) => SOURCES[index].hit(row, q)) : [],
      })) })
      setActive(0)
    }, 250)
    return () => { clearTimeout(timer); controller.abort() }
  }, [q, attempt])

  const groups = useMemo(() => {
    const has = (...words) => words.join(' ').toLowerCase().includes(q.toLowerCase())
    const server = q.length >= 2 ? found.groups.filter((group) => found.q === q && group.hits.length) : []
    const actions = ADMIN_ACTIONS.filter((action) => has(action.label)).map((action) => ({ ...action, key: action.label, title: action.label }))
    const pages = ADMIN_PAGES.filter((page) => has(page.label, page.section)).slice(0, q ? 6 : 30)
      .map((page) => ({ key: page.to, icon: page.icon, title: page.label, detail: page.section === page.label ? '' : page.section, to: page.to }))
    return [...server, { title: 'Do something', hits: actions }, { title: 'Go to', hits: pages }].filter((group) => group.hits.length)
  }, [q, found])

  const hits = groups.flatMap((group) => group.hits)
  const failed = q.length >= 2 && found.q === q ? found.groups.filter((group) => group.failed).map((group) => group.title.toLowerCase()) : []
  const optionId = (index) => `${listId}-${index}`
  const go = (hit) => { if (hit) { onClose(); onGo(hit.to, hit.intent) } }

  const keys = (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!hits.length) return
      const next = (active + (event.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length
      setActive(next)
      results.current?.querySelectorAll('[role="option"]')[next]?.scrollIntoView?.({ block: 'nearest' })
    } else if (event.key === 'Enter') {
      event.preventDefault()
      // While people are still being looked up, Enter must not open some page that merely matched first.
      if (!searching) go(hits[active])
    }
  }

  return (
    <dialog ref={dialog} className="adm-dlg adm-palette" aria-label="Search">
      <input className="adm-pq" type="text" role="combobox" aria-expanded="true" aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={hits.length ? optionId(active) : undefined} autoComplete="off" maxLength={100} autoFocus
        placeholder="Find a person, request or page" aria-label="Search" value={query}
        onChange={(event) => { setQuery(event.target.value); setActive(0) }} onKeyDown={keys} />
      <div className="adm-pr" ref={results}>
        <p className="adm-sr" role="status">{searching ? 'Searching…' : `${hits.length} results`}</p>
        {searching ? <p className="adm-pnote" aria-hidden="true"><span className="adm-spin" />Searching…</p> : null}
        {failed.length ? (
          <p className="adm-pnote" role="alert">Could not search {failed.join(', ')}.
            <button type="button" className="adm-textlink" onClick={() => { setFound({ q: '', groups: [] }); setAttempt(attempt + 1) }}>Try again</button>
          </p>
        ) : null}
        <div id={listId} role="listbox" aria-label="Results">
          {groups.map((group) => (
            <div key={group.title} role="group" aria-label={group.title}>
              <h4 aria-hidden="true">{group.title}</h4>
              {group.hits.map((hit) => {
                const index = hits.indexOf(hit)
                return (
                  <div key={hit.key} id={optionId(index)} role="option" aria-selected={index === active} className="adm-hit"
                    onPointerMove={() => setActive(index)} onClick={() => go(hit)}>
                    {hit.avatar ? <Avatar name={hit.avatar} /> : <Icon name={hit.icon} />}
                    <span>{hit.title}{hit.detail ? <small>{hit.detail}</small> : null}</span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
        {!hits.length && !searching && !failed.length ? <div className="adm-state"><b>No results</b><p>Check the spelling, or search by the resident’s name.</p></div> : null}
      </div>
    </dialog>
  )
}
