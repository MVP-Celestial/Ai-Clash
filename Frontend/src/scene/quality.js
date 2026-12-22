import { useEffect, useState } from 'react'
import { create } from 'zustand'

// 3 = full effects ... 1 = light, 0 = lowest (no floor reflection, no shadows).
// Starts from a guess about the graphics chip, then steps down if the frame rate stays low.

// The most pixels each level may draw per frame. Every level covers a 1080p screen at its
// full resolution, so the picture stays sharp and a slow chip loses effects, not detail.
// Only screens denser than that are drawn a little softer on the lower levels.
const BUDGET = [2.2e6, 2.2e6, 3.7e6, 8.3e6]

export function useDpr() {
  const level = useQuality((s) => s.level)
  const [area, setArea] = useState(() => window.innerWidth * window.innerHeight)
  useEffect(() => {
    const measure = () => setArea(window.innerWidth * window.innerHeight)
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  const screen = Math.min(window.devicePixelRatio, 2)
  // never below one pixel per CSS pixel, which is what reads as blur
  return Math.max(Math.min(screen, 1), Math.min(screen, Math.sqrt(BUDGET[level] / area)))
}

function guess() {
  const forced = import.meta.env.DEV && new URLSearchParams(location.search).get('quality')
  if (forced) return Number(forced)
  const touch = window.matchMedia('(pointer: coarse)').matches
  const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' })
  if (!gl) return 0
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const name = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  if (/swiftshader|llvmpipe|basic render/i.test(name)) return 0
  if (touch) return /apple/i.test(name) ? 2 : 1
  if (/intel|uhd|iris|mali|adreno|radeon\(tm\) graphics/i.test(name)) return 1
  return 3
}

export const useQuality = create((set) => ({
  level: guess(),
  lower: () => set((s) => ({ level: Math.max(0, s.level - 1) })),
}))
