/**
 * Live updates. The server says only that something changed ("documents", "complaints", …); whatever is on screen
 * then reads itself again through the normal requests. Without a connection the pages keep their timed refresh.
 */
const SIGNED_OUT = 4401
const GATHER_MS = 300
const listeners = new Set()
let waiting = false
let timer = 0

function flush() {
  timer = 0
  // A tab in the background catches up when it is looked at again.
  if (typeof document !== 'undefined' && document.hidden) return
  waiting = false
  for (const listener of [...listeners]) listener()
}

/** One action often sends several signals; they become one refresh. */
function changed() {
  waiting = true
  if (!timer) timer = setTimeout(flush, GATHER_MS)
}

/** Calls `listener` after something changed on the server. Returns the unsubscribe function. */
export function onServerChange(listener) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export const realtimeUrl = (apiBase) => (/^https?:\/\//.test(apiBase ?? '') ? `${apiBase.replace(/^http/, 'ws').replace(/\/+$/, '')}/realtime` : null)

/** Keeps one connection open until the returned function is called. */
export function connectRealtime(url, { Socket = globalThis.WebSocket } = {}) {
  if (!url || !Socket) return () => {}
  let stopped = false
  let socket = null
  let retry = 0
  let failures = 0
  let missed = false

  const open = () => {
    socket = new Socket(url)
    socket.onopen = () => {
      failures = 0
      if (missed) changed()
      missed = false
    }
    socket.onmessage = changed
    socket.onclose = (event) => {
      if (stopped || event.code === SIGNED_OUT) return
      missed = true
      failures += 1
      // Up to a minute apart, and not all browsers at the same moment after a server restart.
      retry = setTimeout(open, Math.min(60000, 1000 * 2 ** Math.min(failures, 6)) * (0.5 + Math.random() / 2))
    }
  }
  const visible = () => { if (!document.hidden && waiting) changed() }
  open()
  document.addEventListener('visibilitychange', visible)
  return () => {
    stopped = true
    clearTimeout(retry)
    document.removeEventListener('visibilitychange', visible)
    socket?.close()
  }
}
