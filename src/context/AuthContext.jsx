import { useEffect, useMemo, useRef, useState } from 'react'
import api from '../api/axios.js'
import { AuthContext } from './authContextValue.js'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const generation = useRef(0)

  useEffect(() => {
    let cancelled = false
    const current = generation.current

    api
      .get('/me', { skipAuthRedirect: true })
      .then(({ data }) => {
        if (!cancelled && current === generation.current && data?.success && data?.data?.user?.role === 'admin' && data.data.user.verification_status !== 'suspended') {
          setUser(data.data.user)
        }
      })
      .catch(() => {
        if (!cancelled && current === generation.current) setUser(null)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const value = useMemo(
    () => ({
      user,
      loading,
      setAuthenticatedUser: (account) => {
        generation.current += 1
        setLoading(false)
        setUser(account?.role === 'admin' && account.verification_status !== 'suspended' ? account : null)
      },
      clearAuthenticatedUser: () => { generation.current += 1; setUser(null); setLoading(false) },
    }),
    [loading, user]
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

