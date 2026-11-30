import { useLayoutEffect, useRef } from 'react'
import { examples } from '../data'
import { Composer, type ComposerProps } from './Composer'
export function HomeHero(props: ComposerProps) {
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const pendingFocus = useRef(false)
  const focusEnd = () => {
    const input = inputRef.current
    input?.focus()
    input?.setSelectionRange(input.value.length, input.value.length)
  }
  useLayoutEffect(() => {
    if (!pendingFocus.current) return
    pendingFocus.current = false
    focusEnd()
  }, [props.value])
  const selectPrompt = (question: string) => {
    if (question === props.value) focusEnd()
    else pendingFocus.current = true
    props.onChange(question)
  }
  return (
    <section className="hero" aria-labelledby="home-title">
      <div className="hero-center">
        <div className="wordmark" id="home-title">
          <span className="wordmark-lead">LET’S</span>
          <span className="wordmark-name">NOODO</span>
        </div>
        <div className="assistant-examples">
          {examples.map((question) => (
            <button
              type="button"
              key={question}
              disabled={props.disabled || props.busy}
              onClick={() => selectPrompt(question)}
            >
              {question}
            </button>
          ))}
        </div>
      </div>
      <div className="home-composer">
        <Composer {...props} textareaRef={inputRef} />
      </div>
    </section>
  )
}
