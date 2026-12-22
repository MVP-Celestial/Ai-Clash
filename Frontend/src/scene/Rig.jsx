import { useEffect, useMemo } from 'react'
import { useFrame } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { calm } from './fx'
import { curvedSlab, outline } from './geometry'
import { casing } from './materials'
import { CurvedScreen, Feet, Print, Puck, Slab } from './parts'

// Gemini in the studio: a gaming setup on a slim plinth. A slim curved monitor, a keyboard,
// a mouse on its pad and a glass-sided PC tower, all black, lit in RGB.
// Sizes in metres, in the machine's own space; the floor is at y -0.05.
//
// The keyboard, mouse and pad come from "Gaming Desktop PC" by Yolala1232, and the tower
// from a custom gaming PC model; both trimmed, stripped of their branding and recoloured here.
// See public/models/CREDITS.md.

const FLOOR = -0.05
const MONITOR = { w: 2.9, h: 1.3, R: 3, corner: 0.06 }
const GEAR = '/models/desk-gear.glb'
const CASE = '/models/pc-case.glb'
const DESK_SCALE = 0.38 // the keyboard model is 4 units long
const CASE_SCALE = 0.32 // the tower model is 4.7 units tall
// the desk half sits left of the machine's centre and the monitor a little smaller, so the
// tower can stand clear of it with room to spare before Mistral
const DESK_X = -0.3
const SCREEN_SCALE = 0.98
const TOWER = [1.6, -0.4]
const MAT = { w: 2.5, d: 0.8, x: -0.1, z: 0.47, t: 0.014 } // one wide mat under keyboard and mouse
// Everything stands on a slim black plinth on rubber feet, as the other machines stand on their bases.
const PLINTH = { w: 3.94, h: 0.16, d: 1.98, x: 0.08, z: 0.01, feet: 0.04 }
const TOP = FLOOR + PLINTH.feet + PLINTH.h // the plinth's top: everything stands here
const SCREEN_Y = TOP + 1.27 // the monitor's centre: low, close to the mat

const time = { value: 0 }
const HUE = 'vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }'

// Light that runs through the colours along a strip: the pad's edge, the rings on the fans.
const edge = new THREE.ShaderMaterial({
  uniforms: { uTime: time },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    varying vec2 vUv; uniform float uTime; ${HUE}
    void main() {
      gl_FragColor = vec4(hue(fract(vUv.x * 2.0 - uTime * 0.15)) * 1.35, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})

// The same light on parts with no usable UVs: the colour follows where the part is in the room.
const glow = new THREE.ShaderMaterial({
  uniforms: { uTime: time },
  vertexShader: 'varying vec3 vWorld; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `
    varying vec3 vWorld; uniform float uTime; ${HUE}
    void main() {
      gl_FragColor = vec4(hue(fract((vWorld.x + vWorld.y) * 0.45 - uTime * 0.15)) * 1.3, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
})

const black = new THREE.MeshStandardMaterial({ color: '#0b0c10', roughness: 0.5 })
const matte = new THREE.MeshStandardMaterial({ color: '#060608', roughness: 0.85 })
const fanRing = new THREE.TorusGeometry(0.56, 0.03, 10, 72) // in the tower model's own units
const FRONT_FANS = [0.75, 2.08, 3.42] // heights of the three intake fans behind the front
const glass = new THREE.MeshStandardMaterial({ color: '#0d0f14', roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.32, depthWrite: false })

// The key legends keep their letters but light up in a rainbow that rolls across the board.
function legends(source) {
  const m = new THREE.MeshStandardMaterial({ color: '#0b0c10', roughness: 0.45, emissiveMap: source.emissiveMap, emissive: '#ffffff' })
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = time
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld; uniform float uTime; ${HUE}`)
      .replace('#include <emissivemap_fragment>', `
        vec4 legend = texture2D(emissiveMap, vEmissiveMapUv);
        totalEmissiveRadiance = hue(fract(vWorld.x * 0.7 - uTime * 0.15)) * max(legend.r, max(legend.g, legend.b)) * 1.6;`)
  }
  m.customProgramCacheKey = () => 'legends'
  return m
}

// keyboard and mouse: black all over; the legends, the wheel and the palm light glow
const MOUSE_LIGHTS = new Set(['Material.077', 'Material.082', 'Material.092', 'Material.074_6'])
function dressGear(scene) {
  const made = new Map()
  scene.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = true
    const m = o.material
    if (m.name === 'pad') o.material = matte
    else if (MOUSE_LIGHTS.has(m.name)) o.material = glow
    else if (m.emissiveMap) {
      if (!made.has(m)) made.set(m, legends(m))
      o.material = made.get(m)
    } else o.material = black
  })
  return [...made.values()]
}

// the tower: a black case with a tinted glass side
function dressCase(scene) {
  const made = new Map()
  scene.traverse((o) => {
    if (!o.isMesh) return
    const m = o.material
    o.castShadow = m.name !== 'Material.003'
    if (m.name === 'Material.003') o.material = glass
    else if (m.name === 'Material.037') o.material = black // fan frames and the front vents; lit by rings instead
    else if (m.name === 'Material.006') o.material = casing // the shell
    else {
      // the parts inside keep a little of their light and dark, in near-black greys
      if (!made.has(m)) {
        const l = m.color.r * 0.3 + m.color.g * 0.59 + m.color.b * 0.11
        made.set(m, new THREE.MeshStandardMaterial({ color: new THREE.Color().setScalar(0.012 + l * 0.06), roughness: 0.55, metalness: 0.3 }))
      }
      o.material = made.get(m)
    }
  })
  return [...made.values()]
}

export function GamingRig({ face }) {
  const gear = useGLTF(GEAR)
  const tower = useGLTF(CASE)
  const parts = useMemo(() => {
    const desk = gear.scene.clone(true)
    const pc = tower.scene.clone(true)
    return {
      keyboard: desk.getObjectByName('keyboard'),
      mouse: desk.getObjectByName('mouse'),
      pc,
      made: [...dressGear(desk), ...dressCase(pc)],
      // the bulge on the back of the monitor, where its electronics go
      back: curvedSlab(1.5, 0.8, 0.14, { R: MONITOR.R, r: 0.06, rc: 0.25, z: -0.05 }),
      matEdge: outline(MAT.w - 0.01, MAT.d - 0.01, 0.05, 0.006),
    }
  }, [gear, tower])
  useEffect(() => () => {
    parts.made.forEach((m) => m.dispose())
    parts.back.dispose()
    parts.matEdge.dispose()
  }, [parts])

  useFrame(({ clock }) => {
    time.value = calm ? 0 : clock.elapsedTime
  })

  return (
    <group>
      {/* the plinth, the name on its front */}
      <group position={[PLINTH.x, 0, PLINTH.z]}>
        <Puck size={[PLINTH.w, PLINTH.h, PLINTH.d]} r={0.16} bevel={0.04} material={casing} position-y={TOP - PLINTH.h / 2} />
        <Print id="gemini" height={0.1} position={[-1.25, TOP - PLINTH.h / 2, PLINTH.d / 2 + 0.003]} />
        <Feet at={[[-1.6, 0.8], [1.6, 0.8], [-1.6, -0.8], [1.6, -0.8]]} from={FLOOR} to={FLOOR + PLINTH.feet + 0.02} />
      </group>

      {/* the slim curved monitor on a short thin stand */}
      <group position-x={DESK_X}>
      <group position={[0, SCREEN_Y, -0.09]} scale={SCREEN_SCALE}>
        <CurvedScreen id="gemini" {...MONITOR} rim={0.035} depth={0.05} face={face} />
        <mesh geometry={parts.back} material={casing} castShadow />
      </group>
      <Slab size={[0.14, SCREEN_Y - TOP, 0.05]} r={0.03} bevel={0.015} material={casing} position={[0, (SCREEN_Y + TOP) / 2 + 0.03, -0.31]} />
      <Puck size={[0.7, 0.03, 0.36]} r={0.14} bevel={0.01} material={casing} position={[0, TOP + 0.015, -0.3]} />

      {/* a wide black mat, its edge lit, with the keyboard and mouse on it */}
      <group position={[MAT.x, TOP, MAT.z]}>
        <Puck size={[MAT.w, MAT.t, MAT.d]} r={0.05} bevel={0.005} material={matte} position-y={MAT.t / 2} />
        <mesh geometry={parts.matEdge} material={edge} position-y={MAT.t - 0.002} rotation-x={-Math.PI / 2} />
        <primitive object={parts.keyboard} position={[-0.38, MAT.t, -0.02]} scale={DESK_SCALE} />
        <primitive object={parts.mouse} position={[0.88, MAT.t, 0.02]} scale={DESK_SCALE} />
      </group>
      </group>

      {/* the tower beside it, glass side towards the desk */}
      <group position={[TOWER[0], TOP, TOWER[1]]}>
        <group scale={CASE_SCALE}>
          <primitive object={parts.pc} />
          {FRONT_FANS.map((y) => <mesh key={y} geometry={fanRing} material={edge} position={[-0.03, y, 2.22]} />)}
        </group>
      </group>
    </group>
  )
}

useGLTF.preload(GEAR)
useGLTF.preload(CASE)
