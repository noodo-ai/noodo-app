import { useLayoutEffect, useRef, type RefObject } from 'react'
import { examples } from '../data'

function focusEnd(input: HTMLTextAreaElement | null): void {
  input?.focus()
  input?.setSelectionRange(input.value.length, input.value.length)
}

export function HomeHero({ value, onChange, textareaRef }: {
  value: string
  onChange: (value: string) => void
  textareaRef: RefObject<HTMLTextAreaElement | null>
}) {
  const pendingFocus = useRef(false)
  useLayoutEffect(() => {
    if (!pendingFocus.current) return
    pendingFocus.current = false
    focusEnd(textareaRef.current)
  }, [value, textareaRef])
  const selectPrompt = (question: string) => {
    if (question === value) focusEnd(textareaRef.current)
    else pendingFocus.current = true
    onChange(question)
  }
  return (
    <section className="hero" aria-labelledby="home-title">
      <div className="hero-center">
        <div className="wordmark" id="home-title">
          <span className="wordmark-lead">LET’S</span>
          <span className="wordmark-name">NOODO</span>
        </div>
        <div className="assistant-examples">
          {examples.map(({ label, prompt }) => (
            <button
              type="button"
              key={label}
              onClick={() => selectPrompt(prompt)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </section>
  )
}
