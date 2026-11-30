// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useWorkspaceController } from './useWorkspaceController'

let fixture: HTMLDivElement
let frames = new Map<number, FrameRequestCallback>()
let frameId = 0
beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('noodo:workspace-layout', JSON.stringify({ sidebarExpanded: false }))
  vi.stubGlobal('innerWidth', 1440)
  frames = new Map()
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => { frames.set(++frameId, callback); return frameId })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
  fixture = document.createElement('div')
  fixture.innerHTML = '<div class="app-shell"><div class="workspace"></div></div>'
  document.body.append(fixture)
  fixture.querySelector<HTMLElement>('.workspace')!.getBoundingClientRect = () => new DOMRect(0, 0, 1200, 800)
})
afterEach(() => { cleanup(); fixture.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
function liveWidth(side: 'sidebar' | 'panel') {
  return Number.parseFloat(fixture.querySelector<HTMLElement>(side === 'sidebar' ? '.app-shell' : '.workspace')!.style.getPropertyValue(side === 'sidebar' ? '--sidebar-width' : '--right-panel-width'))
}

it('restores resized widths across reloads and closing then reopening', () => {
  const first = renderHook(useWorkspaceController)
  act(() => { first.result.current.sidebar.toggle(); first.result.current.panel.openPanel(1440) })
  act(() => {
    first.result.current.sidebar.resizeByKeyboard('wider')
    first.result.current.panel.setWidth(420)
  })
  expect(first.result.current.sidebar.width).toBe(228)
  first.unmount()
  const second = renderHook(useWorkspaceController)
  expect(second.result.current.sidebar.width).toBe(228)
  expect(second.result.current.panel.width).toBe(420)
  act(() => { second.result.current.sidebar.toggle(); second.result.current.panel.close() })
  second.unmount()
  const third = renderHook(useWorkspaceController)
  act(() => { third.result.current.sidebar.toggle(); third.result.current.panel.openPanel(1440) })
  expect(third.result.current.sidebar.width).toBe(228)
  expect(third.result.current.panel.width).toBe(420)
  act(() => third.result.current.panel.resizeByKeyboard('wider', 1200))
  third.unmount()
  expect(renderHook(useWorkspaceController).result.current.panel.width).toBe(432)
})

it.each(['collapsed', 'expanded'] as const)(
  'constrains a saved panel width when reopening in a narrower window with a %s sidebar', sidebar => {
    const { result, unmount } = renderHook(useWorkspaceController)
    act(() => result.current.panel.openPanel(1440))
    act(() => result.current.panel.setWidth(900))
    act(() => result.current.panel.close())
    vi.stubGlobal('innerWidth', 1024)
    act(() => {
      if (sidebar === 'expanded') result.current.sidebar.setExpanded(true)
    })
    act(() => result.current.panel.openPanel(1024))
    const expectedWidth = sidebar === 'collapsed' ? 522 : 306
    expect(result.current.panel.width).toBe(expectedWidth)
    expect(result.current.panel.open).toBe(true)
    unmount()
    expect(renderHook(useWorkspaceController).result.current.panel.width).toBe(expectedWidth)
  },
)

it('keeps old preferences compatible and initializes the first panel opening from available space', () => {
  localStorage.setItem('noodo:workspace-layout', JSON.stringify({ sidebarExpanded: true, rightPanelOpen: false }))
  const { result } = renderHook(useWorkspaceController)
  expect(result.current.sidebar.width).toBe(216)
  act(() => result.current.panel.openPanel(1440))
  expect(result.current.panel.width).toBe(574)
})

it('clamps restored widths to the available desktop space', () => {
  localStorage.setItem('noodo:workspace-layout', JSON.stringify({
    sidebarExpanded: true, rightPanelOpen: true, sidebarWidth: 5000, rightPanelWidth: 5000,
  }))
  const { result } = renderHook(useWorkspaceController)
  expect(result.current.sidebar.width).toBe(336)
  expect(result.current.panel.width).toBe(602)
})

it.each([-1, '400', null])('ignores invalid stored widths: %s', width => {
  localStorage.setItem('noodo:workspace-layout', JSON.stringify({ sidebarWidth: width, rightPanelWidth: width }))
  const { result } = renderHook(useWorkspaceController)
  expect(result.current.sidebar.width).toBe(216)
  act(() => result.current.panel.openPanel(1440))
  expect(result.current.panel.width).toBe(682)
})

it('restores both open and closed panel preferences after remounting', () => {
  const first = renderHook(useWorkspaceController)
  expect(first.result.current.sidebar.expanded).toBe(false)
  expect(first.result.current.panel.open).toBe(false)
  act(() => {
    first.result.current.sidebar.toggle()
    first.result.current.panel.openPanel()
  })
  first.unmount()
  const second = renderHook(useWorkspaceController)
  expect(second.result.current.sidebar.expanded).toBe(true)
  expect(second.result.current.panel.open).toBe(true)
  act(() => {
    second.result.current.sidebar.toggle()
    second.result.current.panel.close()
  })
  second.unmount()
  const third = renderHook(useWorkspaceController)
  expect(third.result.current.sidebar.expanded).toBe(false)
  expect(third.result.current.panel.open).toBe(false)
})

it('persists sidebar collapse from keyboard resizing', () => {
  const first = renderHook(useWorkspaceController)
  act(() => first.result.current.sidebar.setExpanded(true))
  for (let step = 0; step < 10; step++) {
    act(() => first.result.current.sidebar.resizeByKeyboard('narrower'))
  }
  expect(first.result.current.sidebar.expanded).toBe(false)
  first.unmount()
  expect(renderHook(useWorkspaceController).result.current.sidebar.expanded).toBe(false)
})

it.each(['broken JSON', 'null', '[]', '{"sidebarExpanded":"true","rightPanelOpen":1}'])(
  'defaults safely when saved preferences are invalid: %s', saved => {
    localStorage.setItem('noodo:workspace-layout', saved)
    const { result } = renderHook(useWorkspaceController)
    expect(result.current.sidebar.expanded).toBe(saved === 'broken JSON' || saved === 'null')
    expect(result.current.panel.open).toBe(false)
  },
)

it('keeps controls usable when reading and writing storage fail', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Blocked') })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Blocked') })
  const { result } = renderHook(useWorkspaceController)
  act(() => { result.current.sidebar.setExpanded(true); result.current.panel.openPanel() })
  expect(result.current.sidebar.expanded).toBe(true)
  expect(result.current.panel.open).toBe(true)
})

function movePointer(clientX: number, pointerId = 1) {
  const event = new MouseEvent('pointermove', { clientX })
  Object.defineProperty(event, 'pointerId', { value: pointerId })
  act(() => {
    window.dispatchEvent(event)
    const pending = [...frames.values()]
    frames.clear()
    pending.forEach(callback => callback(0))
  })
}
function endPointer(type = 'pointerup') {
  act(() => { window.dispatchEvent(new Event(type)) })
}

it.each(['sidebar', 'panel'] as const)('%s waits beyond minimum before collapsing and requires a separate opening distance', side => {
  const { result } = renderHook(useWorkspaceController)
  const left = side === 'sidebar'
  const min = left ? 168 : 280
  const direction = left ? 1 : -1
  const isOpen = () => left ? result.current.sidebar.expanded : result.current.panel.open
  const controls = () => result.current[side]
  act(() => {
    if (left) result.current.sidebar.setExpanded(true)
    else { result.current.panel.openPanel(); result.current.panel.setWidth(400) }
  })
  const width = controls().width
  act(() => controls().startResizing({ clientX: 500, pointerId: 1 }))
  const minimumX = 500 + (min - width) * direction
  movePointer(minimumX)
  expect(liveWidth(side)).toBe(min)
  movePointer(minimumX - 47 * direction)
  expect(liveWidth(side)).toBe(min)
  expect(isOpen()).toBe(true)
  // Pulling back before the threshold resumes ordinary resizing.
  movePointer(minimumX + 20 * direction)
  expect(liveWidth(side)).toBe(min + 20)
  movePointer(minimumX - 48 * direction)
  expect(isOpen()).toBe(false)
  expect(controls().isResizing).toBe(false)
  endPointer()

  act(() => controls().startResizing({ clientX: 100, pointerId: 1 }))
  movePointer(100 - 80 * direction)
  expect(isOpen()).toBe(false)
  movePointer(100 + 47 * direction)
  expect(isOpen()).toBe(false)
  movePointer(100 + 48 * direction)
  expect(isOpen()).toBe(true)
  expect(liveWidth(side)).toBe(min)
  expect(controls().isResizing).toBe(false)
  act(() => controls().startResizing({ clientX: 100 + 48 * direction, pointerId: 1 }))
  movePointer(100 + 78 * direction)
  expect(liveWidth(side)).toBe(min + 30)
  endPointer()
  expect(controls().isResizing).toBe(false)
})

it.each(['pointerup', 'pointercancel', 'blur'])('ends incomplete opening gestures on %s without opening or leaking movement', end => {
  const { result } = renderHook(useWorkspaceController)
  act(() => result.current.sidebar.startResizing({ clientX: 6, pointerId: 1 }))
  movePointer(45)
  endPointer(end)
  movePointer(200)
  expect(result.current.sidebar.expanded).toBe(false)
  expect(result.current.sidebar.isResizing).toBe(false)
  expect(result.current.sidebar.width).toBe(216)
})

it('ignores other pointers and preserves the grab offset while resizing', () => {
  const { result } = renderHook(useWorkspaceController)
  act(() => result.current.sidebar.setExpanded(true))
  act(() => result.current.sidebar.startResizing({ clientX: 225, pointerId: 1 }))
  movePointer(250, 2)
  expect(result.current.sidebar.width).toBe(216)
  movePointer(235)
  expect(liveWidth('sidebar')).toBe(226)
  expect(result.current.sidebar.width).toBe(216)
  endPointer()
  expect(result.current.sidebar.width).toBe(226)
})


it('batches drag writes per frame and commits preferences only when the gesture ends', () => {
  const { result } = renderHook(useWorkspaceController)
  act(() => result.current.sidebar.setExpanded(true))
  const writes = vi.spyOn(Storage.prototype, 'setItem')
  act(() => result.current.sidebar.startResizing({ clientX: 222, pointerId: 1 }))
  act(() => {
    for (const clientX of [230, 240, 250]) {
      const event = new MouseEvent('pointermove', { clientX })
      Object.defineProperty(event, 'pointerId', { value: 1 })
      window.dispatchEvent(event)
    }
  })
  expect(frames.size).toBe(1)
  expect(writes).not.toHaveBeenCalled()
  endPointer()
  expect(result.current.sidebar.width).toBe(244)
  expect(frames.size).toBe(0)
  expect(writes).toHaveBeenCalledOnce()
  expect(fixture.querySelector('.app-shell')?.hasAttribute('data-resizing')).toBe(false)
})

it('opens both left regions by default on desktop and keeps the rail on mobile', () => {
  localStorage.clear()
  const desktop = renderHook(useWorkspaceController)
  expect(desktop.result.current.sidebar.expanded).toBe(true)
  desktop.unmount()
  localStorage.clear()
  vi.stubGlobal('innerWidth', 390)
  expect(renderHook(useWorkspaceController).result.current.sidebar.expanded).toBe(false)
})
