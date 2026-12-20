import { create } from 'zustand'

export const THEMES = {
  workshop: { name: 'Workshop', bar: '#060605' },
  arcade: { name: 'Arcade', bar: '#080412' },
}
const KEY = 'ai-clash-theme'

function saved() {
  try {
    const value = localStorage.getItem(KEY)
    return value in THEMES ? value : 'workshop'
  } catch {
    return 'workshop'
  }
}

function apply(theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEMES[theme].bar)
}

// Switching has three steps, so the rebuild of the 3D room is never seen:
// request() covers the screen, commit() swaps the theme, settle() uncovers it.
export const useTheme = create((set, get) => ({
  theme: saved(),
  next: null,
  request: (next) => {
    if (next !== get().theme && !get().next) set({ next })
  },
  commit: () => {
    const { next } = get()
    if (!next) return
    apply(next)
    try { localStorage.setItem(KEY, next) } catch { /* private mode: the choice lasts until reload */ }
    set({ theme: next })
  },
  settle: () => set({ next: null }),
}))

apply(useTheme.getState().theme)
