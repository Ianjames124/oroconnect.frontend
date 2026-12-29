// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import api from '../api/axios.js'
import PasswordRecovery from './PasswordRecovery.jsx'
import Login from './Login.jsx'

vi.mock('../api/axios.js',()=>({default:{post:vi.fn()}}))
vi.mock('../context/useAuth.jsx',()=>({useAuth:()=>({setAuthenticatedUser:vi.fn()})}))

describe('admin password recovery',()=>{
  beforeEach(()=>{api.post.mockReset()})
  afterEach(()=>cleanup())

  it('opens recovery from the existing login link without authenticating',async()=>{
    render(<MemoryRouter initialEntries={['/login']}><Routes>
      <Route path="/login" element={<Login/>}/>
      <Route path="/forgot-password" element={<PasswordRecovery/>}/>
    </Routes></MemoryRouter>)
    fireEvent.click(screen.getByRole('link',{name:'Forgot password?'}))
    await screen.findByRole('heading',{name:'Reset your password'})
    expect(screen.getByLabelText('Email address')).toBeTruthy()
    expect(api.post).not.toHaveBeenCalled()
  })

  it('keeps the challenge id as a string and shows a generic address response',async()=>{
    const challenge='0123456789abcdef0123456789abcdef'
    api.post.mockResolvedValueOnce({data:{success:true,message:'generic',data:{challenge_id:challenge}}})
    render(<MemoryRouter><PasswordRecovery/></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('Email address'),{target:{value:'admin@example.test'}})
    fireEvent.click(screen.getByRole('button',{name:'Send recovery instructions'}))
    await screen.findByText(/^If that email has an admin account, a six-digit code is on its way/)
    expect(api.post).toHaveBeenCalledWith('/password/recovery/request',{email:'admin@example.test'})
    fireEvent.change(screen.getByLabelText('Recovery code'),{target:{value:'123456'}})
    api.post.mockResolvedValueOnce({data:{success:true,data:{reset_token:'f'.repeat(64)}}})
    fireEvent.click(screen.getByRole('button',{name:'Verify code'}))
    await screen.findByLabelText('New password')
    expect(api.post).toHaveBeenLastCalledWith('/password/recovery/verify',{challenge_id:challenge,otp:'123456'})
  })

  it('completes only after server acknowledgement and does not submit login',async()=>{
    const challenge='abcdef0123456789abcdef0123456789'
    api.post
      .mockResolvedValueOnce({data:{success:true,data:{challenge_id:challenge}}})
      .mockResolvedValueOnce({data:{success:true,data:{reset_token:'a'.repeat(64)}}})
      .mockResolvedValueOnce({data:{success:true,message:'Password updated.'}})
    render(<MemoryRouter><PasswordRecovery/></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('Email address'),{target:{value:'admin@example.test'}})
    fireEvent.click(screen.getByRole('button',{name:'Send recovery instructions'}))
    await screen.findByLabelText('Recovery code')
    fireEvent.change(screen.getByLabelText('Recovery code'),{target:{value:'123456'}})
    fireEvent.click(screen.getByRole('button',{name:'Verify code'}))
    await screen.findByLabelText('New password')
    fireEvent.change(screen.getByLabelText('New password'),{target:{value:'synthetic-password-123'}})
    fireEvent.change(screen.getByLabelText('Confirm password'),{target:{value:'synthetic-password-123'}})
    fireEvent.click(screen.getByRole('button',{name:'Update password'}))
    await screen.findByRole('heading',{name:'Password updated'})
    expect(api.post).toHaveBeenNthCalledWith(3,'/password/recovery/complete',{
      challenge_id:challenge,reset_token:'a'.repeat(64),password:'synthetic-password-123',password_confirmation:'synthetic-password-123',
    })
    expect(api.post).toHaveBeenCalledTimes(3)
    expect(screen.getByText(/You are not signed in yet/)).toBeTruthy()
  })

  for(const stage of ['request','verify','complete']) {
    it(`refuses repeated ${stage} submissions before React commits busy state`,async()=>{
      api.post.mockResolvedValueOnce({data:{success:true,data:{challenge_id:'a'.repeat(32)}}})
      if(stage==='request') api.post.mockReset()
      if(stage==='complete') api.post.mockResolvedValueOnce({data:{success:true,data:{reset_token:'b'.repeat(64)}}})
      const pending=new Promise(()=>{})
      api.post.mockReturnValueOnce(pending)
      const {container}=render(<MemoryRouter><PasswordRecovery/></MemoryRouter>)
      fireEvent.change(screen.getByLabelText('Email address'),{target:{value:'synthetic@example.invalid'}})
      if(stage!=='request') {
        fireEvent.click(screen.getByRole('button',{name:'Send recovery instructions'}))
        await screen.findByLabelText('Recovery code')
        fireEvent.change(screen.getByLabelText('Recovery code'),{target:{value:'123456'}})
      }
      if(stage==='complete') {
        fireEvent.click(screen.getByRole('button',{name:'Verify code'}))
        await screen.findByLabelText('New password')
        fireEvent.change(screen.getByLabelText('New password'),{target:{value:'SyntheticNext123'}})
        fireEvent.change(screen.getByLabelText('Confirm password'),{target:{value:'SyntheticNext123'}})
      }
      const before=api.post.mock.calls.length
      act(()=>{fireEvent.submit(container.querySelector('form'));fireEvent.submit(container.querySelector('form'))})
      expect(api.post).toHaveBeenCalledTimes(before+1)
    })
  }

  it('checks the new password before anything is sent',async()=>{
    api.post.mockResolvedValueOnce({data:{success:true,data:{challenge_id:'a'.repeat(32)}}})
      .mockResolvedValueOnce({data:{success:true,data:{reset_token:'b'.repeat(64)}}})
    const {container}=render(<MemoryRouter><PasswordRecovery/></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('Email address'),{target:{value:'synthetic@example.invalid'}})
    fireEvent.click(screen.getByRole('button',{name:'Send recovery instructions'}))
    fireEvent.change(await screen.findByLabelText('Recovery code'),{target:{value:'123456'}})
    fireEvent.click(screen.getByRole('button',{name:'Verify code'}))
    const type=(first,second)=>{
      fireEvent.change(screen.getByLabelText('New password'),{target:{value:first}})
      fireEvent.change(screen.getByLabelText('Confirm password'),{target:{value:second}})
      fireEvent.submit(container.querySelector('form'))
      return screen.getByRole('alert').textContent
    }
    await screen.findByLabelText('New password')
    expect(type('short','short')).toMatch(/Use 10 to 72 characters/)
    expect(type('synthetic-password-1','synthetic-password-2')).toBe('The two passwords are not the same.')
    expect(api.post).toHaveBeenCalledTimes(2)
  })

  it('shows expiry guidance and never exposes a rejected reset proof',async()=>{
    api.post.mockResolvedValueOnce({data:{success:true,data:{challenge_id:'a'.repeat(32)}}})
      .mockRejectedValueOnce({response:{status:422,data:{message:'The recovery code is invalid or expired. Request a new code.'}}})
    render(<MemoryRouter><PasswordRecovery/></MemoryRouter>)
    fireEvent.change(screen.getByLabelText('Email address'),{target:{value:'synthetic@example.invalid'}})
    fireEvent.click(screen.getByRole('button',{name:'Send recovery instructions'}))
    await screen.findByLabelText('Recovery code')
    fireEvent.change(screen.getByLabelText('Recovery code'),{target:{value:'123456'}})
    fireEvent.click(screen.getByRole('button',{name:'Verify code'}))
    await screen.findByText(/recovery code is invalid or expired/)
    expect(screen.queryByLabelText('New password')).toBeNull()
  })
})
