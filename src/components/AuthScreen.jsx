import { useRef, useState } from 'react'
import { Turnstile } from '@marsidev/react-turnstile'
import { callbackUrl, desktop, signInWithGoogle, supabase } from '../lib/auth'
import { ThemeSwitch } from './Header'

const BUTTON = 'label-caps cursor-pointer rounded-full border border-ink/25 px-5 py-3 hover:border-ink disabled:cursor-default disabled:opacity-50'
const INPUT = 'w-full rounded border border-ink/25 bg-field px-3 py-2.5 font-sans text-base'
const PASSWORD_MINIMUM = 12
const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim()

export function AuthLayout({ children }) {
  return (
    <main className="relative mx-auto grid min-h-dvh place-items-center px-5 pt-18 pb-10">
      <ThemeSwitch />
      <section className="w-full max-w-md rounded-sm border border-ink/15 bg-paper-dim/35 p-6 sm:p-9">
        <p className="mb-6 text-3xl italic text-ink-soft">My bookshelf</p>
        {children}
      </section>
    </main>
  )
}

function Password({ id, fresh = false }) {
  return (
    <div>
      <label htmlFor={id} className="label-caps mb-2 block">Password</label>
      <input id={id} name="password" type="password" required autoComplete={fresh ? 'new-password' : 'current-password'}
        minLength={fresh ? PASSWORD_MINIMUM : undefined} aria-describedby={fresh ? `${id}-hint` : undefined} className={INPUT} />
      {fresh && <p id={`${id}-hint`} className="mt-1 text-ink-soft">Use at least {PASSWORD_MINIMUM} characters.</p>}
    </div>
  )
}

function passwordError(password) {
  if (new TextEncoder().encode(password).length > 72) return 'Choose a password that is at most 72 bytes long.'
  return ''
}

function authError(error, fallback) {
  if (error?.status === 429) return 'Too many attempts. Wait a moment and try again.'
  if (error?.code === 'weak_password') return 'Choose a longer, unique password.'
  return fallback
}

export default function AuthScreen({ notice, onLocal }) {
  const [mode, setMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [captcha, setCaptcha] = useState('')
  const widget = useRef(null)

  function selectMode(next) {
    setMode(next)
    setError(null)
    setStatus(null)
    setCaptcha('')
  }

  async function google() {
    setBusy(true)
    setError(null)
    try {
      await signInWithGoogle()
      if (!desktop) return
    } catch {
      setError(desktop
        ? 'Could not complete Google sign-in. Finish signing in in your browser, then return to My Bookshelf.'
        : 'Could not start Google sign-in. Please try again.')
    }
    setBusy(false)
  }

  async function submit(event) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const password = fields.get('password')
    const captchaToken = captcha || undefined
    setError(null)
    setStatus(null)
    if (SITE_KEY && !captchaToken) return
    const validation = mode === 'signup' ? passwordError(password) : ''
    if (validation) {
      setError(validation)
      return
    }

    setBusy(true)
    try {
      if (mode === 'signin') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password, options: { captchaToken } })
        if (error) setError(authError(error, 'Could not sign in. Check your credentials and verify your email.'))
      } else if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email: email.trim(), password, options: { emailRedirectTo: callbackUrl(), captchaToken },
        })
        if (error && ['weak_password', 'over_email_send_rate_limit'].includes(error.code)) {
          setError(authError(error, 'Could not complete registration. Please try again later.'))
        } else {
          setStatus('If this address can be registered, you’ll receive a confirmation email.')
          event.target.reset()
        }
      } else {
        await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: callbackUrl(), captchaToken })
        setStatus('If an account uses this address, you’ll receive a password reset email.')
      }
    } catch {
      setError('Could not reach the sign-in service. Please try again.')
    } finally {
      setBusy(false)
      if (SITE_KEY) {
        setCaptcha('')
        widget.current?.reset()
      }
    }
  }

  const title = { signin: 'Sign in', signup: 'Create account', reset: 'Reset password' }[mode]

  return (
    <AuthLayout>
      <h1 className="mb-4 text-4xl leading-tight">{title}</h1>
      {mode !== 'reset' && <>
        <button type="button" disabled={busy} onClick={google} className={`${BUTTON} w-full bg-paper`}>
          Continue with Google
        </button>
        <p className="label-caps my-4 text-center text-ink-soft">Or use email</p>
      </>}
      <form key={mode} onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="account-email" className="label-caps mb-2 block">Email address</label>
          <input id="account-email" name="email" type="email" value={email} onChange={(event) => setEmail(event.target.value)}
            required autoComplete="username" autoCapitalize="none" spellCheck={false} className={INPUT} />
        </div>
        {mode !== 'reset' && <Password id="account-password" fresh={mode === 'signup'} />}
        {SITE_KEY && <Turnstile ref={widget} siteKey={SITE_KEY} options={{ size: 'flexible' }}
          onSuccess={setCaptcha} onExpire={() => setCaptcha('')} onError={() => {
            setCaptcha('')
            setError('Could not load the verification challenge. Please reload and try again.')
          }} />}
        <button type="submit" disabled={busy || Boolean(SITE_KEY && !captcha)} className={`${BUTTON} w-full bg-ink text-paper`}>
          {busy ? 'Please wait…' : mode === 'reset' ? 'Send reset link' : title}
        </button>
      </form>
      {error && <p role="alert" className="mt-4 text-danger">{error}</p>}
      {(status || notice) && !error && <p role="status" className="mt-4">{status || notice}</p>}
      <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-ink-soft">
        {onLocal && <button type="button" disabled={busy} onClick={onLocal} className="cursor-pointer underline">
          Use this Mac without syncing
        </button>}
        {mode !== 'signin' && <button type="button" disabled={busy} onClick={() => selectMode('signin')} className="cursor-pointer underline">Back to sign in</button>}
        {mode === 'signin' && <>
          <button type="button" disabled={busy} onClick={() => selectMode('signup')} className="cursor-pointer underline">Create account</button>
          <button type="button" disabled={busy} onClick={() => selectMode('reset')} className="cursor-pointer underline">Forgot password?</button>
        </>}
      </div>
    </AuthLayout>
  )
}

export function ResetPassword({ email, onComplete, onCancel }) {
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function complete(event) {
    event.preventDefault()
    const password = new FormData(event.currentTarget).get('password')
    const validation = passwordError(password)
    setError(validation)
    if (validation) return
    setBusy(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) {
        setError(authError(error, 'Could not update the password. Request a new reset link and try again.'))
        return
      }
      await onComplete()
    } catch {
      setError('Could not finish the reset. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout>
      <h1 className="mb-3 text-4xl">Choose a new password</h1>
      <p className="mb-5 break-all text-ink-soft">{email}</p>
      <form onSubmit={complete} className="space-y-4">
        <Password id="reset-password" fresh />
        <button type="submit" disabled={busy} className={`${BUTTON} w-full bg-ink text-paper`}>Update password</button>
      </form>
      {error && <p role="alert" className="mt-4 text-danger">{error}</p>}
      <button type="button" disabled={busy} onClick={async () => {
        setBusy(true)
        try {
          await onCancel()
        } catch {
          setError('Could not sign out. Please try again.')
          setBusy(false)
        }
      }} className="mt-5 cursor-pointer underline">Cancel and sign out</button>
    </AuthLayout>
  )
}
