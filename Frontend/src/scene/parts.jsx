import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { black, glass, useKit } from './materials'
import { LIVE, curved, drawDigit, roundedShape, slab } from './geometry'
import { fx } from './fx'

export function Slab({ size, r, bevel, taper, hole, ...props }) {
  const key = JSON.stringify({ size, r, bevel, taper, hole })
  const geometry = useMemo(() => {
    const o = JSON.parse(key)
    return slab(...o.size, o)
  }, [key])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} castShadow receiveShadow {...props} />
}

// A picture tube: housing, rim, glowing face and glass.
export function Screen({ w, h, r, face, paint, neon, rim = 0.11, depth = 0.34, back = 0.7, curve = 0.07, ...props }) {
  const picture = useMemo(() => curved(new THREE.PlaneGeometry(w, h, 12, 12), w, h, curve), [w, h, curve])
  const cover = useMemo(() => curved(new THREE.ShapeGeometry(roundedShape(w, h, r), 24), w, h, curve), [w, h, r, curve])
  useEffect(() => () => { picture.dispose(); cover.dispose() }, [picture, cover])
  return (
    <group {...props}>
      <Slab size={[w + rim * 2, h + rim * 2, depth]} r={r + rim} bevel={Math.min(0.035, rim * 0.28)} hole={[w, h, r]} material={paint} />
      <Slab size={[w + 0.045, h + 0.045, depth * 0.6]} r={r + 0.02} bevel={0.012} hole={[w - 0.035, h - 0.035, Math.max(0.01, r - 0.015)]} position-z={0.03} material={black} />
      <Slab size={[w + rim, h + rim, back]} r={r + rim * 0.5} taper={0.55} position-z={-depth / 2 - back / 2 + 0.05} material={paint} />
      {neon && <Outline w={w + rim * 1.1} h={h + rim * 1.1} r={r + rim * 0.55} thick={Math.min(0.024, rim * 0.28)} material={neon} position-z={depth / 2 + 0.008} />}
      <group userData={LIVE}>
        <mesh geometry={picture} material={face} position-z={depth / 2 - Math.min(0.13, depth * 0.4)} />
        <mesh geometry={cover} material={glass} position-z={depth / 2 - Math.min(0.115, depth * 0.34)} renderOrder={2} />
      </group>
    </group>
  )
}

// A glowing tube that follows a rounded rectangle
function Outline({ w, h, r, thick, ...props }) {
  const geometry = useMemo(() => {
    const points = roundedShape(w, h, r).getSpacedPoints(56).slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, 0))
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true, 'catmullrom', 0.3), 84, thick, 6, true)
  }, [w, h, r, thick])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} {...props} />
}

const boltGeometry = new THREE.CylinderGeometry(0.026, 0.026, 0.024, 6).rotateX(Math.PI / 2)

export function Bolts({ at }) {
  const ref = useRef()
  const { steel } = useKit()
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const z = new THREE.Vector3(0, 0, 1)
    const one = new THREE.Vector3(1, 1, 1)
    at.forEach((p, i) => ref.current.setMatrixAt(i, m.compose(new THREE.Vector3(...p), q.setFromAxisAngle(z, i * 1.7), one)))
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.computeBoundingSphere()
  }, [at])
  return <instancedMesh ref={ref} args={[boltGeometry, steel, at.length]} />
}

export function Vent({ w, rows, gap = 0.055, ...props }) {
  return (
    <group {...props}>
      {Array.from({ length: rows }, (_, i) => (
        <mesh key={i} position-y={-i * gap} material={black}>
          <boxGeometry args={[w, gap * 0.48, 0.02]} />
        </mesh>
      ))}
    </group>
  )
}

export function Knob({ size = 0.07, turn = 0, ...props }) {
  return (
    <group {...props} rotation-z={turn}>
      <mesh rotation-x={Math.PI / 2} material={black} castShadow>
        <cylinderGeometry args={[size * 0.85, size, 0.07, 24]} />
      </mesh>
      <mesh position={[0, size * 0.45, 0.037]}>
        <boxGeometry args={[size * 0.14, size * 0.7, 0.006]} />
        <meshStandardMaterial color="#d8d4c8" roughness={0.6} />
      </mesh>
    </group>
  )
}

export function Pipe({ points, radius = 0.04, material, segments = 28, ...props }) {
  const key = JSON.stringify(points)
  const { steel } = useKit()
  const geometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(JSON.parse(key).map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.4)
    return new THREE.TubeGeometry(curve, segments, radius, 8)
  }, [key, radius, segments])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} material={material ?? steel} castShadow receiveShadow {...props} />
}

// Enamel name plate
export function Plate({ text, color, w = 0.9, h = 0.2, ...props }) {
  const { font, size, glow } = useKit().plate
  const texture = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = Math.round((512 * h) / w)
    const x = c.getContext('2d')
    x.fillStyle = color
    x.fillRect(0, 0, c.width, c.height)
    x.strokeStyle = x.fillStyle = '#0b0b0c'
    x.lineWidth = 5
    x.strokeRect(9, 9, c.width - 18, c.height - 18)
    x.font = `${font.replace('{}', c.height * size)}, sans-serif`
    x.textAlign = 'center'
    x.textBaseline = 'middle'
    x.fillText(text, c.width / 2, c.height * 0.54, c.width * 0.8)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [text, color, w, h, font, size])
  useEffect(() => () => texture.dispose(), [texture])
  const screws = useMemo(() => [[-w / 2 + 0.035, 0, 0.012], [w / 2 - 0.035, 0, 0.012]], [w])
  return (
    <group {...props}>
      <mesh>
        <boxGeometry args={[w, h, 0.02]} />
        <meshStandardMaterial map={texture} emissiveMap={texture} emissive="#ffffff" emissiveIntensity={glow} roughness={0.42} metalness={0.1} />
      </mesh>
      <Bolts at={screws} />
    </group>
  )
}

// Seven-segment score counter
export function ScoreDisplay({ id, color, w = 0.62, ...props }) {
  const h = w * 0.42
  const texture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 300
    canvas.height = 128
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  }, [])
  useEffect(() => () => texture.dispose(), [texture])
  const shown = useRef(null)
  const screen = useRef()

  useFrame(() => {
    const m = fx.machines[id]
    const lit = m.showScore > 0.5
    const value = lit ? m.score.toFixed(1).padStart(4, ' ') : ''
    if (value === shown.current) return
    shown.current = value
    const { map } = screen.current
    const x = map.image.getContext('2d')
    x.fillStyle = '#060607'
    x.fillRect(0, 0, 300, 128)
    x.save()
    x.transform(1, 0, -0.07, 1, 12, 0)
    const digits = [...value.replace('.', '').padEnd(3)]
    digits.slice(0, 3).forEach((d, i) => drawDigit(x, d, 22 + i * 88, color))
    if (lit) {
      x.fillStyle = color
      x.fillRect(22 + 2 * 88 - 20, 106, 12, 12)
    }
    x.restore()
    map.needsUpdate = true
  })

  return (
    <group {...props}>
      <Slab size={[w + 0.12, h + 0.12, 0.08]} r={0.05} bevel={0.015} hole={[w, h, 0.02]} material={black} />
      <mesh position-z={0.005} userData={LIVE}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial ref={screen} map={texture} color={[1.9, 1.9, 1.9]} />
      </mesh>
    </group>
  )
}
