import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { ShellContext } from '../admin-ui/shell.js'
import LinkedAccounts from './LinkedAccounts.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../api/axios.js', () => ({ default: api }))
const ok = (data) => Promise.resolve({ data: { success: true, data } })
const resident = (n) => ({ id: n, user_id: 100 + n, display_name: `Linked ${n}`, account_email: `linked${n}@synthetic.invalid`, purok: '2', masterlist_status: 'active', verification_status: 'verified' })
let residents, accounts, toast
beforeEach(() => {
  residents = () => ok({ residents: [resident(1), resident(2)], total: 2 })
  accounts = () => ok({ accounts: [
    { user_id: 102, name: 'Linked 2', email: 'linked2@synthetic.invalid', verification_status: 'verified', resident_id: 2, verification_log_id: 72, approved_at: '2026-12-01T00:00:00Z' },
    { user_id: 109, name: 'Released', email: 'released@synthetic.invalid', verification_status: 'suspended', resident_id: null, verification_log_id: 79, approved_at: '2026-12-01T00:00:00Z' },
  ] })
  toast = vi.fn()
  api.post.mockReset().mockImplementation(() => ok({}))
  api.get.mockReset().mockImplementation((path) => (path === '/residents' ? residents() : path === '/admin/auto-approvals' ? accounts() : Promise.reject(new Error('Unexpected request'))))
  render(<MemoryRouter><ShellContext.Provider value={{ counts: {}, refreshCounts: vi.fn(), toast }}><LinkedAccounts /></ShellContext.Provider></MemoryRouter>)
})

it('lists each login with its resident, and offers actions only for automatic approvals', async () => {
  const table = within(await screen.findByRole('table'))
  expect(api.get).toHaveBeenCalledWith('/residents', expect.objectContaining({ params: { linked: true, page: 1, page_size: 100 } }))
  expect(table.getByText('linked1@synthetic.invalid')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Suspend Linked 1' })).toBeNull()
  expect(await screen.findByText('released@synthetic.invalid')).toBeTruthy()
  fireEvent.change(screen.getByRole('searchbox', { name: 'Search email or resident' }), { target: { value: 'linked2@' } })
  expect(screen.getByText('1 to 1 of 1')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Suspend Linked 2' }))
  const ask = within(screen.getByRole('dialog'))
  fireEvent.change(ask.getByRole('textbox'), { target: { value: 'Disputed' } })
  fireEvent.click(ask.getByRole('button', { name: 'Suspend' }))
  await waitFor(() => expect(api.post).toHaveBeenCalledExactlyOnceWith('/admin/auto-approval/suspend', { user_id: 102, reason: 'Disputed' }))
})

it('says so when a list fails, and never shows a failure as no accounts', async () => {
  await screen.findByRole('table')
  accounts = () => Promise.reject(new Error('Synthetic approvals failure'))
  fireEvent.click(await screen.findByRole('button', { name: 'Suspend Linked 2' }))
  const ask = within(screen.getByRole('dialog'))
  residents = () => Promise.reject(new Error('Synthetic residents failure'))
  fireEvent.change(ask.getByRole('textbox'), { target: { value: 'Disputed' } })
  fireEvent.click(ask.getByRole('button', { name: 'Suspend' }))
  expect(await screen.findByText(/Synthetic approvals failure/)).toBeTruthy()
  expect(await screen.findByText('Linked accounts could not be loaded')).toBeTruthy()
  expect(screen.queryByText('No linked accounts')).toBeNull()
})
