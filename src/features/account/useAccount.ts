import { useEffect, useState } from 'react'
import { authenticate, AuthSessionChangedError, getSession, signOut, type AccountUser, type AuthMode } from './api'

interface AccountState {
  user: AccountUser | null
  checking: boolean
  dialogOpen: boolean
}

export function useAccount() {
  const [account, setAccount] = useState<AccountState>({ user: null, checking: true, dialogOpen: false })

  useEffect(() => {
    const controller = new AbortController()
    const finish = (user: AccountUser | null) => {
      if (!controller.signal.aborted) setAccount(current => ({ ...current, user, checking: false }))
    }
    void getSession(controller.signal).then(finish, () => finish(null))
    return () => controller.abort()
  }, [])

  const setDialogOpen = (dialogOpen: boolean) => setAccount(current => ({ ...current, dialogOpen }))

  return {
    ...account,
    open: () => setDialogOpen(true),
    close: () => setDialogOpen(false),
    requireSignIn: () => setAccount(current => current.user === account.user
      ? { ...current, user: null, dialogOpen: true }
      : current),
    authenticate: async (mode: AuthMode, username: string, password: string) => {
      const user = await authenticate(mode, username, password)
      setAccount({ user, checking: false, dialogOpen: false })
      return user
    },
    signOut: async () => {
      if (!account.user) return
      try {
        await signOut(account.user.username)
      } catch (error) {
        if (error instanceof AuthSessionChangedError) {
          setAccount(current => current.user === account.user
            ? { ...current, user: null, dialogOpen: true }
            : current)
        }
        throw error
      }
      setAccount({ user: null, checking: false, dialogOpen: false })
    },
  }
}
