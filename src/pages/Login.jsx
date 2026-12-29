/** Admin sign-in: email and password, then the code sent by email. */
import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import api from '../api/axios.js'
import Door from '../admin-ui/door/Door.jsx'
import { CodeField, DoorTitle, PasswordField } from '../admin-ui/door/DoorParts.jsx'
import Icon from '../admin-ui/Icon.jsx'
import { Button, Field, Note } from '../admin-ui/parts.jsx'
import { problem } from '../admin-ui/serverData.js'
import { useAuth } from '../context/useAuth.jsx'

export default function Login() {
  const navigate = useNavigate()
  const location = useLocation()
  const { setAuthenticatedUser } = useAuth()
  const from = location.state?.from || '/dashboard'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pendingOtp, setPendingOtp] = useState(false)
  const [otp, setOtp] = useState('')
  const [otpChallenge, setOtpChallenge] = useState(null)
  const [resendIn, setResendIn] = useState(0)
  const active = useRef(true)
  const inFlight = useRef(false)
  const request = useRef(null)
  useEffect(() => { active.current = true; return () => { active.current = false; request.current?.abort() } }, [])

  useEffect(() => {
    if (resendIn <= 0) return undefined
    const timer = window.setInterval(() => setResendIn((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [resendIn])

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (inFlight.current) return
    inFlight.current = true
    request.current = new AbortController()
    setLoading(true)
    setError('')
    setNotice('')
    try {
      const { data } = await api.post('/login', {
        email: email.trim(),
        password,
      }, { signal: request.current.signal })
      if (!active.current) return

      if (data?.success && data?.data?.otp_required === true && /^[a-f0-9]{64}$/.test(data.data.challenge_id)) {
        setOtpChallenge(data.data.challenge_id)
        setPassword('')
        setPendingOtp(true)
        setResendIn(60)
        return
      }
      setError('Sign-in could not be verified. Please start again.')
    } catch (err) {
      if (!active.current) return
      setError(problem(err))
    } finally {
      inFlight.current = false
      if (active.current) setLoading(false)
    }
  }

  const handleVerifyOtp = async (e) => {
    e.preventDefault()
    if (inFlight.current) return
    inFlight.current = true
    request.current = new AbortController()
    setLoading(true)
    setError('')
    setNotice('')
    try {
      const { data } = await api.post('/admin/auth/verify-otp', { challenge_id: otpChallenge, otp }, { signal: request.current.signal })
      if (!active.current) return
      if (!data?.success || data?.data?.user?.role !== 'admin' || data.data.user.verification_status === 'suspended') {
        setError(data?.message || 'Verification failed.')
        return
      }
      setAuthenticatedUser(data.data.user)
      navigate(from === '/login' ? '/dashboard' : from, { replace: true })
    } catch (err) {
      if (!active.current) return
      setError(problem(err))
    } finally {
      inFlight.current = false
      if (active.current) setLoading(false)
    }
  }

  const handleResendOtp = async () => {
    if (resendIn > 0 || loading) return
    if (inFlight.current) return
    inFlight.current = true
    request.current = new AbortController()
    setLoading(true)
    setError('')
    setNotice('')
    try {
      const { data } = await api.post('/admin/auth/resend-otp', { challenge_id: otpChallenge }, { signal: request.current.signal })
      if (!active.current) return
      if (!data?.success) {
        setError(data?.message || 'Could not resend the code.')
        return
      }
      setResendIn(Number(data?.data?.retry_after ?? 60))
      setNotice('A new code is on its way. Use the newest one.')
    } catch (err) {
      if (!active.current) return
      setError(problem(err))
    } finally {
      inFlight.current = false
      if (active.current) setLoading(false)
    }
  }

  /** Only leaves the code screen; a code that was sent simply expires. */
  const startOver = () => {
    if (inFlight.current) return
    setPendingOtp(false)
    setOtp('')
    setOtpChallenge(null)
    setError('')
    setNotice('')
  }

  const failure = error ? <Note tone="x" icon="alert" role="alert">{error}</Note> : null
  return (
    <Door title={pendingOtp ? 'Enter your code' : 'Sign in'}>
      {pendingOtp ? (
        <form key="code" className="adm-step" onSubmit={handleVerifyOtp}>
          <button type="button" className="adm-textlink" disabled={loading} onClick={startOver}><Icon name="left" />Back to sign in</button>
          <DoorTitle title="Enter your code">We sent six digits to the email on this account. It expires soon, so check spam if you don’t see it.</DoorTitle>
          <CodeField label="Verification code" value={otp} onChange={setOtp} disabled={loading} wrong={Boolean(error)} />
          {failure}
          {notice ? <Note role="status">{notice}</Note> : null}
          <Button type="submit" busy={loading} disabled={otp.length !== 6}>{loading ? 'One moment…' : 'Verify and continue'}</Button>
          <button type="button" className="adm-textlink" disabled={loading || resendIn > 0} onClick={() => void handleResendOtp()}>
            {resendIn > 0 ? `Send a new code in ${resendIn}s` : 'Send a new code'}
          </button>
        </form>
      ) : (
        <form key="password" className="adm-step" onSubmit={handleSubmit}>
          <DoorTitle title="Sign in">For barangay staff only. We’ll email you a code after this step.</DoorTitle>
          <Field label="Email">{(props) => <input {...props} type="email" required autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} disabled={loading} />}</Field>
          <PasswordField label="Password" required autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} disabled={loading} />
          {failure}
          <Button type="submit" busy={loading}>{loading ? 'Signing in…' : 'Sign in'}</Button>
          <Link to="/forgot-password" className="adm-textlink">Forgot password?</Link>
        </form>
      )}
      <p className="adm-gatefoot">Every sign-in is written to the activity log.</p>
    </Door>
  )
}
