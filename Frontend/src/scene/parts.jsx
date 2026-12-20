import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MODELS } from '../app/models'
import { calm, fx } from './fx'
import { LIVE, dotGrid, outline, pane, slab, tokenGeometry } from './geometry'
import { KIT, bezel, black, glass, steel } from './materials'

function useGeometry(make, deps) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geometry = useMemo(make, deps)
  useEffect(() => () => geometry.dispose(), [geometry])
  return geometry
}

// A block with a rounded outline seen from the front
export function Slab({ size: [w, h, d], r, bevel, ...props }) {
  const geometry = useGeometry(() => slab(w, h, d, { r, bevel }), [w, h, d, r, bevel])
  return <mesh geometry={geometry} castShadow receiveShadow {...props} />
}

// The same block with a rounded outline seen from above
export function Puck({ size: [w, h, d], ...props }) {
  return <Slab size={[w, d, h]} rotation-x={-Math.PI / 2} {...props} />
}

// A housing with a black glass front. The face sits just under the pane.
export function Screen({ id, w, h, r, face, rim = 0.12, depth = 0.6, bevel = 0.09, ...props }) {
  const picture = useGeometry(() => new THREE.PlaneGeometry(w, h), [w, h])
  const cover = useGeometry(() => pane(w, h, r), [w, h, r])
  const line = useGeometry(() => outline(w + 0.035, h + 0.035, r + 0.017, 0.011), [w, h, r])
  const { body, edge } = KIT[id]
  const front = depth / 2
  return (
    <group {...props}>
      <Slab size={[w + rim * 2, h + rim * 2, depth]} r={r + rim} bevel={bevel} material={body} />
      <Slab size={[w + 0.05, h + 0.05, 0.05]} r={r + 0.025} bevel={0.012} position-z={front} material={bezel} />
      <mesh geometry={line} material={edge} position-z={front + 0.026} userData={LIVE} />
      <group userData={LIVE}>
        <mesh geometry={picture} material={face} position-z={front + 0.028} />
        <mesh geometry={cover} material={glass} position-z={front + 0.034} renderOrder={2} />
      </group>
    </group>
  )
}

// A name printed on the plastic
export function Print({ id, height, ...props }) {
  const { texture, ratio } = useMemo(() => {
    const c = document.createElement('canvas')
    const x = c.getContext('2d')
    const font = '700 96px "Mona Sans Variable", sans-serif'
    x.font = font
    c.width = Math.ceil(x.measureText(MODELS[id].name).width) + 16
    c.height = 136
    x.font = font
    x.fillStyle = '#fff'
    x.textBaseline = 'middle'
    x.fillText(MODELS[id].name, 8, 68)
    const map = new THREE.CanvasTexture(c)
    map.anisotropy = 8
    return { texture: map, ratio: c.width / c.height }
  }, [id])
  const ref = useRef()
  useEffect(() => () => texture.dispose(), [texture])
  useFrame(() => { ref.current.color.copy(KIT[id].print.color) })
  return (
    <mesh userData={LIVE} {...props}>
      <planeGeometry args={[height * ratio, height]} />
      <meshBasicMaterial ref={ref} map={texture} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  )
}

export function Holes({ id, cols, rows, gap = 0.062, radius = 0.017, ...props }) {
  const geometry = useGeometry(() => dotGrid(cols, rows, gap, radius), [cols, rows, gap, radius])
  return <mesh geometry={geometry} material={KIT[id].hole} {...props} />
}

const ball = new THREE.SphereGeometry(0.115, 32, 24)
const stem = new THREE.CylinderGeometry(0.024, 0.024, 0.26, 16)
const collar = new THREE.CylinderGeometry(0.12, 0.13, 0.03, 32)
const cap = new THREE.CylinderGeometry(0.082, 0.086, 0.05, 32)

// A joystick that leans the way the cursor moves
export function Stick({ id, lag = 6, ...props }) {
  const ref = useRef()
  useFrame((_, delta) => {
    const m = fx.machines[id]
    const { damp } = THREE.MathUtils
    const dt = Math.min(delta, 0.05)
    const busy = m.think + m.talk
    const t = performance.now() / 1000
    const x = busy > 0.2 && !calm ? Math.sin(t * 7 + lag) * 0.8 : fx.pointer.x
    const y = busy > 0.2 && !calm ? Math.cos(t * 5.3 + lag) * 0.8 : fx.pointer.y
    ref.current.rotation.z = damp(ref.current.rotation.z, -x * 0.32, lag, dt)
    ref.current.rotation.x = damp(ref.current.rotation.x, -y * 0.26, lag, dt)
  })
  return (
    <group {...props}>
      <mesh geometry={collar} material={black} position-y={0.012} />
      <group ref={ref} userData={LIVE}>
        <mesh geometry={stem} material={steel} position-y={0.14} />
        <mesh geometry={ball} material={KIT[id].knob} position-y={0.32} castShadow />
      </group>
    </group>
  )
}

// Push buttons: one dips in turn while the machine is busy
export function Buttons({ id, at }) {
  const refs = useRef([])
  useFrame(({ clock }) => {
    const m = fx.machines[id]
    const busy = !calm && m.think + m.talk > 0.2
    const down = Math.floor(clock.elapsedTime * 7) % at.length
    refs.current.forEach((b, i) => { if (b) b.position.y = at[i][1] + (busy && i === down ? -0.004 : 0.022 - 0.028 * m.coin) })
  })
  return at.map((p, i) => (
    <mesh key={i} ref={(el) => { refs.current[i] = el }} position={p} geometry={cap} material={KIT[id].knob} userData={LIVE} castShadow />
  ))
}

const TOKEN = 0.19
const token = tokenGeometry(TOKEN, 0.035)
const slit = new THREE.BoxGeometry(0.06, 0.014, 0.44)
const tail = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)

// A slot in the deck, and the token that drops into it when a round starts.
// fx: drop goes from 1 (high up) to 0 (touching the slot) to -1 (gone inside).
export function Coin({ id, position }) {
  const group = useRef()
  const spin = useRef()
  const streak = useRef()
  const frames = useRef(0)
  const trail = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: KIT[id].glow }, uFade: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 vUv; uniform vec3 uColor; uniform float uFade;
      void main() {
        float side = 1.0 - abs(vUv.x - 0.5) * 2.0;
        gl_FragColor = vec4(uColor * 1.3, side * side * (1.0 - vUv.y) * (1.0 - vUv.y) * uFade);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), [id])
  useEffect(() => () => trail.dispose(), [trail])

  useFrame(() => {
    const { drop } = fx.machines[id]
    const falling = drop > -1
    // drawn unseen for a few frames at the start, so the first drop does not stutter
    frames.current += 1
    group.current.visible = falling || frames.current < 4
    if (!group.current.visible) return
    group.current.position.y = TOKEN * 0.87 + (drop > 0 ? drop * 2.7 : drop * 0.42)
    group.current.scale.setScalar(falling ? THREE.MathUtils.clamp((1 - drop) * 12, 0.001, 1) : 0.001)
    spin.current.rotation.y = Math.PI / 2 + Math.max(0, drop) * Math.PI * 2.5 // ends edge on, in line with the slot
    const speed = THREE.MathUtils.clamp((1 - drop) * 1.6, 0, 1) * THREE.MathUtils.clamp(1 + drop * 1.4, 0, 1)
    streak.current.scale.set(0.2, 0.2 + speed * 1.1, 1)
    trail.uniforms.uFade.value = speed * 0.55
  })
  return (
    <group position={position}>
      <mesh geometry={slit} material={black} />
      <group ref={group} userData={LIVE} visible={false}>
        <group ref={spin}><mesh geometry={token} material={KIT[id].token} /></group>
        <mesh ref={streak} geometry={tail} material={trail} />
      </group>
    </group>
  )
}
