import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { pb } from '../lib/pb'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(pb.authStore.record)
  const [fileToken, setFileToken] = useState('')
  const [loading, setLoading] = useState(true)

  const refreshFileToken = useCallback(async () => {
    if (!pb.authStore.isValid) {
      setFileToken('')
      return
    }
    try {
      const token = await pb.files.getToken()
      setFileToken(token)
    } catch {
      setFileToken('')
    }
  }, [])

  useEffect(() => {
    const unsubscribe = pb.authStore.onChange((_token, record) => {
      setUser(record)
      if (!record) setFileToken('')
    })
    return unsubscribe
  }, [])

  useEffect(() => {
    let alive = true
    async function boot() {
      if (pb.authStore.isValid) {
        try {
          const auth = await pb.collection('users').authRefresh()
          if (alive) setUser(auth.record)
          await refreshFileToken()
        } catch {
          pb.authStore.clear()
        }
      }
      if (alive) setLoading(false)
    }
    boot()
    return () => {
      alive = false
    }
  }, [refreshFileToken])

  const login = useCallback(
    async (email, password) => {
      const auth = await pb.collection('users').authWithPassword(email.trim(), password)
      setUser(auth.record)
      await refreshFileToken()
      return auth.record
    },
    [refreshFileToken],
  )

  const register = useCallback(
    async ({ name, email, password, timezone }) => {
      await pb.collection('users').create({
        name: name.trim(),
        email: email.trim(),
        password,
        passwordConfirm: password,
        timezone: timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
      })
      const auth = await pb.collection('users').authWithPassword(email.trim(), password)
      setUser(auth.record)
      await refreshFileToken()
      return auth.record
    },
    [refreshFileToken],
  )

  const logout = useCallback(() => {
    pb.authStore.clear()
    setUser(null)
    setFileToken('')
  }, [])

  const updateProfile = useCallback(
    async (data) => {
      const record = await pb.collection('users').update(pb.authStore.record.id, data)
      setUser(record)
      return record
    },
    [],
  )

  const value = useMemo(
    () => ({
      user,
      loading,
      fileToken,
      login,
      register,
      logout,
      updateProfile,
      refreshFileToken,
      isAuthenticated: Boolean(user),
    }),
    [user, loading, fileToken, login, register, logout, updateProfile, refreshFileToken],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
