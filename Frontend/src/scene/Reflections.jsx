import { useEffect, useRef } from 'react'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'

// Draws a few glowing cards in an empty room and turns that into a reflection map
function bake(gl, cards) {
  const studio = new THREE.Scene()
  studio.background = new THREE.Color('#000000')
  for (const { form = 'rect', color, intensity, position, turn, target, scale } of cards) {
    const card = new THREE.Mesh(
      form === 'circle' ? new THREE.CircleGeometry(0.5, 48) : new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), side: THREE.DoubleSide }),
    )
    card.position.set(...position)
    card.scale.set(...scale, 1)
    if (turn) card.rotation.set(...turn, 0)
    if (target) card.lookAt(...target)
    studio.add(card)
  }
  const generator = new THREE.PMREMGenerator(gl)
  const map = generator.fromScene(studio, 0, 0.1, 100)
  generator.dispose()
  studio.traverse((o) => {
    o.geometry?.dispose()
    o.material?.dispose()
  })
  return map
}

// Each theme's map is baked the first time it is needed and then kept, because three
// leaves buffers behind on every bake.
export function Reflections({ theme, cards }) {
  const gl = useThree((s) => s.gl)
  const get = useThree((s) => s.get)
  const baked = useRef({})
  useEffect(() => {
    baked.current[theme] ??= bake(gl, cards)
    get().scene.environment = baked.current[theme].texture
  }, [gl, get, theme, cards])
  return null
}
