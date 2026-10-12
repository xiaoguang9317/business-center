// Ids of open overlays (drawers, modals), topmost last. Escape closes only
// the topmost one, and global shortcuts pause while any is open.
export const overlayStack: string[] = []
export const hasOpenOverlay = () => overlayStack.length > 0
