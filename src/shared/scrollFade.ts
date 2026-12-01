export function updateScrollFade(element: HTMLElement): void {
  const { clientHeight, scrollHeight, scrollTop } = element
  const maxScrollTop = scrollHeight - clientHeight
  // Scroll offsets can be fractional even though the heights are rounded.
  const overflowing = maxScrollTop > 1
  element.dataset.fadeTop = String(overflowing && scrollTop > 1)
  element.dataset.fadeBottom = String(overflowing && maxScrollTop - scrollTop > 1)
}
