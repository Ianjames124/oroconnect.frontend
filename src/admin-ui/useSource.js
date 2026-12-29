import { useCallback, useEffect, useRef, useState } from 'react'
import { onServerChange } from '../api/realtime.js'
import { problem } from './serverData.js'

const REFRESH_MS = 300000

/**
 * One independent piece of a page: { data, error, busy, reload }.
 * `load(signal)` returns a promise and must be stable (useCallback); a new one loads again.
 * A failed load clears the data, so old or missing numbers are never passed off as current.
 * The quiet refresh, after a change on the server and every five minutes, keeps what is shown when it fails; the shell reports outages.
 * Pass `false` for things that do not change, such as a photo.
 */
export function useSource(load, refresh = true) {
  const [state, setState] = useState({ load, data: null, error: '', busy: true })
  const current = useRef(null)

  const run = useCallback((quiet) => {
    current.current?.abort()
    const controller = new AbortController()
    current.current = controller
    return load(controller.signal).then((data) => {
      if (!controller.signal.aborted) setState({ load, data, error: '', busy: false })
    }, (error) => {
      if (controller.signal.aborted) return
      const message = problem(error)
      setState((before) => (quiet && before.load === load && before.data ? { ...before, busy: false } : { load, data: null, error: message, busy: false }))
    })
  }, [load])

  useEffect(() => {
    void run(false)
    const timer = refresh ? setInterval(() => { if (!document.hidden) void run(true) }, REFRESH_MS) : 0
    const unsubscribe = refresh ? onServerChange(() => { void run(true) }) : () => {}
    return () => {
      clearInterval(timer)
      unsubscribe()
      current.current?.abort()
    }
  }, [run, refresh])

  const reload = useCallback(() => {
    setState((before) => ({ ...before, error: '', busy: true }))
    return run(false)
  }, [run])

  const { data, error, busy } = state
  return state.load === load ? { data, error, busy, reload } : { data, error: '', busy: true, reload }
}
