import { IconButton } from './IconButton'
import { useEffect, useState } from 'react'
import { Check, CircleAlert, X } from 'lucide-react'

export interface ToastMessage {
  id: string
  message: string
  error?: boolean
}

function Toast({ message, error = true }: Pick<ToastMessage, 'message' | 'error'>) {
  const [dismissed, setDismissed] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)

  useEffect(() => {
    if (dismissed || hovered || focused) return
    const timer = window.setTimeout(() => setDismissed(true), 6000)
    return () => window.clearTimeout(timer)
  }, [dismissed, hovered, focused])

  if (dismissed) return null
  const Icon = error ? CircleAlert : Check
  return (
    <div
      className="toast"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false)
      }}
    >
      <Icon className="toast-icon" size={18} strokeWidth={1.7} aria-hidden="true" />
      <p role={error ? 'alert' : 'status'}>{message}</p>
      <IconButton type="button" label="Dismiss notification" onClick={() => setDismissed(true)}>
        <X size={16} strokeWidth={1.7} aria-hidden="true" />
      </IconButton>
    </div>
  )
}

export function ToastRegion({ messages }: { messages: ToastMessage[] }) {
  return (
    <section className="toast-region" aria-label="Notifications">
      {messages.filter(({ message }) => message).map(({ id, message, error }) => (
        <Toast key={`${id}:${message}`} message={message} error={error} />
      ))}
    </section>
  )
}
