import { useEffect, useRef } from 'react'
import { THEMES, useTheme } from '../app/theme'
import { calm } from '../scene/fx'

export function ThemeSwitch() {
  const theme = useTheme((s) => s.next ?? s.theme)
  const request = useTheme((s) => s.request)
  return (
    <div className="themes" role="group" aria-label="Theme">
      {Object.entries(THEMES).map(([id, { name }]) => (
        <button key={id} type="button" aria-pressed={theme === id} onClick={() => request(id)}>{name}</button>
      ))}
    </div>
  )
}

const COLORS = {
  workshop: { fill: '#060605', spark: ['#ff8a2e', '#8a4413', '#2c1a0c'] },
  arcade: { fill: '#080412', spark: ['#ff2e88', '#19d8ff', '#ffd91a', '#7a3cff'] },
}
const COVER = 420
const CLEAR = 520

// Covers the screen in blocks while the room is rebuilt, then clears them.
// Each canvas pixel is one block; CSS scales it up.
export function Wipe() {
  const canvas = useRef(null)
  const next = useTheme((s) => s.next)
  const last = useRef(null)

  useEffect(() => {
    const c = canvas.current
    const target = next ?? last.current
    if (!target) return
    last.current = next
    const cell = Math.max(26, Math.min(window.innerWidth, window.innerHeight) / 13)
    const cols = (c.width = Math.ceil(window.innerWidth / cell))
    const rows = (c.height = Math.ceil(window.innerHeight / cell))
    const ctx = c.getContext('2d')
    const { fill, spark } = COLORS[target]
    // blocks go diagonally, with some scatter
    const order = Array.from({ length: cols * rows }, (_, i) =>
      ((i % cols) / cols + Math.floor(i / cols) / rows) * 0.36 + Math.random() * 0.28)
    const covering = Boolean(next)
    const duration = calm ? 1 : covering ? COVER : CLEAR
    const start = performance.now()
    let frame

    const draw = (now) => {
      const p = Math.min(1, (now - start) / duration)
      ctx.clearRect(0, 0, cols, rows)
      order.forEach((o, i) => {
        const age = covering ? p - o : o + 0.08 - p
        if (covering ? age < 0 && p < 1 : age < 0) return
        ctx.fillStyle = age < 0.09 && p < 1 ? spark[i % spark.length] : fill
        ctx.fillRect(i % cols, Math.floor(i / cols), 1, 1)
      })
      if (p < 1) frame = requestAnimationFrame(draw)
      else if (covering) useTheme.getState().commit()
      else ctx.clearRect(0, 0, cols, rows)
    }
    draw(start)
    // without WebGL no scene reports back, so uncover after a while anyway
    const fallback = covering && setTimeout(() => useTheme.getState().settle(), 6000)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(fallback)
    }
  }, [next])

  return <canvas ref={canvas} className="wipe" data-on={Boolean(next)} aria-hidden="true" />
}
