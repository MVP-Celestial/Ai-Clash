import * as THREE from 'three'

// Types an answer onto a canvas used by the screen shader.
// Red channel = ink, green channel = code.
export class Terminal {
  constructor(width, height, size, { font, scale, failed }) {
    this.font = font
    this.failed = failed
    this.canvas = document.createElement('canvas')
    this.canvas.width = width
    this.canvas.height = height
    this.ctx = this.canvas.getContext('2d')
    this.size = Math.round(size * scale)
    this.lead = scale > 1 ? 1.05 : 1.5 // VT323 has its line gap built in
    this.texture = new THREE.CanvasTexture(this.canvas)
    this.texture.anisotropy = 8
    this.key = ''
    this.draw('', 'waiting')
  }

  draw(text, status, reason) {
    const key = `${status}:${text.length}:${reason ?? ''}`
    if (key === this.key) return
    this.key = key
    const { ctx, canvas, size, font } = this
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    if (status === 'failed') {
      ctx.fillStyle = '#f00'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.font = `700 ${size * (this.lead > 1.2 ? 1.75 : 1.6)}px ${font}`
      ctx.fillText(this.failed, canvas.width / 2, canvas.height / 2 - size)
      ctx.font = `400 ${size * (this.lead > 1.2 ? 0.8 : 1)}px ${font}`
      this.wrap(reason ?? '', Math.floor(canvas.width / (size * (this.lead > 1.2 ? 0.6 : 0.42)))).forEach((l, i) =>
        ctx.fillText(l, canvas.width / 2, canvas.height / 2 + size * (1 + i * 1.5)),
      )
      this.texture.needsUpdate = true
      return
    }

    ctx.font = `500 ${size}px ${font}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    const charW = ctx.measureText('M').width
    const cols = Math.floor(canvas.width / charW)
    const lineH = size * this.lead
    const rows = Math.floor(canvas.height / lineH)

    const lines = []
    let code = false
    for (const raw of text.split('\n')) {
      if (raw.trim().startsWith('```')) { code = !code; continue }
      if (/^\|[-|\s:]+\|$/.test(raw)) continue
      let clean = code ? raw : raw.replace(/\*\*|`|^#+ /g, '')
      if (!code && /^\|.*\|$/.test(clean)) clean = clean.split('|').slice(1, -1).map((c) => c.trim()).join('  ')
      for (const l of this.wrap(clean, cols)) lines.push([l, code])
    }
    const shown = lines.slice(-rows)
    shown.forEach(([l, isCode], i) => {
      ctx.fillStyle = isCode ? '#ff0' : '#f00'
      ctx.fillText(l, 0, i * lineH)
    })
    if (status === 'writing') {
      const last = shown.at(-1)?.[0] ?? ''
      ctx.fillStyle = '#ff0'
      ctx.fillRect(last.length * charW + 3, Math.max(0, shown.length - 1) * lineH, charW * 0.9, size * 1.1)
    }
    this.texture.needsUpdate = true
  }

  wrap(line, cols) {
    if (line.length <= cols) return [line]
    const out = []
    let current = ''
    for (let word of line.split(' ')) {
      while (word.length > cols) {
        if (current) { out.push(current); current = '' }
        out.push(word.slice(0, cols))
        word = word.slice(cols)
      }
      if (current && current.length + word.length + 1 > cols) { out.push(current); current = word }
      else current = current ? `${current} ${word}` : word
    }
    out.push(current)
    return out
  }
}
