import * as THREE from 'three'
import { IDS, MODELS } from '../app/models'

const SANS = '"Mona Sans Variable", system-ui, sans-serif'
const MONO = '"Martian Mono Variable", ui-monospace, monospace'

// The largest type size at which every line fits the box. `font` makes the font for a size.
function fit(ctx, font, lines, width, height, lead) {
  let size = height / (lines.length * lead)
  ctx.font = font(size)
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width))
  if (widest > width) size *= width / widest
  ctx.font = font(size)
  return size
}

// Types an answer onto a canvas used by the screen shader.
// Red channel = ink, green channel = code and the cursor.
export class Terminal {
  constructor(width, height, size) {
    this.canvas = document.createElement('canvas')
    this.canvas.width = width
    this.canvas.height = height
    this.ctx = this.canvas.getContext('2d')
    this.size = size
    this.texture = new THREE.CanvasTexture(this.canvas)
    this.texture.anisotropy = 8
    this.widths = new Map()
    this.key = ''
    this.draw('', 'waiting')
  }

  draw(text, status, reason) {
    const key = `${status}:${text.length}:${reason ?? ''}`
    if (key === this.key) return
    this.key = key
    const { ctx, canvas, size } = this
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    this.texture.needsUpdate = true

    const body = `500 ${size}px ${SANS}`
    const mono = `450 ${size * 0.74}px ${MONO}`
    if (status === 'failed') {
      ctx.fillStyle = '#f00'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `700 ${size * 1.7}px ${SANS}`
      ctx.fillText('No answer', canvas.width / 2, canvas.height / 2 - size * 1.2)
      ctx.font = body
      this.wrap(reason ?? '', canvas.width * 0.92).forEach((l, i) => ctx.fillText(l, canvas.width / 2, canvas.height / 2 + size * (0.7 + i * 1.35)))
      return
    }

    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    const lead = size * 1.42
    const rows = Math.floor(canvas.height / lead)
    const lines = []
    let code = false
    for (const raw of text.split('\n')) {
      if (raw.trim().startsWith('```')) { code = !code; continue }
      if (/^\|[-|\s:]+\|$/.test(raw)) continue
      let clean = code ? raw : raw.replace(/\*\*|`|^#+ /g, '')
      if (!code && /^\|.*\|$/.test(clean)) clean = clean.split('|').slice(1, -1).map((c) => c.trim()).join('   ')
      ctx.font = code ? mono : body
      for (const l of this.wrap(clean, canvas.width)) lines.push([l, code])
    }
    const shown = lines.slice(-rows)
    shown.forEach(([l, isCode], i) => {
      ctx.font = isCode ? mono : body
      ctx.fillStyle = isCode ? '#ff0' : '#f00'
      ctx.fillText(l, 0, i * lead + (isCode ? size * 0.15 : 0))
    })
    if (status === 'writing') {
      const [last, isCode] = shown.at(-1) ?? ['', false]
      ctx.font = isCode ? mono : body
      ctx.fillStyle = '#ff0'
      ctx.beginPath()
      ctx.roundRect(ctx.measureText(last).width + size * 0.2, Math.max(0, shown.length - 1) * lead, size * 0.16, size * 1.05, size * 0.08)
      ctx.fill()
    }
  }

  // Attract mode: a card instead of an answer. 'scores' is the table of wins with this
  // machine's own row lit; 'start' is PRESS START, drawn only while `lit` so it blinks.
  card(kind, id, wins, lit) {
    const key = `card:${kind}:${id}:${IDS.map((k) => wins[k]).join()}:${kind === 'start' && lit}`
    if (key === this.key) return
    this.key = key
    const { ctx, canvas } = this
    const { width: w, height: h } = canvas
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, w, h)
    this.texture.needsUpdate = true
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    if (kind === 'start') {
      if (!lit) return
      const size = fit(ctx, (s) => `800 ${s}px ${SANS}`, ['PRESS', 'START'], w * 0.9, h * 0.8, 1.05)
      ctx.fillStyle = '#ff0'
      ctx.fillText('PRESS', w / 2, h / 2 - size * 0.53)
      ctx.fillText('START', w / 2, h / 2 + size * 0.53)
      return
    }

    const PLACE = ['1ST', '2ND', '3RD']
    const ranked = [...IDS].sort((a, b) => wins[b] - wins[a])
    const rows = ranked.map((k, i) => `${PLACE[i]} ${MODELS[k].name.toUpperCase().padEnd(7)} ${String(Math.min(wins[k], 99)).padStart(2, '0')}`)
    const lines = ['HI-SCORE', ...rows]
    const size = fit(ctx, (s) => `600 ${s}px ${MONO}`, lines, w * 0.94, h * 0.86, 1.45)
    const lead = size * 1.45
    const top = h / 2 - (lines.length - 1) * lead / 2 - lead * 0.15
    ctx.font = `600 ${size}px ${MONO}`
    lines.forEach((line, i) => {
      // the title and this machine's own row in its colour, the rest in white
      ctx.fillStyle = i === 0 || ranked[i - 1] === id ? '#ff0' : '#f00'
      ctx.fillText(line, w / 2, top + i * lead + (i > 0 ? lead * 0.3 : 0))
    })
  }

  measure(word) {
    const key = this.ctx.font + word
    let w = this.widths.get(key)
    if (w == null) {
      w = this.ctx.measureText(word).width
      if (this.widths.size > 4000) this.widths.clear()
      this.widths.set(key, w)
    }
    return w
  }

  // breaks a line by the real width of its words
  wrap(line, max) {
    const space = this.measure(' ')
    const out = []
    let current = '', width = 0
    for (let word of line.split(' ')) {
      while (this.measure(word) > max && word.length > 1) {
        let cut = word.length - 1
        while (cut > 1 && this.measure(word.slice(0, cut)) > max) cut--
        if (current) { out.push(current); current = ''; width = 0 }
        out.push(word.slice(0, cut))
        word = word.slice(cut)
      }
      const w = this.measure(word)
      if (current && width + space + w > max) { out.push(current); current = word; width = w }
      else { width += (current ? space : 0) + w; current = current ? `${current} ${word}` : word }
    }
    out.push(current)
    return out
  }
}
