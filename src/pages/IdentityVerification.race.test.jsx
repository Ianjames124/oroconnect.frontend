import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import { ShellContext } from '../admin-ui/shell.js'
import { took } from '../admin/verification/verificationData.js'
import IdentityVerification from './IdentityVerification.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn() } }))
vi.mock('../api/axios.js', () => ({ default: api }))

const ok = (data) => Promise.resolve({ data: { success: true, message: 'OK', data } })
const ago = (hours) => new Date(Date.now() - hours * 3600000).toISOString()
const check = (id, verification_status, more = {}) => ({
  id, verification_status, submitted_name: `Synthetic Person ${id}`, government_id_type: 'national_id', created_at: ago(400), reviewed_at: null, approval_turnaround_minutes: null, ...more,
})
let rows, fail
beforeEach(() => {
  fail = false
  rows = [
    check(1, 'manually_approved', { reviewed_at: ago(0), approval_turnaround_minutes: 20 }), check(2, 'manually_rejected', { reviewed_at: ago(0), approval_turnaround_minutes: 30 }),
    check(3, 'manually_approved', { reviewed_at: ago(48), approval_turnaround_minutes: 9000 }), check(4, 'verified', { reviewed_at: ago(48), approval_turnaround_minutes: 0 }),
    check(5, 'auto_approved', { created_at: ago(72), government_id_type: null }), check(6, 'manually_approved', { reviewed_at: ago(24 * 20), approval_turnaround_minutes: 5 }),
    check(7, 'pending', { created_at: ago(2) }), check(8, 'under_review', { created_at: ago(30), government_id_type: 'postal_id' }),
  ]
  api.get.mockReset().mockImplementation((path, { params } = {}) => (fail ? Promise.reject(Object.assign(new Error('x'), { isAxiosError: true }))
    : path === '/face/queue' ? ok({ items: rows.slice((params.page - 1) * params.page_size, params.page * params.page_size), total: rows.length })
      : Promise.reject(new Error(`Unexpected ${path}`))))
})
const show = () => render(<ShellContext.Provider value={{ toast: vi.fn() }}><MemoryRouter><IdentityVerification /></MemoryRouter></ShellContext.Provider>)
const stat = (label) => screen.getByText(label, { selector: 'dt' }).nextSibling.textContent
const bar = (label) => Number(screen.getByText(label, { selector: '.adm-bars span' }).closest('li').querySelector('b').textContent)

it('counts decisions by when they were made, and who made them', async () => {
  show()
  await screen.findByText('Decisions per day', { selector: 'h2' })
  expect([stat('typical time to decide by hand'), stat('decided'), stat('still waiting'), stat('approved today'), stat('rejected today')]).toEqual(['30 min', '5', '2', '1', '1'])
  expect([bar('Staff'), bar('Verification code'), bar('Name match only')]).toEqual([3, 1, 1])
  expect([bar('Under 6 hours'), bar('6 to 24 hours'), bar('More than a day')]).toEqual([1, 0, 1])
  expect([bar('Approved'), bar('Pending')]).toEqual([3, 1])
  expect(screen.queryByText('Synthetic Person 6')).toBeNull()
  fireEvent.change(screen.getByLabelText('Period'), { target: { value: '30' } })
  expect(await screen.findByText('Synthetic Person 6')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Check IDs' }).getAttribute('href')).toBe('/verification-queue')
})

it('opens the ID check behind a decision', async () => {
  show()
  fireEvent.click(await screen.findByRole('button', { name: 'Open the ID check of Synthetic Person 1' }))
  expect(within(screen.getByRole('dialog')).getByText('ID check')).toBeTruthy()
  await waitFor(() => expect(api.get.mock.calls.some(([path]) => path === '/face/detail/1')).toBe(true))
})

it('keeps a failure, nothing at all and a quiet period apart', async () => {
  fail = true
  const { unmount } = show()
  expect(await screen.findByText('Verification results could not be loaded')).toBeTruthy()
  expect(screen.queryByText('No ID checks yet')).toBeNull()
  fail = false
  rows = []
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByText('No ID checks yet')).toBeTruthy()
  unmount()
  rows = [check(6, 'manually_approved', { reviewed_at: ago(24 * 100), created_at: ago(24 * 101) })]
  show()
  expect(await screen.findByText('No decisions in this period')).toBeTruthy()
  expect(stat('typical time to decide by hand')).toBe('–')
})

it('writes how long a decision took', () => {
  expect([took(null), took(0), took(20), took(60), took(95), took(4320)]).toEqual(['', 'Under 1 min', '20 min', '1 h', '1 h 35 min', '3 days'])
})
