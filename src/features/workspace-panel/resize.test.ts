import { describe, expect, it } from 'vitest'
import { MIN_PANEL_WIDTH, resolvePanelKeyboardResize, getPanelMaximum } from './resize'

describe('right panel resizing', () => {
  it('preserves the minimum content width', () => {
    expect(getPanelMaximum(900)).toBe(474)
  })

  it('does not shrink below the panel minimum', () => {
    expect(resolvePanelKeyboardResize(MIN_PANEL_WIDTH, 'narrower', 1000)).toBe(MIN_PANEL_WIDTH)
  })

  it('shrinks from the visible maximum when the preferred width exceeds available space', () => {
    expect(resolvePanelKeyboardResize(600, 'narrower', 900)).toBe(462)
  })
})
