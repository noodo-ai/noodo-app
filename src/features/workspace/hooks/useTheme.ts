import { useLayoutEffect, useState } from 'react'

export type Theme = 'dark' | 'light'
const STORAGE_KEY = 'noodo:theme'

function readTheme(): Theme {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(readTheme)

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#e8e8e6' : '#383836')
    try {
      localStorage.setItem(STORAGE_KEY, theme)
    } catch {
      // Theme switching remains available when storage is blocked.
    }
  }, [theme])

  return { theme, toggleTheme: () => setTheme(current => current === 'dark' ? 'light' : 'dark') }
}
