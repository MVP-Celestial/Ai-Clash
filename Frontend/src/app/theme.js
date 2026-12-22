import { create } from 'zustand'

// Two states of one set: lights on, lights off
export const THEMES = {
  studio: { name: 'Studio', bar: '#d3d7de' },
  arcade: { name: 'Arcade', bar: '#07080b' },
}
const KEY = 'ai-clash-theme'

function saved() {
  try {
    const value = localStorage.getItem(KEY)
    return value in THEMES ? value : 'studio'
  } catch {
    return 'studio'
  }
}

function apply(theme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEMES[theme].bar)
}

// The 3D set follows this in scene/fx.js and dims or raises its lights.
// A switch has two steps, so it happens behind the pixel wipe (ui/ThemeSwitch.jsx):
// request() starts covering the screen, choose() swaps the theme once it is covered.
export const useTheme = create((set, get) => ({
  theme: saved(),
  next: null,
  request: (next) => {
    if (next !== get().theme && !get().next) set({ next })
  },
  choose: (theme) => {
    if (theme === get().theme) return
    apply(theme)
    try { localStorage.setItem(KEY, theme) } catch { /* private mode: the choice lasts until reload */ }
    set({ theme })
  },
  settle: () => set({ next: null }),
}))

apply(useTheme.getState().theme)
