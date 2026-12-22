import { MODELS } from '../app/models'

// Printed art for Mistral's bartop cabinet, all drawn in code from the contestants themselves.

const SNES = { red: '#ff3448', yellow: '#ffc21f', green: '#22d36b', blue: '#3f7bff' }

// Pixel stickers of the three machines, and a star.
// K housing black, D screen, W white, Y yellow, B the machine's own plastic.
export const STICKERS = {
  gemini: {
    ink: { B: MODELS.gemini.body },
    rows: [
      'KKKKKKKKKKKKK',
      'KDDDDDDDDDDDK',
      'KDDDWDDDWDDDK',
      'KDDDWDDDWDDDK',
      'KDDDDDDDDDDDK',
      'KDDDDWWWDDDDK',
      'KKKKKKKKKKKKK',
      '.....BBB.....',
      '..BBBBBBBBB..',
    ],
  },
  mistral: {
    ink: { B: MODELS.mistral.body },
    rows: [
      'BBBBBBBBBBB',
      'BYYYYYYYYYB',
      'BKKKKKKKKKB',
      'BKDDDDDDDKB',
      'BKDWDDDWDKB',
      'BKDDDDDDDKB',
      'BKDDWWWDDKB',
      'BKDDDDDDDKB',
      'BKKKKKKKKKB',
      'BBKKKKKKKBB',
      'BBBBBBBBBBB',
      'BBBBBBBBBBB',
    ],
  },
  cohere: {
    ink: { B: MODELS.cohere.body },
    rows: [
      '.BB.......BB.',
      'BKWB.....BWKB',
      '.BB.BBBBB.BB.',
      '...BDDDDDB...',
      '..BDDDDDDDB..',
      '..BDWDDDWDB..',
      '..BDDDDDDDB..',
      '..BDDWWWDDB..',
      '...BDDDDDB...',
      '....BBBBB....',
      '......B......',
      '...BBBBBBB...',
    ],
  },
  star: {
    ink: {},
    rows: [
      '....Y....',
      '....Y....',
      '...YYY...',
      'YYYYYYYYY',
      '.YYYYYYY.',
      '..YYYYY..',
      '..YY.YY..',
      '.YY...YY.',
      'Y.......Y',
    ],
  },
}

const BASE = { K: '#0b0b10', D: '#1c1d2b', W: '#ffffff', Y: SNES.yellow }

// A die-cut vinyl sticker: the pixel art on a white border. Returns its width / height.
export function drawSticker(canvas, kind, px = 16) {
  const { rows, ink } = STICKERS[kind]
  const colours = { ...BASE, ...ink }
  const edge = px
  canvas.width = rows[0].length * px + edge * 2
  canvas.height = rows.length * px + edge * 2
  const x = canvas.getContext('2d')
  const each = (paint) => rows.forEach((row, j) => [...row].forEach((c, i) => { if (c !== '.') paint(c, edge + i * px, edge + j * px) }))
  x.fillStyle = '#ffffff'
  each((c, l, t) => x.fillRect(l - edge * 0.7, t - edge * 0.7, px + edge * 1.4, px + edge * 1.4))
  each((c, l, t) => {
    x.fillStyle = colours[c]
    x.fillRect(l, t, px, px)
  })
  return canvas.width / canvas.height
}

// The lit sign on top: a dark panel with a thin double frame, Mistral's face in a soft glow,
// a fine rule leading to it from each side, and the four button colours as a quiet signature
export function drawMarquee(canvas) {
  const x = canvas.getContext('2d')
  const { width: w, height: h } = canvas
  const cx = w / 2, cy = h * 0.47
  const glow = MODELS.mistral.glow

  const ground = x.createLinearGradient(0, 0, 0, h)
  ground.addColorStop(0, '#1c100c')
  ground.addColorStop(1, '#0c0706')
  x.fillStyle = ground
  x.fillRect(0, 0, w, h)

  // a soft halo behind the face
  const halo = x.createRadialGradient(cx, cy, 0, cx, cy, h * 0.55)
  halo.addColorStop(0, 'rgba(255, 90, 34, 0.22)')
  halo.addColorStop(1, 'rgba(255, 90, 34, 0)')
  x.fillStyle = halo
  x.fillRect(0, 0, w, h)

  // the double frame
  const frame = (inset, alpha, width) => {
    x.strokeStyle = `rgba(255, 138, 76, ${alpha})`
    x.lineWidth = width
    x.strokeRect(inset, inset, w - inset * 2, h - inset * 2)
  }
  frame(h * 0.07, 0.75, h * 0.012)
  frame(h * 0.11, 0.25, h * 0.006)

  // a rule from each side toward the face, fading as it nears it, ending in a small diamond
  const p = h * 0.06
  for (const s of [-1, 1]) {
    const from = cx + s * (w / 2 - h * 0.2)
    const to = cx + s * p * 6
    const rule = x.createLinearGradient(from, 0, to, 0)
    rule.addColorStop(0, 'rgba(255, 138, 76, 0)')
    rule.addColorStop(1, 'rgba(255, 138, 76, 0.7)')
    x.fillStyle = rule
    x.fillRect(Math.min(from, to), cy - h * 0.004, Math.abs(to - from), h * 0.008)
    x.fillStyle = 'rgba(255, 138, 76, 0.85)'
    x.beginPath()
    const d = h * 0.018, at = to + s * d * 1.6
    x.moveTo(at, cy - d); x.lineTo(at + d, cy); x.lineTo(at, cy + d); x.lineTo(at - d, cy)
    x.fill()
  }

  // the face
  x.fillStyle = glow
  x.shadowColor = glow
  x.shadowBlur = p * 1.2
  for (const s of [-1, 1]) x.fillRect(cx + s * p * 2.2 - p, cy - p * 2, p * 2, p * 2)
  x.fillRect(cx - p * 2, cy + p * 1.2, p * 4, p)
  x.fillRect(cx - p * 3, cy + p * 0.2, p, p)
  x.fillRect(cx + p * 2, cy + p * 0.2, p, p)
  x.shadowBlur = 0

  // the four button colours, small, under the face
  const dot = h * 0.018
  ;[SNES.red, SNES.yellow, SNES.green, SNES.blue].forEach((c, i) => {
    x.fillStyle = c
    x.beginPath()
    x.arc(cx + (i - 1.5) * dot * 3.4, h * 0.8, dot, 0, Math.PI * 2)
    x.fill()
  })
}
