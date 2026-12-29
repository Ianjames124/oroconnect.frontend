import { useEffect, useRef } from 'react'
import { onServerChange } from '../api/realtime.js'

/** Runs `task(signal)` now, then every `ms` while the tab is visible, when it becomes visible again and, with `live`, after a change on the server. */
export function usePolling(task, ms, live = false) {
  const latest = useRef(task)
  useEffect(() => { latest.current = task }, [task])

  useEffect(() => {
    const controller = new AbortController()
    let running = false
    let last = 0
    let again = false
    const run = async () => {
      if (running || document.hidden) return
      running = true
      last = Date.now()
      try { await latest.current(controller.signal) } finally { running = false }
      if (again && !controller.signal.aborted) { again = false; void run() }
    }
    // A change that arrives during a read may not be in its answer, so read once more.
    const change = () => { if (running) again = true; else void run() }
    const visible = () => { if (!document.hidden && Date.now() - last > ms / 2) void run() }
    void run()
    const timer = setInterval(run, ms)
    document.addEventListener('visibilitychange', visible)
    const unsubscribe = live ? onServerChange(change) : () => {}
    return () => {
      controller.abort()
      clearInterval(timer)
      unsubscribe()
      document.removeEventListener('visibilitychange', visible)
    }
  }, [ms, live])
}
