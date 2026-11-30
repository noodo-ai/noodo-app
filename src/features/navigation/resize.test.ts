import { describe, expect, it } from 'vitest'
import {
  MAX_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH,
  resolveSidebarKeyboardResize,
  getSidebarMaximum,
} from './resize'

describe('sidebar resizing', () => {
  it('caps width at the configured maximum while preserving workspace space', () => {
    expect(getSidebarMaximum(1440)).toBe(MAX_SIDEBAR_WIDTH)
    expect(getSidebarMaximum(820)).toBe(MIN_SIDEBAR_WIDTH)
  })

  it('collapses on a narrower key press at minimum width', () => {
    expect(resolveSidebarKeyboardResize(MIN_SIDEBAR_WIDTH, 'narrower', 1440)).toEqual({ width: MIN_SIDEBAR_WIDTH, collapse: true })
  })
})
