import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { IDS, MODELS } from '../app/models'
import { useClash } from '../app/store'
import { bladeGeometry } from './geometry'
import { useTheme } from '../app/theme'
import { black, brass, concrete, darkSteel, painted, rubber, steel, useKit } from './materials'
import { Bolts, Pipe, Slab, Vent } from './parts'
import { Bake } from './Bake'
import { calm, fx } from './fx'
import { useQuality } from './quality'

const SODIUM = '#ff8a2e'
const TUBE = '#cfeede'

const fanBlade = bladeGeometry(1.32, 0.8, 0.7)
const fanMetal = new THREE.MeshStandardMaterial({ color: '#16130f', roughness: 0.6, metalness: 0.6, side: THREE.DoubleSide })

// Light pouring through a turning fan. The beam is cut by the same blades.
function ExhaustFan({ position }) {
  const rotor = useRef()
  const beam = useRef()
  const glow = useRef()
  const beamMaterial = useMemo(() => new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    uniforms: { uTurn: { value: 0 }, uAmount: { value: 0 }, uColor: { value: new THREE.Color(SODIUM) } },
    vertexShader: `
      varying vec2 vUv; varying vec3 vN, vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      varying vec2 vUv; varying vec3 vN, vV;
      uniform float uTurn, uAmount; uniform vec3 uColor;
      void main() {
        float blades = 0.5 + 0.5 * sin((vUv.x * 6.28318 + uTurn) * 5.0);
        float soft = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
        float along = pow(vUv.y, 1.8) * smoothstep(1.0, 0.9, vUv.y);
        gl_FragColor = vec4(uColor * soft * along * (0.35 + 0.65 * blades) * uAmount, 1.0);
      }`,
  }), [])
  useEffect(() => () => beamMaterial.dispose(), [beamMaterial])

  useFrame((_, delta) => {
    if (!calm) rotor.current.rotation.z += Math.min(delta, 0.05) * 0.8
    const u = beam.current.material.uniforms
    u.uTurn.value = rotor.current.rotation.z
    u.uAmount.value = 0.16 * (0.35 + 0.65 * fx.room.lamps)
    glow.current.color.set(SODIUM).multiplyScalar(0.35 + 1.5 * fx.room.lamps)
  })

  return (
    <group position={position}>
      <mesh position-z={-0.35}>
        <circleGeometry args={[1.5, 64]} />
        <meshBasicMaterial ref={glow} color={SODIUM} />
      </mesh>
      <mesh rotation-x={Math.PI / 2} position-z={-0.1}>
        <cylinderGeometry args={[1.52, 1.52, 0.6, 64, 1, true]} />
        <meshStandardMaterial color="#2a2622" roughness={0.7} metalness={0.5} side={THREE.DoubleSide} />
      </mesh>
      <mesh position-z={0.2} material={darkSteel}><torusGeometry args={[1.58, 0.12, 16, 72]} /></mesh>
      <group ref={rotor}>
        {Array.from({ length: 5 }, (_, i) => (
          <mesh key={i} geometry={fanBlade} material={fanMetal} rotation-z={(i / 5) * Math.PI * 2} />
        ))}
        <mesh rotation-x={Math.PI / 2} material={fanMetal}><cylinderGeometry args={[0.3, 0.3, 0.35, 32]} /></mesh>
      </group>
      {[0, 1, 2].map((i) => (
        <mesh key={i} position-z={0.22} rotation-z={(i / 3) * Math.PI} material={darkSteel}><boxGeometry args={[3.1, 0.05, 0.05]} /></mesh>
      ))}
      <group rotation={[0.42, -0.34, 0]}>
        <mesh ref={beam} material={beamMaterial} rotation-x={Math.PI / 2 + Math.PI} position-z={3.6}>
          <cylinderGeometry args={[1.35, 2.5, 7, 64, 1, true]} />
        </mesh>
      </group>
    </group>
  )
}

export function Tube({ position, rotation, faulty, lit, color = TUBE }) {
  const { steel, darkSteel } = useKit()
  const light = useRef()
  const bulb = useRef()
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const stutter = faulty && !calm && Math.sin(t * 0.9) > 0.86 ? (Math.sin(t * 61) > 0 ? 1 : 0.25) : 1
    const level = fx.room.lamps * stutter
    if (light.current) light.current.intensity = level * 13
    bulb.current.color.set(color).multiplyScalar(0.06 + level * 2.6)
  })
  return (
    <group position={position} rotation={rotation}>
      <Slab size={[2.5, 0.09, 0.26]} r={0.03} bevel={0.01} material={darkSteel} position-y={0.06} />
      <mesh rotation-z={Math.PI / 2} position-y={-0.02}>
        <cylinderGeometry args={[0.032, 0.032, 2.3, 12]} />
        <meshBasicMaterial ref={bulb} />
      </mesh>
      {lit && <pointLight ref={light} color={TUBE} position-y={-0.3} distance={9} decay={1.6} />}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1, 0.85, 0]} material={steel}><cylinderGeometry args={[0.008, 0.008, 1.6, 6]} /></mesh>
      ))}
    </group>
  )
}

// Dead monitors and boxes that fill the shelves
const JUNK = [
  [-0.95, 0.28, 0.62, 0.5], [-0.2, 0.22, 0.5, 0.38], [0.6, 0.32, 0.75, 0.58],
  [-0.8, 1.2, 0.8, 0.5], [0.15, 1.16, 0.55, 0.42], [0.85, 1.22, 0.5, 0.54],
  [-0.6, 2.13, 0.6, 0.46], [0.5, 2.17, 0.9, 0.52],
]

function Shelf({ paint, ...props }) {
  return (
    <group {...props}>
      {[0.02, 0.94, 1.88, 2.8].map((y) => (
        <Slab key={y} size={[2.7, 0.05, 0.8]} r={0.01} bevel={0.005} material={darkSteel} position-y={y} />
      ))}
      {[[-1.33, 0.36], [1.33, 0.36], [-1.33, -0.36], [1.33, -0.36]].map(([x, z], i) => (
        <mesh key={i} position={[x, 1.45, z]} material={steel}><boxGeometry args={[0.05, 2.9, 0.05]} /></mesh>
      ))}
      {JUNK.map(([x, y, w, h], i) => (
        <group key={i} position={[x, y, 0.05]} rotation-y={Math.sin(i * 12.7) * 0.22}>
          <Slab size={[w, h, 0.5]} r={0.04} material={i % 3 ? paint : darkSteel} />
          {i % 2 === 0
            ? <Slab size={[w * 0.74, h * 0.7, 0.02]} r={0.04} bevel={0.005} material={black} position-z={0.255} />
            : <Vent w={w * 0.6} rows={4} gap={0.05} position={[0, h * 0.2, 0.255]} />}
        </group>
      ))}
    </group>
  )
}

// A cable whose glow travels from the question box to a machine
function FeedCable({ id }) {
  const { color, x, z } = MODELS[id]
  const ref = useRef()
  const { geometry, material } = useMemo(() => {
    const side = Math.sign(x)
    const points = x === 0
      ? [[0.1, 0.16, 1.62], [0.3, 0.05, 1.35], [-0.1, 0.05, 1.0], [0.05, 0.07, 0.7], [0, 0.4, 0.2]]
      : [[side * 0.42, 0.16, 1.85], [side * 0.9, 0.05, 2.0], [side * 1.6, 0.05, 1.8], [side * 2.3, 0.05, 2.35], [side * 2.9, 0.06, 1.7], [x * 0.94, 0.4, z + 0.5]]
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5)
    const uniforms = { uPulse: { value: 1 }, uFeed: { value: 0 }, uFlow: { value: 0 }, uGlow: { value: new THREE.Color(color) } }
    const m = new THREE.MeshStandardMaterial({ color: '#131415', roughness: 0.5 })
    m.defines = { ...m.defines, USE_UV: '' }
    m.userData.uniforms = uniforms
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms)
      shader.fragmentShader = `uniform float uPulse, uFeed, uFlow; uniform vec3 uGlow;\n${shader.fragmentShader}`.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        float head = uPulse * 1.25;
        float pulse = smoothstep(head - 0.24, head, vUv.x) * step(vUv.x, head) * step(uPulse, 0.999);
        float flow = pow(0.5 + 0.5 * sin(vUv.x * 30.0 - uFlow), 3.0);
        totalEmissiveRadiance += uGlow * (pulse * 5.0 + uFeed * (0.7 + flow * 3.0));`,
      )
    }
    m.customProgramCacheKey = () => 'feed-cable'
    return { geometry: new THREE.TubeGeometry(curve, 64, 0.05, 8), material: m }
  }, [color, x, z])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  useFrame((_, delta) => {
    const u = ref.current.material.userData.uniforms
    u.uPulse.value = fx.machines[id].pulse
    u.uFeed.value = fx.machines[id].feed
    u.uFlow.value += delta * 14
  })
  return <mesh ref={ref} geometry={geometry} material={material} castShadow />
}

const HUB_BOLTS = [[-0.38, 0.23, 0.02], [0.38, 0.23, 0.02], [-0.38, 0.08, 0.02], [0.38, 0.08, 0.02]]

function Hub() {
  const lamp = useRef()
  const { darkSteel } = useKit()
  const tint = useTheme((s) => (s.theme === 'arcade' ? '#ffd91a' : SODIUM))
  useFrame(({ clock }) => {
    const { phase } = useClash.getState()
    const busy = phase === 'answering' || phase === 'judging'
    lamp.current.color.set(tint).multiplyScalar(busy && !calm ? 1.6 + Math.sin(clock.elapsedTime * 9) : 0.9)
  })
  return (
    <group position={[0, 0, 1.85]}>
      <Slab size={[0.92, 0.3, 0.55]} r={0.05} material={darkSteel} position-y={0.16} />
      <group position-z={0.28}><Bolts at={HUB_BOLTS} /></group>
      <mesh position={[0, 0.16, 0.285]}><boxGeometry args={[0.4, 0.04, 0.01]} /><meshBasicMaterial ref={lamp} /></mesh>
    </group>
  )
}

const loose = [
  [[-5.4, 0.05, -1.4], [-3.6, 0.05, -2.3], [-1.6, 0.05, -1.5], [-0.3, 0.05, -2.1], [0, 0.3, -0.9]],
  [[5.8, 0.05, -1.2], [4.2, 0.05, -2.0], [2.4, 0.05, -1.5], [1.1, 0.05, -2.4], [0.2, 0.05, -1.4]],
  [[-5, 0.04, 2.1], [-3.4, 0.04, 2.5], [-2.2, 0.04, 1.4], [-1.2, 0.04, 1.6], [-0.4, 0.1, 2.5]],
  [[5.2, 0.04, 2.6], [3.6, 0.04, 2.9], [2.3, 0.04, 1.6], [1.3, 0.04, 1.9], [0.4, 0.1, 2.5]],
]
const hanging = [
  [[-4.4, 5.8, -1.2], [-4.1, 4.3, -1.1], [-3.4, 3.7, -0.8], [-3.1, 2.8, -0.4]],
  [[-2.9, 5.8, -1.4], [-3.3, 4.5, -1.2], [-3.6, 3.5, -0.7], [-3.9, 2.7, -0.3]],
  [[0.9, 5.8, -1.6], [0.9, 4.9, -1.3], [0.5, 4.5, -0.9], [0.2, 4.0, -0.7]],
  [[4.3, 5.8, -1.3], [4.5, 4.4, -1.0], [4.1, 3.7, -0.7], [3.7, 2.9, -0.4]],
  [[-6, 4.9, -3.4], [-3, 4.4, -3.3], [0, 4.8, -3.4], [3, 4.4, -3.3], [6.5, 4.9, -3.4]],
]

// The question box and its cables, the same in every theme
export function Feeds() {
  return (
    <>
      <Hub />
      {IDS.map((id) => <FeedCable key={id} id={id} />)}
    </>
  )
}

export function Workshop() {
  const shadows = useQuality((s) => s.level > 0)
  const wall = useMemo(() => concrete('#8a857c'), [])
  const cabinet = useMemo(() => painted('#4d4a3e', { wear: 0.8, seed: 21 }), [])
  const sodium = useRef()
  const wash = useRef()
  useFrame(({ scene }) => {
    const { lamps } = fx.room
    scene.environmentIntensity = 0.05 + 0.3 * lamps
    sodium.current.intensity = 40 + 190 * lamps
    wash.current.intensity = 14 + 60 * lamps
  })

  return (
    <>
      <mesh position={[0, 5, -4.3]} material={wall} receiveShadow><planeGeometry args={[34, 12]} /></mesh>
      <mesh position={[-9.5, 5, 2]} rotation-y={Math.PI / 2} material={wall}><planeGeometry args={[14, 12]} /></mesh>
      <mesh position={[9.5, 5, 2]} rotation-y={-Math.PI / 2} material={wall}><planeGeometry args={[14, 12]} /></mesh>

      <ExhaustFan position={[1.85, 3.75, -4]} />
      <Tube position={[-2.6, 4.75, -0.4]} rotation={[0, 0.08, 0.02]} lit />
      <Tube position={[3.4, 4.85, -0.9]} rotation={[0, -0.12, -0.025]} faulty />
      <spotLight
        ref={sodium} color={SODIUM} position={[6.5, 6.2, 5.5]} angle={0.62} penumbra={0.9} decay={2} distance={24}
        castShadow={shadows} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.03}
      />
      <pointLight ref={wash} color={SODIUM} position={[1.7, 3.2, -2.6]} distance={10} decay={2} />

      <Bake>
      <Shelf paint={cabinet} position={[-6.6, 0, -3.1]} rotation-y={0.2} />
      <Shelf paint={cabinet} position={[6.9, 0, -3]} rotation-y={-0.28} />
      <Slab size={[1.15, 2.3, 0.5]} r={0.04} material={cabinet} position={[-1.75, 1.15, -3.95]} />
      <Vent w={0.7} rows={7} gap={0.07} position={[-1.75, 2.05, -3.69]} />
      <Slab size={[0.06, 0.34, 0.06]} r={0.02} bevel={0.01} material={steel} position={[-1.34, 1.15, -3.66]} />

      {/* wall pipes */}
      <Pipe points={[[-9, 4.95, -4], [-3, 4.95, -4], [-0.6, 4.95, -4], [-0.35, 4.6, -4], [-0.35, 0, -4]]} radius={0.11} material={darkSteel} segments={60} />
      <Pipe points={[[-9, 4.6, -4.05], [-3.6, 4.6, -4.05], [-3.3, 4.3, -4.05], [-3.3, 0, -4.05]]} radius={0.07} material={brass} segments={60} />
      <Pipe points={[[3.9, 7, -4.05], [3.9, 2, -4.05], [4.2, 1.7, -4.05], [9, 1.7, -4.05]]} radius={0.09} material={darkSteel} segments={60} />

      {loose.map((points, i) => <Pipe key={i} points={points} radius={0.035 + (i % 2) * 0.012} material={rubber} segments={44} />)}
      {hanging.map((points, i) => <Pipe key={i} points={points} radius={0.03 + (i % 3) * 0.008} material={rubber} segments={36} />)}

      </Bake>
    </>
  )
}
