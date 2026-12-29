/** Resetting a forgotten admin password: email, code, new password. It never signs anyone in. */
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import api from '../api/axios.js'
import Door from '../admin-ui/door/Door.jsx'
import { CodeField, DoorTitle, PasswordField } from '../admin-ui/door/DoorParts.jsx'
import Icon from '../admin-ui/Icon.jsx'
import { Button, Field, Note } from '../admin-ui/parts.jsx'
import { problem } from '../admin-ui/serverData.js'
import { validNewPassword } from '../utils/passwordPolicy.js'

const GENERIC = 'If that email has an admin account, a six-digit code is on its way. Look in spam if it doesn’t arrive.'

export default function PasswordRecovery() {
  const navigate=useNavigate()
  const [stage,setStage]=useState('email')
  const [email,setEmail]=useState('')
  const [challengeId,setChallengeId]=useState('')
  const [otp,setOtp]=useState('')
  const [resetToken,setResetToken]=useState('')
  const [password,setPassword]=useState('')
  const [confirmation,setConfirmation]=useState('')
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [resendIn,setResendIn]=useState(0)
  const action=useRef({active:false,busy:false,generation:0})

  useEffect(()=>{
    const lifetime=action.current
    lifetime.active=true;lifetime.generation++
    return ()=>{lifetime.active=false;lifetime.busy=false;lifetime.generation++}
  },[])

  const beginAction=()=>{
    const lifetime=action.current
    if(!lifetime.active||lifetime.busy)return null
    lifetime.busy=true
    const generation=lifetime.generation
    return ()=>lifetime.active&&lifetime.generation===generation
  }

  useEffect(()=>{
    if(resendIn<=0)return undefined
    const timer=window.setTimeout(()=>setResendIn(value=>Math.max(0,value-1)),1000)
    return ()=>window.clearTimeout(timer)
  },[resendIn])

  const request=async(event)=>{
    event?.preventDefault()
    if(!email.trim()){setError('Enter your email address.');return}
    const current=beginAction();if(!current)return
    setBusy(true);setError('');setNotice('')
    try{
      const {data}=await api.post('/password/recovery/request',{email:email.trim()})
      if(!current())return
      const id=data?.data?.challenge_id
      if(!data?.success||typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))throw new Error(data?.message||'Password recovery is unavailable.')
      setChallengeId(id);setOtp('');setStage('otp');setResendIn(60);setNotice(GENERIC)
    }catch(e){if(current())setError(problem(e))}
    finally{if(current()){action.current.busy=false;setBusy(false)}}
  }

  const verify=async(event)=>{
    event.preventDefault()
    const current=beginAction();if(!current)return
    setBusy(true);setError('');setNotice('')
    try{
      const {data}=await api.post('/password/recovery/verify',{challenge_id:challengeId,otp})
      if(!current())return
      const token=data?.data?.reset_token
      if(!data?.success||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))throw new Error(data?.message||'The code could not be verified.')
      setResetToken(token);setOtp('');setStage('password')
    }catch(e){if(current())setError(problem(e))}
    finally{if(current()){action.current.busy=false;setBusy(false)}}
  }

  const complete=async(event)=>{
    event.preventDefault()
    if(!validNewPassword(password)){setError('Use 10 to 72 characters. Accented letters and emoji count as more than one.');return}
    if(password!==confirmation){setError('The two passwords are not the same.');return}
    const current=beginAction();if(!current)return
    setBusy(true);setError('');setNotice('')
    try{
      const {data}=await api.post('/password/recovery/complete',{challenge_id:challengeId,reset_token:resetToken,password,password_confirmation:confirmation})
      if(!current())return
      if(!data?.success)throw new Error(data?.message||'Password update was not confirmed.')
      setPassword('');setConfirmation('');setResetToken('');setStage('done')
    }catch(e){if(current())setError(problem(e))}
    finally{if(current()){action.current.busy=false;setBusy(false)}}
  }

  const failure=error?<Note tone="x" icon="alert" role="alert">{error}</Note>:null
  const back=<Link to="/login" className="adm-textlink"><Icon name="left" />Back to sign in</Link>
  return (
    <Door title="Reset your password">
      {stage === 'email' ? (
        <form key="email" className="adm-step" onSubmit={request}>
          {back}
          <DoorTitle title="Reset your password">Enter the email on your admin account and we’ll send a code.</DoorTitle>
          <Field label="Email address">{(props) => <input {...props} type="email" autoComplete="email" maxLength={150} required disabled={busy} value={email} onChange={(event) => setEmail(event.target.value)} />}</Field>
          {failure}
          <Button type="submit" busy={busy}>{busy ? 'Sending…' : 'Send recovery instructions'}</Button>
        </form>
      ) : stage === 'otp' ? (
        <form key="otp" className="adm-step" onSubmit={verify}>
          {back}
          <DoorTitle title="Check your email">Enter the six digits sent to {email.trim()}.</DoorTitle>
          {notice ? <Note role="status">{notice}</Note> : null}
          <CodeField label="Recovery code" value={otp} onChange={setOtp} disabled={busy} wrong={Boolean(error)} />
          {failure}
          <Button type="submit" busy={busy} disabled={otp.length !== 6}>{busy ? 'One moment…' : 'Verify code'}</Button>
          <button type="button" className="adm-textlink" disabled={busy || resendIn > 0} onClick={() => void request()}>
            {resendIn > 0 ? `Send a new code in ${resendIn}s` : 'Send a new code'}
          </button>
        </form>
      ) : stage === 'password' ? (
        <form key="password" className="adm-step" onSubmit={complete}>
          {back}
          <DoorTitle title="Choose a new password">This signs the account out everywhere.</DoorTitle>
          <PasswordField label="New password" help="At least 10 characters." autoComplete="new-password" minLength={10} required autoFocus disabled={busy} value={password} onChange={(event) => setPassword(event.target.value)} />
          <PasswordField label="Confirm password" autoComplete="new-password" minLength={10} required disabled={busy} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
          {failure}
          <Button type="submit" busy={busy}>{busy ? 'Saving…' : 'Update password'}</Button>
        </form>
      ) : (
        <div key="done" className="adm-step" role="status">
          <span className="adm-tick"><Icon name="check" /></span>
          <DoorTitle title="Password updated">You are not signed in yet. Sign in with your new password.</DoorTitle>
          <Button autoFocus onClick={() => navigate('/login', { replace: true })}>Back to sign in</Button>
        </div>
      )}
    </Door>
  )
}
