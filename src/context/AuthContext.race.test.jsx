// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import api from '../api/axios.js'
import { AuthProvider } from './AuthContext.jsx'
import { useAuth } from './useAuth.jsx'
vi.mock('../api/axios.js', () => ({ default: { get: vi.fn() } }))
afterEach(() => { cleanup(); vi.clearAllMocks() })
function Probe() {
  const { user, setAuthenticatedUser, clearAuthenticatedUser } = useAuth()
  return <><span>{user?.id ?? 'guest'}</span><button onClick={() => setAuthenticatedUser({ id: 2, role: 'admin' })}>Sign in</button><button onClick={clearAuthenticatedUser}>Sign out</button></>
}
describe('authentication bootstrap races', () => {
  for (const action of ['Sign in', 'Sign out']) it(`late /me cannot override ${action}`, async () => {
    let resolve
    api.get.mockReturnValueOnce(new Promise(done => { resolve = done }))
    render(<AuthProvider><Probe /></AuthProvider>)
    fireEvent.click(screen.getByText(action))
    await act(async () => resolve({ data: { success: true, data: { user: { id: 1, role: 'admin' } } } }))
    expect(screen.getByText(action === 'Sign in' ? '2' : 'guest')).toBeTruthy()
  })
})
