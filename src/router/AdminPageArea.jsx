/**
 * The content area of the administrator layout. Each page is downloaded the first
 * time it is opened; until then this shows a loading state, and if the download or
 * the page itself fails, a message instead of a blank screen. The navigation stays
 * usable throughout.
 */
import { Component, Suspense, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { IntentContext } from '../admin-ui/intent.js'

/** `bare`: around the admin frame itself, where the admin styles may not have arrived. */
export class PageErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    // A failed download is remembered by the browser module loader, and after a new
    // version is published the old file no longer exists, so only a reload can help.
    return (
      <div className={this.props.bare ? 'mx-auto max-w-md space-y-3 px-4 py-24 text-center text-navy-900' : 'adm-state'} role="alert">
        <b>This page could not be opened</b>
        <p>Check the internet connection, then reload the page.</p>
        <button type="button" className={this.props.bare ? 'oc-btn-primary px-4 py-2' : 'adm-btn adm-btn-soft'} onClick={() => window.location.reload()}>Reload page</button>
      </div>
    )
  }
}

export default function AdminPageArea() {
  const { pathname, key, state } = useLocation()
  const intent = state?.intent ?? null

  // An intent is used once: forget it in the browser's history, so that reloading or going back
  // does not open the same form again. The page already received it.
  useEffect(() => {
    if (intent) window.history.replaceState({ ...window.history.state, usr: null }, '')
  }, [intent])

  // Keyed by path: opening another page leaves an error behind and shows its own loading state.
  // A new intent also starts the page afresh, for example "Walk-in request" while on that page.
  return (
    <PageErrorBoundary key={intent ? `${pathname} ${key}` : pathname}>
      <Suspense
        fallback={
          <div role="status" className="adm-state"><span className="adm-spin" aria-hidden="true" /><p>Loading page…</p></div>
        }
      >
        <IntentContext.Provider value={intent}>
          <Outlet />
        </IntentContext.Provider>
      </Suspense>
    </PageErrorBoundary>
  )
}
