import { IconButton } from '../../../shared/components/IconButton'
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { LogOut, X } from 'lucide-react'
import type { AccountUser, AuthMode } from '../api'

interface AccountDialogProps {
  user: AccountUser | null
  checking: boolean
  onAuthenticate: (mode: AuthMode, username: string, password: string) => Promise<void>
  onSignOut: (discardUnsaved?: boolean) => Promise<void>
  canDiscardOnSignOut?: boolean
  onClose: () => void
}

export function AccountDialog({ user, checking, onAuthenticate, onSignOut, canDiscardOnSignOut, onClose }: AccountDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const usernameRef = useRef<HTMLInputElement>(null)
  const passwordRef = useRef<HTMLInputElement>(null)
  const submitting = useRef(false)
  const [mode, setMode] = useState<AuthMode>('login')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState<{ field: 'username' | 'password'; message: string }>()
  const registering = mode === 'register'
  const usernameError = fieldError?.field === 'username' ? fieldError.message : undefined
  const passwordError = fieldError?.field === 'password' ? fieldError.message : undefined

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    const trigger = document.activeElement
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [])
  useLayoutEffect(() => {
    if (!checking && !user) usernameRef.current?.focus({ preventScroll: true })
  }, [checking, user, mode])

  const close = () => { if (!submitting.current) onClose() }
  const run = async (action: () => Promise<void>) => {
    if (submitting.current) return
    submitting.current = true
    setPending(true)
    setError('')
    try {
      await action()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'The account service is unavailable. Try again.')
    } finally {
      submitting.current = false
      setPending(false)
    }
  }
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const username = String(data.get('username') ?? '').trim()
    const password = String(data.get('password') ?? '')
    setError('')
    if (!username) {
      setFieldError({ field: 'username', message: 'Enter your username.' })
      usernameRef.current?.focus()
      return
    }
    if (!password) {
      setFieldError({ field: 'password', message: 'Enter your password.' })
      passwordRef.current?.focus()
      return
    }
    setFieldError(undefined)
    void run(() => onAuthenticate(mode, username, password))
  }
  const title = user ? 'Account' : registering ? 'Create an account' : 'Sign in'

  return (
    <dialog ref={dialogRef} className="account-dialog" aria-labelledby="account-dialog-title"
      onCancel={event => { event.preventDefault(); close() }}
      onClick={event => { if (event.currentTarget === event.target) close() }}>
      <div className="account-dialog-content">
        <div className="account-dialog-header">
          <h2 id="account-dialog-title">{checking ? 'Account' : title}</h2>
          <IconButton type="button" className="frame-icon-button" label="Close account dialog"
            disabled={pending} onClick={close}>
            <X size={18} strokeWidth={1.65} aria-hidden="true" />
          </IconButton>
        </div>
        {checking ? <p className="account-status" role="status">Checking your session…</p> : user ? (
          <div className="account-profile">
            <dl><dt>Username</dt><dd>{user.username}</dd></dl>
            {error && <p className="account-error" role="alert">{error}</p>}
            <button type="button" className="account-action" disabled={pending} onClick={() => void run(() => onSignOut())}>
              <LogOut size={16} strokeWidth={1.65} aria-hidden="true" />{pending ? 'Signing out…' : 'Sign out'}
            </button>
            {canDiscardOnSignOut && (
              <button type="button" className="account-action" disabled={pending}
                onClick={() => void run(() => onSignOut(true))}>Sign out without saving</button>
            )}
          </div>
        ) : (
          <form onSubmit={submit} className="account-form" noValidate>
            <fieldset disabled={pending}>
              <div className="account-field">
                <label>
                  Username
                  <input ref={usernameRef} name="username" autoComplete="username" autoCapitalize="none"
                    spellCheck={false} required maxLength={32} aria-invalid={!!usernameError}
                    aria-describedby={usernameError ? 'account-username-error' : undefined}
                    onChange={() => { if (usernameError) setFieldError(undefined) }} />
                </label>
                {usernameError && <p id="account-username-error" className="account-field-error" role="alert">{usernameError}</p>}
              </div>
              <div className="account-field">
                <label>
                  Password
                  <input key={mode} ref={passwordRef} name="password" type="password" required maxLength={128}
                    autoComplete={registering ? 'new-password' : 'current-password'}
                    aria-invalid={!!passwordError}
                    aria-describedby={passwordError ? 'account-password-error' : undefined}
                    onChange={() => { if (passwordError) setFieldError(undefined) }} />
                </label>
                {passwordError && (
                  <p id="account-password-error" className="account-field-error" role="alert">{passwordError}</p>
                )}
              </div>
              {error && <p className="account-error" role="alert">{error}</p>}
              <button type="submit" className="account-action account-action-primary">
                {pending ? registering ? 'Creating account…' : 'Signing in…' : title}
              </button>
            </fieldset>
            <p className="account-switch">
              {registering ? 'Already have an account?' : 'New to Noodo?'}
              <button type="button" disabled={pending} onClick={() => {
                setError('')
                setFieldError(undefined)
                setMode(registering ? 'login' : 'register')
              }}>{registering ? 'Sign in' : 'Create an account'}</button>
            </p>
          </form>
        )}
      </div>
    </dialog>
  )
}
