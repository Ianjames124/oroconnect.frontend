import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import VerificationCodePanel from './VerificationCodePanel.jsx'

const { api } = vi.hoisted(() => ({ api: { get: vi.fn(), post: vi.fn() } }))
vi.mock('../../api/axios.js', () => ({ default: api }))

const none = { resident_id: 7, status: { state: 'none' }, can_issue: true, cannot_issue_reason: null, birthdate_missing: false }
const active = { ...none, status: { state: 'active', expires_at: '2030-01-15T00:00:00Z' } }
const SYNTHETIC_CODE = 'ABCD-EFGH-JK'
const issuedBody = { data: { success: true, data: { code: SYNTHETIC_CODE, resident_name: 'Synthetic Resident', expires_at: '2030-01-15T00:00:00Z' } } }

beforeEach(() => { api.get.mockReset(); api.post.mockReset() })
afterEach(cleanup)

describe('verification code panel', () => {
  it('keeps showing the code when the status cannot be read again afterwards', async () => {
    api.get.mockResolvedValueOnce({ data: { success: true, data: none } }).mockRejectedValue(new Error('Synthetic failure'))
    api.post.mockResolvedValue(issuedBody)
    render(<VerificationCodePanel residentId={7} />)
    const button = await screen.findByRole('button', { name: 'Give a code' })
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(button)
    expect(await screen.findByText('The code could not be loaded')).toBeTruthy()
    expect(screen.getByTestId('issued-code').textContent).toBe(SYNTHETIC_CODE)
  })

  it('cannot issue until the in-person ID check is confirmed, then shows the code once', async () => {
    api.get.mockResolvedValueOnce({ data: { success: true, data: none } }).mockResolvedValue({ data: { success: true, data: active } })
    api.post.mockResolvedValue(issuedBody)
    render(<VerificationCodePanel residentId={7} />)
    const button = await screen.findByRole('button', { name: 'Give a code' })
    expect(button.disabled).toBe(true)
    fireEvent.click(screen.getByRole('checkbox'))
    expect(button.disabled).toBe(false)
    fireEvent.click(button)
    expect((await screen.findByTestId('issued-code')).textContent).toBe(SYNTHETIC_CODE)
    expect(api.post).toHaveBeenCalledWith('/admin/residents/7/verification-code', { id_checked_in_person: true, replace: false })
    expect(screen.getByText(/It cannot be shown again/)).toBeTruthy()
    // The status refresh after issuing never carries the code, and the panel does not keep it in storage.
    expect(JSON.stringify(Object.entries(localStorage))).not.toContain(SYNTHETIC_CODE)
    expect(JSON.stringify(Object.entries(sessionStorage))).not.toContain(SYNTHETIC_CODE)
  })

  it('a record without a birthdate needs its own acknowledgment before a code can be issued', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: { ...none, birthdate_missing: true } } })
    api.post.mockResolvedValue(issuedBody)
    render(<VerificationCodePanel residentId={7} />)
    const button = await screen.findByRole('button', { name: 'Give a code' })
    expect(screen.getByText(/This record has no birth date/)).toBeTruthy()
    const [idBox, ackBox] = screen.getAllByRole('checkbox')
    fireEvent.click(idBox)
    expect(button.disabled).toBe(true)
    fireEvent.click(ackBox)
    expect(button.disabled).toBe(false)
    fireEvent.click(button)
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/residents/7/verification-code', { id_checked_in_person: true, replace: false, birthdate_warning_acknowledged: true }))
  })

  it('an active code is replaced explicitly and revoked only after a second click', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: active } })
    api.post.mockResolvedValue({ data: { success: true, data: {} } })
    render(<VerificationCodePanel residentId={7} />)
    expect((await screen.findByTestId('code-state')).textContent).toMatch(/Active/)
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Replace code' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/residents/7/verification-code', { id_checked_in_person: true, replace: true }))
    api.post.mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Cancel code' }))
    expect(api.post).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Yes, cancel the code' }))
    await waitFor(() => expect(api.post).toHaveBeenCalledWith('/admin/residents/7/verification-code/revoke', {}))
  })

  it('explains why a linked record cannot be given a code', async () => {
    api.get.mockResolvedValue({ data: { success: true, data: { ...none, status: { state: 'used' }, can_issue: false, cannot_issue_reason: 'This masterlist record is already linked to an account.' } } })
    render(<VerificationCodePanel residentId={7} />)
    expect(await screen.findByText(/already linked to an account/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Give a code' })).toBeNull()
  })
})
