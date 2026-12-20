import * as THREE from 'three'

// Smooth random values that repeat every 1 unit, so textures tile without seams.
function lattice(size, seed) {
  const v = Float32Array.from({ length: size * size }, (_, i) => {
    const s = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453
    return s - Math.floor(s)
  })
  return (x, y) => {
    const gx = x * size, gy = y * size
    const x0 = Math.floor(gx), y0 = Math.floor(gy)
    const tx = gx - x0, ty = gy - y0
    const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty)
    const row0 = (y0 % size) * size, row1 = ((y0 + 1) % size) * size
    const c0 = x0 % size, c1 = (x0 + 1) % size
    const top = v[row0 + c0] + (v[row0 + c1] - v[row0 + c0]) * sx
    const bottom = v[row1 + c0] + (v[row1 + c1] - v[row1 + c0]) * sx
    return top + (bottom - top) * sy
  }
}

// Builds a repeating texture from a function of (u, v) that returns [r, g, b] in 0..1.
function paint(size, shade) {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = shade(x / size, y / size)
      const i = (y * size + x) * 4
      data[i] = r * 255
      data[i + 1] = g * 255
      data[i + 2] = b * 255
      data[i + 3] = 255
    }
  }
  const t = new THREE.DataTexture(data, size, size)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

const a = lattice(6, 1), b = lattice(13, 2), c = lattice(29, 3), d = lattice(61, 4), e = lattice(120, 5)

// r: large patches, g: fine speckle, b: medium detail
export const noiseTexture = paint(256, (u, v) => [
  a(u, v) * 0.55 + b(u, v) * 0.3 + c(u, v) * 0.15,
  c(u, v) * 0.35 + d(u, v) * 0.4 + e(u, v) * 0.25,
  b(u, v) * 0.45 + c(u, v) * 0.35 + d(u, v) * 0.2,
])

const puddle = (u, v) => THREE.MathUtils.smoothstep(a(u, v) * 0.55 + b(u, v) * 0.3 + c(u, v) * 0.15, 0.4, 0.58)

// Wet concrete: the dry parts are rough, the puddles are smooth and dark.
export const floorRoughness = paint(512, (u, v) => {
  const r = 0.08 + puddle(u, v) * (0.62 + d(u, v) * 0.25)
  return [r, r, r]
})
export const floorColor = paint(512, (u, v) => {
  const s = (0.35 + puddle(u, v) * 0.4) * (0.65 + d(u, v) * 0.3 + e(u, v) * 0.2)
  return [s, s * 0.99, s * 0.97]
})
floorColor.colorSpace = THREE.SRGBColorSpace
for (const t of [floorRoughness, floorColor]) t.repeat.set(2.4, 1.8)
