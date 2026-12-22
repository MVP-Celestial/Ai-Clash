import { useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useCursor } from '@react-three/drei'
import * as THREE from 'three'
import { MODELS } from '../app/models'
import { useClash } from '../app/store'
import { createFace } from './face'
import { Terminal } from './terminal'
import { useFaces } from './useFaces'
import { LIVE, bladeGeometry } from './geometry'
import { calm, fx, poke, press } from './fx'
import { Bake } from './Bake'
import { KIT } from './materials'
import { useQuality } from './quality'
import { Buttons, Coin, CurvedScreen, Dial, Feet, Holes, Keypad, Print, Puck, Screen, Slab, Stick } from './parts'
import { Trim } from './cabinet'
import { Bartop } from './Bartop'
import { GamingRig } from './Rig'

const FLAT = [-Math.PI / 2, 0, 0]
// every machine stands this high on rubber feet
const LIFT = 0.05
const RIG_SCALE = 1.04 // Gemini's studio setup
const RIG_SCALE_NARROW = 0.8 // on a phone, where one machine fills the screen and the setup is wide

const { damp } = THREE.MathUtils

// Shared behaviour: light from the screen, body movement, clicks.
function Machine({ id, children, glow, hit }) {
  const { x, z, turn, glow: color } = MODELS[id]
  const body = useRef()
  const spill = useRef()
  const [hovered, setHovered] = useState(false)
  useCursor(hovered)

  useFrame(({ clock }, delta) => {
    const m = fx.machines[id]
    const t = clock.elapsedTime + x
    spill.current.intensity = fx.room.night * m.light * m.power * 15
    if (calm) return
    const dt = Math.min(delta, 0.05)
    const b = body.current
    const lift = fx.hover === id ? 0.05 : 0
    b.userData.lift = damp(b.userData.lift ?? 0, lift, 9, dt)
    b.position.y = LIFT + m.hop + b.userData.lift + m.poke * 0.05
    b.rotation.z = m.happy * Math.sin(t * 4.4) * 0.025 + m.poke * 0.035
    b.rotation.x = damp(b.rotation.x, m.sad * 0.06 - m.think * 0.02, 4, dt)
    b.rotation.y = damp(b.rotation.y, fx.pointer.x * 0.07, 3, dt)
  })

  return (
    <group
      position={[x, 0, z]}
      rotation-y={turn}
      onPointerOver={(e) => { e.stopPropagation(); setHovered(true); if (e.pointerType !== 'touch') fx.hover = id }}
      onPointerOut={() => { setHovered(false); if (fx.hover === id) fx.hover = null }}
      onClick={(e) => {
        e.stopPropagation()
        if (e.delta > 6) return
        // the first real surface under the cursor, behind the invisible box that takes clicks
        const part = e.intersections.find((i) => !i.object.userData.hitbox)?.object.userData.control
        if (part) {
          press(id, part)
          return
        }
        poke(id)
        const { answers, read } = useClash.getState()
        if (answers[id].text) read(id)
      }}
    >
      <group ref={body} position-y={LIFT}><Bake>{children}</Bake></group>
      {/* one simple box takes the clicks for the whole machine */}
      <mesh position={[0, hit[1] / 2, 0]} visible={false} userData={{ hitbox: true }}><boxGeometry args={hit} /></mesh>
      <pointLight ref={spill} color={color} position={glow} distance={6} decay={2} />
    </group>
  )
}

const useTerminal = (width, height, size) => useMemo(() => new Terminal(width, height, size), [width, height, size])

const neck = new THREE.CylinderGeometry(0.15, 0.15, 0.4, 32)
// four buttons in a diamond, as on a SNES pad, in the order of their colours: A, B, Y, X
const DIAMOND = [[0.955, 0.47, 0.55], [0.8, 0.47, 0.705], [0.645, 0.47, 0.55], [0.8, 0.47, 0.395]]
const MONITOR = { w: 2.9, h: 1.3, R: 3, corner: 0.06 }
// half the picture's width in the face shader's units, where its height runs from -1 to 1
const WIDE = MONITOR.w / MONITOR.h

// A face on a curved gaming monitor
function Gemini() {
  const id = 'gemini'
  const { glow } = MODELS[id]
  // the answer types out on the left two thirds while the face waits small on the right
  const terminal = useTerminal(1160, 620, 45)
  const faces = useMemo(() => [{
    material: createFace({
      style: 0, grid: 13, half: [WIDE, 1], corner: (MONITOR.corner * 2) / MONITOR.h, color: glow, text: terminal,
      gap: 0.36, eye: [0.13, 0.25, 1], mouth: 0.2, smile: 0.55,
      faceA: [0, 0, 1.1], faceB: [WIDE * 0.7, 0, 0.55], textRect: [0.05, 0.1, 0.66, 0.8],
    }),
  }], [glow, terminal])
  useFaces(id, faces, terminal)
  const { body } = KIT[id]
  const studio = useRef()
  const arcade = useRef()
  const rig = useThree((s) => (s.size.width / s.size.height < 0.95 ? RIG_SCALE_NARROW : RIG_SCALE))
  useFrame(() => {
    // as the lights go down the gaming setup folds away and the arcade machine rises
    const n = fx.room.night
    const dark = n >= 0.5
    show(studio.current, calm ? Number(!dark) : 1 - THREE.MathUtils.smoothstep(n, 0.3, 0.5), !dark)
    show(arcade.current, calm ? Number(dark) : THREE.MathUtils.smoothstep(n, 0.5, 0.7), dark)
  })

  return (
    <Machine id={id} glow={[0, 3.3, 1.3]} hit={[3.3, 2.9, 1.5]}>
      <group ref={studio} userData={LIVE}>
        {/* scaled up from its foot so it stands as large as the other two machines */}
        <group scale={rig} position={[0.08, -LIFT * (1 - rig), 0]}>
          <GamingRig face={faces[0].material} />
        </group>
      </group>
      <group ref={arcade} userData={LIVE} visible={false}>
        {/* the base: only the arcade machine has one */}
        <Puck size={[3.1, 0.46, 1.5]} r={0.42} bevel={0.1} material={body} position={[0, 0.24, 0.12]} />
        <Trim id={id} w={3.09} h={1.49} r={0.415} rotation={FLAT} position={[0, 0.06, 0.12]} />
        <Print id={id} height={0.27} position={[-0.8, 0.24, 0.876]} />
        <Feet at={[[-1.15, 0.7], [1.15, 0.7], [-1.15, -0.46], [1.15, -0.46]]} from={-LIFT} to={0.03} />
        <Holes id={id} cols={11} rows={3} position={[0.78, 0.24, 0.874]} />
        <group position={[0, 1.57, -0.09]}>
          <CurvedScreen id={id} {...MONITOR} face={faces[0].material} />
        </group>
        {/* the stand, rising from the deck behind the middle of the screen */}
        <Slab size={[0.34, 1.05, 0.1]} r={0.06} bevel={0.03} material={body} position={[0, 0.99, -0.45]} />
        <Puck size={[0.92, 0.05, 0.4]} r={0.18} bevel={0.02} material={body} position={[0, 0.49, -0.4]} />
        <Stick id={id} position={[-0.8, 0.47, 0.55]} lag={5} />
        <Buttons id={id} at={DIAMOND} />
        <Coin id={id} position={[0.08, 0.47, 0.54]} />
      </group>
    </Machine>
  )
}

const blade = bladeGeometry(0.4, 0.3, 0.16)
const hub = new THREE.SphereGeometry(0.105, 32, 24).scale(1, 1, 0.7)
const ring = new THREE.TorusGeometry(0.52, 0.07, 20, 72)
const SOLO_KEYS = [[0.08, 0.925, 0.7], [0.28, 0.925, 0.7], [0.48, 0.925, 0.7]]
// Where the face and the typed answer sit on each screen: the studio tower's upright one,
// the arcade cabinet's wide one. Both keep the text the same shape, so one terminal serves.
const TOWER_FACE = { half: [1, 1.12], corner: 0.34, faceA: [0, 0.04, 1.05], faceB: [0, 0.72, 0.42], textRect: [0.1, 0.2, 0.8, 0.46] }
const CABINET_FACE = { half: [1.16 / 0.88, 1], corner: 0.1, faceA: [0, 0, 1.05], faceB: [0, 0.66, 0.36], textRect: [0.176, 0.1, 0.648, 0.55] }

function fit(material, { half, corner, faceA, faceB, textRect }) {
  const u = material.uniforms
  u.uHalf.value.set(...half)
  u.uCorner.value = corner
  u.uFaceA.value.set(...faceA)
  u.uFaceB.value.set(...faceB)
  u.uTextRect.value.set(...textRect)
}

// Shown or folded away. A folded machine also leaves layer 0, so clicks pass through it.
function show(group, amount, active) {
  group.visible = amount > 0.001
  group.scale.y = Math.max(amount, 0.001)
  if (group.userData.active !== active) {
    group.userData.active = active
    group.traverse((o) => o.layers.set(active ? 0 : 3))
  }
}

// A tower that thinks with a fan. In the arcade it gives way to a bartop cabinet, see Bartop.jsx.
function Mistral() {
  const id = 'mistral'
  const { glow } = MODELS[id]
  const terminal = useTerminal(600, 386, 44)
  const faces = useMemo(
    () => [{
      material: createFace({
        ...TOWER_FACE, style: 1, grid: 14, color: glow, text: terminal,
        eye: [0.19, 0.17, 0.9], gap: 0.4, slope: 0.16, lid: 0.1, mouth: 0.22, smile: 0.4,
      }),
    }],
    [glow, terminal],
  )
  useFaces(id, faces, terminal)
  const { body, knob, blade: fin } = KIT[id]
  const rotor = useRef()
  const spin = useRef(1)
  const tower = useRef()
  const cabinet = useRef()
  const wide = useRef(null)
  useFrame((_, delta) => {
    const m = fx.machines[id]
    const speed = calm ? 0 : m.power * (0.9 + m.think * 20 + m.talk * 8 + m.happy * 14) * (1 - m.sad * 0.9) * (1 - m.lost)
    spin.current = damp(spin.current, speed, 1.8, delta)
    rotor.current.rotation.z -= spin.current * Math.min(delta, 0.05)
    // as the lights go down the tower folds into the floor and the cabinet rises out of it
    const n = fx.room.night
    const arcade = n >= 0.5
    show(tower.current, calm ? Number(!arcade) : 1 - THREE.MathUtils.smoothstep(n, 0.3, 0.5), !arcade)
    show(cabinet.current, calm ? Number(arcade) : THREE.MathUtils.smoothstep(n, 0.5, 0.7), arcade)
    if (wide.current !== arcade) {
      wide.current = arcade
      fit(faces[0].material, arcade ? CABINET_FACE : TOWER_FACE)
    }
  })

  return (
    <Machine id={id} glow={[0, 3.5, 1.5]} hit={[1.8, 3.7, 1.5]}>
      <group ref={tower} userData={LIVE}>
        <Slab size={[1.66, 2.52, 0.92]} r={0.36} bevel={0.1} material={body} position={[0, 1.3, -0.14]} />
        <Trim id={id} w={1.675} h={2.535} r={0.367} position={[0, 1.3, -0.14]} />
        <Screen id={id} w={1.3} h={1.456} r={0.23} rim={0.1} depth={0.3} bevel={0.06} face={faces[0].material} position={[0, 1.72, 0.2]} />
        {/* control shelf */}
        <Puck size={[1.66, 0.3, 1.0]} r={0.3} bevel={0.09} material={body} position={[0, 0.77, 0.46]} />
        <Trim id={id} w={1.675} h={1.015} r={0.307} rotation={FLAT} position={[0, 0.77, 0.46]} />
        <Dial id={id} position={[-0.42, 0.925, 0.68]} />
        <Keypad id={id} at={SOLO_KEYS} />
        <Print id={id} height={0.27} position={[0, 0.4, 0.324]} />
        <Feet at={[[-0.36, 0.14], [0.36, 0.14], [-0.36, -0.42], [0.36, -0.42]]} from={-LIFT} to={0.06} />
        {/* fan */}
        <group position={[0, 3.1, -0.14]}>
          <mesh geometry={ring} material={body} castShadow />
          <mesh position-y={-0.55} material={body} castShadow><cylinderGeometry args={[0.16, 0.2, 0.14, 32]} /></mesh>
          <mesh rotation-z={0} position-z={-0.08} material={body}><boxGeometry args={[0.05, 1.02, 0.03]} /></mesh>
          <group ref={rotor}>
            {Array.from({ length: 5 }, (_, i) => <mesh key={i} geometry={blade} material={fin} rotation-z={(i / 5) * Math.PI * 2} castShadow />)}
            <mesh geometry={hub} material={knob} position-z={0.03} />
          </group>
        </group>
      </group>
      <group ref={cabinet} userData={LIVE} visible={false}>
        <Bartop id={id} face={faces[0].material} />
      </group>
    </Machine>
  )
}

const PODS = [
  { at: [1.12, 2.78, 0.12], r: 0.31 },
  { at: [-1.08, 2.74, 0.06], r: 0.22 },
  { at: [1.5, 2.06, 0.02], r: 0.18 },
  { at: [-1.42, 2.16, 0.1], r: 0.16 },
]
const CENTRE = [0, 1.9, -0.06]
const ROUND_BUTTONS = [[0.2, 0.475, 0.62], [0.43, 0.475, 0.5]]
const ROUND_KEYS = [[0.19, 0.475, 0.55], [0.4, 0.475, 0.55]]

// One big eye-filled face with small ones around it
function Cohere() {
  const id = 'cohere'
  const { glow } = MODELS[id]
  const terminal = useTerminal(620, 520, 42)
  const faces = useMemo(() => {
    const look = { color: glow, eye: [0.17, 0.2, 1], gap: 0.36, mouth: 0.17, smile: 0.5, half: [1, 1], corner: 1 }
    return [
      { material: createFace({ ...look, style: 2, grid: 15, text: terminal, faceA: [0, 0, 0.95], faceB: [0, 0, 0], textRect: [0.17, 0.21, 0.67, 0.57] }) },
      ...PODS.map((_, i) => ({ material: createFace({ ...look, style: 3, grid: 7, faceA: [0, 0, 1.1] }), lag: 1 + i * 0.9 })),
    ]
  }, [glow, terminal])
  useFaces(id, faces, terminal)
  const { body } = KIT[id]
  const studio = useRef()
  const arcade = useRef()
  useFrame(() => {
    const dark = fx.room.night >= 0.5
    show(studio.current, Number(!dark), !dark)
    show(arcade.current, Number(dark), dark)
  })

  return (
    <Machine id={id} glow={[0, 3.9, 1.4]} hit={[3.1, 3.2, 1.5]}>
      <Puck size={[1.9, 0.46, 1.5]} r={0.75} bevel={0.1} material={body} position={[0, 0.24, 0.12]} />
      <Trim id={id} w={1.89} h={1.49} r={0.745} rotation={FLAT} position={[0, 0.06, 0.12]} />
      <mesh geometry={neck} material={body} position={[0, 0.66, -0.16]} scale={[1.2, 1.2, 1.2]} castShadow />
      <Screen id={id} w={1.78} h={1.78} r={0.89} rim={0.13} depth={0.6} face={faces[0].material} position={CENTRE} />
      <Trim id={id} w={2.055} h={2.055} r={1.027} position={CENTRE} />
      {PODS.map(({ at, r }, i) => <Pod key={i} at={at} r={r} face={faces[i + 1].material} />)}
      {/* a dial and keys in the studio, the stick and buttons in the arcade */}
      <group ref={studio} userData={LIVE}>
        <Dial id={id} position={[-0.32, 0.47, 0.5]} />
        <Keypad id={id} at={ROUND_KEYS} />
      </group>
      <group ref={arcade} userData={LIVE} visible={false}>
        <Stick id={id} position={[-0.32, 0.47, 0.5]} />
        <Buttons id={id} at={ROUND_BUTTONS} />
        <Coin id={id} position={[-0.06, 0.47, 0.54]} />
      </group>
      <Print id={id} height={0.27} position={[0, 0.24, 0.876]} />
      <Feet at={[[-0.55, 0.47], [0.55, 0.47], [-0.55, -0.23], [0.55, -0.23]]} from={-LIFT} to={0.03} />
    </Machine>
  )
}

const up = new THREE.Vector3(0, 1, 0)

function Pod({ at, r, face }) {
  const arm = useMemo(() => {
    const from = new THREE.Vector3(CENTRE[0], CENTRE[1], -0.16)
    const end = new THREE.Vector3(at[0], at[1], at[2] - 0.1)
    const along = end.clone().sub(from)
    return { length: along.length(), middle: from.clone().lerp(end, 0.5), turn: new THREE.Quaternion().setFromUnitVectors(up, along.normalize()) }
  }, [at])
  return (
    <>
      <mesh position={arm.middle} quaternion={arm.turn} material={KIT.cohere.body} castShadow><cylinderGeometry args={[0.045, 0.045, arm.length, 20]} /></mesh>
      <Screen id="cohere" w={r * 2} h={r * 2} r={r} rim={0.055} depth={0.26} bevel={0.05} face={face} position={at} rotation={[0, -at[0] * 0.1, 0]} />
    </>
  )
}

// A narrow screen frames one machine and lets the others peek in at the edges.
// The lowest quality level draws only the framed one.
export function Machines() {
  const single = useThree((s) => s.size.width / s.size.height < 0.95)
  const lowest = useQuality((s) => s.level === 0)
  const narrow = single && lowest
  const focus = useClash((s) => s.focus)
  return (
    <>
      <group visible={!narrow || focus === 0}><Gemini /></group>
      <group visible={!narrow || focus === 1}><Mistral /></group>
      <group visible={!narrow || focus === 2}><Cohere /></group>
    </>
  )
}