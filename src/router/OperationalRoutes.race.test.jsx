import { render, screen } from '@testing-library/react'
import { Outlet } from 'react-router-dom'
import { beforeAll, expect, it, vi } from 'vitest'
import { ADMIN_PAGES } from '../admin-ui/sections.js'

vi.mock('../context/useAuth.jsx', () => ({ useAuth: () => ({ user: { id: 1, role: 'admin' }, loading: false }) }))
vi.mock('../components/Layout.jsx', () => ({ default: () => <Outlet /> }))
let Router
beforeAll(async () => {
  // Real route table and authorization guard; only leaf pages are substituted.
  for (const name of ['Login', 'PasswordRecovery', 'Dashboard', 'Documents', 'DocumentTypes', 'Residents', 'LinkedAccounts',
    'Appointments', 'AppointmentSettings', 'AppointmentAnnouncements', 'BarangayOfficials', 'Announcements',
    'Complaints', 'IdentityVerification', 'VerificationQueuePage', 'ScheduledNotifications', 'ActivityLogs',
    'Payments', 'LandingPage', 'DownloadPage']) {
    vi.doMock(`../pages/${name}.jsx`, () => ({ default: () => <p>{name} page</p> }))
  }
  vi.doMock('../admin/notifications/NotificationAnalytics.jsx', () => ({ default: () => null }))
  vi.doMock('../admin/ocr/OcrAnalytics.jsx', () => ({ default: () => null }))
  Router = (await import('./Router.jsx')).default
})

it('an administrator cannot reach the removed DEMO page by its former URL', async () => {
  window.history.replaceState({}, '', '/demo-accounts')
  render(<Router />)
  expect(await screen.findByText('Login page')).toBeTruthy()
  expect(window.location.pathname).toBe('/login')
  expect(ADMIN_PAGES.some(item => /demo/i.test(item.to))).toBe(false)
})

it('the legitimate administrator dashboard route remains available', async () => {
  window.history.replaceState({}, '', '/dashboard')
  render(<Router />)
  expect(await screen.findByText('Dashboard page')).toBeTruthy()
})

it('the former pricing address leads to Types and fees', async () => {
  window.history.replaceState({}, '', '/document-pricing')
  render(<Router />)
  expect(await screen.findByText('DocumentTypes page')).toBeTruthy()
  expect(window.location.pathname).toBe('/document-types')
})
