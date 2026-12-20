import * as THREE from 'three'

// userData for parts that move or change, so Bake leaves them out of the merge
export const LIVE = { live: true }

export function roundedShape(w, h, r, Type = THREE.Shape) {
  const s = new Type()
  const x = w / 2, y = h / 2
  r = Math.min(r, x, y)
  s.moveTo(-x + r, -y)
  s.lineTo(x - r, -y)
  s.absarc(x - r, -y + r, r, -Math.PI / 2, 0)
  s.lineTo(x, y - r)
  s.absarc(x - r, y - r, r, 0, Math.PI / 2)
  s.lineTo(-x + r, y)
  s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI)
  s.lineTo(-x, -y + r)
  s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5)
  return s
}

// A solid with rounded edges. `taper` shrinks the back, like a picture tube.
export function slab(w, h, d, { r = 0.06, bevel = 0.025, taper = 1, hole } = {}) {
  const shape = roundedShape(w - bevel * 2, h - bevel * 2, Math.max(0.001, r - bevel))
  if (hole) shape.holes.push(roundedShape(hole[0] + bevel * 2, hole[1] + bevel * 2, hole[2] + bevel, THREE.Path))
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, d - bevel * 2), bevelSize: bevel, bevelThickness: bevel, bevelSegments: bevel > 0.02 ? 3 : 1,
    curveSegments: r > 0.3 ? 14 : r > 0.08 ? 6 : 3,
  })
  g.translate(0, 0, -d / 2 + bevel)
  if (taper !== 1) {
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const k = THREE.MathUtils.lerp(taper, 1, THREE.MathUtils.smoothstep(p.getZ(i) / d + 0.5, 0, 1))
      p.setX(i, p.getX(i) * k)
      p.setY(i, p.getY(i) * k)
    }
    g.computeVertexNormals()
  }
  return g
}

// Push a flat geometry outwards like the front of a picture tube.
export function curved(g, w, h, amount) {
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (w / 2), y = p.getY(i) / (h / 2)
    p.setZ(i, amount * (1 - x * x * 0.5 - y * y * 0.5))
  }
  g.computeVertexNormals()
  return g
}

export function bladeGeometry(length, width, twist) {
  const g = new THREE.PlaneGeometry(width, length, 2, 5)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i) + length / 2
    const a = twist * (1 - (y / length) * 0.5)
    const k = 0.6 + (y / length) * 0.5
    p.setXYZ(i, x * k * Math.cos(a), y, x * k * Math.sin(a))
  }
  g.computeVertexNormals()
  return g
}

const SEGMENTS = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' }

// One seven-segment digit on a 2D canvas
export function drawDigit(ctx, char, ox, color) {
  const on = SEGMENTS[char] ?? ''
  const w = 62, h = 108, t = 13, oy = 10
  const half = (h - t) / 2
  const bar = (name, px, py, flat) => {
    ctx.fillStyle = on.includes(name) ? color : 'rgba(255,255,255,0.035)'
    ctx.beginPath()
    const l = flat ? w - t : h / 2 - t / 2
    const pts = flat
      ? [[0, t / 2], [t / 2, 0], [l - t / 2, 0], [l, t / 2], [l - t / 2, t], [t / 2, t]]
      : [[t / 2, 0], [t, t / 2], [t, l - t / 2], [t / 2, l], [0, l - t / 2], [0, t / 2]]
    pts.forEach(([a, b], i) => ctx[i ? 'lineTo' : 'moveTo'](ox + px + a, oy + py + b))
    ctx.fill()
  }
  bar('a', t / 2, 0, true)
  bar('g', t / 2, half, true)
  bar('d', t / 2, h - t, true)
  bar('f', 0, t / 2 + 1, false)
  bar('b', w - t, t / 2 + 1, false)
  bar('e', 0, half + t / 2 + 1, false)
  bar('c', w - t, half + t / 2 + 1, false)
}
