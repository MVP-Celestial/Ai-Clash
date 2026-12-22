import * as THREE from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'

// userData for parts that move or change, so Bake leaves them out of the merge
export const LIVE = { live: true }

export function roundedShape(w, h, r) {
  const s = new THREE.Shape()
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

// A solid with soft edges, centred on the origin. `r` rounds the outline, `bevel` the rim.
export function slab(w, h, d, { r = 0.06, bevel = 0.025 } = {}) {
  const shape = roundedShape(w - bevel * 2, h - bevel * 2, Math.max(0.001, r - bevel))
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.001, d - bevel * 2), bevelSize: bevel, bevelThickness: bevel,
    bevelSegments: bevel > 0.04 ? 7 : 3, curveSegments: r > 0.5 ? 28 : r > 0.12 ? 12 : 6,
  })
  g.translate(0, 0, -d / 2 + bevel)
  // extrusions come out faceted; this makes the curves read as one smooth surface
  return toCreasedNormals(g, 0.7)
}

// A fan blade: narrow at the hub, full and rounded at the tip, with a little pitch
export function bladeGeometry(length, width, pitch) {
  const s = new THREE.Shape()
  s.moveTo(-width * 0.14, 0)
  s.bezierCurveTo(-width * 0.3, length * 0.4, -width * 0.75, length * 0.75, -width * 0.35, length * 0.97)
  s.quadraticCurveTo(width * 0.1, length * 1.06, width * 0.42, length * 0.9)
  s.bezierCurveTo(width * 0.5, length * 0.6, width * 0.2, length * 0.3, width * 0.14, 0)
  const g = new THREE.ShapeGeometry(s, 10)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getX(i) * pitch)
  g.computeVertexNormals()
  return g
}

// An arcade token: a six-sided ring around a small diamond, facing +z
export function tokenGeometry(r, thick) {
  const corners = (n, size, turn = 0) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + turn
    return new THREE.Vector2(Math.cos(a) * size, Math.sin(a) * size)
  })
  const ring = new THREE.Shape(corners(6, r))
  ring.holes.push(new THREE.Path(corners(6, r * 0.66).reverse()))
  const solid = { depth: thick, bevelSize: r * 0.06, bevelThickness: r * 0.06, bevelSegments: 2 }
  const parts = [new THREE.ExtrudeGeometry(ring, solid), new THREE.ExtrudeGeometry(new THREE.Shape(corners(4, r * 0.4)), solid)]
  const token = mergeGeometries(parts).translate(0, 0, -thick / 2)
  parts.forEach((g) => g.dispose())
  return token
}

// A tidy grid of round holes, as on a loudspeaker
export function dotGrid(cols, rows, gap, radius) {
  const dots = []
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      dots.push(new THREE.CircleGeometry(radius, 14).translate((x - (cols - 1) / 2) * gap, (y - (rows - 1) / 2) * gap, 0))
    }
  }
  const merged = mergeGeometries(dots)
  dots.forEach((d) => d.dispose())
  return merged
}

// A flat pane with slightly domed normals, so it catches the studio lights like real glass
export function pane(w, h, r, dome = 0.5) {
  const edge = roundedShape(w, h, r).getSpacedPoints(72).slice(0, -1)
  const rings = 7
  const position = [0, 0, 0], normal = [0, 0, 1], index = []
  const n = new THREE.Vector3()
  for (let k = 1; k <= rings; k++) {
    for (const p of edge) {
      const x = (p.x * k) / rings, y = (p.y * k) / rings
      position.push(x, y, 0)
      n.set((x / w) * 2 * dome, (y / h) * 2 * dome, 1).normalize()
      normal.push(n.x, n.y, n.z)
    }
  }
  const c = edge.length
  for (let i = 0; i < c; i++) {
    const j = (i + 1) % c
    index.push(0, 1 + i, 1 + j)
    for (let k = 1; k < rings; k++) {
      const a = 1 + (k - 1) * c, b = a + c
      index.push(a + i, b + i, b + j, a + i, b + j, a + j)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
  g.setIndex(index)
  return g
}

// The centre line of a rounded rectangle as a thin tube, for light edges
export function outline(w, h, r, thick) {
  const points = roundedShape(w, h, r).getSpacedPoints(96).slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, 0))
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.3), 160, thick, 8, true)
}

// Wrap a part made flat in the XY plane round an upright cylinder of radius `R`, whose axis
// stands `R` in front of the origin, as a curved monitor is. x becomes distance along the
// curve and z the distance towards the viewer, so the edges come forward.
export function bend(g, R) {
  const p = g.attributes.position, n = g.attributes.normal
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) / R, rho = R - p.getZ(i)
    p.setXYZ(i, rho * Math.sin(a), p.getY(i), R - rho * Math.cos(a))
    if (n) {
      const nx = n.getX(i), nz = n.getZ(i)
      n.setXYZ(i, nx * Math.cos(a) - nz * Math.sin(a), n.getY(i), nx * Math.sin(a) + nz * Math.cos(a))
    }
  }
  p.needsUpdate = true
  g.computeBoundingSphere()
  return g
}

// A wide block, front face at z `z`, with every edge round: `r` rounds the edges seen from the
// side, `rc` the corners seen from the front. Built in slices across its width, so it bends.
export function curvedSlab(w, h, d, { R, r = 0.05, rc = 0.12, z = 0, slices = 96 }) {
  const ring = roundedShape(d, h, r).getSpacedPoints(64).slice(0, -1)
  const position = [], index = []
  const half = h / 2
  // slices crowd together at the ends, where the corners turn
  const xs = Array.from({ length: slices + 1 }, (_, i) => (w / 2) * Math.sin((Math.PI / 2) * ((2 * i) / slices - 1)))
  const squeeze = (x) => {
    const dx = Math.abs(x) - (w / 2 - rc)
    return dx > 0 ? (half - rc + Math.sqrt(Math.max(0, rc * rc - dx * dx))) / half : 1
  }
  for (const x of xs) {
    const f = squeeze(x)
    for (const p of ring) position.push(x, p.y * f, p.x - d / 2 + z)
  }
  const c = ring.length
  for (let i = 0; i < slices; i++) {
    for (let j = 0; j < c; j++) {
      const a = i * c + j, b = i * c + ((j + 1) % c)
      index.push(a, a + c, b, b, a + c, b + c)
    }
  }
  // close each end with a fan
  for (const [i, dir] of [[0, -1], [slices, 1]]) {
    const centre = position.length / 3
    const f = squeeze(xs[i])
    position.push(xs[i], 0, z - d / 2)
    for (const p of ring) position.push(xs[i], p.y * f, p.x - d / 2 + z)
    for (let j = 0; j < c; j++) {
      const a = centre + 1 + j, b = centre + 1 + ((j + 1) % c)
      index.push(...(dir > 0 ? [centre, b, a] : [centre, a, b]))
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
  g.setIndex(index)
  g.computeVertexNormals()
  return bend(g, R)
}
