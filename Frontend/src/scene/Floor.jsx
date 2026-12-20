import { useLayoutEffect, useRef } from 'react'
import { MeshReflectorMaterial } from '@react-three/drei'
import * as THREE from 'three'
import { useTheme } from '../app/theme'
import { floorColor, floorRoughness } from './noise'
import { useQuality } from './quality'

// Blacklight carpet print, under a polished finish so it also mirrors the neon
function carpet() {
  const c = document.createElement('canvas')
  c.width = c.height = 1024
  const x = c.getContext('2d')
  x.fillStyle = '#0b0818'
  x.fillRect(0, 0, 1024, 1024)
  x.lineCap = x.lineJoin = 'round'
  let seed = 7
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const inks = ['#b81e63', '#1287a3', '#a98d14', '#4a2bb0', '#2f8f45']
  for (let i = 0; i < 74; i++) {
    const ink = inks[i % inks.length]
    const s = 20 + r() * 30
    const px = r() * 1024, py = r() * 1024, turn = r() * 6.28, kind = i % 5
    // draw near an edge twice, so the pattern tiles
    for (const ox of [-1024, 0, 1024]) {
      for (const oy of [-1024, 0, 1024]) {
        if (Math.abs(px + ox - 512) > 600 || Math.abs(py + oy - 512) > 600) continue
        x.save()
        x.translate(px + ox, py + oy)
        x.rotate(turn)
        x.strokeStyle = x.fillStyle = ink
        x.lineWidth = 9
        x.beginPath()
        if (kind === 0) for (let k = 0; k < 5; k++) x.lineTo((k - 2) * s * 0.7, k % 2 ? s * 0.4 : -s * 0.4)
        if (kind === 1) x.arc(0, 0, s * 0.55, 0, 6.3)
        if (kind === 2) { x.moveTo(0, -s * 0.8); x.lineTo(s * 0.7, s * 0.5); x.lineTo(-s * 0.7, s * 0.5); x.closePath() }
        if (kind === 3) for (let k = 0; k <= 24; k++) x.lineTo((k - 12) * s * 0.13, Math.sin(k * 0.55) * s * 0.35)
        if (kind === 4) { x.rect(-s * 0.18, -s * 0.18, s * 0.36, s * 0.36); x.fill() } else x.stroke()
        x.restore()
      }
    }
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(6, 4.2)
  t.anisotropy = 8
  return t
}

const print = carpet()
const none = { map: null, roughnessMap: null, emissiveMap: null, emissive: '#000000', emissiveIntensity: 0 }

const SURFACES = {
  workshop: { ...none, map: floorColor, roughnessMap: floorRoughness, color: '#4a4c4e', metalness: 0.35, roughness: 1 },
  arcade: { ...none, emissiveMap: print, emissive: '#ffffff', emissiveIntensity: 0.42, color: '#4b4760', metalness: 0.3, roughness: 0.65 },
}
const MIRRORS = {
  workshop: { mirror: 0.5, mixBlur: 1.4, mixStrength: 7 },
  arcade: { mirror: 0.7, mixBlur: 0.8, mixStrength: 5 },
}

// The floor mirrors the room. MeshReflectorMaterial never frees its buffers, so this one
// stays mounted through a theme change and only its surface is swapped. Its mirror
// settings are set on the material, because passing new ones as props makes new buffers.
export function Floor() {
  const theme = useTheme((s) => s.theme)
  const level = useQuality((s) => s.level)
  const sharp = level > 1
  const material = useRef()

  useLayoutEffect(() => {
    if (!material.current) return
    if (level > 0) Object.assign(material.current, MIRRORS[theme])
    // maps were added or removed, so the shader has to be built again
    material.current.needsUpdate = true
  }, [theme, level])

  return (
    <mesh rotation-x={-Math.PI / 2} receiveShadow>
      <planeGeometry args={[34, 24]} />
      {/* the lowest level has no mirror: it means drawing the whole room a second time */}
      {level === 0
        ? <meshStandardMaterial ref={material} {...SURFACES[theme]} />
        : (
          <MeshReflectorMaterial
            ref={material}
            key={sharp}
            resolution={sharp ? 768 : 320}
            blur={sharp ? [180, 64] : [80, 30]}
            mixContrast={1}
            depthScale={0}
            {...SURFACES[theme]}
          />
        )}
    </mesh>
  )
}
