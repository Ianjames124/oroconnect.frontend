// @vitest-environment jsdom
// The admin sign-in OTP step, against the response the API actually returns.
//
// The backend answers a password-correct admin login with
// `{ success: true, data: { otp_required: true, challenge_id, masked_email } }`
// (authController.login) and requires `challenge_id` on both /admin/auth/verify-otp
// and /admin/auth/resend-otp (adminOtpSchema, resendOtpSchema).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import api from '../api/axios.js'
import Login from './Login.jsx'

vi.mock('../api/axios.js', () => ({ default: { post: vi.fn() } }))
vi.mock('../context/useAuth.jsx', () => ({ useAuth: () => ({ setAuthenticatedUser: vi.fn() }) }))

const otpChallenge = {
  data: {
    success: true,
    message: 'Enter the code sent to your email address to finish signing in.',
    data: { otp_required: true, challenge_id: 'a'.repeat(64), masked_email: 'c***@gmail.com' },
  },
}

async function signIn() {
  render(<MemoryRouter><Login /></MemoryRouter>)
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'admin@example.com' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'Tin123456*' } })
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /Sign In/i }))
  })
}

describe('admin sign-in OTP step', () => {
  beforeEach(() => api.post.mockReset())
  afterEach(() => cleanup())

  it('refuses a legacy user-id response without a bound challenge', async () => {
    api.post.mockResolvedValueOnce({ data: { success: true, data: { otp_required: true, user_id: 1 } } })
    await signIn()
    expect(screen.queryByLabelText('Verification code')).toBeNull()
    expect(screen.getByText(/Sign-in could not be verified/)).toBeTruthy()
  })

  it('dispatches only one pending password request and aborts it on unmount', async () => {
    api.post.mockReturnValueOnce(new Promise(() => {}))
    await signIn()
    const form = screen.getByLabelText('Email').closest('form')
    act(() => { fireEvent.submit(form); fireEvent.submit(form) })
    expect(api.post).toHaveBeenCalledTimes(1)
    const signal = api.post.mock.calls[0][2].signal
    cleanup()
    expect(signal.aborted).toBe(true)
  })

  it('shows the verification form when the API reports otp_required', async () => {
    api.post.mockResolvedValueOnce(otpChallenge)
    await signIn()
    expect(screen.queryByLabelText('Verification code')).toBeTruthy()
  })

  it('does not surface the challenge message as an error', async () => {
    api.post.mockResolvedValueOnce(otpChallenge)
    await signIn()
    expect(screen.queryByText(/finish signing in/i)).toBeNull()
  })

  it('sends challenge_id with the code, as the API requires', async () => {
    api.post.mockResolvedValueOnce(otpChallenge)
    await signIn()
    api.post.mockResolvedValueOnce({
      data: { success: true, message: 'Signed in.', data: { user: { id: 1, role: 'admin' } } },
    })
    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '123456' } })
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Verify and continue/i }))
    })
    expect(api.post).toHaveBeenLastCalledWith('/admin/auth/verify-otp', { challenge_id: 'a'.repeat(64), otp: '123456' }, expect.objectContaining({ signal: expect.any(AbortSignal) }))
  })

  it('holds resend behind a cooldown, then sends challenge_id as the API requires', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      api.post.mockResolvedValueOnce(otpChallenge)
      await signIn()
      // Resend is deliberately gated for 60s after a code is issued, so the
      // button is a countdown first and only then a working control.
      expect(screen.getByRole('button', { name: /Send a new code in \d+s/ })).toBeTruthy()
      await act(async () => {
        vi.advanceTimersByTime(61_000)
      })
      api.post.mockResolvedValueOnce({ data: { success: true, message: 'A new code was sent.', data: { sent: true } } })
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: 'Send a new code' }))
      })
      expect(api.post).toHaveBeenLastCalledWith('/admin/auth/resend-otp', { challenge_id: 'a'.repeat(64) }, expect.objectContaining({ signal: expect.any(AbortSignal) }))
      expect(screen.getByText(/A new code is on its way/)).toBeTruthy()
    } finally {
      vi.useRealTimers()
    }
  })

  it('takes only digits, and clears the password and the code when going back', async () => {
    api.post.mockResolvedValueOnce(otpChallenge)
    await signIn()
    const code = screen.getByLabelText('Verification code')
    expect(document.activeElement).toBe(code)
    expect(screen.getByRole('button', { name: 'Verify and continue' }).disabled).toBe(true)
    fireEvent.change(code, { target: { value: '12 34-56 7' } })
    expect(code.value).toBe('123456')
    fireEvent.click(screen.getByRole('button', { name: 'Back to sign in' }))
    expect(screen.getByLabelText('Email').value).toBe('admin@example.com')
    expect(screen.getByLabelText('Password').value).toBe('')
    expect(screen.queryByLabelText('Verification code')).toBeNull()
    expect(api.post).toHaveBeenCalledTimes(1)
  })

  it('keeps the code screen after a wrong code and shows the server’s words', async () => {
    api.post.mockResolvedValueOnce(otpChallenge)
    await signIn()
    api.post.mockRejectedValueOnce({ isAxiosError: true, response: { status: 401, data: { success: false, message: 'That code is not right.' } } })
    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '000000' } })
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Verify and continue' })) })
    expect(screen.getByRole('alert').textContent).toBe('That code is not right.')
    expect(screen.getByLabelText('Verification code').getAttribute('aria-invalid')).toBe('true')
  })

  it('shows and hides the password, and explains when the server cannot be reached', async () => {
    api.post.mockRejectedValueOnce({ isAxiosError: true, message: 'Network Error' })
    await signIn()
    expect(screen.getByRole('alert').textContent).toMatch(/server did not answer/)
    const password = screen.getByLabelText('Password')
    expect([password.type, password.value]).toEqual(['password', 'Tin123456*'])
    fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
    expect(password.type).toBe('text')
    fireEvent.click(screen.getByRole('button', { name: 'Hide password' }))
    expect(password.type).toBe('password')
  })
})
