import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import api from '../api/axios.js'
import { onServerChange } from '../api/realtime.js'
import Icon from './Icon.jsx'
import { Button, IconButton } from './parts.jsx'

const kinds = {
  appointment: { destination: '/appointments', icon: 'cal', tone: 'a' },
  document: { destination: '/documents', icon: 'doc', tone: 'w' },
  complaint: { destination: '/complaints', icon: 'chat', tone: 'x' },
  verification: { destination: '/verification-queue', icon: 'id', tone: 'a' },
}

function validated(response) {
  const data = response?.data?.data
  if (response?.data?.success !== true || !data || !Array.isArray(data.alerts) || data.alerts.length > 30 ||
      !Number.isSafeInteger(data.unread_count) || data.unread_count < 0 ||
      typeof data.snapshot !== 'string' || !/^[a-f0-9]{64}$/.test(data.snapshot)) throw new Error('Invalid alerts')
  const seen = new Set()
  for (const item of data.alerts) {
    const key = `${item.type}:${item.id}`
    if (!Object.hasOwn(kinds, item.type) || item.destination !== kinds[item.type].destination ||
        !Number.isSafeInteger(item.id) || item.id < 1 || seen.has(key) || typeof item.read !== 'boolean' ||
        typeof item.title !== 'string' || item.title.length > 100 || typeof item.message !== 'string' || item.message.length > 200 ||
        typeof item.created_at !== 'string' || item.created_at.length > 40 ||
        !(item.age_seconds === null || (Number.isSafeInteger(item.age_seconds) && item.age_seconds >= 0))) throw new Error('Invalid alert')
    seen.add(key)
  }
  return data
}

function relative(age, fetchedAt) {
  if (age === null) return 'Time unavailable'
  const seconds = age + Math.max(0, Math.floor((Date.now() - fetchedAt) / 1000))
  if (seconds < 60) return 'Just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} hr ago`
  return `${Math.floor(seconds / 86400)} days ago`
}

export default function AlertBell() {
  const navigate = useNavigate()
  const location = useLocation()
  const panelId = useId()
  const root = useRef(null)
  const bell = useRef(null)
  const panel = useRef(null)
  const mounted = useRef(false)
  const request = useRef(null)
  const loadingRef = useRef(false)
  const mutation = useRef(false)
  const [openedAt, setOpenedAt] = useState(null)
  const [data, setData] = useState(null)
  const [fetchedAt, setFetchedAt] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const open = openedAt === location.key

  const load = useCallback(async () => {
    if (!mounted.current || loadingRef.current || mutation.current) return
    loadingRef.current = true
    const controller = new AbortController()
    request.current = controller
    setLoading(true)
    try {
      const next = validated(await api.get('/admin/alerts', { signal: controller.signal }))
      if (mounted.current && !controller.signal.aborted) {
        setData(next)
        setFetchedAt(Date.now())
        setError('')
      }
    } catch {
      if (mounted.current && !controller.signal.aborted) setError('Alerts could not be loaded. Please try again.')
    } finally {
      // An old StrictMode/unmounted request must not release a newer lock.
      if (request.current === controller) {
        loadingRef.current = false
        if (mounted.current) setLoading(false)
      }
    }
  }, [])

  useEffect(() => {
    mounted.current = true
    let timer
    let stopped = false
    const poll = async () => {
      if (!document.hidden) await load()
      if (!stopped) timer = setTimeout(poll, 45000)
    }
    void poll()
    const unsubscribe = onServerChange(() => { void load() })
    return () => {
      stopped = true
      unsubscribe()
      mounted.current = false
      clearTimeout(timer)
      request.current?.abort()
      request.current = null
      loadingRef.current = false
    }
  }, [load])

  useEffect(() => {
    if (!open) return
    panel.current?.querySelector('button')?.focus()
    const outside = event => {
      if (!root.current?.contains(event.target)) setOpenedAt(null)
    }
    const escape = event => {
      if (event.key === 'Escape') {
        setOpenedAt(null)
        bell.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  const acknowledge = async item => {
    if (mutation.current || loadingRef.current || !data) return
    mutation.current = true
    setBusy(true)
    setError('')
    const controller = new AbortController()
    request.current = controller
    try {
      const body = item ? { type: item.type, id: item.id } : { all: true, snapshot: data.snapshot }
      const result = await api.post('/admin/alerts/read', body, { signal: controller.signal })
      if (result?.data?.success !== true) throw new Error('Read failed')
      if (!mounted.current || controller.signal.aborted) return
      if (item) {
        setOpenedAt(null)
        // Client-side allowlist; never follow an arbitrary API-provided URL.
        navigate(kinds[item.type].destination)
      }
      mutation.current = false
      await load()
    } catch {
      if (mounted.current && !controller.signal.aborted) setError('Could not mark alerts as read. No navigation was performed; please try again.')
    } finally {
      mutation.current = false
      if (mounted.current) setBusy(false)
    }
  }

  const keyboard = event => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
    const buttons = [...panel.current.querySelectorAll('button:not(:disabled)')]
    const index = buttons.indexOf(document.activeElement)
    if (!buttons.length) return
    event.preventDefault()
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
      (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
    buttons[next]?.focus()
  }

  const count = data && !error ? data.unread_count : null
  return (
    <div ref={root} className="adm-pw">
      <button ref={bell} type="button" aria-label={count === null ? 'Notifications, unread count unavailable' : `Notifications, ${count} unread`}
        aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? panelId : undefined}
        onClick={() => setOpenedAt(open ? null : location.key)} className="adm-ib">
        <Icon name="bell" />
        {count > 0 && <span aria-hidden="true" className="adm-badge">{count.toLocaleString()}</span>}
      </button>
      <span className="adm-sr" role="status">{count === null ? 'Unread alerts unavailable' : `${count} unread administrative alerts`}</span>
      {open && (
        <section ref={panel} id={panelId} role="dialog" aria-label="Administrative notifications" onKeyDown={keyboard} className="adm-alerts">
          <div className="adm-alerts-head">
            <div className="adm-note-body">
              <h2 className="adm-h3">Alerts</h2>
              <p className="adm-mut adm-sm">{count === null ? 'Unread count unavailable' : `${count.toLocaleString()} unread alerts`}</p>
            </div>
            <IconButton icon="x" label="Close notifications" onClick={() => { setOpenedAt(null); bell.current?.focus() }} />
          </div>
          <div className="adm-alerts-body" aria-busy={loading || busy}>
            {error ? <div role="alert" className="adm-state"><p>{error}</p><Button variant="soft" disabled={loading || busy} onClick={load}>Refresh alerts</Button></div> : null}
            {loading && !data && <p role="status" className="adm-state">Loading alerts…</p>}
            {!error && data?.alerts.length === 0 && <div className="adm-state"><Icon name="bell" /><b>You’re all caught up</b><p>No administrative alerts to show.</p></div>}
            {!error && data?.alerts.length > 0 && <ul>{data.alerts.map(item => (
              <li key={`${item.type}:${item.id}`}><button type="button" disabled={busy || loading} onClick={() => acknowledge(item)} className="adm-alert">
                <span className={`adm-ico adm-tone-${kinds[item.type].tone}`}><Icon name={kinds[item.type].icon} /></span>
                <span><b>{item.title}</b><small>{item.message}</small><small>{relative(item.age_seconds, fetchedAt)} · {item.read ? 'Read' : 'Unread'}</small></span>
                {!item.read && <span className="adm-unread" aria-hidden="true" />}
              </button></li>
            ))}</ul>}
          </div>
          {count > 0 && !error && <Button variant="soft" disabled={busy || loading} onClick={() => acknowledge(null)}>{busy ? 'Saving…' : 'Mark all as read'}</Button>}
          <p className="adm-alerts-foot">The latest 30 submissions. Emails sent to residents are under Messages, Delivery log.</p>
        </section>
      )}
    </div>
  )
}
