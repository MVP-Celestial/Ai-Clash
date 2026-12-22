import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { fx } from './fx'
import { LIVE, outline, pane, tokenGeometry } from './geometry'
import { KIT, bezel, black, glass, rubber } from './materials'
import { Buttons, Feet, Holes, Print, Slab, Stick } from './parts'
import { drawMarquee, drawSticker } from './bartopArt'

// A bartop arcade cabinet: two shaped side panels with the cabinet between them, a lit
// marquee on top, a black screen panel, a sloping black control deck and a front panel.
// Every size is in metres, z towards the player, standing on y 0.

const W = 1.5 // inside width, between the side panels
const T = 0.07 // side panel, before its rounded edge
const EDGE = 0.012
const SIDE = T + EDGE * 2 // the side panel's full thickness

// the side panel's outline, as (z, y) from the back along the floor and round
const outlineOf = (path) => {
  path.moveTo(-0.72, 0.02)
  path.lineTo(0.7, 0.02)
  path.lineTo(0.7, 0.62)
  path.lineTo(0.64, 0.69)
  path.lineTo(0.06, 0.905)
  path.quadraticCurveTo(-0.02, 1.5, 0.16, 2.24)
  path.lineTo(0.32, 2.26)
  path.lineTo(0.4, 2.87)
  path.lineTo(-0.72, 2.71)
  path.lineTo(-0.72, 0.02)
  return path
}

// a flat part lying between two points of the profile, its top face on the line from a to b
const along = ([z1, y1], [z2, y2], thick) => {
  const angle = Math.atan2(y2 - y1, z1 - z2)
  const length = Math.hypot(z2 - z1, y2 - y1)
  const n = [Math.sin(angle), Math.cos(angle)] // the top face's normal, as (z, y)
  const centre = [(z1 + z2) / 2 - n[0] * thick / 2, (y1 + y2) / 2 - n[1] * thick / 2]
  return { angle, length, centre, top: [(z1 + z2) / 2, (y1 + y2) / 2] }
}

const DECK = along([0.63, 0.655], [0.03, 0.875], 0.04)
const LID = along([0.38, 2.84], [-0.7, 2.685], 0.04)
// the screen panel leans back a little, the marquee forward
const PANEL = { centre: [-0.05, 1.57], height: 1.36, angle: -Math.atan2(0.1, 1.36) }
const MARQUEE = { centre: [0.335, 2.555], height: 0.56, angle: Math.atan2(0.07, 0.55) }
const SCREEN = { w: 1.16, h: 0.88, y: -0.07 }

// controls on the deck, in the deck's own plane: x across, z towards the player
const BUTTONS = [[-0.02, 0, 0.08], [0.2, 0, 0.16], [0.24, 0, -0.12], [0.46, 0, -0.02]]
const ARROWS = [0, 1, 2, 3].map((i) => (i * Math.PI) / 2)

const STICKERS = [
  { kind: 'gemini', at: [0.02, 2.42], size: 0.36 },
  { kind: 'cohere', at: [-0.22, 1.86], size: 0.36 },
  { kind: 'mistral', at: [-0.36, 1.3], size: 0.34 },
  { kind: 'star', at: [0.28, 0.32], size: 0.3 },
]

const arrow = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.035, 0), new THREE.Vector2(0.035, 0), new THREE.Vector2(0, 0.05)]))
  .rotateX(-Math.PI / 2)
const decal = new THREE.MeshStandardMaterial({ color: '#f2f2f5', roughness: 0.5 })
const knob = new THREE.CylinderGeometry(0.045, 0.045, 0.04, 24).rotateX(Math.PI / 2)
const SMALL = [
  [-0.62, new THREE.MeshStandardMaterial({ color: '#16171c', roughness: 0.4 })],
  [-0.47, new THREE.MeshStandardMaterial({ color: '#ff3448', roughness: 0.35 })],
  [-0.32, new THREE.MeshStandardMaterial({ color: '#3f7bff', roughness: 0.35 })],
]

// A plain dark coin slot in the front panel, as quiet as the slits on the other machines.
// When a round starts in the arcade a token arcs in, spinning, and slides into it.
// fx: drop goes from 1 (on its way) to 0 (at the slot) to -1 (inside).
const SLOT = { x: 0.42, y: 0.32, z: 0.68 }
const COIN = 0.52 // the token's size against the one that drops onto the other machines
const coin = tokenGeometry(0.19, 0.035)

function CoinSlot({ id }) {
  const token = useRef()
  const frames = useRef(0)
  useFrame(() => {
    const { drop } = fx.machines[id]
    const moving = drop > -1
    // drawn unseen for a few frames at the start, so the first coin does not stutter
    frames.current += 1
    const t = token.current
    t.visible = moving || frames.current < 4
    if (!t.visible) return
    const p = Math.max(drop, 0)
    // a short arc from in front of the cabinet to the slot, then straight in
    t.position.set(SLOT.x, SLOT.y + p * 0.55 + Math.sin(p * Math.PI) * 0.22, SLOT.z + 0.1 + p * 0.9 + Math.min(drop, 0) * 0.24)
    t.rotation.set(0, Math.PI / 2 + p * Math.PI * 4, 0) // ends edge on, in line with the slot
    t.scale.setScalar(moving ? COIN * THREE.MathUtils.clamp((1 - drop) * 10, 0.001, 1) : 0.001)
  })
  return (
    <group>
      <mesh material={black} position={[SLOT.x, SLOT.y, SLOT.z + 0.004]}><boxGeometry args={[0.05, 0.22, 0.008]} /></mesh>
      <mesh ref={token} geometry={coin} material={KIT[id].token} visible={false} userData={LIVE} />
    </group>
  )
}

function texture(draw) {
  const canvas = document.createElement('canvas')
  const ratio = draw(canvas)
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return { map, ratio }
}

export function Bartop({ id, face }) {
  const parts = useMemo(() => {
    const side = new THREE.ExtrudeGeometry(outlineOf(new THREE.Shape()), {
      depth: T, bevelSize: EDGE, bevelThickness: EDGE, bevelSegments: 3, curveSegments: 32,
    }).rotateY(-Math.PI / 2)
    // the glowing T-molding round each side panel's edge, lit only in the arcade
    const path = outlineOf(new THREE.Path())
    const molding = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(path.getSpacedPoints(240).map((p) => new THREE.Vector3(0, p.y, p.x)), true, 'catmullrom', 0),
      480, 0.02, 8, true,
    )
    const sign = texture((c) => { c.width = 1024; c.height = Math.round((1024 * MARQUEE.height) / W); drawMarquee(c) })
    const marquee = new THREE.MeshStandardMaterial({ map: sign.map, emissiveMap: sign.map, emissive: '#ffffff', emissiveIntensity: 0.3, roughness: 0.4 })
    const stickers = STICKERS.map((s) => {
      const { map, ratio } = texture((c) => drawSticker(c, s.kind))
      map.magFilter = THREE.NearestFilter
      return {
        ...s, ratio,
        material: new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0, transparent: true, alphaTest: 0.5, roughness: 0.45 }),
      }
    })
    const picture = new THREE.PlaneGeometry(SCREEN.w, SCREEN.h)
    const cover = pane(SCREEN.w, SCREEN.h, 0.05)
    const line = outline(SCREEN.w + 0.035, SCREEN.h + 0.035, 0.067, 0.011)
    return { side, molding, marquee, stickers, picture, cover, line }
  }, [])
  useEffect(() => () => {
    const { side, molding, marquee, stickers, picture, cover, line } = parts
    ;[side, molding, picture, cover, line].forEach((g) => g.dispose())
    ;[marquee, ...stickers.map((s) => s.material)].forEach((m) => { m.map.dispose(); m.dispose() })
  }, [parts])

  // the sign is backlit: softly by day, fully after dark
  useFrame(() => {
    const { night } = fx.room
    parts.marquee.emissiveIntensity = 0.3 + 0.8 * night
    for (const s of parts.stickers) s.material.emissiveIntensity = 0.35 * night
  })

  const { body, edge } = KIT[id]
  const flat = (centre, angle) => ({ position: [0, centre[1], centre[0]], rotation: [angle, 0, 0] })
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh geometry={parts.side} material={body} position-x={s < 0 ? -W / 2 - EDGE : W / 2 + T + EDGE} castShadow receiveShadow />
          <mesh geometry={parts.molding} material={edge} position-x={s * (W / 2 + SIDE / 2)} />
          {parts.stickers.map(({ kind, at, size, ratio, material }) => (
            <mesh key={kind} material={material} position={[s * (W / 2 + SIDE + 0.003), at[1], at[0]]} rotation-y={(s * Math.PI) / 2}>
              <planeGeometry args={[size * ratio, size]} />
            </mesh>
          ))}
        </group>
      ))}

      {/* the cabinet between the sides */}
      <Slab size={[W, 2.68, 0.04]} r={0.01} bevel={0.005} material={body} position={[0, 1.36, -0.7]} />
      <Slab size={[W, 0.62, 0.04]} r={0.01} bevel={0.005} material={body} position={[0, 0.33, 0.66]} />
      <group {...flat(LID.centre, LID.angle)}>
        <Slab size={[W, LID.length, 0.04]} r={0.01} bevel={0.005} material={body} rotation-x={-Math.PI / 2} />
      </group>
      <group {...flat(DECK.centre, DECK.angle)}>
        <Slab size={[W, DECK.length, 0.04]} r={0.01} bevel={0.005} material={black} rotation-x={-Math.PI / 2} />
      </group>
      <mesh position={[0, 2.265, 0.11]} material={black}><boxGeometry args={[W, 0.03, 0.42]} /></mesh>

      {/* the screen panel, with the monitor set into it and a speaker grille in each top corner */}
      <group {...flat(PANEL.centre, PANEL.angle)}>
        <Slab size={[W, PANEL.height, 0.04]} r={0.01} bevel={0.005} material={black} />
        <group position-y={SCREEN.y}>
          <Slab size={[SCREEN.w + 0.1, SCREEN.h + 0.1, 0.02]} r={0.08} bevel={0.006} material={bezel} position-z={0.03} />
          <mesh geometry={parts.line} material={edge} position-z={0.041} userData={LIVE} />
          <group userData={LIVE}>
            <mesh geometry={parts.picture} material={face} position-z={0.042} />
            <mesh geometry={parts.cover} material={glass} position-z={0.047} renderOrder={2} />
          </group>
        </group>
        {[-1, 1].map((s) => <Holes key={s} id={id} cols={4} rows={3} gap={0.05} radius={0.014} position={[s * 0.6, 0.56, 0.021]} />)}
      </group>

      {/* the marquee */}
      <group {...flat(MARQUEE.centre, MARQUEE.angle)}>
        <Slab size={[W, MARQUEE.height + 0.04, 0.05]} r={0.01} bevel={0.005} material={black} />
        <mesh material={parts.marquee} position-z={0.026}><planeGeometry args={[W - 0.04, MARQUEE.height]} /></mesh>
      </group>

      {/* the control deck: one stick with arrows round it, four buttons */}
      <group position={[0, DECK.top[1], DECK.top[0]]} rotation-x={DECK.angle}>
        <Stick id={id} position={[-0.45, 0, 0.02]} lag={5} />
        {ARROWS.map((a) => (
          <mesh key={a} geometry={arrow} material={decal} position={[-0.45 + Math.sin(a) * 0.17, 0.002, 0.02 - Math.cos(a) * 0.17]} rotation-y={-a} />
        ))}
        <Buttons id={id} at={BUTTONS} />
      </group>

      {/* the front panel: the name, a row of small buttons under it, and the coin slot */}
      <Print id={id} height={0.2} position={[-0.42, 0.45, 0.684]} />
      {SMALL.map(([x, material]) => <mesh key={x} geometry={knob} material={material} position={[x, 0.2, 0.69]} />)}
      <CoinSlot id={id} />
      <Feet at={[[-0.68, 0.55], [0.68, 0.55], [-0.68, -0.58], [0.68, -0.58]]} from={-0.05} to={0.04} />
      <mesh position={[0, 0.012, -0.01]} material={rubber}><boxGeometry args={[W, 0.024, 1.36]} /></mesh>
    </group>
  )
}
