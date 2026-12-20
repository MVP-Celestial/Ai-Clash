import * as THREE from 'three'

const SANS = '"Mona Sans Variable", system-ui, sans-serif'
const MONO = '"Martian Mono Variable", ui-monospace, monospace'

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
