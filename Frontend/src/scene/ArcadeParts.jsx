import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MODELS } from '../app/models'
import { useClash } from '../app/store'
import { calm, fx } from './fx'
import { LIVE } from './geometry'
import { useKit } from './materials'
import { Slab } from './parts'

const { damp } = THREE.MathUtils
const CANDY = ['#ff2e88', '#ffd91a', '#19d8ff', '#7dff4a']

// A set of small lit shapes that chase or blink. One draw call per set.
export function Lamps({ at, geometry, colors = CANDY, size = 1, id, chase = 4, ...props }) {
  const ref = useRef()
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uLevel: { value: 0 }, uBusy: { value: 0 }, uCount: { value: at.length } },
    defines: { CHASE: chase.toFixed(1) },
    vertexShader: `
      varying vec3 vTone; varying float vLit; varying vec3 vN;
      uniform float uTime, uBusy, uCount;
      void main() {
        float i = float(gl_InstanceID);
        float wave = 0.5 + 0.5 * sin(i / uCount * 6.28318 * CHASE - uTime * (2.0 + uBusy * 9.0));
        vLit = 0.35 + 0.65 * pow(wave, 3.0);
        vTone = instanceColor;
        vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vTone; varying float vLit; varying vec3 vN;
      uniform float uLevel;
      void main() {
        float dome = 0.35 + 0.65 * max(0.0, dot(vN, normalize(vec3(0.1, 0.6, 0.8))));
        gl_FragColor = vec4(vTone * dome * (0.12 + vLit * 1.7 * uLevel), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }), [at.length, chase])
  useEffect(() => () => material.dispose(), [material])
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    const c = new THREE.Color()
    at.forEach(([x, y, z], i) => {
      ref.current.setMatrixAt(i, m.makeScale(size, size, size).setPosition(x, y, z))
      ref.current.setColorAt(i, c.set(colors[i % colors.length]))
    })
    ref.current.instanceMatrix.needsUpdate = true
    ref.current.instanceColor.needsUpdate = true
    ref.current.computeBoundingSphere()
  }, [at, colors, size])
  useFrame(({ clock }) => {
    const u = ref.current.material.uniforms
    const m = id && fx.machines[id]
    u.uTime.value = calm ? 0 : clock.elapsedTime
    u.uLevel.value = m ? m.power * (1 - m.lost) * (1 - m.sad * 0.75) : fx.room.lamps
    u.uBusy.value = m ? Math.max(m.think, m.talk, m.happy) : 0
  })
  return <instancedMesh ref={ref} args={[geometry, material, at.length]} userData={LIVE} {...props} />
}

const button = new THREE.CylinderGeometry(0.055, 0.062, 0.05, 20)
const ball = new THREE.SphereGeometry(0.075, 24, 16)
const shaft = new THREE.CylinderGeometry(0.016, 0.016, 0.2, 10).translate(0, 0.1, 0)
const collar = new THREE.CylinderGeometry(0.075, 0.085, 0.03, 24)

// Joystick and buttons. The stick works on its own while the machine is busy.
export function Deck({ id, w, d = 0.46, sticks, buttons, paint, tip, ...props }) {
  const { steel, darkSteel } = useKit()
  const levers = useRef([])
  const at = useMemo(() => buttons.map(([x, z]) => [x, 0.065, z]), [buttons])
  useFrame(({ clock }, delta) => {
    if (calm) return
    const m = fx.machines[id]
    const t = clock.elapsedTime
    const busy = Math.max(m.think, m.talk)
    levers.current.forEach((lever, i) => {
      if (!lever) return
      const jump = (n) => Math.round(Math.sin(t * (5.3 + n) + i * 2) * 1.4) * 0.3
      const x = busy > 0.3 ? jump(0) : fx.pointer.x * 0.3
      const z = busy > 0.3 ? jump(1.7) : -fx.pointer.y * 0.2
      lever.rotation.z = damp(lever.rotation.z, -x - m.poke * 0.4, 16, delta)
      lever.rotation.x = damp(lever.rotation.x, z + m.sad * 0.35, 16, delta)
    })
  })
  return (
    <group {...props}>
      <Slab size={[w, 0.09, d]} r={0.04} bevel={0.02} material={paint} />
      <Slab size={[w - 0.1, 0.02, d - 0.08]} r={0.01} bevel={0.005} material={darkSteel} position-y={0.045} />
      {sticks.map(([x, z], i) => (
        <group key={i} position={[x, 0.055, z]}>
          <mesh geometry={collar} material={steel} />
          <group userData={LIVE}>
            <group ref={(el) => { levers.current[i] = el }}>
              <mesh geometry={shaft} material={steel} />
              <mesh geometry={ball} position-y={0.23} castShadow>
                <meshStandardMaterial color={tip} emissive={tip} emissiveIntensity={0.35} roughness={0.12} />
              </mesh>
            </group>
          </group>
        </group>
      ))}
      <Lamps id={id} at={at} geometry={button} chase={1} />
    </group>
  )
}

const CROWN = ['X..X..X', 'XX.X.XX', 'XXXXXXX', 'XXXXXXX']
const VOXEL = 0.085
const voxels = CROWN.flatMap((row, y) => [...row].flatMap((c, x) => (c === 'X' ? [[(x - 3) * VOXEL, (1.5 - y) * VOXEL, 0]] : [])))
const jewels = [[0, -1.5 * VOXEL, VOXEL * 0.9], [-2 * VOXEL, -1.5 * VOXEL, VOXEL * 0.9], [2 * VOXEL, -1.5 * VOXEL, VOXEL * 0.9]]
const cube = new THREE.BoxGeometry(VOXEL * 0.96, VOXEL * 0.96, VOXEL * 2)
const gem = new THREE.BoxGeometry(VOXEL * 0.6, VOXEL * 0.6, VOXEL * 0.4)

// A pixel crown that drops onto the winner
export function Crown({ id, position }) {
  const ref = useRef()
  const blocks = useRef()
  useLayoutEffect(() => {
    const m = new THREE.Matrix4()
    voxels.forEach((p, i) => blocks.current.setMatrixAt(i, m.setPosition(...p)))
    blocks.current.instanceMatrix.needsUpdate = true
  }, [])
  useFrame(({ clock }) => {
    const { crown } = fx.machines[id]
    ref.current.visible = crown > 0.01
    ref.current.position.y = position[1] + (1 - crown) * 2.6
    if (!calm) ref.current.rotation.y = Math.sin(clock.elapsedTime * 1.4) * 0.5
  })
  return (
    <group ref={ref} position={position} visible={false} userData={LIVE}>
      <instancedMesh ref={blocks} args={[cube, undefined, voxels.length]} frustumCulled={false}>
        <meshStandardMaterial color="#ffc21f" emissive="#ff9a00" emissiveIntensity={0.55} roughness={0.25} metalness={0.6} />
      </instancedMesh>
      {jewels.map((p, i) => (
        <mesh key={i} geometry={gem} position={p}><meshBasicMaterial color={CANDY[i === 0 ? 0 : 2]} /></mesh>
      ))}
    </group>
  )
}

const PIECES = 150

// Square confetti thrown from the winner. The GPU moves every piece from one number.
export function Confetti() {
  const ref = useRef()
  const { geometry, material } = useMemo(() => {
    const g = new THREE.InstancedBufferGeometry()
    const quad = new THREE.PlaneGeometry(0.085, 0.085)
    g.index = quad.index
    g.attributes.position = quad.attributes.position
    g.instanceCount = PIECES
    const seed = new Float32Array(PIECES * 4)
    const tone = new Float32Array(PIECES * 3)
    const c = new THREE.Color()
    for (let i = 0; i < PIECES; i++) {
      // golden-ratio steps spread the pieces evenly without a random generator
      const r = (k) => (i * k + 0.5) % 1
      seed.set([r(0.618034), r(0.754877), r(0.569840), r(0.819172)], i * 4)
      c.set(CANDY[i % CANDY.length]).toArray(tone, i * 3)
    }
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4))
    g.setAttribute('aTone', new THREE.InstancedBufferAttribute(tone, 3))
    const m = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 } },
      vertexShader: `
        attribute vec4 aSeed; attribute vec3 aTone;
        varying vec3 vTone;
        uniform float uT;
        void main() {
          float t = uT * 5.0 - aSeed.w * 0.25;
          float a = aSeed.x * 6.28318;
          vec3 v = vec3(cos(a) * (0.5 + aSeed.y * 1.9), 2.6 + aSeed.z * 2.6, sin(a) * 1.1 + 0.9);
          float drag = (1.0 - exp(-1.5 * t)) / 1.5;
          vec3 at = v * drag + vec3(sin(t * 2.0 + a) * 0.14, -0.72 * t * t * smoothstep(0.0, 1.6, t), 0.0);
          float s1 = sin(t * 5.0 + a), c1 = cos(t * 5.0 + a), s2 = sin(t * 3.0 + aSeed.y * 9.0), c2 = cos(t * 3.0 + aSeed.y * 9.0);
          vec3 p = position;
          p = vec3(p.x, p.y * c1, p.y * s1);
          p = vec3(p.x * c2 + p.z * s2, p.y, p.z * c2 - p.x * s2);
          p *= step(0.0, t) * (1.0 - smoothstep(0.85, 1.0, uT));
          vTone = aTone * (0.75 + 0.6 * abs(c1));
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p + at, 1.0);
        }`,
      fragmentShader: `
        varying vec3 vTone;
        void main() {
          gl_FragColor = vec4(vTone, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    return { geometry: g, material: m }
  }, [])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  useFrame(() => {
    const { burst } = fx.room
    const { winner } = useClash.getState()
    ref.current.visible = burst > 0 && burst < 1 && Boolean(winner)
    if (!ref.current.visible) return
    ref.current.material.uniforms.uT.value = burst
    ref.current.position.set(MODELS[winner].x, 1.7, MODELS[winner].z + 0.6)
  })
  return <mesh ref={ref} geometry={geometry} material={material} frustumCulled={false} visible={false} />
}
