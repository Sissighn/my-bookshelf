import { beforeEach, expect, test, vi } from 'vitest'

const { createClient, auth } = vi.hoisted(() => ({
  createClient: vi.fn(),
  auth: { exchangeCodeForSession: vi.fn(), getSession: vi.fn(), verifyOtp: vi.fn(), signOut: vi.fn(), signInWithOAuth: vi.fn() },
}))
vi.mock('@supabase/supabase-js', () => ({ createClient }))

const userSession = { user: { id: 'user-test' } }
let localStorage
let sessionStorage
let window

function memoryStorage() {
  const values = new Map()
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) }
}

beforeEach(() => {
  vi.resetModules()
  vi.resetAllMocks()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://bookshelf.test')
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
  vi.stubEnv('MODE', 'test')
  vi.stubEnv('BASE_URL', '/')
  localStorage = memoryStorage()
  sessionStorage = memoryStorage()
  window = { isSecureContext: true, localStorage, sessionStorage, location: new URL('http://localhost:5173/'), matchMedia: () => ({ matches: false }) }
  vi.stubGlobal('window', window)
  vi.stubGlobal('sessionStorage', sessionStorage)
  vi.stubGlobal('navigator', { standalone: false })
  vi.stubGlobal('history', { state: null, replaceState: vi.fn() })
  createClient.mockReturnValue({ auth })
  auth.getSession.mockResolvedValue({ data: { session: null } })
})

test('enables PKCE with tab-scoped session storage in an ordinary browser', async () => {
  const { authConfigured, callbackUrl } = await import('../../src/lib/auth.js')
  expect(authConfigured).toBe(true)
  expect(callbackUrl()).toBe('http://localhost:5173/')
  expect(createClient).toHaveBeenCalledWith('https://bookshelf.test', 'sb_publishable_test', {
    auth: { flowType: 'pkce', detectSessionInUrl: false, autoRefreshToken: true, persistSession: true,
      storage: sessionStorage, storageKey: expect.stringMatching(/^my-bookshelf:auth:/) },
  })
})

test('uses persistent storage for an installed web app and refuses insecure config', async () => {
  navigator.standalone = true
  await import('../../src/lib/auth.js')
  expect(createClient.mock.calls[0][2].auth).toMatchObject({ storage: localStorage, storageKey: 'my-bookshelf:installed-auth' })
  vi.resetModules()
  window.isSecureContext = false
  const { authConfigured, supabase } = await import('../../src/lib/auth.js')
  expect(authConfigured).toBe(false)
  expect(supabase).toBeNull()
})

test('clears credentials from the URL and exchanges a web Google code once', async () => {
  window.location = new URL('http://localhost:5173/?code=one-time&other=keep#secret')
  auth.exchangeCodeForSession.mockImplementation(async () => {
    expect(history.replaceState.mock.calls[0][2].href).toBe('http://localhost:5173/?other=keep')
    return { error: null }
  })
  auth.getSession.mockResolvedValueOnce({ data: { session: userSession } })
  const { initializeAuth } = await import('../../src/lib/auth.js')
  expect((await initializeAuth()).session).toEqual(userSession)
  expect((await initializeAuth()).session).toBeNull()
  expect(auth.exchangeCodeForSession).toHaveBeenCalledExactlyOnceWith('one-time')
})

test.each([
  '?keep=yes#access_token=legacy&refresh_token=legacy',
  '?keep=yes&provider_token=legacy',
  '?keep=yes&code=one&code=two',
  '?keep=yes#token_hash=incomplete',
])('scrubs incomplete or unsupported auth responses without exchanging credentials', async (callback) => {
  window.location = new URL(`http://localhost:5173/${callback}`)
  const { initializeAuth } = await import('../../src/lib/auth.js')
  expect(await initializeAuth()).toMatchObject({ session: null, notice: expect.any(String) })
  expect(history.replaceState.mock.calls[0][2].href).toBe('http://localhost:5173/?keep=yes')
  expect(auth.exchangeCodeForSession).not.toHaveBeenCalled()
})

test('keeps recovery gated while verifying, then clears the marker when finished', async () => {
  window.location = new URL('http://localhost:5173/?auth_action=recover#token_hash=one-time')
  const { initializeAuth, verifyEmailLink, hasRecoverySession, clearRecovery } = await import('../../src/lib/auth.js')
  const { emailLink } = await initializeAuth()
  expect(emailLink).toEqual({ type: 'recovery', token: 'one-time' })
  expect(auth.verifyOtp).not.toHaveBeenCalled()
  auth.verifyOtp.mockImplementationOnce(async () => {
    expect(hasRecoverySession(userSession)).toBe(true)
    return { error: new Error('expired'), data: {} }
  })
  await expect(verifyEmailLink(emailLink)).rejects.toThrow('Email link verification failed')
  expect(hasRecoverySession(userSession)).toBe(false)
  auth.verifyOtp.mockResolvedValueOnce({ data: { session: userSession } })
  await verifyEmailLink(emailLink)
  expect(hasRecoverySession(userSession)).toBe(true)
  expect(hasRecoverySession({ user: { id: 'other-user' } })).toBe(false)
  clearRecovery()
  expect(hasRecoverySession(userSession)).toBe(false)
})

test('confirms email via an isolated client without signing in the shelf session', async () => {
  const { verifyEmailLink } = await import('../../src/lib/auth.js')
  auth.verifyOtp.mockResolvedValue({ data: { session: userSession } })
  auth.signOut.mockResolvedValue({ error: null })
  const result = await verifyEmailLink({ type: 'email', token: 'confirm-token' })
  expect(result).toEqual({ session: null, notice: 'Email verified. You can sign in now.' })
  expect(createClient.mock.calls[1][2].auth).toMatchObject({ persistSession: false, storageKey: 'my-bookshelf:email-confirmation' })
  expect(auth.signOut).toHaveBeenCalledWith({ scope: 'local' })
})

test('uses a native callback, exchanges its code and closes it on success or failure', async () => {
  vi.stubEnv('MODE', 'mac')
  const callback = 'http://127.0.0.1:43123/auth/callback/test'
  const desktop = {
    authStorage: memoryStorage(), prepareGoogleSignIn: vi.fn().mockResolvedValue(callback),
    signInWithGoogle: vi.fn().mockResolvedValue('code'), cancelGoogleSignIn: vi.fn().mockResolvedValue(undefined),
  }
  window.bookshelfDesktop = desktop
  auth.signInWithOAuth.mockResolvedValue({ data: { url: 'https://bookshelf.test/auth/v1/authorize' } })
  auth.exchangeCodeForSession.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: new Error('expired') })
  const { signInWithGoogle } = await import('../../src/lib/auth.js')
  await signInWithGoogle()
  await expect(signInWithGoogle()).rejects.toThrow('expired')
  expect(auth.signInWithOAuth).toHaveBeenCalledWith({ provider: 'google', options: { redirectTo: callback, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } } })
  expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('code')
  expect(desktop.cancelGoogleSignIn.mock.calls).toEqual([[callback], [callback]])
})
