/**
 * The frame around every admin page: side rail (bottom bar on phones), top bar,
 * section tabs, search, alerts and toasts. All admin styling lives under .admin-shell.
 */
import './tokens.css'
import './admin.css'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Outlet, useLocation, useNavigate } from 'react-router-dom'
import api from '../api/axios.js'
import { connectRealtime, realtimeUrl } from '../api/realtime.js'
import { Dock, MoreSheet, Rail, SectionTabs } from './navigation.jsx'
import { Toast } from './overlays.jsx'
import { Button, Note } from './parts.jsx'
import SearchPalette from './SearchPalette.jsx'
import { ADMIN_PAGES, inTab } from './sections.js'
import { ShellContext } from './shell.js'
import TopBar from './TopBar.jsx'
import { useCounts } from './useCounts.js'
import { useHealth } from './useHealth.js'
import { useTheme } from './useTheme.js'
import { useToast } from './useToast.js'

export default function AdminShell() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { choice, choose, theme } = useTheme()
  const { counts, refresh } = useCounts()
  const { state: health, retry } = useHealth()
  const { toast, view } = useToast()
  const [panel, setPanel] = useState(null) // 'search' | 'more'
  const main = useRef(null)
  const visited = useRef(pathname)

  // One connection for the whole admin site; it closes when the person signs out.
  useEffect(() => connectRealtime(realtimeUrl(api.defaults?.baseURL)), [])

  // The browser tab names the open page; the public pages get their own title back on leaving.
  useEffect(() => {
    const before = document.title
    return () => { document.title = before }
  }, [])
  useEffect(() => {
    const page = ADMIN_PAGES.find((item) => inTab(item, pathname))
    document.title = page && page.to !== '/dashboard' ? `${page.label} | OroConnect admin` : 'OroConnect admin'
    if (visited.current === pathname) return
    visited.current = pathname
    document.documentElement.scrollTop = 0
    void refresh()
  }, [pathname, refresh])

  useEffect(() => {
    const shortcut = (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== 'k') return
      event.preventDefault()
      setPanel((open) => {
        if (open === 'search') return null
        // Never on top of an open form: the search would take the person away from unsaved work.
        return document.querySelector('dialog[open], [aria-modal="true"]') ? open : 'search'
      })
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [])

  const go = useCallback((to, intent) => navigate(to, intent ? { state: { intent } } : undefined), [navigate])
  const shell = useMemo(() => ({ counts, refreshCounts: refresh, toast }), [counts, refresh, toast])

  return (
    <ShellContext.Provider value={shell}>
      <div className="admin-shell" data-theme={theme}>
        <a className="adm-skip" href="#adm-main" onClick={(event) => { event.preventDefault(); main.current?.focus() }}>Skip to content</a>
        <Rail pathname={pathname} counts={counts} health={health} />
        <div className="adm-col">
          <TopBar themeChoice={choice} onTheme={choose} onSearch={() => setPanel('search')} onIntent={go} />
          <main ref={main} id="adm-main" className="adm-main" tabIndex={-1}>
            {health === 'down' || health === 'database' ? (
              <Note tone="x" icon="alert" className="adm-banner" role="alert" action={<Button variant="line" small onClick={retry}>Try again</Button>}>
                <b>{health === 'down' ? 'Can’t reach the server.' : 'The database is not answering.'}</b> What you see may be out of date, and changes may not be saved.
              </Note>
            ) : null}
            <SectionTabs pathname={pathname} counts={counts} />
            <Outlet />
          </main>
        </div>
        <Dock pathname={pathname} onMore={() => setPanel('more')} />
        {panel === 'more' ? <MoreSheet pathname={pathname} onClose={() => setPanel(null)} /> : null}
        {panel === 'search' ? <SearchPalette onClose={() => setPanel(null)} onGo={go} /> : null}
        <Toast {...view} />
      </div>
    </ShellContext.Provider>
  )
}
