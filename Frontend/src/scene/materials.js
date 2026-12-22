import * as THREE from 'three'
import { IDS, MODELS } from '../app/models'
import { fx } from './fx'

// Every material exists once. Lights on and lights off are the same objects:
// useSet() below moves their colours as fx.room.night goes from 0 to 1.

export const black = new THREE.MeshPhysicalMaterial({ color: '#06070a', roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 })
// the black frame around a screen, flat on purpose: a shiny one sparkles at its thin edge
export const bezel = new THREE.MeshBasicMaterial({ color: '#050609' })
export const steel = new THREE.MeshStandardMaterial({ color: '#d9dce2', roughness: 0.22, metalness: 1 })
// the satin black plastic of a monitor's housing
export const casing = new THREE.MeshStandardMaterial({ color: '#0c0d12', roughness: 0.38 })
// the soft-touch feet a machine stands on
export const rubber = new THREE.MeshStandardMaterial({ color: '#1a1b20', roughness: 0.9 })
// how much the studio light streaks across the glass of the screens: none after dark
export const sheen = { value: 1 }
// the pane in front of a screen: only its reflections show
export const glass = new THREE.MeshStandardMaterial({
  color: '#000000', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.12, envMapIntensity: 2.6, depthWrite: false,
})
// lamps would show as hard white dots on the pane; only the soft boxes may reflect in it
glass.onBeforeCompile = (shader) => {
  shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.directSpecular = vec3(0.0);')
}

// After dark the deck buttons take the four colours of a Super Nintendo pad
const SNES = { red: '#ff3448', yellow: '#ffc21f', green: '#22d36b', blue: '#3f7bff' }
const PADS = { gemini: ['red', 'yellow', 'green', 'blue'], mistral: ['blue', 'red', 'yellow', 'green'], cohere: ['red', 'blue'] }

const tones = (id) => {
  const { body, dark, glow } = MODELS[id]
  const day = new THREE.Color(body)
  return {
    // one cap and one lit ring per button, see Buttons in parts.jsx
    pads: PADS[id].map((name) => ({
      hue: new THREE.Color(SNES[name]),
      cap: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.15, emissive: SNES[name], emissiveIntensity: 0 }),
      ring: new THREE.MeshBasicMaterial({ color: SNES[name] }),
    })),
    day,
    night: new THREE.Color(dark),
    glow: new THREE.Color(glow),
    body: new THREE.MeshPhysicalMaterial({ color: body, roughness: 0.36, clearcoat: 0.7, clearcoatRoughness: 0.2 }),
    // the ball of a joystick, buttons, fan hub: the same colour, a step lighter
    knob: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.15, emissive: glow, emissiveIntensity: 0 }),
    blade: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4, side: THREE.DoubleSide, emissive: glow, emissiveIntensity: 0 }),
    hole: new THREE.MeshBasicMaterial({ color: day.clone().multiplyScalar(0.28) }),
    edge: new THREE.MeshBasicMaterial({ color: glow }),
    token: new THREE.MeshStandardMaterial({ color: glow, roughness: 0.3, metalness: 0.4, emissive: glow, emissiveIntensity: 1.5 }),
    print: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
    // the badge the name sits on: a step darker than the body, and matte against its gloss
    plate: new THREE.MeshStandardMaterial({ color: body, roughness: 0.78 }),
  }
}
export const KIT = Object.fromEntries(IDS.map((id) => [id, tones(id)]))

const colour = (hex) => new THREE.Color(hex)
const NEUTRAL = { day: [colour('#f3f4f7'), colour('#c9ced7')], night: [colour('#1a1030'), colour('#06040e')] }
// The arcade's light, from the left of the room to the right
export const NEON = [colour('#ff2aa8'), colour('#9a45ff'), colour('#0fd8e0')]
const TINT = Object.fromEntries(IDS.map((id) => [id, { day: MODELS[id].day.map(colour), night: MODELS[id].night.map(colour) }]))

// The colour of the set right now: `glow` in the middle, `base` at the edges
export const live = { glow: NEUTRAL.day[0].clone(), base: NEUTRAL.day[1].clone(), accent: colour('#ffffff'), hues: NEON.map((c) => c.clone()), neon: 1 }

// The colour of the neon at a place in the room
export function neonAt(out, x, hues = live.hues) {
  const t = THREE.MathUtils.clamp(x / 5, -1, 1)
  return out.copy(hues[1]).lerp(hues[t < 0 ? 0 : 2], THREE.MathUtils.smoothstep(Math.abs(t), 0, 1))
}

const white = colour('#ffffff')
const a = new THREE.Color()
const b = new THREE.Color()

// `lead` is the machine that has the floor, `amount` how far the set takes its colour
export function paintSet(lead, amount, dt) {
  const { night } = fx.room
  const ease = 1 - Math.exp(-3.2 * dt)
  const mixed = (out, i) => {
    out.copy(NEUTRAL.day[i])
    b.copy(NEUTRAL.night[i])
    if (lead) {
      out.lerp(TINT[lead].day[i], amount)
      b.lerp(TINT[lead].night[i], amount)
    }
    return out.lerp(b, night)
  }
  // a change of light should be exact, a change of colour should drift
  const speed = fx.room.switching ? 1 : ease
  live.glow.lerp(mixed(a, 0), speed)
  live.base.lerp(mixed(a, 1), speed)
  live.accent.lerp(lead ? a.copy(KIT[lead].glow).lerp(white, 0.25) : white, ease)

  // whoever has the floor pulls the neon towards its own colour, but never all the way
  live.hues.forEach((hue, i) => {
    a.copy(NEON[i])
    if (lead) a.lerp(KIT[lead].glow, amount * 0.8)
    hue.lerp(a, ease)
  })

  for (const id of IDS) {
    const k = KIT[id]
    const m = fx.machines[id]
    const lit = (0.16 + Math.min(m.light, 1.5) * 1.15) * m.power * (1 - m.sad * 0.75)
    // a beaten machine takes on the colour of the set, so only the winner stands out
    k.body.color.copy(k.day).lerp(k.night, night).lerp(a.copy(live.base).multiplyScalar(0.72 + night * 1.4), m.sad * 0.9)
    k.knob.color.copy(k.day).lerp(white, 0.82).lerp(k.night, night)
    k.knob.emissiveIntensity = night * (lit * 1.1 + m.coin * 2.2)
    k.blade.color.copy(k.day).lerp(white, 0.82).lerp(k.night, night)
    k.blade.emissiveIntensity = night * lit * 0.4
    k.hole.color.copy(k.body.color).multiplyScalar(0.3)
    k.edge.visible = night > 0.02
    k.edge.color.copy(k.glow).multiplyScalar(night * (lit * 1.7 + m.coin * 1.6))
    k.print.color.copy(white).lerp(a.copy(k.glow).multiplyScalar(0.5 + lit * 0.7), night)
    k.plate.color.copy(k.body.color).multiplyScalar(0.74 - night * 0.2)
    // in the studio the buttons stay the knob's pale colour; in the arcade each lights in its own
    for (const pad of k.pads) {
      pad.cap.color.copy(k.day).lerp(white, 0.82).lerp(b.copy(pad.hue).multiplyScalar(0.6), night)
      pad.cap.emissiveIntensity = night * (lit * 0.9 + m.coin * 2.2)
      pad.ring.visible = night > 0.02
      pad.ring.color.copy(pad.hue).multiplyScalar(night * (lit * 1.5 + m.coin * 1.6))
    }
  }
  sheen.value = 1 - THREE.MathUtils.smoothstep(night, 0.05, 0.5)
}
