import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  fetchCurrentUser,
  demoLoginRequest,
  loginRequest,
  logoutRequest,
  registerRequest,
} from '../lib/api/auth.api'
import { ApiError, useApi } from '../lib/api/client'

interface User {
  id?: string
  name: string
  email: string
}

interface AuthContextValue {
  user: User | null
  isAuthenticated: boolean
  isDemo: boolean
  isLoading: boolean
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  loginDemo: () => Promise<{ ok: boolean; error?: string }>
  register: (name: string, email: string, password: string) => Promise<{ ok: boolean; error?: string }>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

const STORAGE_KEY = 'memoroute_auth'
const TOKEN_KEY = 'memoroute_token'
const REFRESH_KEY = 'memoroute_refresh_token'
const DEMO_KEY = 'memoroute_demo_mode'

function loadUser(): User | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as User) : null
  } catch {
    return null
  }
}

function persistSession(user: User, token: string, refreshToken: string) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user))
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(REFRESH_KEY, refreshToken)
}

function clearSession() {
  localStorage.removeItem(STORAGE_KEY)
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(REFRESH_KEY)
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [isDemo, setIsDemo] = useState(false)
  const [user, setUser] = useState<User | null>(() => (useApi ? null : loadUser()))
  const [isLoading, setIsLoading] = useState(useApi)

  const [restoreAttempt, setRestoreAttempt] = useState(0)
  const [restoreError, setRestoreError] = useState(false)

  useEffect(() => {
    if (!useApi) return
    let active = true

    localStorage.removeItem(DEMO_KEY)

    const token = localStorage.getItem(TOKEN_KEY)
    if (!token) {
      setIsLoading(false)
      return
    }

    fetchCurrentUser()
      .then((current) => {
        if (!active) return
        setUser({ id: current.id, name: current.name, email: current.email })
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ id: current.id, name: current.name, email: current.email }),
        )
      })
      .catch((error) => {
        if (!active) return
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          clearSession()
        } else {
          setRestoreError(true)
        }
        setUser(null)
      })
      .finally(() => { if (active) setIsLoading(false) })
    return () => { active = false }
  }, [restoreAttempt])

  const login = useCallback(async (email: string, password: string) => {
    if (!email.trim() || !password.trim()) return { ok: false as const, error: 'Email and password are required.' }

    if (!useApi) {
      const nextUser = {
        name: email.split('@')[0] || 'Learner',
        email: email.trim(),
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextUser))
      localStorage.removeItem(DEMO_KEY)
      setIsDemo(false)
      setUser(nextUser)
      return { ok: true as const }
    }

    try {
      const response = await loginRequest(email.trim(), password)
      persistSession(
        { id: response.user.id, name: response.user.name, email: response.user.email },
        response.token,
        response.refreshToken,
      )
      localStorage.removeItem(DEMO_KEY)
      setIsDemo(false)
      setUser({ id: response.user.id, name: response.user.name, email: response.user.email })
      return { ok: true as const }
    } catch (error) {
      const message =
        error instanceof Error && error.message ? error.message : 'Invalid email or password.'
      return { ok: false as const, error: message }
    }
  }, [])

  const loginDemo = useCallback(async () => {
    if (!useApi) {
      return { ok: false as const, error: 'Demo login requires the backend API.' }
    }

    try {
      const response = await demoLoginRequest()
      const nextUser = { id: response.user.id, name: response.user.name, email: response.user.email }
      persistSession(nextUser, response.token, response.refreshToken)
      localStorage.removeItem(DEMO_KEY)
      setIsDemo(false)
      setUser(nextUser)
      return { ok: true as const }
    } catch (error) {
      const message = error instanceof Error && error.message ? error.message : 'Could not sign in to the demo account.'
      return { ok: false as const, error: message }
    }
  }, [])

  const register = useCallback(async (name: string, email: string, password: string) => {
    const resolvedName = name.trim() || email.split('@')[0] || 'Learner'

    if (!email.trim() || !password.trim()) {
      return { ok: false as const, error: 'Email and password are required.' }
    }

    if (!useApi) {
      const result = await login(email, password)
      return result.ok ? { ok: true as const } : result
    }

    try {
      const response = await registerRequest(resolvedName, email.trim(), password)
      persistSession(
        { id: response.user.id, name: response.user.name, email: response.user.email },
        response.token,
        response.refreshToken,
      )
      localStorage.removeItem(DEMO_KEY)
      setIsDemo(false)
      setUser({ id: response.user.id, name: response.user.name, email: response.user.email })
      return { ok: true as const }
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'Could not create account. Email may already be registered.'
      return { ok: false as const, error: message }
    }
  }, [login])

  const logout = useCallback(async () => {
    const refreshToken = localStorage.getItem(REFRESH_KEY)
    clearSession()
    localStorage.removeItem(DEMO_KEY)
    setIsDemo(false)
    setUser(null)
    if (useApi && refreshToken) await logoutRequest(refreshToken).catch(() => {})
  }, [])

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isDemo,
      isLoading,
      login,
      loginDemo,
      register,
      logout,
    }),
    [user, isDemo, isLoading, login, loginDemo, register, logout],
  )

  if (restoreError) {
    return <div className="theme-page flex min-h-screen items-center justify-center p-6 text-white">
      <div className="max-w-md rounded-xl border border-white/15 p-6 text-center">
        <p role="alert">We couldn’t restore your session. Check your connection and try again.</p>
        <button type="button" className="mt-4 rounded-lg bg-[#e8c89b] px-4 py-3 font-semibold text-[#211b18]" onClick={() => { setRestoreError(false); setIsLoading(true); setRestoreAttempt(attempt => attempt + 1) }}>Retry connection</button>
      </div>
    </div>
  }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
