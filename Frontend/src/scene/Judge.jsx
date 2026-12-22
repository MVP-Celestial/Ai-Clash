import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { IDS, MODELS } from '../app/models'
import { useClash } from '../app/store'
import { calm, fx } from './fx'
import { black, live, steel } from './materials'

const { damp, smoothstep } = THREE.MathUtils

const lens = {
  vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  // rings around the +z side of the ball, like a camera lens
  fragmentShader: `
    varying vec3 vP;
    uniform float uAwake, uTime;
    uniform vec3 uColor;
    void main() {
      float a = acos(clamp(normalize(vP).z, -1.0, 1.0));
      float aa = fwidth(a);
      float focus = 0.2 + 0.05 * sin(uTime * 2.2);
      float ring = smoothstep(aa, -aa, abs(a - 0.5) - 0.025);
      float dot_ = smoothstep(aa, -aa, a - focus);
      vec3 col = vec3(0.006) + uColor * (ring * 0.7 + dot_ * 1.6) * uAwake;
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}

// The judge: a black glass eye on a wire. It stays out of sight until there is
// something to judge, then comes down and looks each machine in the face.
export function Judge() {
  const group = useRef()
  const head = useRef()
  const spot = useRef()
  const aim = useMemo(() => new THREE.Object3D(), [])
  const eye = useMemo(() => new THREE.ShaderMaterial({ ...lens, uniforms: { uAwake: { value: 0 }, uTime: { value: 0 }, uColor: { value: live.accent } } }), [])
  useEffect(() => () => eye.dispose(), [eye])
  useEffect(() => { spot.current.target = aim }, [aim])

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const t = clock.elapsedTime
    const { phase, answers } = useClash.getState()
    const j = fx.judge
    group.current.visible = j.awake > 0.002
    if (!group.current.visible) { j.looking = null; return }

    // the light show follows `looking` too
    const list = IDS.filter((id) => answers[id].text && answers[id].status !== 'failed')
    if (phase === 'judging' || !j.looking) j.looking = list[Math.floor(t / 1.7) % Math.max(1, list.length)] ?? 'mistral'
    const m = MODELS[j.looking]
    // stand beside the machine, on the side nearer the middle, so the eye stays in view
    const x = m.x + (m.x > 0 ? -1.5 : 1.5)
    const z = m.z + 1.3
    const before = j.x
    j.x = damp(j.x, x, 3.4, dt)
    const g = group.current.position
    g.set(j.x, 2.75 + (1 - smoothstep(j.awake, 0, 1)) * 3.4 + (calm ? 0 : Math.sin(t * 1.6) * 0.04), damp(g.z, z, 3.4, dt))
    group.current.rotation.z = damp(group.current.rotation.z, calm ? 0 : THREE.MathUtils.clamp(((j.x - before) / Math.max(dt, 0.001)) * 0.05, -0.3, 0.3), 4, dt)
    // turned three quarters, so the machine and the audience both see the lens
    const yaw = Math.sign(m.x - x) * 0.9
    head.current.rotation.y = damp(head.current.rotation.y, yaw, 5, dt)
    head.current.rotation.x = damp(head.current.rotation.x, 0.45 + (calm ? 0 : Math.sin(t * 3.2) * 0.14), 5, dt)
    eye.uniforms.uAwake.value = j.awake
    eye.uniforms.uTime.value = calm ? 0 : t
    spot.current.intensity = j.awake * (14 + fx.room.night * 30)
    spot.current.color.copy(live.accent)
  })

  return (
    <group ref={group} visible={false}>
      <mesh position-y={3.3} material={steel}><cylinderGeometry args={[0.011, 0.011, 6, 8]} /></mesh>
      <mesh position-y={0.33} material={steel}><cylinderGeometry args={[0.05, 0.07, 0.08, 24]} /></mesh>
      <group ref={head} rotation-order="YXZ">
        <mesh material={black} castShadow><sphereGeometry args={[0.32, 48, 36]} /></mesh>
        <mesh position-z={0.17} material={steel}><torusGeometry args={[0.272, 0.016, 14, 64]} /></mesh>
        <mesh material={eye} position-z={0.115}><sphereGeometry args={[0.245, 48, 36]} /></mesh>
        <spotLight ref={spot} angle={0.5} penumbra={1} distance={7} decay={2} position-z={0.3} />
        <primitive object={aim} position={[0, 0, 4]} />
      </group>
    </group>
  )
}
