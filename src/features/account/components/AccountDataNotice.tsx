interface AccountDataNoticeProps {
  issue?: { kind: 'load' | 'save' | 'conflict'; message: string }
  loading: boolean
  onRetry: () => void
  onSignIn?: () => void
}

export function AccountDataNotice({ issue, loading, onRetry, onSignIn }: AccountDataNoticeProps) {
  if (issue) {
    const label = issue.kind === 'conflict' ? 'Discard unsaved changes' : issue.kind === 'load' ? 'Retry loading' : 'Retry saving'
    return (
      <div className="account-data-notice">
        <p role="alert">{issue.message}</p>
        <button className="text-action" type="button" onClick={onRetry}>{label}</button>
      </div>
    )
  }
  if (onSignIn) {
    return <div className="account-data-notice">
      <p>Sign in again to access your account data.</p>
      <button className="text-action" type="button" onClick={onSignIn}>Sign in again</button>
    </div>
  }
  if (!loading) return null
  return <p className="account-data-notice" role="status">Loading account data…</p>
}
