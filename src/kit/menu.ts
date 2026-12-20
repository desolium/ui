// Ways to open a context menu without a mouse. Internal to the kit.

export const isMenuKey = (event: { key: string; shiftKey: boolean }) =>
  event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')

export function openContextMenuAt(el: HTMLElement) {
  el.focus({ preventScroll: true })
  const rect = el.getBoundingClientRect()
  const view = el.ownerDocument.defaultView
  const maxX = Math.max(16, (view?.innerWidth ?? rect.right) - 16)
  const maxY = Math.max(16, (view?.innerHeight ?? rect.bottom + 8) - 16)
  const clientX = Math.min(maxX, Math.max(16, rect.left + rect.width / 2))
  const clientY = Math.min(maxY, Math.max(16, rect.bottom + 8))
  el.dispatchEvent(
    new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX,
      clientY,
    })
  )
}
