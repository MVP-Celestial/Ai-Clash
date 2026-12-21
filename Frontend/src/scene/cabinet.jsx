import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { MODELS } from '../app/models'
import { useClash } from '../app/store'
import { calm, fx } from './fx'
import { LIVE, outline } from './geometry'
import { KIT } from './materials'
import { Slab } from './parts'
import { useWins, anyWins, leaderOf } from '../app/wins'
import { CROWN_RATIO, drawCrown, drawMarquee, drawStatus, statusOf } from './marquee'

const NAME = 0.72 // share of the sign the name takes; the status line has the rest
const pad = 0.05 // the housing's margin round the lit face
const hash = (n) => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s) }

function canvasTexture(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const texture = new THREE.CanvasTexture(canvas)
  texture.anisotropy = 8
  texture.colorSpace = THREE.SRGBColorSpace
  return { canvas, texture }
}

// Arcade only: a lit sign on top of the machine. It rises and flickers on as the lights go down.
export function Marquee({ id, w, h, depth = 0.2, ...props }) {
  const { glow, name } = MODELS[id]
  const inner = useRef()
  const crown = useRef()
  const glare = useRef(1)
  const shown = useRef('')
  const parts = useMemo(() => {
    const face = canvasTexture(1024, Math.round((1024 * h * NAME) / w))
    const line = canvasTexture(1024, Math.round((1024 * h * (1 - NAME)) / w))
    const head = canvasTexture(Math.round(160 * CROWN_RATIO), 160)
    drawCrown(head.canvas)
    return {
      face, line, head,
      faceMat: new THREE.MeshBasicMaterial({ map: face.texture }),
      lineMat: new THREE.MeshBasicMaterial({ map: line.texture }),
      crownMat: new THREE.MeshBasicMaterial({ map: head.texture, transparent: true, depthWrite: false }),
    }
  }, [w, h])

  useEffect(() => {
    let live = true
    const draw = () => {
      if (!live) return
      drawMarquee(parts.face.canvas, name, glow)
      parts.face.texture.needsUpdate = true
      shown.current = ''
    }
    draw()
    // draw again once the heavy weight of the type has loaded
    document.fonts.load(`900 64px "Mona Sans Variable"`).then(draw, () => {})
    return () => {
      live = false
      parts.face.texture.dispose()
      parts.line.texture.dispose()
      parts.head.texture.dispose()
      parts.faceMat.dispose()
      parts.lineMat.dispose()
      parts.crownMat.dispose()
    }
  }, [parts, name, glow])

  useFrame((_, delta) => {
    const on = THREE.MathUtils.smoothstep(fx.room.night, 0.45, 0.95)
    const group = inner.current
    group.visible = on > 0.001
    if (!group.visible) return
    group.position.y = -(1 - on) * h * 1.2

    const t = performance.now() / 1000
    const s = useClash.getState()
    const { wins } = useWins.getState()
    const leader = leaderOf(wins)
    const now = statusOf(id, s, glow, { wins: anyWins(wins) ? wins : null, leader, t })
    if (now.text + now.color !== shown.current) {
      shown.current = now.text + now.color
      drawStatus(parts.line.canvas, now)
      parts.line.texture.needsUpdate = true
    }

    // the leader wears a crown, which bobs a little
    const head = crown.current
    head.visible = leader === id
    if (head.visible) head.position.y = h / 2 + pad + h * 0.3 + (calm ? 0 : Math.sin(t * 2.2) * h * 0.04)

    // attract mode: the machine putting on the show has the brightest sign
    const { attract } = fx
    const spot = attract.on ? (attract.feature === id ? 1.3 + (calm ? 0 : 0.15 * Math.sin(t * 6)) : 0.7) : 1
    glare.current = THREE.MathUtils.damp(glare.current, spot, 5, Math.min(delta, 0.05))

    const flicker = on < 1 && !calm ? (hash(Math.floor(t * 18)) > 0.4 ? 1 : 0.15) : 1
    const m = fx.machines[id]
    const level = on * flicker * glare.current * (0.8 + 0.45 * Math.min(m.light, 1.5)) * (1 - m.sad * 0.5) + m.coin * 0.9
    parts.crownMat.color.setScalar(on * flicker * 1.4)
    parts.faceMat.color.setScalar(level * 1.2)
    // a blinking line goes dark, as an unlit sign does, rather than vanish
    const lit = !now.blink || calm || Math.floor(t * 2.4) % 2 === 0
    parts.lineMat.color.setScalar(lit ? level * 1.35 : 0.05)
  })

  const crownH = h * 0.42
  return (
    <group {...props}>
      <group ref={inner} userData={LIVE} visible={false}>
        <Slab size={[w + pad * 2, h + pad * 2, depth]} r={0.07} bevel={0.025} material={KIT[id].body} />
        <mesh ref={crown} material={parts.crownMat} position={[-w / 2 + crownH * 0.5, h / 2 + pad + h * 0.3, depth / 2 - 0.02]} rotation-z={0.22} visible={false}>
          <planeGeometry args={[crownH * CROWN_RATIO, crownH]} />
        </mesh>
        <mesh material={parts.faceMat} position={[0, h / 2 - (h * NAME) / 2, depth / 2 + 0.002]}>
          <planeGeometry args={[w, h * NAME]} />
        </mesh>
        <mesh material={parts.lineMat} position={[0, -h / 2 + (h * (1 - NAME)) / 2, depth / 2 + 0.002]}>
          <planeGeometry args={[w, h * (1 - NAME)]} />
        </mesh>
      </group>
    </group>
  )
}

// Glowing edge trim, like the T-molding on a cabinet's panels. It only lights after dark.
// Drawn in the XY plane; turn it flat for a deck seen from above.
export function Trim({ id, w, h, r, thick = 0.013, ...props }) {
  const geometry = useMemo(() => outline(w, h, r, thick), [w, h, r, thick])
  useEffect(() => () => geometry.dispose(), [geometry])
  return <mesh geometry={geometry} material={KIT[id].edge} {...props} />
}
