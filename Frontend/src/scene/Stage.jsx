import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { Bloom, ChromaticAberration, EffectComposer, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing'
import { BlendFunction, ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { IDS, MODELS } from '../app/models'
import { useClash } from '../app/store'
import { useTheme } from '../app/theme'
import { calm, directScene, fx, powerUp } from './fx'
import { Machines } from './Machines'
import { Feeds, Workshop } from './Room'
import { Arcade } from './Arcade'
import { Floor } from './Floor'
import { Reflections } from './Reflections'
import { Judge } from './Judge'
import { useDpr, useQuality } from './quality'

// Air, reflections and film look of each theme
const LOOKS = {
  workshop: {
    back: '#060605', fog: ['#0d0a07', 0.028], bloom: 0.75, grain: 0.35, fringe: 0.0005,
    cards: [
      { color: '#cfeede', intensity: 3, position: [-3, 5, 2], turn: [Math.PI / 2, 0], scale: [5, 0.5] },
      { color: '#cfeede', intensity: 2, position: [4, 5, 3], turn: [Math.PI / 2, 0], scale: [5, 0.4] },
      { form: 'circle', color: '#ff8a2e', intensity: 5, position: [6, 3.5, 4], target: [0, 1, 0], scale: [2, 2] },
      { color: '#ff8a2e', intensity: 1.2, position: [0, 1, -6], scale: [12, 3] },
      { color: '#6f7c88', intensity: 0.8, position: [0, 2.5, 8], turn: [0, Math.PI], scale: [9, 1.2] },
    ],
  },
  arcade: {
    back: '#080412', fog: ['#120824', 0.024], bloom: 0.8, grain: 0.18, fringe: 0.0009,
    cards: [
      { color: '#ff2e88', intensity: 4, position: [-3, 5, 2], turn: [Math.PI / 2, 0], scale: [5, 0.4] },
      { color: '#19d8ff', intensity: 4, position: [4, 5, 3], turn: [Math.PI / 2, 0], scale: [5, 0.4] },
      { color: '#ff2e88', intensity: 3, position: [-8, 2.5, 3], turn: [0, Math.PI / 2], scale: [0.5, 5] },
      { color: '#19d8ff', intensity: 3, position: [8, 2.5, 3], turn: [0, -Math.PI / 2], scale: [0.5, 5] },
      { color: '#b9a6ff', intensity: 1.6, position: [0, 3.4, 8], turn: [0, Math.PI], scale: [9, 0.7] },
    ],
  },
}

const FOV = 32
const HALF = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
const { damp } = THREE.MathUtils

function CameraRig() {
  const look = useRef(new THREE.Vector3(0, 1.75, 0))
  const goal = useRef({ position: new THREE.Vector3(), look: new THREE.Vector3(), right: new THREE.Vector3() })

  useFrame(({ camera, size, clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const { phase, reading, winner, focus } = useClash.getState()
    const { position, look: at, right } = goal.current
    const aspect = size.width / size.height
    const narrow = aspect < 0.95

    if (reading || narrow) {
      // stand in front of one machine
      const m = MODELS[reading ?? IDS[focus]]
      const distance = narrow ? Math.max(8.6, 1.85 / (HALF * aspect)) : 7.4
      position.set(m.x + Math.sin(m.turn) * distance, 2.1, m.z + Math.cos(m.turn) * distance)
      at.set(m.x, narrow ? (reading ? -0.55 : phase === 'idle' ? 1.2 : 0.95) : 1.95, m.z)
      if (reading && !narrow) {
        // slide sideways so the machine sits left of the answer
        right.set(Math.cos(m.turn), 0, -Math.sin(m.turn)).multiplyScalar(distance * HALF * aspect * 0.5)
        position.add(right)
        at.add(right)
      }
    } else {
      // a phone on its side has little height, so leave more of it to the question bar
      const short = size.height < 480
      const distance = Math.max(short ? 12.6 : 10.9, 5.95 / (HALF * aspect))
      position.set(0, 2.15, distance)
      at.set(0, 1.72, 0)
      // a round adds lines above the question bar, so lift the machines clear of them
      if (phase !== 'idle') {
        position.z += 0.5
        at.y = 1.5
      }
      if (short) at.y = phase === 'idle' ? 1.15 : 0.95
      if (phase === 'judging') position.set(fx.judge.x * 0.16, 2.35, distance + 0.2)
      if (phase === 'verdict' && winner) {
        const { x } = MODELS[winner]
        position.set(x * 0.14, 2.05, distance + 0.1)
        at.x = x * 0.05
      }
    }

    if (narrow && !reading && fx.swipe) {
      const m = MODELS[IDS[focus]]
      right.set(Math.cos(m.turn), 0, -Math.sin(m.turn)).multiplyScalar(-fx.swipe * 3.2)
      position.add(right)
      at.add(right)
    }

    if (!calm) {
      const sway = reading ? 0.25 : 0.5
      position.x += fx.pointer.x * sway + Math.sin(clock.elapsedTime * 0.23) * 0.06
      position.y += fx.pointer.y * sway * 0.4
    }

    const speed = calm ? 60 : reading || narrow ? 3.8 : 2.4
    camera.position.x = damp(camera.position.x, position.x, speed, dt)
    camera.position.y = damp(camera.position.y, Math.max(0.5, position.y), speed, dt)
    camera.position.z = damp(camera.position.z, position.z, speed, dt)
    look.current.x = damp(look.current.x, at.x, speed, dt)
    look.current.y = damp(look.current.y, at.y, speed, dt)
    look.current.z = damp(look.current.z, at.z, speed, dt)
    camera.lookAt(look.current)
  })
  return null
}

function Effects({ look }) {
  const level = useQuality((s) => s.level)
  const fringe = useMemo(() => new THREE.Vector2(look.fringe, look.fringe * 0.6), [look])
  return (
    <EffectComposer key={level} multisampling={level > 2 ? 4 : 0}>
      <Bloom mipmapBlur intensity={look.bloom} luminanceThreshold={0.85} luminanceSmoothing={0.35} radius={0.72} levels={level > 1 ? 7 : 5} />
      {level > 2 ? <ChromaticAberration offset={fringe} radialModulation modulationOffset={0.35} /> : <></>}
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.28} darkness={0.62} />
      <Noise premultiply blendFunction={BlendFunction.SCREEN} opacity={calm ? 0 : look.grain} />
      {level === 2 ? <SMAA /> : <></>}
    </EffectComposer>
  )
}

// Starts the opening sequence once the first frames are really on screen
function Ready({ onReady }) {
  const frames = useRef(0)
  useFrame(() => {
    frames.current += 1
    if (frames.current === 4) {
      powerUp()
      onReady()
    }
  })
  return null
}

// Uncovers the screen once a new theme has drawn a few frames
function Settled() {
  const frames = useRef(0)
  useFrame(() => {
    frames.current += 1
    if (frames.current === 4) useTheme.getState().settle()
  })
  return null
}

// Little in the room moves far, so weaker chips redraw its shadows every fourth frame
function SlowShadows() {
  const frames = useRef(0)
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const { shadowMap } = gl
    shadowMap.autoUpdate = false
    shadowMap.needsUpdate = true
    return () => { shadowMap.autoUpdate = true }
  }, [gl])
  useFrame((state) => {
    frames.current += 1
    if (frames.current % 4 === 0) state.gl.shadowMap.needsUpdate = true
  })
  return null
}

export default function Stage({ onReady }) {
  const theme = useTheme((s) => s.theme)
  const look = LOOKS[theme]
  const dpr = useDpr()
  const level = useQuality((s) => s.level)
  const lower = useQuality((s) => s.lower)

  useEffect(() => directScene(), [])
  useEffect(() => {
    const move = (e) => {
      fx.pointer.x = (e.clientX / window.innerWidth) * 2 - 1
      fx.pointer.y = 1 - (e.clientY / window.innerHeight) * 2
    }
    const leave = () => { fx.pointer.x = fx.pointer.y = 0 }
    // a finger leaves no cursor behind, so the machines look ahead again
    const lift = (e) => { if (e.pointerType === 'touch') leave() }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', lift)
    window.addEventListener('pointercancel', lift)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', lift)
      window.removeEventListener('pointercancel', lift)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [])

  return (
    <Canvas
      flat
      shadows="percentage"
      dpr={dpr}
      camera={{ position: [0, 2.6, 15], fov: FOV, near: 0.5, far: 60 }}
      gl={{ antialias: false, alpha: false }}
      onCreated={(state) => { if (import.meta.env.DEV) window.__three = state }}
      aria-hidden="true"
    >
      <color attach="background" args={[look.back]} />
      <fogExp2 attach="fog" args={look.fog} />
      <PerformanceMonitor key={level} ms={300} iterations={8} bounds={() => [38, 200]} onDecline={lower} />
      <Reflections theme={theme} cards={look.cards} />
      <Floor />
      <group key={`${theme}-room`}>
        {theme === 'arcade' ? <Arcade /> : <Workshop />}
        <Feeds />
        <Machines />
        <Judge />
        <Settled />
      </group>
      {level === 1 && <SlowShadows />}
      <CameraRig />
      <Effects look={look} />
      <Ready onReady={onReady} />
    </Canvas>
  )
}
