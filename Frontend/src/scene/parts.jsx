import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MODELS } from '../app/models'
import { calm, control, fx } from './fx'
import { LIVE, bend, curvedSlab, dotGrid, outline, pane, slab, tokenGeometry } from './geometry'
import { KIT, bezel, black, casing, glass, rubber, sheen, steel } from './materials'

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
  const streak = useSheen(w, h)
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
        <mesh geometry={cover} material={streak} position-z={front + 0.035} renderOrder={3} />
      </group>
    </group>
  )
}

// A wide curved monitor with a face on it.
// `corner` rounds the picture's outer corners, in metres.
export function CurvedScreen({ id, w, h, R, face, rim = 0.08, depth = 0.3, corner = 0.06, ...props }) {
  const g = useMemo(() => {
    const on = (geometry, z) => bend(geometry.translate(0, 0, z), R)
    return {
      shell: curvedSlab(w + rim * 2, h + rim * 2, depth, { R, r: 0.08, rc: corner + rim }),
      frame: curvedSlab(w + 0.05, h + 0.05, 0.03, { R, r: 0.012, rc: corner + 0.025, z: 0.03 }),
      line: on(outline(w + 0.035, h + 0.035, corner + 0.017, 0.011), 0.032),
      picture: on(new THREE.PlaneGeometry(w, h, 80, 1), 0.034),
      cover: on(new THREE.PlaneGeometry(w, h, 80, 1), 0.04),
    }
  }, [w, h, R, rim, depth, corner])
  useEffect(() => () => [g.shell, g.frame, g.line, g.picture, g.cover].forEach((x) => x.dispose()), [g])
  const { edge } = KIT[id]
  return (
    <group {...props}>
      <mesh geometry={g.shell} material={casing} castShadow receiveShadow />
      <mesh geometry={g.frame} material={bezel} />
      <mesh geometry={g.line} material={edge} />
      <mesh geometry={g.picture} material={face} />
      <mesh geometry={g.cover} material={glass} renderOrder={2} />
    </group>
  )
}

// A name printed on a matte badge set into the plastic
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
  // the canvas has 8px of margin each side of the word
  const word = height * (ratio - 16 / 136)
  const badge = height * 0.78
  return (
    <group {...props}>
      <Slab size={[word + badge * 0.85, badge, 0.03]} r={badge / 2} bevel={0.008} material={KIT[id].plate} position-z={-0.008} />
      <mesh userData={LIVE} position-z={0.009}>
        <planeGeometry args={[height * ratio, height]} />
        <meshBasicMaterial ref={ref} map={texture} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
      </mesh>
    </group>
  )
}

const foot = new THREE.CylinderGeometry(0.1, 0.085, 1, 28)
// Soft-touch feet between a base and the floor, from height `from` up into the base at `to`
export function Feet({ at, from, to }) {
  return at.map(([x, z], i) => (
    <mesh key={i} geometry={foot} material={rubber} position={[x, (from + to) / 2, z]} scale-y={to - from} castShadow />
  ))
}

// A soft streak of studio light across a screen's glass, as on a real pane. Gone after dark.
function useSheen(w, h) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uSize: { value: new THREE.Vector2(w, h) }, uSheen: sheen },
    vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      varying vec2 vP; uniform vec2 uSize; uniform float uSheen;
      void main() {
        vec2 p = vP / uSize;
        float s = p.x - p.y; // -1 at the top left corner, 1 at the bottom right
        float broad = smoothstep(0.3, 0.0, abs(s + 0.45));
        float fine = smoothstep(0.06, 0.0, abs(s + 0.1));
        float a = (broad * 0.022 + fine * 0.011) * smoothstep(0.7, -0.3, s) * uSheen;
        gl_FragColor = vec4(vec3(a), 1.0);
      }`,
  }), [w, h])
  useEffect(() => () => material.dispose(), [material])
  return material
}

export function Holes({ id, cols, rows, gap = 0.062, radius = 0.017, ...props }) {
  const geometry = useGeometry(() => dotGrid(cols, rows, gap, radius), [cols, rows, gap, radius])
  return <mesh geometry={geometry} material={KIT[id].hole} {...props} />
}

const ball = new THREE.SphereGeometry(0.115, 32, 24)
const stem = new THREE.CylinderGeometry(0.024, 0.024, 0.26, 16)
const collar = new THREE.CylinderGeometry(0.12, 0.13, 0.03, 32)
const cap = new THREE.CylinderGeometry(0.082, 0.086, 0.05, 32)
// lit rings round the controls, which only show after dark (the edge material)
const buttonRing = new THREE.TorusGeometry(0.106, 0.008, 8, 40).rotateX(Math.PI / 2)
const stickRing = new THREE.TorusGeometry(0.142, 0.008, 8, 48).rotateX(Math.PI / 2)

// A joystick that leans the way the cursor moves, and springs back when it is pushed.
// `userData.control` names the part a click presses, see Machine in Machines.jsx.
export function Stick({ id, index = 0, lag = 6, ...props }) {
  const ref = useRef()
  const name = `stick${index}`
  const lean = useRef({ x: 0, z: 0 })
  useFrame((_, delta) => {
    const m = fx.machines[id]
    const { damp } = THREE.MathUtils
    const dt = Math.min(delta, 0.05)
    const busy = m.think + m.talk
    const t = performance.now() / 1000
    const x = busy > 0.2 && !calm ? Math.sin(t * 7 + lag) * 0.8 : fx.pointer.x
    const y = busy > 0.2 && !calm ? Math.cos(t * 5.3 + lag) * 0.8 : fx.pointer.y
    const l = lean.current
    const push = control(id, name)
    l.z = damp(l.z, -x * 0.32, lag, dt)
    l.x = damp(l.x, -y * 0.26, lag, dt)
    ref.current.rotation.z = l.z - push.x * 0.5
    ref.current.rotation.x = l.x - push.y * 0.42
  })
  return (
    <group {...props}>
      <mesh geometry={collar} material={black} position-y={0.012} />
      <mesh geometry={stickRing} material={KIT[id].edge} position-y={0.004} />
      <group ref={ref} userData={LIVE}>
        <mesh geometry={stem} material={steel} position-y={0.14} userData={{ control: name }} />
        <mesh geometry={ball} material={KIT[id].knob} position-y={0.32} castShadow userData={{ control: name }} />
      </group>
    </group>
  )
}

// Push buttons: one dips in turn while the machine is busy, and any can be pressed
export function Buttons({ id, at }) {
  const refs = useRef([])
  useFrame(({ clock }) => {
    const m = fx.machines[id]
    const busy = !calm && m.think + m.talk > 0.2
    const down = Math.floor(clock.elapsedTime * 7) % at.length
    refs.current.forEach((b, i) => {
      if (b) b.position.y = at[i][1] + (busy && i === down ? -0.004 : 0.022 - 0.028 * m.coin) - 0.024 * control(id, `button${i}`).down
    })
  })
  return at.map((p, i) => (
    <group key={i}>
      <mesh ref={(el) => { refs.current[i] = el }} position={p} geometry={cap} material={KIT[id].pads[i].cap} userData={{ live: true, control: `button${i}` }} castShadow />
      <mesh geometry={buttonRing} material={KIT[id].pads[i].ring} position={[p[0], p[1] + 0.002, p[2]]} />
    </group>
  ))
}

// Studio controls, in place of the arcade stick and buttons: a low keypad of flat keys on a dark
// plate, and a dial with a mark in the machine's colour. The keys are clickable like the buttons and tap through while the machine
// works; the dial turns a little as it thinks.
const KEY = 0.15
const keycap = new THREE.MeshStandardMaterial({ color: '#eceef2', roughness: 0.45 })
const dialBody = new THREE.CylinderGeometry(0.1, 0.105, 0.1, 40)
const dialTop = new THREE.CylinderGeometry(0.085, 0.085, 0.012, 40)
const dialMark = new THREE.BoxGeometry(0.014, 0.006, 0.06)

export function Keypad({ id, at }) {
  const refs = useRef([])
  const x = at.map((p) => p[0])
  const [y, z] = [at[0][1], at.reduce((sum, p) => sum + p[2], 0) / at.length]
  useFrame(({ clock }) => {
    const m = fx.machines[id]
    const busy = !calm && m.think + m.talk > 0.2
    const down = Math.floor(clock.elapsedTime * 7) % at.length
    refs.current.forEach((k, i) => {
      if (k) k.position.y = (busy && i === down ? -0.012 : 0) - 0.014 * control(id, `button${i}`).down
    })
  })
  return (
    <group>
      <Puck size={[Math.max(...x) - Math.min(...x) + KEY + 0.08, 0.03, KEY + 0.08]} r={0.05} bevel={0.01} material={casing} position={[(Math.max(...x) + Math.min(...x)) / 2, y + 0.015, z]} />
      {at.map((p, i) => (
        <group key={i} position={[p[0], y + 0.03, z]}>
          <group ref={(el) => { refs.current[i] = el }}>
            <Puck size={[KEY, 0.036, KEY]} r={0.03} bevel={0.01} material={keycap} position-y={0.018} userData={{ live: true, control: `button${i}` }} />
          </group>
        </group>
      ))}
    </group>
  )
}

export function Dial({ id, position }) {
  const knob = useRef()
  useFrame((_, delta) => {
    if (calm) return
    const m = fx.machines[id]
    knob.current.rotation.y -= Math.min(delta, 0.05) * (0.15 + m.think * 1.6)
  })
  return (
    <group position={position}>
      <mesh geometry={dialBody} material={casing} position-y={0.05} castShadow />
      <group ref={knob} position-y={0.1}>
        <mesh geometry={dialTop} material={steel} position-y={0.006} />
        <mesh geometry={dialMark} material={KIT[id].body} position={[0, 0.014, 0.045]} />
      </group>
    </group>
  )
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
