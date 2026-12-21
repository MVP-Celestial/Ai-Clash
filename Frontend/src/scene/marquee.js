import { IDS } from '../app/models'

const SANS = '"Mona Sans Variable", system-ui, sans-serif'
const MONO = '"Martian Mono Variable", ui-monospace, monospace'
const AMBER = '#ffd84a'
const RED = '#ff4d6d'

const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16)
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

// The lit sign on top of a cabinet: the name in heavy slanted type over a sunset of stripes
export function drawMarquee(canvas, name, glow) {
  const x = canvas.getContext('2d')
  const { width: w, height: h } = canvas
  x.setTransform(1, 0, 0, 1, 0, 0)
  const bg = x.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#07041a')
  bg.addColorStop(0.55, '#0d0726')
  bg.addColorStop(1, rgba(glow, 0.55))
  x.fillStyle = bg
  x.fillRect(0, 0, w, h)

  // stripes that thicken towards the bottom, behind the name
  for (let i = 0; i < 7; i++) {
    const k = i / 6
    const y = h * (0.5 + k * k * 0.46)
    x.fillStyle = rgba(glow, 0.18 + k * 0.4)
    x.fillRect(0, y, w, h * (0.012 + k * 0.03))
  }

  // chevrons point in at the name from both sides
  x.fillStyle = rgba(glow, 0.9)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const cx = w / 2 + side * (w * 0.43 - i * h * 0.16)
      const cy = h * 0.47
      const s = h * 0.1
      x.beginPath()
      x.moveTo(cx + side * s * 0.5, cy - s)
      x.lineTo(cx - side * s * 0.5, cy)
      x.lineTo(cx + side * s * 0.5, cy + s)
      x.lineTo(cx + side * s * 0.9, cy + s)
      x.lineTo(cx - side * s * 0.1, cy)
      x.lineTo(cx + side * s * 0.9, cy - s)
      x.closePath()
      x.globalAlpha = 1 - i * 0.28
      x.fill()
    }
  }
  x.globalAlpha = 1

  // the name, slanted like a racing logo, with a halo of its own colour
  const size = h * 0.5
  x.font = `900 ${size}px ${SANS}`
  x.letterSpacing = `${size * 0.04}px`
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  const label = name.toUpperCase()
  const fit = Math.min(1, (w * 0.66) / x.measureText(label).width)
  x.setTransform(fit, 0, -0.24 * fit, 1, w / 2 + h * 0.12, h * 0.48)
  x.lineJoin = 'round'
  x.shadowColor = glow
  x.shadowBlur = h * 0.16
  x.strokeStyle = glow
  x.lineWidth = size * 0.12
  x.strokeText(label, 0, 0)
  x.shadowBlur = 0
  const ink = x.createLinearGradient(0, -size / 2, 0, size / 2)
  ink.addColorStop(0, '#ffffff')
  ink.addColorStop(0.55, '#ffffff')
  ink.addColorStop(1, rgba(glow, 1))
  x.fillStyle = ink
  x.fillText(label, 0, 0)
  x.setTransform(1, 0, 0, 1, 0, 0)

  // a thin frame inside the edge of the light box
  x.strokeStyle = rgba(glow, 0.8)
  x.lineWidth = h * 0.025
  x.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h - h * 0.1)
}

const two = (n) => String(Math.min(n, 99)).padStart(2, '0')

// The line under the name, which follows the round. Between rounds it takes turns
// with the tally of wins, once there is one.
export function statusOf(id, { phase, answers, winner }, glow, { wins, leader, t }) {
  const a = answers[id]
  if (phase === 'idle') {
    if (wins && t % 7 > 4) return leader === id ? { text: `HI-SCORE ${two(wins[id])}`, color: '#ffffff', blink: false } : { text: `WINS ${two(wins[id])}`, color: glow, blink: false }
    return { text: 'INSERT COIN', color: AMBER, blink: true }
  }
  if (phase === 'error') return { text: 'OUT OF ORDER', color: RED, blink: false }
  if (a.status === 'failed') return { text: 'TILT', color: RED, blink: true }
  if (phase === 'verdict') {
    if (a.score == null) return { text: 'TILT', color: RED, blink: false }
    if (!winner) return { text: 'DRAW', color: glow, blink: true }
    return winner === id ? { text: 'WINNER', color: '#ffffff', blink: true } : { text: 'GAME OVER', color: RED, blink: false }
  }
  if (phase === 'judging') return { text: 'JUDGING', color: AMBER, blink: false }
  if (a.status === 'done') return { text: 'STAGE CLEAR', color: glow, blink: false }
  if (a.status === 'writing') return { text: `PLAYER ${IDS.indexOf(id) + 1}`, color: glow, blink: false }
  return { text: 'LOADING', color: glow, blink: true }
}

// A crown in square lamps, for the sign of the model with the most wins
const CROWN = ['X..X..X', 'XX.X.XX', 'XXXXXXX', 'XXXXXXX', '.......', 'XXXXXXX']
export const CROWN_RATIO = CROWN[0].length / CROWN.length

export function drawCrown(canvas) {
  const x = canvas.getContext('2d')
  const { width: w, height: h } = canvas
  const cell = Math.min(w / (CROWN[0].length + 1), h / (CROWN.length + 1))
  const left = (w - cell * CROWN[0].length) / 2
  const top = (h - cell * CROWN.length) / 2
  x.clearRect(0, 0, w, h)
  x.shadowColor = AMBER
  x.shadowBlur = cell * 0.8
  CROWN.forEach((row, j) => [...row].forEach((c, i) => {
    if (c !== 'X') return
    x.fillStyle = j === 2 && i % 2 === 1 ? '#ffffff' : AMBER
    x.fillRect(left + i * cell + cell * 0.08, top + j * cell + cell * 0.08, cell * 0.84, cell * 0.84)
  }))
}

export function drawStatus(canvas, { text, color }) {
  const x = canvas.getContext('2d')
  const { width: w, height: h } = canvas
  x.clearRect(0, 0, w, h)
  x.fillStyle = '#05030f'
  x.fillRect(0, 0, w, h)
  x.font = `600 ${h * 0.56}px ${MONO}`
  x.letterSpacing = `${h * 0.12}px`
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  x.shadowColor = color
  x.shadowBlur = h * 0.3
  x.fillStyle = color
  x.fillText(text, w / 2, h * 0.54)
  x.shadowBlur = 0
}
