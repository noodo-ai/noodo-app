import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type SetStateAction } from 'react'
import { EMPTY_ACCOUNT_DATA, hasDraft, includeGuestData, restoreAccountData, sameAccountChanges, type AccountData } from './data'
import { AccountDataError, loadAccountData, saveAccountData } from './dataApi'
import { collectBrowserDrafts, loadBrowserDrafts, restoreBrowserDrafts, saveBrowserDrafts, type BrowserDrafts } from './browserDrafts'

type SyncIssue = { kind: 'load' | 'save' | 'conflict'; message: string }
interface SyncSession {
  username: string
  revision: number
  saved: AccountData
  unconfirmed?: AccountData
  pending?: Promise<void>
  issue?: SyncIssue
}

export function useAccountData(username: string | undefined, onExpired: () => void) {
  const [data, setData] = useState(EMPTY_ACCOUNT_DATA)
  const [draftsReady, setDraftsReady] = useState(false)
  const [owner, setOwner] = useState<string>()
  const [saved, setSaved] = useState<AccountData>()
  const [issue, setIssue] = useState<SyncIssue>()
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [scope, setScope] = useState(0)
  const writeScope = useRef(0)
  const renewScope = () => { setScope(++writeScope.current) }
  const latest = useRef(data)
  const session = useRef<SyncSession | undefined>(undefined)
  const localDrafts = useRef<{ owner: string | undefined; snapshot: BrowserDrafts } | undefined>(undefined)
  const transferGuestDraft = useRef(false)
  useLayoutEffect(() => { latest.current = data }, [data])

  useEffect(() => {
    if (draftsReady) return
    let cancelled = false
    void loadBrowserDrafts().then(local => {
      if (cancelled) return
      localDrafts.current = local ? { owner: undefined, snapshot: local } : undefined
      setData(current => hasDraft(current.draft) ? current : restoreBrowserDrafts(current, local))
      setDraftsReady(true)
    })
    return () => { cancelled = true }
  }, [draftsReady])

  useLayoutEffect(() => {
    if (!draftsReady) return
    const previous = localDrafts.current?.owner === owner ? localDrafts.current?.snapshot : undefined
    const snapshot = collectBrowserDrafts(data, previous)
    const transfer = !!owner && transferGuestDraft.current
    if (!transfer && snapshot.fields === previous?.fields && snapshot.boards === previous?.boards) return
    const write = { owner, snapshot }
    localDrafts.current = write
    transferGuestDraft.current = false
    void saveBrowserDrafts(owner, snapshot, previous, transfer).catch(() => {
      if (localDrafts.current === write) {
        localDrafts.current = undefined
        transferGuestDraft.current = transfer
      }
    })
  }, [data, draftsReady, owner])

  const restore = useEffectEvent((loaded: SyncSession, local: BrowserDrafts | undefined) => {
    session.current = loaded
    localDrafts.current = local ? { owner: loaded.username, snapshot: local } : undefined
    if (owner) {
      setData(loaded.saved)
    } else {
      transferGuestDraft.current = hasDraft(latest.current.draft)
      const previousDraftId = crypto.randomUUID()
      setData(current => includeGuestData(loaded.saved, current, previousDraftId))
    }
    setOwner(loaded.username)
    setSaved(loaded.saved)
    setIssue(undefined)
  })
  const loadFailed = useEffectEvent((error: unknown) => {
    if (error instanceof AccountDataError && error.status === 401) onExpired()
    setIssue({ kind: 'load', message: 'Saved account data could not be loaded.' })
  })

  useEffect(() => {
    if (!draftsReady || !username || session.current?.username === username) return
    const controller = new AbortController()
    void Promise.all([
      loadAccountData(username, AbortSignal.any([controller.signal, AbortSignal.timeout(15000)])),
      loadBrowserDrafts(username),
    ])
      .then(([result, local]) => {
        if (!controller.signal.aborted) restore({
          username, revision: result.revision, saved: restoreBrowserDrafts(restoreAccountData(result.data), local),
        }, local)
      })
      .catch(error => { if (!controller.signal.aborted) loadFailed(error) })
    return () => controller.abort()
  }, [username, loadAttempt, draftsReady])

  const flush = async (background = false): Promise<void> => {
    const active = session.current
    if (!active || !username || active.username !== username) return
    if (active.pending) return active.pending
    if (!active.unconfirmed && sameAccountChanges(active.saved, latest.current)) return
    if (active.issue) throw new Error(active.issue.message)

    // A lost response may have advanced the server revision. Replay that snapshot before newer edits.
    const snapshot = active.unconfirmed ?? latest.current
    const pending = saveAccountData(username, active.revision, snapshot, background)
      .then(revision => {
        active.revision = revision
        active.saved = snapshot
        active.unconfirmed = undefined
        if (session.current === active) {
          setSaved(snapshot)
          setIssue(undefined)
        }
      })
      .catch((error: unknown) => {
        const status = error instanceof AccountDataError ? error.status : 0
        if (status === 0 || status === 408 || status >= 500) active.unconfirmed = snapshot
        if (status === 400 || status === 413) active.unconfirmed = undefined
        const failure: SyncIssue = {
          kind: status === 409 ? 'conflict' : 'save',
          message: status === 409 ? 'Another tab or device saved changes. This tab has unsaved changes.'
            : status === 413 ? 'Account data exceeds the 32 MB storage limit.'
              : status === 401 ? 'Sign in again to save your changes.' : 'Account data could not be saved.',
        }
        if (status !== 401) active.issue = failure
        if (session.current === active) {
          setIssue(failure)
          if (status === 401) onExpired()
        }
        throw new Error(failure.message)
      })
      .finally(() => { active.pending = undefined })
    active.pending = pending
    return pending
  }

  const sync = useEffectEvent((background: boolean) => { void flush(background).catch(() => {}) })
  useEffect(() => {
    if (!username) return
    const timer = window.setInterval(() => sync(false), 600)
    const onHide = () => { if (document.visibilityState === 'hidden') sync(true) }
    const onPageHide = () => sync(true)
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [username])

  return {
    data, owner, issue, scope, draftsReady,
    setData: (update: SetStateAction<AccountData>) => {
      if (writeScope.current === scope) setData(update)
    },
    ready: !!username && username === owner && !!saved,
    dirty: !!saved && !sameAccountChanges(saved, data),
    retry: () => {
      setIssue(undefined)
      if (issue?.kind === 'save') {
        if (session.current) session.current.issue = undefined
        void flush().catch(() => {})
      } else {
        renewScope()
        session.current = undefined
        setSaved(undefined)
        setLoadAttempt(count => count + 1)
      }
    },
    flush: async () => {
      const active = session.current
      if (!active || active.username !== username) return
      while (session.current === active && (active.unconfirmed || !sameAccountChanges(active.saved, latest.current))) await flush()
    },
    clear: () => {
      renewScope()
      session.current = undefined
      setOwner(undefined)
      setIssue(undefined)
      setSaved(undefined)
      setData(EMPTY_ACCOUNT_DATA)
      setDraftsReady(false)
    },
  }
}
