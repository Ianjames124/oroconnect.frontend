// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useSource } from '../admin-ui/useSource.js'
import { connectRealtime, onServerChange, realtimeUrl } from './realtime.js'

let sockets, stop
class Socket { constructor(url) { this.url = url; sockets.push(this) } close() { this.closed = true } }
beforeEach(() => { sockets = []; vi.useFakeTimers({ shouldAdvanceTime: true }) })
afterEach(() => { stop?.(); stop = undefined; vi.useRealTimers() })

it('uses the address of the API, and nothing when it is unknown', () => {
  expect(realtimeUrl('http://localhost:3000')).toBe('ws://localhost:3000/realtime')
  expect(realtimeUrl('https://api.example.invalid/')).toBe('wss://api.example.invalid/realtime')
  expect(realtimeUrl(undefined)).toBeNull()
})

it('reads what is on screen again after a signal, without hiding it, and once for several signals', async () => {
  let value = 'before'
  const load = vi.fn(() => Promise.resolve(value))
  const { result } = renderHook(() => useSource(load))
  await waitFor(() => expect(result.current.data).toBe('before'))
  stop = connectRealtime('ws://x/realtime', { Socket })
  sockets[0].onopen()
  value = 'after'
  sockets[0].onmessage(); sockets[0].onmessage()
  await act(() => vi.advanceTimersByTimeAsync(400))
  expect(load).toHaveBeenCalledTimes(2)
  expect(result.current).toMatchObject({ data: 'after', busy: false })
})

it('connects again after a loss and catches up, but stops when signed out', async () => {
  const seen = vi.fn(); const off = onServerChange(seen)
  stop = connectRealtime('ws://x/realtime', { Socket })
  sockets[0].onopen(); sockets[0].onclose({ code: 1006 })
  await vi.advanceTimersByTimeAsync(2100); expect(sockets).toHaveLength(2)
  sockets[1].onopen(); await vi.advanceTimersByTimeAsync(400); expect(seen).toHaveBeenCalledTimes(1)
  sockets[1].onclose({ code: 4401 }); await vi.advanceTimersByTimeAsync(120000); expect(sockets).toHaveLength(2)
  off()
})
