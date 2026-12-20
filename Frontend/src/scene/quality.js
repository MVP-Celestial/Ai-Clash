import { useEffect, useState } from 'react'
import { create } from 'zustand'

// 3 = full effects ... 1 = light, 0 = lowest (no floor reflection, no shadows).
// Starts from a guess about the graphics chip, then steps down if the frame rate stays low.

// How many pixels each level may draw per frame. A phone screen is small, so the same
// budget gives it a sharp picture where a large monitor gets a softer one.
const BUDGET = [0.5e6, 0.75e6, 1.4e6, 2.6e6]

export function useDpr() {
  const level = useQuality((s) => s.level)
  const [area, setArea] = useState(() => window.innerWidth * window.innerHeight)
  useEffect(() => {
    const measure = () => setArea(window.innerWidth * window.innerHeight)
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  return Math.max(0.75, Math.min(window.devicePixelRatio, 2, Math.sqrt(BUDGET[level] / area)))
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
