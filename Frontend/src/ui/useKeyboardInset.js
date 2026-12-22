import { useEffect } from 'react'

// Phones slide their keyboard over the page without resizing it. This keeps the height
// it covers in --keyboard, so the question bar can sit on top of it.
export function useKeyboardInset() {
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const root = document.documentElement
    const measure = () => {
      // pinch zoom also shrinks the visual viewport, and is not a keyboard
      const hidden = view.scale > 1.05 ? 0 : Math.max(0, window.innerHeight - view.height - view.offsetTop)
      root.style.setProperty('--keyboard', `${hidden > 80 ? hidden : 0}px`)
      root.toggleAttribute('data-typing', hidden > 80)
    }
    view.addEventListener('resize', measure)
    view.addEventListener('scroll', measure)
    return () => {
      view.removeEventListener('resize', measure)
      view.removeEventListener('scroll', measure)
    }
  }, [])
}
