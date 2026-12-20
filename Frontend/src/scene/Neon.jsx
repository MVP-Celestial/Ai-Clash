import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { fx } from './fx'
import { live } from './materials'
import { COUNT, TUBES, playLights, spot } from './lightshow'

const place = new THREE.Matrix4()

// Arcade only: a row of neon tubes standing behind the machines. What they do is
// decided in lightshow.js; this only draws them.
export function Neon() {
  const ref = useRef()
  const { geometry, material } = useMemo(() => ({
    geometry: new THREE.CylinderGeometry(0.045, 0.045, 1, 12).translate(0, 0.5, 0),
    material: new THREE.MeshBasicMaterial(),
  }), [])
  useEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])

  // after the set has its colours, before the wall and floor are drawn
  useFrame(({ clock }, rawDelta) => {
    const { night, lamps } = fx.room
    const mesh = ref.current
    mesh.visible = night > 0.01
    if (!mesh.visible) return
    playLights(clock.elapsedTime, Math.min(rawDelta, 0.05))
    TUBES.forEach((tube, i) => {
      place.makeScale(1, Math.max(0.001, tube.height * night), 1).setPosition(tube.x, 0, spot.z)
      mesh.setMatrixAt(i, place)
      mesh.setColorAt(i, tube.shine.copy(tube.colour).multiplyScalar(1.7 * lamps * live.neon * tube.level))
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor.needsUpdate = true
  }, -1)
  return <instancedMesh ref={ref} args={[geometry, material, COUNT]} frustumCulled={false} />
}
