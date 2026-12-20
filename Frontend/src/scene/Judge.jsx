import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { IDS, MODELS } from '../app/models'
import { useClash } from '../app/store'
import { calm, fx } from './fx'
import { useTheme } from '../app/theme'
import { useKit } from './materials'
import { Pipe, Slab } from './parts'

const LIGHT = new THREE.Color('#e9fff4')
const { damp } = THREE.MathUtils

const eyeShader = {
  vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  // the iris sits on the +z side of the ball
  fragmentShader: `
    varying vec3 vP;
    uniform float uAwake, uTime;
    uniform vec3 uColor;
    void main() {
      vec3 n = normalize(vP);
      float a = acos(clamp(n.z, -1.0, 1.0));
      float turn = atan(n.y, n.x);
      float pupil = mix(0.2, 0.1, uAwake);
      float iris = smoothstep(pupil, pupil + 0.02, a) * smoothstep(0.5, 0.47, a);
      float fibres = 0.55 + 0.45 * sin(turn * 34.0 + sin(a * 30.0) * 1.5);
      float ring = smoothstep(0.03, 0.0, abs(a - 0.62 - 0.03 * sin(uTime * 3.0))) * (0.5 + 0.5 * sin(turn * 12.0 + uTime * 4.0));
      vec3 col = uColor * (iris * fibres * (0.35 + 1.9 * uAwake) + ring * (0.15 + uAwake));
      col += uColor * smoothstep(0.05, 0.0, a) * uAwake * 4.0;
      col += vec3(0.012) * (0.6 + 0.4 * n.y);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
}

const beamShader = {
  vertexShader: `
    varying vec2 vUv; varying vec3 vN, vV;
    void main() {
      vUv = uv;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    varying vec2 vUv; varying vec3 vN, vV;
    uniform float uAmount, uTime; uniform vec3 uColor;
    void main() {
      float soft = pow(abs(dot(normalize(vN), normalize(vV))), 2.0);
      float bands = 0.75 + 0.25 * sin(vUv.y * 46.0 - uTime * 7.0);
      gl_FragColor = vec4(uColor * soft * pow(vUv.y, 1.6) * bands * uAmount, 1.0);
    }`,
}

const CLAW = [[0.05, 0.3, 0], [0.3, 0.22, 0], [0.43, -0.02, 0], [0.36, -0.28, 0], [0.18, -0.43, 0]]
const CLAW_TURNS = [0, Math.PI, Math.PI / 2]

// In the arcade the judge hangs in a prize-machine claw, which grips when it has decided
function Claw() {
  const { steel } = useKit()
  const fingers = useRef([])
  useFrame((_, delta) => {
    const { phase } = useClash.getState()
    const open = phase === 'judging' ? 0.42 : phase === 'verdict' ? -0.06 : 0.16
    for (const finger of fingers.current) if (finger) finger.rotation.z = damp(finger.rotation.z, open, 6, Math.min(delta, 0.05))
  })
  return (
    <group position-y={-0.58}>
      <mesh position-y={0.31} material={steel} castShadow><cylinderGeometry args={[0.1, 0.15, 0.12, 28]} /></mesh>
      {CLAW_TURNS.map((turn, i) => (
        <group key={turn} rotation-y={turn}>
          <group ref={(el) => { fingers.current[i] = el }}><Pipe points={CLAW} radius={0.032} segments={20} /></group>
        </group>
      ))}
    </group>
  )
}

// The one-eyed scanner. It rides a ceiling rail and inspects each answer.
export function Judge() {
  const { black, darkSteel, rubber, steel } = useKit()
  const arcade = useTheme((s) => s.theme === 'arcade')
  const carriage = useRef()
  const head = useRef()
  const eye = useRef()
  const beam = useRef()
  const rear = useRef()
  const aim = useMemo(() => new THREE.Object3D(), [])
  const spot = useRef()

  const { eyeMaterial, beamMaterial } = useMemo(() => ({
    eyeMaterial: new THREE.ShaderMaterial({ ...eyeShader, uniforms: { uAwake: { value: 0 }, uTime: { value: 0 }, uColor: { value: LIGHT } } }),
    beamMaterial: new THREE.ShaderMaterial({
      ...beamShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uAmount: { value: 0 }, uTime: { value: 0 }, uColor: { value: LIGHT } },
    }),
  }), [])
  useEffect(() => () => { eyeMaterial.dispose(); beamMaterial.dispose() }, [eyeMaterial, beamMaterial])
  useEffect(() => { spot.current.target = aim }, [aim])

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const t = clock.elapsedTime
    const { phase, answers, winner } = useClash.getState()
    const j = fx.judge

    let target = -1.85
    let pitch = 0.15 - fx.pointer.y * 0.3
    let yaw = fx.pointer.x * 0.8 + 0.2
    if (phase === 'judging') {
      const list = IDS.filter((id) => answers[id].text && answers[id].status !== 'failed')
      const m = MODELS[list[Math.floor(t / 1.7) % Math.max(1, list.length)] ?? 'mistral']
      target = m.x * 0.86
      pitch = 0.95 + Math.sin(t * 3.4) * 0.2
      yaw = Math.PI + (target - m.x) * 0.25
    } else if (phase === 'verdict' && winner) {
      target = MODELS[winner].x * 0.5
      pitch = 0.2
      yaw = Math.sin(t * 0.6) * 0.25
    } else if (phase === 'answering' && !calm) {
      target = Math.sin(t * 0.5) * 2.2
      pitch = 0.3
      yaw = Math.sin(t * 0.9) * 0.8
    }
    const before = j.x
    j.x = damp(j.x, target, 3.2, dt)
    carriage.current.position.x = j.x
    // the head lags behind the carriage, so it swings when it moves
    const swing = calm ? 0 : THREE.MathUtils.clamp(((j.x - before) / Math.max(dt, 0.001)) * 0.07, -0.35, 0.35)
    carriage.current.children[0].rotation.z = damp(carriage.current.children[0].rotation.z, swing, 4, dt)
    head.current.rotation.x = damp(head.current.rotation.x, pitch, 5, dt)
    head.current.rotation.y = damp(head.current.rotation.y, yaw, 5, dt)

    eye.current.material.uniforms.uAwake.value = j.awake
    eye.current.material.uniforms.uTime.value = t
    beam.current.material.uniforms.uAmount.value = j.beam * 0.42
    beam.current.material.uniforms.uTime.value = t
    spot.current.intensity = j.beam * 120
    rear.current.color.copy(LIGHT).multiplyScalar(0.1 + j.awake * 2.2)
  })

  return (
    <group position={[0, 4.62, 2.0]}>
      {/* rail */}
      <Slab size={[13, 0.1, 0.16]} r={0.02} bevel={0.01} material={darkSteel} />
      <Slab size={[13, 0.03, 0.26]} r={0.01} bevel={0.005} material={steel} position-y={-0.065} />
      <group ref={carriage}>
        <group>
          <Slab size={[0.52, 0.16, 0.34]} r={0.04} material={darkSteel} position-y={-0.12} />
          <mesh position-y={-0.28} material={steel} castShadow><cylinderGeometry args={[0.045, 0.045, 0.28, 20]} /></mesh>
          <Pipe points={[[0.16, -0.12, 0], [0.26, -0.3, 0.03], [0.12, -0.42, -0.04]]} radius={0.018} material={rubber} />
          {arcade && <Claw />}
          <group ref={head} position-y={-0.58} rotation-order="YXZ">
            <mesh material={darkSteel} castShadow><sphereGeometry args={[0.25, 40, 28]} /></mesh>
            <mesh position-z={0.09} rotation-x={Math.PI / 2} material={black}><cylinderGeometry args={[0.215, 0.235, 0.22, 40]} /></mesh>
            {/* the back, seen while it inspects a machine */}
            <mesh position-z={-0.17} material={steel}><torusGeometry args={[0.175, 0.018, 10, 40]} /></mesh>
            <mesh position-z={-0.2}><torusGeometry args={[0.12, 0.014, 10, 40]} /><meshBasicMaterial ref={rear} color={LIGHT} /></mesh>
            {[-0.6, 0, 0.6].map((a) => (
              <mesh key={a} rotation-z={a} position={[Math.sin(-a) * 0.27, Math.cos(a) * 0.27, -0.02]} material={steel}><boxGeometry args={[0.03, 0.07, 0.2]} /></mesh>
            ))}
            <mesh position-z={0.2} material={steel}><torusGeometry args={[0.205, 0.022, 14, 48]} /></mesh>
            <mesh ref={eye} material={eyeMaterial} position-z={0.085}><sphereGeometry args={[0.2, 48, 32]} /></mesh>
            <spotLight ref={spot} color={LIGHT} angle={0.36} penumbra={0.6} distance={8} decay={2} position-z={0.2} />
            <primitive object={aim} position={[0, 0, 4]} />
            <mesh ref={beam} material={beamMaterial} rotation-x={Math.PI * 1.5} position-z={1.75}>
              <cylinderGeometry args={[0.13, 0.95, 3.1, 48, 1, true]} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  )
}
