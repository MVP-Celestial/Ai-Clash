import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MODELS } from '../app/models'
import { useClash } from '../app/store'
import { Confetti, Lamps } from './ArcadeParts'
import { Bake } from './Bake'
import { calm, fx } from './fx'
import { mural, useKit } from './materials'
import { Pipe, Slab } from './parts'
import { Tube } from './Room'
import { useQuality } from './quality'

const PINK = '#ff2e88'
const CYAN = '#19d8ff'
const GOLD = '#ffd91a'

// ---------- rows of cabinets

// side view of a cabinet, as [depth, height]
const PROFILE = [[0.42, 0], [0.42, 0.86], [0.56, 0.98], [0.54, 1.06], [0.2, 1.16], [0.02, 1.78], [0.34, 1.9], [0.36, 2.22], [-0.42, 2.22], [-0.42, 0]]
const WIDTH = 0.94

const bodyGeometry = (() => {
  const shape = new THREE.Shape(PROFILE.map(([z, y]) => new THREE.Vector2(z, y)))
  const g = new THREE.ExtrudeGeometry(shape, { depth: WIDTH, bevelEnabled: false })
  return g.translate(0, 0, -WIDTH / 2).rotateY(-Math.PI / 2)
})()

// glowing edge strips along both sides
const trimGeometry = (() => {
  const points = PROFILE.slice(0, 9).map(([z, y]) => new THREE.Vector3(0, Math.max(0.02, y), z))
  const path = new THREE.CurvePath()
  for (let i = 1; i < points.length; i++) path.add(new THREE.LineCurve3(points[i - 1], points[i]))
  return new THREE.TubeGeometry(path, 60, 0.016, 5)
})()

const screenGeometry = new THREE.PlaneGeometry(0.76, 0.6)
const marqueeGeometry = new THREE.PlaneGeometry(0.84, 0.27)

// Four tiny games, picked per cabinet, drawn in 40 x 32 pixels
function attractMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uLevel: { value: 0 } },
    vertexShader: `
      varying vec2 vUv; varying float vId;
      void main() { vUv = uv; vId = float(gl_InstanceID); gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      varying vec2 vUv; varying float vId;
      uniform float uTime, uLevel;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      vec3 hue(float h) { return 0.5 + 0.5 * cos(6.28318 * (h + vec3(0.0, 0.33, 0.67))); }
      // mirrored random blocks read as little aliens
      float alien(vec2 p, float seed) {
        if (p.x < 0.0 || p.y < 0.0 || p.x > 5.0 || p.y > 5.0) return 0.0;
        vec2 c = floor(p); c.x = min(c.x, 4.0 - c.x);
        return step(0.42, hash(c + seed * 7.3));
      }
      void main() {
        vec2 px = floor(vUv * vec2(40.0, 32.0));
        float t = floor(uTime * 8.0 + vId * 31.0) / 8.0, id = floor(vId + 0.5), kind = mod(id, 4.0);
        vec3 col = vec3(0.0);
        if (kind < 0.5) {
          vec2 g = px - vec2(floor(sin(t * 1.2) * 4.0), 0.0) - vec2(4.0, 9.0);
          vec2 cell = floor(g / vec2(8.0, 7.0));
          if (cell.x >= 0.0 && cell.x < 4.0 && cell.y >= 0.0 && cell.y < 3.0)
            col = hue(cell.y * 0.21 + id * 0.17) * alien(mod(g, vec2(8.0, 7.0)) - 1.0, cell.y + id + floor(mod(t * 1.5, 2.0)) * 0.5);
          float ship = floor(20.0 + sin(t * 2.0) * 12.0);
          col += vec3(0.3, 1.0, 0.7) * step(abs(px.x - ship), 2.0 - step(3.0, px.y)) * step(px.y, 3.0) * step(2.0, px.y);
          col += vec3(1.0, 0.9, 0.3) * step(abs(px.x - ship), 0.0) * step(abs(px.y - mod(t * 26.0, 32.0)), 1.0);
        } else if (kind < 1.5) {
          float y = px.y / 32.0;
          if (y < 0.52) {
            float z = 1.0 / (0.56 - y), bend = sin(t * 0.6) * (y * y) * 26.0;
            float x = (px.x - 20.0 - bend) * z * 0.1;
            float stripe = step(0.5, fract(z * 1.2 + t * 3.0));
            col = abs(x) < 1.3 ? mix(vec3(0.12, 0.11, 0.2), vec3(1.0), step(abs(x), 0.07) * stripe) : mix(vec3(0.05, 0.3, 0.22), vec3(0.06, 0.45, 0.3), stripe);
            if (abs(abs(x) - 1.3) < 0.16) col = mix(vec3(1.0, 0.16, 0.45), vec3(1.0), stripe);
          } else {
            col = mix(vec3(0.75, 0.12, 0.42), vec3(0.1, 0.06, 0.32), (y - 0.52) * 2.1);
            if (length(px - vec2(20.0, 19.0)) < 7.0) col = vec3(1.0, 0.72, 0.15) * step(0.5, mod(px.y, 3.0));
          }
        } else if (kind < 2.5) {
          vec2 c = px - vec2(20.0, 16.0);
          float a = floor(atan(c.y, c.x) * 5.0), r = length(c);
          float z = fract(hash(vec2(a, id)) + t * (0.3 + 0.5 * hash(vec2(a, 2.0))));
          col = hue(a * 0.07 + id * 0.3) * step(abs(r - z * z * 24.0), 0.8 + z) * step(0.5, hash(vec2(a, 9.0)) + 0.2);
          col += vec3(0.1, 0.8, 1.0) * step(abs(r - mod(t * 9.0, 26.0)), 0.6) * 0.5;
        } else {
          vec2 g = floor(px / 4.0);
          float fill = step(g.y, floor(hash(vec2(g.x, floor(t / 6.0))) * 4.0));
          float fall = 8.0 - floor(mod(t * 2.0, 8.0)), lane = floor(hash(vec2(floor(t / 4.0), id)) * 7.0) + 1.0;
          float piece = step(abs(g.x - lane), 1.0) * step(abs(g.y - fall), 0.0) + step(abs(g.x - lane), 0.0) * step(abs(g.y - fall - 1.0), 0.0);
          float bevel = 0.6 + 0.4 * step(1.0, mod(px.x, 4.0)) * step(1.0, mod(px.y, 4.0));
          col = hue(hash(g + floor(t / 6.0)) + id * 0.1) * fill * bevel + vec3(1.0, 0.85, 0.2) * min(piece, 1.0) * bevel;
        }
        vec2 e = abs(vUv - 0.5);
        col = col * 1.15 + vec3(0.025, 0.02, 0.06);
        col *= (0.8 + 0.2 * step(0.35, fract(vUv.y * 32.0))) * smoothstep(0.5, 0.44, max(e.x, e.y));
        gl_FragColor = vec4(col * uLevel, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
}

// [x, z, turn]
const CABINETS = [
  [-8.0, -1.6, 0.95], [-7.0, -2.75, 0.5], [-5.8, -3.25, 0.12], [-4.75, -3.3, 0], [-3.7, -3.3, 0], [-2.65, -3.3, 0], [-1.6, -3.3, 0],
  [1.6, -3.3, 0], [2.65, -3.3, 0], [3.7, -3.3, 0], [4.75, -3.3, 0], [5.8, -3.25, -0.12], [7.0, -2.75, -0.5], [8.0, -1.6, -0.95],
]
const TRIMS = [PINK, CYAN, GOLD, '#8a5bff', '#3cf0b4']

function Cabinets() {
  const body = useRef()
  const trim = useRef()
  const screens = useRef()
  const marquees = useRef()
  const { darkSteel } = useKit()
  const attract = useMemo(attractMaterial, [])
  useEffect(() => () => attract.dispose(), [attract])

  useLayoutEffect(() => {
    const base = new THREE.Object3D()
    const part = new THREE.Object3D()
    const out = new THREE.Matrix4()
    const c = new THREE.Color()
    const place = (mesh, i, position, tilt = 0) => {
      part.position.set(...position)
      part.rotation.set(tilt, 0, 0)
      part.updateMatrix()
      mesh.setMatrixAt(i, out.multiplyMatrices(base.matrix, part.matrix))
    }
    CABINETS.forEach(([x, z, turn], i) => {
      base.position.set(x, 0, z)
      base.rotation.y = turn
      base.updateMatrix()
      place(body.current, i, [0, 0, 0])
      place(screens.current, i, [0, 1.47, 0.125], -0.282)
      place(marquees.current, i, [0, 2.06, 0.365], -0.06)
      place(trim.current, i * 2, [-WIDTH / 2, 0, 0])
      place(trim.current, i * 2 + 1, [WIDTH / 2, 0, 0])
      c.set(TRIMS[i % TRIMS.length])
      trim.current.setColorAt(i * 2, c)
      trim.current.setColorAt(i * 2 + 1, c)
      marquees.current.setColorAt(i, c.set(TRIMS[(i + 2) % TRIMS.length]))
    })
    for (const mesh of [body, trim, screens, marquees]) {
      mesh.current.instanceMatrix.needsUpdate = true
      mesh.current.computeBoundingSphere()
    }
    trim.current.instanceColor.needsUpdate = true
    marquees.current.instanceColor.needsUpdate = true
  }, [])

  useFrame(({ clock }) => {
    const { lamps } = fx.room
    const u = screens.current.material.uniforms
    u.uTime.value = calm ? 3 : clock.elapsedTime
    u.uLevel.value = 0.12 + lamps * 0.75
    trim.current.material.color.setScalar(0.12 + lamps * 1.15)
    marquees.current.material.color.setScalar(0.06 + lamps * 0.6)
  })

  const n = CABINETS.length
  return (
    <>
      <instancedMesh ref={body} args={[bodyGeometry, darkSteel, n]} receiveShadow />
      <instancedMesh ref={trim} args={[trimGeometry, undefined, n * 2]}><meshBasicMaterial /></instancedMesh>
      <instancedMesh ref={screens} args={[screenGeometry, attract, n]} />
      <instancedMesh ref={marquees} args={[marqueeGeometry, undefined, n]}><meshBasicMaterial /></instancedMesh>
    </>
  )
}

// ---------- signs

function signText({ phase, winner }) {
  if (phase === 'answering') return 'FIGHT!   FIGHT!'
  if (phase === 'judging') return 'THE JUDGE IS READING'
  if (phase === 'error') return 'OUT OF ORDER'
  if (phase === 'verdict') return winner ? `${MODELS[winner].name.toUpperCase()} WINS!` : 'DRAW'
  return 'INSERT QUESTION'
}

// A dot-matrix board that scrolls the state of the round
function LedBoard({ w = 4, h = 0.62, ...props }) {
  const screen = useRef()
  const shown = useRef('')
  const { darkSteel } = useKit()
  const material = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 256
    canvas.height = 18
    const map = new THREE.CanvasTexture(canvas)
    map.magFilter = map.minFilter = THREE.NearestFilter
    map.generateMipmaps = false
    map.wrapS = THREE.RepeatWrapping
    return new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map }, uShift: { value: 0 }, uLevel: { value: 0 }, uColor: { value: new THREE.Color(GOLD) }, uCols: { value: Math.round((18 * w) / h) } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D uMap; uniform float uShift, uLevel, uCols; uniform vec3 uColor;
        void main() {
          vec2 g = vUv * vec2(uCols, 18.0), c = floor(g), l = fract(g) - 0.5;
          float on = step(0.4, texture2D(uMap, vec2((c.x + floor(uShift) + 0.5) / 256.0, (c.y + 0.5) / 18.0)).r);
          // far away the dots are smaller than a pixel, so blend them into a flat tone
          float aa = fwidth(g.y);
          float dot_ = mix(smoothstep(0.46, 0.34, length(l)), 0.5, smoothstep(0.4, 1.1, aa));
          gl_FragColor = vec4(uColor * dot_ * (0.035 + on * 2.1 * uLevel), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
  }, [w, h])
  useEffect(() => () => { material.uniforms.uMap.value.dispose(); material.dispose() }, [material])

  useFrame((_, delta) => {
    const u = screen.current.material.uniforms
    const state = useClash.getState()
    const text = signText(state)
    if (text !== shown.current) {
      shown.current = text
      const x = u.uMap.value.image.getContext('2d')
      x.fillStyle = '#000'
      x.fillRect(0, 0, 256, 18)
      x.fillStyle = '#fff'
      x.font = '22px VT323, monospace'
      x.textBaseline = 'middle'
      x.fillText(text, 4, 10)
      u.uMap.value.needsUpdate = true
      u.uColor.value.set(state.winner ? MODELS[state.winner].color : state.phase === 'answering' ? PINK : GOLD)
      u.uShift.value = calm ? 0 : -60
    }
    if (!calm) u.uShift.value += Math.min(delta, 0.05) * 22
    u.uLevel.value = 0.25 + 0.75 * fx.room.lamps
  })
  return (
    <group {...props}>
      <Slab size={[w + 0.16, h + 0.16, 0.16]} r={0.05} material={darkSteel} />
      <mesh ref={screen} material={material} position-z={0.085}><planeGeometry args={[w, h]} /></mesh>
    </group>
  )
}

// The end of a stroke in the "VS" sign, as [x, y]
const V = [[-0.78, 0.5], [-0.42, -0.5], [-0.06, 0.5]]
const S = [[0.74, 0.34], [0.56, 0.5], [0.3, 0.46], [0.2, 0.24], [0.36, 0.06], [0.6, -0.08], [0.74, -0.28], [0.6, -0.48], [0.34, -0.5], [0.16, -0.34]]
const RING = Array.from({ length: 33 }, (_, i) => [Math.cos((i / 32) * Math.PI * 2) * 1.24, Math.sin((i / 32) * Math.PI * 2) * 1.24])
const deep = (points) => points.map(([x, y]) => [x, y, 0])
const BULBS = Array.from({ length: 28 }, (_, i) => [Math.cos((i / 28) * Math.PI * 2) * 1.46, Math.sin((i / 28) * Math.PI * 2) * 1.46, 0.02])
const bulb = new THREE.SphereGeometry(0.045, 10, 8)

function VersusSign(props) {
  const { darkSteel } = useKit()
  const inks = useMemo(() => [0, 1, 2].map(() => new THREE.MeshBasicMaterial()), [])
  const tubes = useRef()
  useEffect(() => () => inks.forEach((m) => m.dispose()), [inks])
  useFrame(({ clock }) => {
    const { lamps } = fx.room
    const t = clock.elapsedTime
    const buzz = !calm && Math.sin(t * 0.7) > 0.93 && Math.sin(t * 55) > 0 ? 0.3 : 1
    const [ring, v, s] = tubes.current.children
    ring.material.color.set(CYAN).multiplyScalar(0.08 + lamps * 1.5)
    v.material.color.set(PINK).multiplyScalar(0.08 + lamps * 2.1)
    s.material.color.set(PINK).multiplyScalar(0.08 + lamps * 2.1 * buzz)
  })
  return (
    <group {...props}>
      <mesh position-z={-0.12} rotation-x={Math.PI / 2} material={darkSteel}><cylinderGeometry args={[1.58, 1.58, 0.12, 56]} /></mesh>
      <group ref={tubes}>
        <Pipe points={deep(RING)} radius={0.035} material={inks[0]} segments={72} castShadow={false} />
        <Pipe points={deep(V)} radius={0.06} material={inks[1]} segments={40} castShadow={false} />
        <Pipe points={deep(S)} radius={0.06} material={inks[2]} segments={48} castShadow={false} />
      </group>
      <Lamps at={BULBS} geometry={bulb} colors={[GOLD]} chase={4} />
    </group>
  )
}

const chevron = (c) => Array.from({ length: 25 }, (_, i) => [-9 + i * 0.75, Math.abs(-9 + i * 0.75) * 0.55 + c, 0])
const HIGH = chevron(2.72)
const LOW = chevron(1.62)

// Two neon lines that follow the painted chevron on the back wall
function WallLines() {
  const top = useRef()
  const low = useRef()
  useFrame(() => {
    const { lamps } = fx.room
    top.current.material.color.set(CYAN).multiplyScalar(0.06 + lamps * 1.3)
    low.current.material.color.set(PINK).multiplyScalar(0.06 + lamps * 1.5)
  })
  const materials = useMemo(() => [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()], [])
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials])
  return (
    <group position-z={-4.22}>
      <Pipe ref={top} points={HIGH} radius={0.028} material={materials[0]} segments={120} castShadow={false} />
      <Pipe ref={low} points={LOW} radius={0.028} material={materials[1]} segments={120} castShadow={false} />
    </group>
  )
}

export function Arcade() {
  const shadows = useQuality((s) => s.level > 0)
  const wall = useMemo(() => mural(), [])
  useEffect(() => () => wall.dispose(), [wall])
  const { darkSteel } = useKit()
  const key = useRef()
  const pink = useRef()
  const cyan = useRef()
  useFrame(({ scene }) => {
    const { lamps } = fx.room
    scene.environmentIntensity = 0.1 + 0.42 * lamps
    key.current.intensity = 34 + 150 * lamps
    pink.current.intensity = 10 + 60 * lamps
    cyan.current.intensity = 8 + 40 * lamps
  })

  return (
    <>
      <mesh position={[0, 5, -4.3]} material={wall} receiveShadow><planeGeometry args={[34, 12]} /></mesh>
      <mesh position={[-9.5, 5, 2]} rotation-y={Math.PI / 2} material={wall}><planeGeometry args={[14, 12]} /></mesh>
      <mesh position={[9.5, 5, 2]} rotation-y={-Math.PI / 2} material={wall}><planeGeometry args={[14, 12]} /></mesh>

      <WallLines />
      <Cabinets />
      <VersusSign position={[1.95, 3.75, -3.9]} />
      <LedBoard position={[-3.6, 4.15, -3.6]} rotation-y={0.1} />
      <Tube position={[-2.6, 4.95, -0.4]} rotation={[0, 0.08, 0.02]} color={PINK} />
      <Tube position={[3.4, 4.95, -0.9]} rotation={[0, -0.12, -0.025]} color={CYAN} faulty />
      <Bake>
        <Pipe points={[[-9, 5.35, -4], [-3, 5.35, -4], [3, 5.35, -4], [9, 5.35, -4]]} radius={0.1} material={darkSteel} segments={8} />
      </Bake>

      <spotLight
        ref={key} color="#cdbcff" position={[5.5, 6.4, 6.5]} angle={0.62} penumbra={0.9} decay={2} distance={24}
        castShadow={shadows} shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.03}
      />
      <pointLight ref={pink} color={PINK} position={[1.9, 2.5, -1.7]} distance={10} decay={2} />
      <pointLight ref={cyan} color={CYAN} position={[-3.6, 3.4, -2.2]} distance={10} decay={1.8} />
      <Confetti />
    </>
  )
}
