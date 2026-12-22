import { useEffect, useRef } from 'react'
import { MODELS } from '../app/models'
import { THEMES, useTheme } from '../app/theme'
import { useSound } from '../audio/sound'
import { calm, fx } from '../scene/fx'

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

const MACHINES = Object.values(MODELS)
const COLORS = {
  studio: { fill: '#dfe2e8', spark: MACHINES.map((m) => m.body) },
  arcade: { fill: '#080412', spark: ['#ff2e88', '#19d8ff', '#ffd91a', '#7a3cff'] },
}
const COVER = 420
const CLEAR = 520

// Covers the screen in blocks, swaps the theme while it is covered, then clears the blocks.
// Each canvas pixel is one block; CSS scales it up.
export function Wipe() {
  const canvas = useRef(null)
  const next = useTheme((s) => s.next)

  useEffect(() => {
    if (!next) return
    const c = canvas.current
    const cell = Math.max(26, Math.min(window.innerWidth, window.innerHeight) / 13)
    const cols = (c.width = Math.ceil(window.innerWidth / cell))
    const rows = (c.height = Math.ceil(window.innerHeight / cell))
    const ctx = c.getContext('2d')
    const { fill, spark } = COLORS[next]
    // blocks go diagonally, with some scatter
    const order = Array.from({ length: cols * rows }, (_, i) =>
      ((i % cols) / cols + Math.floor(i / cols) / rows) * 0.36 + Math.random() * 0.28)
    let frame, wait

    const run = (covering, done) => {
      const duration = calm ? 1 : covering ? COVER : CLEAR
      const start = performance.now()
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
        else done()
      }
      frame = requestAnimationFrame(draw)
    }

    run(true, () => {
      useTheme.getState().choose(next)
      // the lights change behind the blocks; uncover once they have
      const start = performance.now()
      const hold = () => {
        if (fx.room.switching && performance.now() - start < 1500) wait = requestAnimationFrame(hold)
        else run(false, () => { ctx.clearRect(0, 0, cols, rows); useTheme.getState().settle() })
      }
      wait = requestAnimationFrame(hold)
    })
    return () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(wait)
    }
  }, [next])

  return <canvas ref={canvas} className="wipe" data-on={Boolean(next)} aria-hidden="true" />
}

// Only the arcade has sounds, so the button appears there
export function SoundButton() {
  const arcade = useTheme((s) => s.theme === 'arcade')
  const { on, toggle } = useSound()
  if (!arcade) return null
  return (
    <button type="button" className="sound" aria-label="Sound" aria-pressed={on} title={on ? 'Turn sound off' : 'Turn sound on'} onClick={toggle}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path className="solid" d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" />
        {on ? <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
      </svg>
    </button>
  )
}
