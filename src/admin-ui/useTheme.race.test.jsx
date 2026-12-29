// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useTheme } from './useTheme.js'

const KEY = 'oroconnect_admin_theme'
let device

function Probe() {
  const { choice, choose, theme } = useTheme()
  return <button type="button" onClick={() => choose('light')}>{`${choice}:${theme}`}</button>
}

beforeEach(() => {
  window.localStorage.clear()
  const listeners = new Set()
  device = { matches: true, addEventListener: (_, fn) => listeners.add(fn), removeEventListener: (_, fn) => listeners.delete(fn) }
  device.turn = (dark) => { device.matches = dark; listeners.forEach((fn) => fn({ matches: dark })) }
  vi.stubGlobal('matchMedia', () => device)
})
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('admin theme', () => {
  it('follows the device until someone chooses', () => {
    render(<Probe />)
    expect(screen.getByRole('button').textContent).toBe('device:dark')
    act(() => device.turn(false))
    expect(screen.getByRole('button').textContent).toBe('device:light')
  })

  it('keeps the chosen theme whatever the device does', () => {
    render(<Probe />)
    fireEvent.click(screen.getByRole('button'))
    expect(screen.getByRole('button').textContent).toBe('light:light')
    expect(window.localStorage.getItem(KEY)).toBe('light')
    cleanup()
    render(<Probe />)
    expect(screen.getByRole('button').textContent).toBe('light:light')
  })

  it('ignores a saved value it does not know', () => {
    window.localStorage.setItem(KEY, 'purple')
    render(<Probe />)
    expect(screen.getByRole('button').textContent).toBe('device:dark')
  })
})
