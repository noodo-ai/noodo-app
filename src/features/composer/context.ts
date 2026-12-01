import { MAX_PROMPT_LENGTH } from '../assistant/types'
import { examples } from './data'

export interface TextRange {
  start: number
  end: number
}

export const contextOptions = [
  { label: 'Add files', kind: 'file' },
  ...examples.map(example => ({ ...example, kind: 'prompt' as const })),
] as const

export type ContextOption = typeof contextOptions[number] |
  { label: string; kind: 'resource'; id: string; detail: string }

export function getMention(value: string, caret: number): (TextRange & { query: string }) | null {
  const match = /(?:^|\s)@([^@\r\n]*)$/u.exec(value.slice(0, caret))
  return match ? { start: caret - match[1].length - 1, end: caret, query: match[1] } : null
}

export async function readTextFiles(files: File[]): Promise<string> {
  if (files.reduce((bytes, file) => bytes + file.size, 0) > MAX_PROMPT_LENGTH * 4) {
    throw new Error('These files are too large for one message.')
  }
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const entries = await Promise.all(files.map(async (file) => {
    const content = decoder.decode(await file.arrayBuffer())
    if (content.includes('\0')) throw new Error('Choose UTF-8 text files.')
    return `File: ${JSON.stringify(file.name)}\n${content}`
  }))
  return entries.join('\n\n')
}
