// Keeps "who is logged in" in one place so every page can read it.
// Any component can call useAuth() to get { user, loading, login, logout }.

import { createContext, useContext, useEffect, useState } from 'react'
import { apiFetch, saveTokens, getToken, clearTokens } from './api.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)      // the profile from /api/me, or null
  // loading = true while we check a saved token (only needed if there is one)
  const [loading, setLoading] = useState(() => Boolean(getToken()))

  // When the app opens: if a token is saved, ask the backend who we are.
  useEffect(() => {
    if (!getToken()) return
    apiFetch('/api/me')
      .then((profile) => setUser(profile))
      .catch(() => clearTokens()) // bad token: forget it
      .finally(() => setLoading(false))
  }, [])

  // Log in: get tokens, save them, then load the profile.
  async function login(email, password) {
    const session = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    })
    saveTokens(session)
    const profile = await apiFetch('/api/me')
    setUser(profile)
  }

  // Log out: forget the tokens and the user.
  function logout() {
    clearTokens()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

// Small shortcut: const { user } = useAuth()
export function useAuth() {
  return useContext(AuthContext)
}
