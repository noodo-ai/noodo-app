import { useEffect, useEffectEvent, useState, type RefObject } from 'react'

export function useFileDrop(
  surfaceRef: RefObject<HTMLElement | null>,
  enabled: boolean,
  onFiles: (files: File[]) => void,
): HTMLElement | null {
  const [activeSurface, setActiveSurface] = useState<HTMLElement | null>(null)
  const addFiles = useEffectEvent(onFiles)

  useEffect(() => {
    const surface = surfaceRef.current
    if (!surface) return

    // Native file drags can have a null relatedTarget even between descendants.
    let depth = 0
    const clear = () => {
      depth = 0
      setActiveSurface(null)
    }
    const accept = (event: DragEvent) => {
      const transfer = event.dataTransfer
      if (!transfer?.types.includes('Files')) return false
      event.preventDefault()
      transfer.dropEffect = enabled ? 'copy' : 'none'
      if (enabled) setActiveSurface(surface)
      return enabled
    }
    const enter = (event: DragEvent) => {
      if (accept(event)) depth += 1
    }
    const leave = () => {
      depth = Math.max(0, depth - 1)
      if (!depth) clear()
    }
    const drop = (event: DragEvent) => {
      const transfer = event.dataTransfer
      if (!transfer || (!transfer.types.includes('Files') && !transfer.files.length)) return
      event.preventDefault()
      clear()
      if (enabled && transfer.files.length) addFiles(Array.from(transfer.files))
    }
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape') clear()
    }

    surface.addEventListener('dragenter', enter)
    surface.addEventListener('dragover', accept)
    surface.addEventListener('dragleave', leave)
    surface.addEventListener('drop', drop)
    window.addEventListener('drop', clear, true)
    window.addEventListener('dragend', clear)
    window.addEventListener('blur', clear)
    window.addEventListener('keydown', cancel, true)
    return () => {
      surface.removeEventListener('dragenter', enter)
      surface.removeEventListener('dragover', accept)
      surface.removeEventListener('dragleave', leave)
      surface.removeEventListener('drop', drop)
      window.removeEventListener('drop', clear, true)
      window.removeEventListener('dragend', clear)
      window.removeEventListener('blur', clear)
      window.removeEventListener('keydown', cancel, true)
      clear()
    }
  }, [enabled, surfaceRef])

  return enabled ? activeSurface : null
}
