import { useEffect, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { Bloom, EffectComposer, SMAA, ToneMapping } from '@react-three/postprocessing'
import { ToneMappingMode } from 'postprocessing'
import * as THREE from 'three'
import { IDS, MODELS } from '../app/models'
import { useClash } from '../app/store'
import { calm, directScene, fx, powerUp } from './fx'
import { directAttract } from './attract'
import { Machines } from './Machines'
import { Backdrop } from './Backdrop'
import { Judge } from './Judge'
import { Neon } from './Neon'
import { live } from './materials'
import { useDpr, useQuality } from './quality'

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
      const distance = narrow ? Math.max(8.6, 1.85 / (HALF * aspect)) : Math.max(8.2, 4.1 / (HALF * aspect))
      position.set(m.x + Math.sin(m.turn) * distance, 2.1, m.z + Math.cos(m.turn) * distance)
      at.set(m.x, narrow ? (reading ? -0.55 : phase === 'idle' ? 1.2 : 0.95) : 1.42, m.z)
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

function Effects() {
  const level = useQuality((s) => s.level)
  const bloom = useRef()
  // coloured light is dimmer than white to the eye, so after dark the glow starts sooner
  useFrame(() => {
    if (!bloom.current) return
    const { night } = fx.room
    bloom.current.luminanceMaterial.threshold = THREE.MathUtils.lerp(1.02, 0.3, night)
    bloom.current.intensity = THREE.MathUtils.lerp(0.55, 0.85, night)
  })
  return (
    <EffectComposer key={level} multisampling={level > 2 ? 4 : 0}>
      {/* only lit pixels and edges pass the threshold, so the white studio stays crisp */}
      <Bloom ref={bloom} mipmapBlur intensity={0.55} luminanceThreshold={1.02} luminanceSmoothing={0.2} radius={0.66} levels={level > 1 ? 7 : 5} />
      {/* keeps the plastic colours true, where a film curve would wash them out */}
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
      {level < 3 ? <SMAA /> : <></>}
    </EffectComposer>
  )
}

// A soft box overhead, a window on the left and a strip on the right. Baked once.
const SOFTBOXES = [
  { intensity: 5.5, position: [0, 6, 1.5], turn: [Math.PI / 2, 0], scale: [9, 4] },
  { intensity: 3.2, position: [-8, 3, 3.5], turn: [0, Math.PI / 2], scale: [4, 5] },
  { intensity: 4.5, position: [8, 2.6, 1], turn: [0, -Math.PI / 2], scale: [1.2, 6] },
  { intensity: 1.1, position: [0, 2.5, 10], turn: [0, Math.PI], scale: [12, 4] },
]

// The same room after dark: neon on both sides and a violet glow above
const SIGNS = [
  { color: '#ff2aa8', intensity: 7, position: [-7, 2.6, 1], turn: [0, Math.PI / 2], scale: [2.4, 6] },
  { color: '#0fd8e0', intensity: 7, position: [7, 2.6, 1], turn: [0, -Math.PI / 2], scale: [2.4, 6] },
  { color: '#9a45ff', intensity: 4, position: [0, 6, 0], turn: [Math.PI / 2, 0], scale: [10, 2.4] },
  { color: '#ff5fc0', intensity: 2.2, position: [-5, 4, 8], turn: [0, Math.PI * 0.8], scale: [1, 5] },
  { color: '#5fe6ff', intensity: 2.2, position: [5, 4, 8], turn: [0, -Math.PI * 0.8], scale: [1, 5] },
]

function bake(generator, background, cards) {
  const room = new THREE.Scene()
  room.background = new THREE.Color(background)
  for (const { color = '#ffffff', intensity, position, turn, scale } of cards) {
    const card = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }))
    card.position.set(...position)
    card.rotation.set(...turn, 0)
    card.scale.set(...scale, 1)
    room.add(card)
  }
  const target = generator.fromScene(room, 0.02, 0.1, 100)
  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose() })
  return target
}

function Lights() {
  const gl = useThree((s) => s.gl)
  const get = useThree((s) => s.get)
  const level = useQuality((s) => s.level)
  const key = useRef()
  const left = useRef()
  const right = useRef()
  const maps = useRef(null)

  useEffect(() => {
    const generator = new THREE.PMREMGenerator(gl)
    const day = bake(generator, '#5b616b', SOFTBOXES)
    const dark = bake(generator, '#0a0714', SIGNS)
    generator.dispose()
    maps.current = { day: day.texture, dark: dark.texture }
    return () => { maps.current = null; get().scene.environment = null; day.dispose(); dark.dispose() }
  }, [gl, get])

  useFrame(({ scene }) => {
    const { night, lamps } = fx.room
    // the reflections swap halfway through the switch, when the room is darkest
    if (maps.current) scene.environment = night < 0.5 ? maps.current.day : maps.current.dark
    const swap = Math.abs(night - 0.5) * 2
    scene.environmentIntensity = (night < 0.5 ? 0.66 * lamps : 0.75) * (0.25 + 0.75 * swap)
    key.current.intensity = THREE.MathUtils.lerp(2.3 * lamps, 0.35, night)
    key.current.color.set('#ffffff').lerp(live.hues[1], night * 0.5)
    left.current.intensity = THREE.MathUtils.lerp(0.25 * lamps, 5 * (0.4 + 0.6 * lamps), night)
    right.current.intensity = THREE.MathUtils.lerp(0.5 * lamps, 5 * (0.4 + 0.6 * lamps), night)
    left.current.color.set('#e8ecff').lerp(live.hues[0], night)
    right.current.color.set('#e8ecff').lerp(live.hues[2], night)
  })
  return (
    <>
      <directionalLight
        ref={key} position={[-4.5, 8, 6.5]} castShadow={level > 0}
        shadow-mapSize={level > 1 ? [2048, 2048] : [1024, 1024]} shadow-radius={level > 1 ? 9 : 5} shadow-bias={-0.0004} shadow-normalBias={0.03}
        shadow-camera-left={-7} shadow-camera-right={7} shadow-camera-top={5} shadow-camera-bottom={-5} shadow-camera-near={2} shadow-camera-far={20}
      />
      {/* one from each side and a little behind, to draw a coloured edge on the plastic */}
      <directionalLight ref={left} position={[-7, 2.6, -1.6]} />
      <directionalLight ref={right} position={[7, 2.6, -1.6]} />
    </>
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
  const dpr = useDpr()
  const level = useQuality((s) => s.level)
  const lower = useQuality((s) => s.lower)

  useEffect(() => {
    const stopScene = directScene()
    const stopAttract = directAttract()
    return () => { stopScene(); stopAttract() }
  }, [])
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
      camera={{ position: [0, 2.6, 13], fov: FOV, near: 0.5, far: 60 }}
      gl={{ antialias: false, alpha: false }}
      onCreated={(state) => {
        state.camera.layers.enable(1) // the wall and its type, see Backdrop.jsx
        if (import.meta.env.DEV) window.__three = state
      }}
      aria-hidden="true"
    >
      <PerformanceMonitor key={level} ms={300} iterations={8} bounds={() => [38, 200]} onDecline={lower} />
      <Lights />
      <Backdrop />
      <Neon />
      <Machines />
      <Judge />
      {level === 1 && <SlowShadows />}
      <CameraRig />
      <Effects />
      <Ready onReady={onReady} />
    </Canvas>
  )
}
