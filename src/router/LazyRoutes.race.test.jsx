import { act, fireEvent, render, screen } from '@testing-library/react'
import { Link, Outlet } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import Router from './Router.jsx'

const { auth, loads, gate } = vi.hoisted(() => {
  const gate = {}
  gate.promise = new Promise(resolve => { gate.open = resolve })
  return { auth: { user: null, loading: false }, loads: [], gate }
})
vi.mock('../context/useAuth.jsx', () => ({ useAuth: () => auth }))
vi.mock('../pages/Login.jsx', () => ({ default: () => <p>Login page</p> }))
vi.mock('../components/Layout.jsx', () => ({ default: () => <><Link to="/residents">Residents link</Link><Outlet /></> }))
vi.mock('../pages/Dashboard.jsx', async () => { loads.push('Dashboard'); await gate.promise; return { default: () => <p>Dashboard page</p> } })
vi.mock('../pages/Residents.jsx', () => { loads.push('Residents'); return { default: () => <p>Residents page</p> } })
// A chunk that cannot be fetched, as after a new version was published.
vi.mock('../pages/Payments.jsx', () => { throw new TypeError('Failed to fetch dynamically imported module') })
beforeEach(() => { auth.user = null; auth.loading = false })

it('does not download an administrator page for visitors, residents or while the session is being checked', async () => {
  for (const state of [{ user: null }, { user: { id: 2, role: 'resident' } }, { user: null, loading: true }]) {
    Object.assign(auth, { loading: false }, state)
    window.history.replaceState({}, '', '/dashboard')
    const view = render(<Router />)
    await act(async () => {})
    if (!auth.loading) expect(await screen.findByText('Login page')).toBeTruthy()
    view.unmount()
  }
  expect(loads).toEqual([])
})

it('shows a loading state until the page has arrived, and downloads only that page', async () => {
  auth.user = { id: 1, role: 'admin' }
  window.history.replaceState({}, '', '/dashboard')
  render(<Router />)
  expect((await screen.findByRole('status')).textContent).toContain('Loading page')
  expect(screen.getByText('Residents link')).toBeTruthy()
  await act(async () => gate.open())
  expect(await screen.findByText('Dashboard page')).toBeTruthy()
  expect(screen.queryByRole('status')).toBeNull()
  expect(loads).toEqual(['Dashboard'])
})

it('explains a page that cannot be downloaded, and other pages still open', async () => {
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
  auth.user = { id: 1, role: 'admin' }
  window.history.replaceState({}, '', '/payments')
  render(<Router />)
  expect((await screen.findByRole('alert')).textContent).toContain('could not be opened')
  expect(screen.getByRole('button', { name: 'Reload page' })).toBeTruthy()
  fireEvent.click(screen.getByText('Residents link'))
  expect(await screen.findByText('Residents page')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  quiet.mockRestore()
})
