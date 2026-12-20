import { useMemo, useRef, useState } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { useTheme } from '../app/theme'
import { useCursor } from '@react-three/drei'
import * as THREE from 'three'
import { MODELS } from '../app/models'
import { useClash } from '../app/store'
import { createFace } from './face'
import { Terminal } from './terminal'
import { useFaces } from './useFaces'
import { LIVE, bladeGeometry } from './geometry'
import { calm, fx, poke } from './fx'
import { Bake } from './Bake'
import { neon, useKit } from './materials'
import { Crown, Deck, Lamps } from './ArcadeParts'
import { useQuality } from './quality'
import { Bolts, Knob, Pipe, Plate, ScoreDisplay, Screen, Slab, Vent } from './parts'

const { damp } = THREE.MathUtils

const useArcade = () => useTheme((s) => s.theme === 'arcade')

// Shared behaviour: light from the screen, body movement, clicks.
function Machine({ id, children, glow, hit, crown }) {
  const arcade = useArcade()
  const { x, z, turn, color } = MODELS[id]
  const body = useRef()
  const spill = useRef()
  const [hovered, setHovered] = useState(false)
  useCursor(hovered)

  useFrame(({ clock }, delta) => {
    const m = fx.machines[id]
    const t = clock.elapsedTime + x
    const flicker = calm ? 1 : 0.94 + 0.06 * Math.sin(t * 31) * Math.sin(t * 17)
    spill.current.intensity = m.light * flicker * 30
    neon[id].color.set(color).multiplyScalar((0.1 + Math.min(m.light, 1.3) * 1.5 * m.power) * flicker * (1 - m.sad * 0.5))
    if (calm) return
    const b = body.current
    b.position.y = m.happy * Math.abs(Math.sin(t * 5.2)) * 0.09 + m.poke * 0.05
    b.rotation.z = Math.sin(t * 0.7) * 0.006 + m.happy * Math.sin(t * 5.2) * 0.02 + m.poke * 0.035 + m.talk * Math.sin(t * 9) * 0.004
    b.rotation.x = damp(b.rotation.x, m.sad * 0.07 - m.think * 0.03, 4, delta)
    b.rotation.y = damp(b.rotation.y, fx.pointer.x * 0.05, 3, delta)
  })

  return (
    <group
      position={[x, 0, z]}
      rotation-y={turn}
      onPointerOver={(e) => { e.stopPropagation(); setHovered(true) }}
      onPointerOut={() => setHovered(false)}
      onClick={(e) => {
        e.stopPropagation()
        if (e.delta > 6) return
        poke(id)
        const { answers, read } = useClash.getState()
        if (answers[id].text) read(id)
      }}
    >
      <group ref={body}>
        <Bake>{children}</Bake>
        {arcade && <Crown id={id} position={crown} />}
      </group>
      {/* one simple box takes the clicks for the whole machine */}
      <mesh position={[0, hit[1] / 2, 0]} visible={false}><boxGeometry args={hit} /></mesh>
      <pointLight ref={spill} color={color} position={[glow[0], glow[1], glow[2] + 1.1]} distance={7} decay={2} />
    </group>
  )
}

function useTerminal(width, height, size) {
  const { terminal } = useKit()
  return useMemo(() => new Terminal(width, height, size, terminal), [width, height, size, terminal])
}

const wheel = new THREE.CylinderGeometry(0.13, 0.13, 0.09, 28).rotateZ(Math.PI / 2)

const GEMINI_JOINT = [[0, 2.5, 0.15], [0, 2.3, 0.15], [0, 1.96, 0.15], [0, 1.76, 0.15]]
const GEMINI_PANEL = [[-1.1, 1.09, 0.485], [1.1, 1.09, 0.485], [-1.1, 0.57, 0.485], [1.1, 0.57, 0.485]]
const TWIN_STICKS = [[-0.92, 0], [0.22, 0]]
const TWIN_BUTTONS = [[-0.62, 0.05], [-0.46, -0.04], [-0.3, 0.05], [0.52, 0.05], [0.68, -0.04], [0.84, 0.05]]
const WHEELS = [[-1.1, 0.35], [1.1, 0.35], [-1.1, -0.45], [1.1, -0.45]]

function Gemini() {
  const id = 'gemini'
  const { color } = MODELS[id]
  const { steel, darkSteel, rubber, brass, body } = useKit()
  const paint = body[id]
  const arcade = useArcade()
  const trim = arcade ? neon[id] : null
  const terminal = useTerminal(640, 520, 29)
  const faces = useMemo(() => {
    const common = { pixels: arcade && 13, style: 0, half: [1.17, 1], corner: 0.24, color, seam: 1.42, gap: 0.42, eye: [0.2, 0.33, 1], mouth: 0.24, smile: 0.5 }
    return [
      { material: createFace({ ...common, side: -1, text: terminal, textRect: [0.075, 0.07, 0.85, 0.86], faceB: [0, 0, 0] }) },
      { material: createFace({ ...common, side: 1, invert: 1, faceB: [0, 0, 1] }), lag: 2.5 },
    ]
  }, [color, terminal, arcade])
  useFaces(id, faces, terminal)

  return (
    <Machine id={id} glow={[0, 2.1, 0.75]} hit={[3.1, 3, 1.2]} crown={[0, 3.42, 0.2]}>
      {arcade && <Deck id={id} w={2.3} paint={paint} tip="#ff3d8b" sticks={TWIN_STICKS} buttons={TWIN_BUTTONS} position={[0, 1.31, 0.62]} rotation-x={0.16} />}
      <Screen w={1.36} h={1.16} r={0.14} face={faces[0].material} paint={paint} neon={trim} position={[-0.8, 2.13, 0.12]} rotation={[0.02, 0.17, 0.018]} />
      <Screen w={1.36} h={1.16} r={0.14} face={faces[1].material} paint={paint} neon={trim} position={[0.8, 2.13, 0.12]} rotation={[0.02, -0.17, -0.018]} />
      {/* the joint that fuses the twins */}
      <Slab size={[0.3, 1.05, 0.5]} r={0.05} material={darkSteel} position={[0, 2.13, -0.12]} />
      <Bolts at={GEMINI_JOINT} />
      <Pipe points={[[-0.55, 2.82, -0.1], [-0.3, 3.0, -0.1], [0.3, 3.0, -0.1], [0.55, 2.82, -0.1]]} radius={0.035} />
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 0.16, 2.95, -0.2]} rotation-z={-s * 0.42}>
          <mesh position-y={0.42} material={steel} castShadow><cylinderGeometry args={[0.008, 0.016, 0.84, 8]} /></mesh>
          <mesh position-y={0.86} material={trim ?? brass}><sphereGeometry args={[arcade ? 0.06 : 0.036, 16, 12]} /></mesh>
        </group>
      ))}
      {/* chassis */}
      <Slab size={[2.5, 0.82, 1.0]} r={0.09} bevel={0.04} material={paint} position={[0, 0.83, -0.05]} />
      <Slab size={[2.3, 0.62, 0.06]} r={0.04} bevel={0.012} material={darkSteel} position={[0, 0.83, 0.45]} />
      <Slab size={[0.5, 0.45, 0.4]} r={0.05} material={darkSteel} position={[-0.75, 1.38, -0.05]} />
      <Slab size={[0.5, 0.45, 0.4]} r={0.05} material={darkSteel} position={[0.75, 1.38, -0.05]} />
      <ScoreDisplay id={id} color={color} position={[0.72, 0.87, 0.5]} w={0.58} />
      <Plate text="Gemini" color={color} position={[-0.55, 0.98, 0.49]} w={0.94} h={0.24} />
      <Knob position={[-0.9, 0.7, 0.51]} turn={0.6} />
      <Knob position={[-0.68, 0.7, 0.51]} turn={-1.1} />
      <Vent w={0.5} rows={4} gap={0.05} position={[-0.2, 0.78, 0.485]} />
      <Bolts at={GEMINI_PANEL} />
      <Pipe points={[[-0.9, 1.15, -0.5], [-1.25, 1.5, -0.6], [-1.2, 2.0, -0.6], [-0.9, 2.2, -0.65]]} radius={0.05} material={rubber} />
      <Pipe points={[[0.9, 1.15, -0.5], [1.25, 1.45, -0.6], [1.2, 1.9, -0.6], [0.9, 2.1, -0.65]]} radius={0.05} material={rubber} />
      {/* cart */}
      <Slab size={[2.7, 0.1, 1.15]} r={0.04} material={darkSteel} position={[0, 0.37, -0.05]} />
      {WHEELS.map(([a, b], i) => (
        <group key={i} position={[a, 0.14, b]} rotation-y={i * 0.9}>
          <mesh geometry={wheel} material={rubber} castShadow />
          <mesh position-y={0.13} material={steel}><boxGeometry args={[0.16, 0.12, 0.07]} /></mesh>
        </group>
      ))}
    </Machine>
  )
}

const blade = bladeGeometry(0.46, 0.2, 0.75)
const bladePaint = ['#ff2e5c', '#ff8a1f', '#ffd91a'].map((color) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.3, roughness: 0.25, side: THREE.DoubleSide }))
const bladeMaterial = new THREE.MeshStandardMaterial({ color: '#9a9c9e', roughness: 0.3, metalness: 0.95, side: THREE.DoubleSide })
const SOLO_STICK = [[-0.42, 0]]
const SOLO_BUTTONS = [[-0.08, 0.07], [0.12, 0.02], [0.32, 0.02], [0.52, 0.07], [0.02, -0.11], [0.22, -0.14], [0.42, -0.11]]
const FLAME = ['#ffd91a', '#ff8a1f', '#ff2e5c']
const bulb = new THREE.SphereGeometry(0.032, 10, 8)
const TURBINE_BULBS = Array.from({ length: 24 }, (_, i) => {
  const a = (i / 24) * Math.PI * 2
  return [Math.cos(a) * 0.54, 3.72 + Math.sin(a) * 0.54, 0.1]
})
const MISTRAL_PANEL = [[-0.54, 0.98, 0.535], [0.54, 0.98, 0.535], [-0.54, 0.34, 0.535], [0.54, 0.34, 0.535]]

function Mistral() {
  const id = 'mistral'
  const { color } = MODELS[id]
  const { darkSteel, rubber, brass, body } = useKit()
  const paint = body[id]
  const arcade = useArcade()
  const trim = arcade ? neon[id] : null
  const ember = useMemo(() => new THREE.Color(color).multiplyScalar(0.35), [color])
  const terminal = useTerminal(560, 720, 33)
  const faces = useMemo(
    () => [{
      material: createFace({
        pixels: arcade && 14, style: 1, half: [1, 1.62], corner: 0.2, color, text: terminal,
        eye: [0.24, 0.2, 0.75], gap: 0.4, slope: 0.35, lid: 0.12, mouth: 0.26, smile: 0.35,
        faceA: [0, 0.08, 1.12], faceB: [0, 1.06, 0.55], textRect: [0.08, 0.05, 0.84, 0.6],
      }),
    }],
    [color, terminal, arcade],
  )
  useFaces(id, faces, terminal)
  const rotor = useRef()
  const spin = useRef(1)
  useFrame((_, delta) => {
    const m = fx.machines[id]
    const speed = calm ? 0 : m.power * (1.2 + m.think * 22 + m.talk * 9 + m.happy * 16) * (1 - m.sad * 0.85) * (1 - m.lost)
    spin.current = damp(spin.current, speed, 1.8, delta)
    rotor.current.rotation.z -= spin.current * Math.min(delta, 0.05)
  })

  return (
    <Machine id={id} glow={[0, 2.15, 0.85]} hit={[1.7, 4.3, 1.2]} crown={[0, 4.48, 0.1]}>
      {arcade && <Deck id={id} w={1.34} paint={paint} tip="#ffd91a" sticks={SOLO_STICK} buttons={SOLO_BUTTONS} position={[0, 1.1, 0.7]} rotation-x={0.16} />}
      {arcade && <Lamps id={id} at={TURBINE_BULBS} geometry={bulb} colors={FLAME} chase={3} />}
      <Screen w={1.12} h={1.814} r={0.12} rim={0.13} depth={0.4} back={0.62} face={faces[0].material} paint={paint} neon={trim} position={[0, 2.16, 0.28]} />
      <Slab size={[1.2, 2.9, 0.8]} r={0.08} bevel={0.04} material={paint} position={[0, 1.75, -0.25]} />
      {/* lower panel */}
      <Slab size={[1.36, 0.92, 1.0]} r={0.08} bevel={0.045} material={paint} position={[0, 0.66, 0]} />
      <Slab size={[1.18, 0.74, 0.06]} r={0.04} bevel={0.012} material={darkSteel} position={[0, 0.66, 0.5]} />
      <Plate text="Mistral" color={color} position={[0, 0.9, 0.54]} w={0.94} h={0.24} />
      <ScoreDisplay id={id} color={color} position={[0.2, 0.54, 0.55]} w={0.6} />
      <Vent w={0.24} rows={5} gap={0.06} position={[-0.38, 0.65, 0.535]} />
      <Bolts at={MISTRAL_PANEL} />
      {/* turbine */}
      <Slab size={[0.6, 0.2, 0.5]} r={0.04} material={darkSteel} position={[0, 3.2, -0.15]} />
      <group position={[0, 3.72, 0.02]}>
        <mesh material={paint} castShadow><torusGeometry args={[0.54, 0.075, 12, 48]} /></mesh>
        <mesh position-z={-0.24} rotation-x={Math.PI / 2} castShadow>
          <cylinderGeometry args={[0.54, 0.4, 0.5, 48, 1, true]} />
          <meshStandardMaterial color="#1a1b1c" roughness={0.5} metalness={0.7} side={THREE.DoubleSide} />
        </mesh>
        <mesh position-z={-0.42}>
          <circleGeometry args={[0.42, 40]} />
          <meshBasicMaterial color={ember} />
        </mesh>
        <group ref={rotor} userData={LIVE}>
          {Array.from({ length: 9 }, (_, i) => (
            <mesh key={i} geometry={blade} material={arcade ? bladePaint[i % 3] : bladeMaterial} rotation-z={(i / 9) * Math.PI * 2} />
          ))}
          <mesh rotation-x={Math.PI / 2} position-z={0.08} material={brass}><coneGeometry args={[0.13, 0.24, 32]} /></mesh>
        </group>
      </group>
      {/* intake hoses and feet */}
      {[-1, 1].map((s) => (
        <group key={s}>
          <Pipe points={[[s * 0.42, 3.55, -0.3], [s * 0.85, 3.3, -0.35], [s * 0.88, 2.4, -0.35], [s * 0.6, 1.9, -0.35]]} radius={0.075} material={rubber} />
          <Pipe points={[[s * 0.6, 1.5, -0.1], [s * 0.86, 1.4, -0.1], [s * 0.86, 0.9, -0.1], [s * 0.66, 0.7, -0.1]]} radius={0.04} material={brass} />
          <Slab size={[0.28, 0.2, 1.2]} r={0.04} material={darkSteel} position={[s * 0.5, 0.1, 0]} />
        </group>
      ))}
    </Machine>
  )
}

const PODS = [
  { at: [1.1, 2.98, 0.2], r: 0.42 },
  { at: [-1.14, 2.82, 0.12], r: 0.31 },
  { at: [-1.26, 2.02, 0.22], r: 0.23 },
  { at: [1.3, 2.1, 0.16], r: 0.26 },
  { at: [-0.45, 3.4, 0.08], r: 0.24 },
]
const COHERE_RING = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2
  return [Math.cos(a) * 0.925, 2.18 + Math.sin(a) * 0.925, 0.415]
})
const LEGS = [[-0.8, 0.5], [0.8, 0.5], [0, -0.85]]

function Cohere() {
  const id = 'cohere'
  const { color } = MODELS[id]
  const { steel, darkSteel, rubber, brass, body } = useKit()
  const paint = body[id]
  const arcade = useArcade()
  const trim = arcade ? neon[id] : null
  const terminal = useTerminal(620, 520, 31)
  const faces = useMemo(() => {
    const look = { color, eye: [0.23, 0.27, 1], gap: 0.4, lid: 0.16, mouth: 0.22, smile: 0.25, half: [1, 1], corner: 1 }
    return [
      { material: createFace({ ...look, pixels: arcade && 15, style: 2, text: terminal, faceA: [0, 0, 0.92], faceB: [0, 0, 0], textRect: [0.155, 0.21, 0.7, 0.585] }) },
      ...PODS.map((_, i) => ({ material: createFace({ ...look, pixels: arcade && 7, style: 3, faceA: [0, 0, 1.1] }), lag: 1 + i * 0.7 })),
    ]
  }, [color, terminal, arcade])
  useFaces(id, faces, terminal)

  return (
    <Machine id={id} glow={[0, 2.2, 0.8]} hit={[3, 3.6, 1.2]} crown={[0.2, 3.46, 0.3]}>
      {arcade && <Deck id={id} w={1.6} paint={paint} tip="#19d8ff" sticks={SOLO_STICK} buttons={SOLO_BUTTONS} position={[0, 1.08, 0.62]} rotation-x={0.16} />}
      <Screen w={1.72} h={1.72} r={0.86} rim={0.13} depth={0.42} back={0.6} curve={0.1} face={faces[0].material} paint={paint} neon={trim} position={[0, 2.18, 0.2]} />
      {PODS.map(({ at, r }, i) => (
        <group key={i}>
          <Pipe
            points={[[at[0] * 0.45, 2.18 + (at[1] - 2.18) * 0.45, -0.1], [at[0] * 0.8, 2.18 + (at[1] - 2.18) * 0.7, -0.25], [at[0], at[1], at[2] - 0.15]]}
            radius={0.055}
            material={i % 2 ? brass : steel}
          />
          <Screen w={r * 2} h={r * 2} r={r} rim={0.055} depth={0.24} back={0.22} curve={0.05} face={faces[i + 1].material} paint={i % 2 ? darkSteel : paint} neon={trim} position={at} rotation={[0, -at[0] * 0.12, 0]} />
        </group>
      ))}
      <Bolts at={COHERE_RING} />
      {/* neck and base */}
      <mesh position={[0, 1.15, -0.05]} material={steel} castShadow><cylinderGeometry args={[0.16, 0.2, 0.5, 32]} /></mesh>
      <mesh position={[0, 1.04, -0.05]} rotation-x={Math.PI / 2} material={rubber} castShadow><torusGeometry args={[0.2, 0.05, 12, 32]} /></mesh>
      <Slab size={[1.7, 0.72, 0.95]} r={0.2} bevel={0.05} material={paint} position={[0, 0.66, 0]} />
      <Slab size={[1.5, 0.54, 0.06]} r={0.1} bevel={0.012} material={darkSteel} position={[0, 0.66, 0.475]} />
      <Plate text="Cohere" color={color} position={[-0.3, 0.77, 0.515]} w={0.8} h={0.21} />
      <ScoreDisplay id={id} color={color} position={[0.42, 0.68, 0.53]} w={0.46} />
      <Vent w={0.6} rows={3} gap={0.05} position={[-0.3, 0.57, 0.51]} />
      {LEGS.map(([a, b], i) => (
        <group key={i}>
          <Pipe points={[[a * 0.6, 0.45, b * 0.5], [a * 0.95, 0.3, b * 0.8], [a * 1.15, 0.04, b]]} radius={0.06} />
          <mesh position={[a * 1.15, 0.03, b]} material={rubber} castShadow><cylinderGeometry args={[0.13, 0.16, 0.06, 24]} /></mesh>
        </group>
      ))}
    </Machine>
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
