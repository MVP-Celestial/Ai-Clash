import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { ContactShadows } from '@react-three/drei'
import { Reflector } from 'three/addons/objects/Reflector.js'
import * as THREE from 'three'
import { MODELS, IDS } from '../app/models'
import { useClash } from '../app/store'
import { calm, fx } from './fx'
import { KIT, live, paintSet } from './materials'
import { WIDTH, spot, wash } from './lightshow'
import { useQuality } from './quality'

const { damp } = THREE.MathUtils

// Wall and floor use this same screen-wide gradient, so no edge shows between them:
// the seamless paper of a photo studio.
const uniforms = {
  uRes: { value: new THREE.Vector2(1, 1) },
  uGlow: { value: live.glow },
  uBase: { value: live.base },
  uLamps: { value: 1 },
  uNight: { value: 0 },
  uWash: { value: wash }, // the light of the neon tubes along the wall
  uWave: { value: new THREE.Vector4(0, 0, 0, 0) }, // the winner's colour on the floor: x, z, radius, strength
  uWaveHue: { value: new THREE.Color() },
  uEdge: { value: new THREE.Vector2(-7, 7) }, // where the screen's left and right edges meet the wall
  uHorizon: { value: 0.4 }, // how high on the screen the floor meets the wall
  uPool: { value: IDS.map((id) => new THREE.Vector3(MODELS[id].x, MODELS[id].z, 0)) }, // x, z, strength
  uPoolHue: { value: IDS.map((id) => new THREE.Color(MODELS[id].glow)) },
}
const PAPER = /* glsl */ `
  uniform vec2 uRes, uEdge; uniform vec3 uGlow, uBase; uniform sampler2D uWash; uniform float uLamps, uNight, uHorizon;
  // what the tubes give off at this place, see lightshow.js
  vec3 neon(float x) {
    float t = clamp(x / 5.0, -1.0, 1.0);
    float k = smoothstep(0.0, 1.0, abs(t));
    // blue looks darker than its neighbours, so lift it where violet turns to teal
    return texture2D(uWash, vec2(x / ${WIDTH.toFixed(3)} + 0.5, 0.5)).rgb * (t > 0.0 ? 1.0 + 3.2 * k * (1.0 - k) : 1.0);
  }
  float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  // Neutral tone mapping removes the weakest channel from dark colours, which left a navy
  // stripe where violet turns to teal. This adds back what it will take away.
  vec3 keep(vec3 c) {
    float low = min(c.r, min(c.g, c.b));
    return c + (low < 0.04 ? sqrt(low / 6.25) - low : 0.04) * 0.75;
  }
  vec3 paper() {
    vec2 s = gl_FragCoord.xy / uRes;
    vec2 d = (s - vec2(0.5, 0.52)) * vec2(max(1.0, uRes.x / uRes.y) * 0.62, 1.0);
    vec3 c = mix(uGlow, uBase, smoothstep(0.02, 0.78, length(d))) * uLamps;
    // with the lights off, the tubes wash the wall from below
    float rise = abs(s.y - uHorizon);
    c += neon(mix(uEdge.x, uEdge.y, s.x)) * (exp(-rise * 7.0) * 0.34 + exp(-rise * 2.2) * 0.07) * uNight * uLamps;
    c = mix(c, keep(c), uNight);
    return c * (1.0 + (grain(gl_FragCoord.xy) - 0.5) * 0.022); // hides banding
  }
`

// Layer 1 is drawn by the main camera only, not by mirrors or shadow cameras
const FRONT = 1

function Wall() {
  const material = useMemo(() => new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: `${PAPER} void main() { gl_FragColor = vec4(paper(), 1.0); }`,
  }), [])
  useEffect(() => () => material.dispose(), [material])
  return (
    <mesh material={material} frustumCulled={false} renderOrder={-10} layers={FRONT}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  )
}

// The floor in the dark: light from the tubes falling forward, and a pool of colour
// under each machine that follows how bright its screen is.
const FLOOR = /* glsl */ `
  uniform vec3 uPool[3]; uniform vec3 uPoolHue[3], uWaveHue; uniform vec4 uWave;
  // the wet floor falls into the dark under the interface, so its text stays readable
  float dusk() {
    float wide = smoothstep(1.9, 2.1, uRes.x / uRes.y) * 0.08; // a phone on its side: the text sits higher
    return mix(1.0, 0.1 + 0.9 * smoothstep(0.15 + wide, 0.27 + wide, gl_FragCoord.y / uRes.y), uNight);
  }
  vec3 ground(vec3 p) {
    vec3 day = paper();
    if (uNight < 0.01) return day;
    float fall = exp(-pow(max(p.z + 2.7, 0.0) / 3.6, 2.0));
    vec3 c = uBase * 1.2 + neon(p.x) * (fall * 0.3 + 0.035);
    for (int i = 0; i < 3; i++) {
      vec2 d = (p.xz - uPool[i].xy - vec2(0.0, 0.9)) * vec2(0.62, 0.9);
      c += uPoolHue[i] * exp(-dot(d, d)) * uPool[i].z * 0.3;
    }
    float front = length(p.xz - uWave.xy) - uWave.z;
    c += uWaveHue * (exp(-front * front * 2.6) * 0.5 + smoothstep(0.0, -1.5, front) * 0.05) * uWave.w;
    c *= uLamps * (1.0 + (grain(gl_FragCoord.xy) - 0.5) * 0.03);
    return mix(day, mix(keep(c), day, smoothstep(-2.7, -7.0, p.z)), uNight);
  }
`

const floorShader = {
  name: 'StudioFloor',
  uniforms: { ...uniforms, tDiffuse: { value: null }, textureMatrix: { value: null }, color: { value: null }, uShine: { value: 0 } },
  vertexShader: `
    uniform mat4 textureMatrix; varying vec4 vMirror; varying vec3 vWorld;
    void main() {
      vMirror = textureMatrix * vec4(position, 1.0);
      vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `
    ${PAPER} ${FLOOR}
    uniform sampler2D tDiffuse; uniform float uShine; varying vec4 vMirror; varying vec3 vWorld;
    void main() {
      vec3 col = ground(vWorld);
      vec2 uv = vMirror.xy / vMirror.w;
      // a soft, satin reflection: many samples on a spiral. In the dark the floor is wet,
      // which draws each light out into a long streak towards the viewer.
      vec2 smear = mix(vec2(1.0, 1.6), vec2(0.8, 3.4), uNight);
      vec4 sum = vec4(0.0);
      float turn = grain(gl_FragCoord.xy) * 6.283;
      for (float i = 0.0; i < 14.0; i++) {
        float a = turn + i * 2.39996, r = sqrt((i + 0.5) / 14.0) * 0.011;
        sum += min(textureLod(tDiffuse, uv + vec2(cos(a) * r * uRes.y / uRes.x, sin(a) * r) * smear, 1.0 + uNight), 1.5); // no sparkle from highlights
      }
      sum /= 14.0;
      float far = smoothstep(9.0, 4.0, length(vWorld.xz * vec2(0.75, 1.0))) * smoothstep(mix(4.2, 5.4, uNight), 0.9, vWorld.z);
      col = mix(col, sum.rgb / max(sum.a, 0.001), sum.a * uShine * far);
      gl_FragColor = vec4(col * dusk(), 1.0);
    }`,
}

function Floor() {
  const level = useQuality((s) => s.level)
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const mirror = useMemo(() => {
    if (level === 0) return null
    const size = level > 1 ? 1024 : 512
    const m = new Reflector(new THREE.PlaneGeometry(60, 40), { textureWidth: size, textureHeight: size * 0.625, multisample: level > 1 ? 4 : 0, shader: floorShader })
    // Reflector copies its uniforms; share ours again so both surfaces stay in step
    Object.assign(m.material.uniforms, uniforms)
    // smaller copies of the picture give a smooth blur without speckles
    const picture = m.getRenderTarget().texture
    picture.generateMipmaps = true
    picture.minFilter = THREE.LinearMipmapLinearFilter
    m.getReflectionCamera(camera).layers.set(0)
    return m
  }, [level, camera])
  useEffect(() => () => { mirror?.dispose(); mirror?.geometry.dispose() }, [mirror])
  const plain = useMemo(() => new THREE.ShaderMaterial({
    uniforms, vertexShader: 'varying vec3 vWorld; void main() { vWorld = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `${PAPER} ${FLOOR} varying vec3 vWorld; void main() { gl_FragColor = vec4(ground(vWorld) * dusk(), 1.0); }`,
  }), [])
  useEffect(() => { gl.setClearColor(0x000000, 0) }, [gl])
  useFrame(() => {
    if (mirror) mirror.material.uniforms.uShine.value = THREE.MathUtils.lerp(0.2, 0.8, fx.room.night)
  })
  return mirror
    ? <primitive object={mirror} rotation-x={-Math.PI / 2} />
    : <mesh material={plain} rotation-x={-Math.PI / 2}><planeGeometry args={[60, 40]} /></mesh>
}

// The shadow of the key light, tinted by the set so it never looks grey and dirty
function Shadows() {
  const level = useQuality((s) => s.level)
  const ref = useRef()
  useFrame(() => {
    ref.current.color.copy(live.base).multiplyScalar(0.22)
    ref.current.opacity = 0.34 * (1 - fx.room.night * 0.7) * fx.room.lamps
  })
  return (
    <>
      <mesh rotation-x={-Math.PI / 2} position-y={0.004} receiveShadow renderOrder={1}>
        <planeGeometry args={[40, 24]} />
        <shadowMaterial ref={ref} transparent depthWrite={false} />
      </mesh>
      <ContactShadows position={[0, 0.008, 0.2]} scale={[13, 5]} far={0.9} blur={1.5} opacity={0.62} resolution={level > 1 ? 512 : 256} color="#0a0c14" renderOrder={2} />
    </>
  )
}

const W = 1536
const H = 448
const FONT = (size) => `900 expanded ${size}px "Mona Sans Variable", sans-serif`

// Draws the giant word. Digits get equal widths, so a running clock does not jitter.
function letter(ctx, text) {
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = '#fff'
  ctx.textBaseline = 'alphabetic'
  ctx.font = FONT(100)
  const digit = ctx.measureText('0').width
  const widthOf = (c) => (/\d/.test(c) ? digit : ctx.measureText(c).width)
  const number = /\d/.test(text)
  const total = number ? [...text].reduce((sum, c) => sum + widthOf(c), 0) : ctx.measureText(text).width
  const size = Math.min((W - 24) / total, 4.6) * 100
  const k = size / 100
  let x = (W - total * k) / 2
  const y = H / 2 + size * 0.365
  const cells = number ? [...text].map((c) => [c, widthOf(c) * k]) : null
  ctx.font = FONT(size)
  if (!cells) { ctx.fillText(text, x, y); return }
  ctx.textAlign = 'center'
  for (const [c, w] of cells) { ctx.fillText(c, x + w / 2, y); x += w }
  ctx.textAlign = 'left'
}

// Giant type on the wall: the title, then a stopwatch, then the winning score.
// With the lights off it becomes a board of small round lamps, with its own moments: a
// countdown, ripples while the judge thinks, and a score that flies together and bursts.
// text, seconds until it ends, place on the wall: the count crosses the room with the tubes
const COUNTDOWN = [['Ready', 0.7, 0], ['3', 1.05, -2], ['2', 1.4, 0], ['1', 1.75, 2]]
const REVEAL = 1.6 // when the winner is shown, see toVerdict in fx.js
function Headline() {
  const ref = useRef()
  const state = useRef({ text: '', kind: '', show: 0, started: 0, since: 0, controller: null })
  const { texture, ctx, material } = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = W
    canvas.height = H
    const map = new THREE.CanvasTexture(canvas)
    map.anisotropy = 8
    return {
      texture: map,
      ctx: canvas.getContext('2d'),
      material: new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { uMap: { value: map }, uShow: { value: 0 }, uNight: { value: 0 }, uLight: { value: 1 }, uHue: { value: live.hues },
          uTime: { value: 0 }, uFrom: { value: 0 }, uRipple: { value: 0 }, uScatter: { value: 0 }, uRing: { value: new THREE.Vector2() },
        },
        vertexShader: 'varying vec2 vUv; varying float vX; void main() { vUv = uv; vX = (modelMatrix * vec4(position, 1.0)).x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
          varying vec2 vUv; varying float vX;
          uniform sampler2D uMap; uniform float uShow, uNight, uLight, uTime, uFrom, uRipple, uScatter; uniform vec2 uRing; uniform vec3 uHue[3];
          float ink(vec2 uv) { return uv.y > 1.0 || uv.y < 0.0 ? 0.0 : texture2D(uMap, uv).a; }
          float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
          void main() {
            vec2 grid = vec2(${W / 12}.0, ${Math.round(H / 12)}.0);
            vec2 id = floor(vUv * grid);
            vec2 at = (id + 0.5) / grid;
            vec2 place = (at - 0.5) * vec2(12.0, ${((12 * H) / W).toFixed(2)}); // metres from the middle of the sign
            float far = length(place);

            // new words open from the middle; a score flies together from loose dots
            float away = (1.0 - uShow) * (1.0 - uShow);
            vec2 loose = (vec2(dice(id), dice(id + 7.3)) - 0.5) * vec2(0.45, 1.3) * away * uScatter;
            float lit = smoothstep(0.35, 0.6, ink(at + loose));
            float open = mix(clamp(uShow * 1.75 - far * 0.12, 0.0, 1.0), smoothstep(0.0, 0.3, uShow), uScatter);

            // light running through the board wakes the dark lamps as well
            float wave = pow(0.5 + 0.5 * sin(length(place - vec2(uFrom, 0.0)) * 2.4 - uTime * 4.0), 5.0) * uRipple;
            float front = (far - uRing.x) / 0.5;
            float ring = exp(-front * front) * uRing.y;
            float fade = smoothstep(0.0, 0.1, at.x) * smoothstep(1.0, 0.9, at.x) * smoothstep(0.0, 0.2, at.y) * smoothstep(1.0, 0.8, at.y);

            float size = length(fract(vUv * grid) - 0.5);
            float aa = fwidth(vUv.x * grid.x);
            float radius = min(0.5, 0.36 * open * (1.0 + 0.45 * sin(open * 3.1416)) + 0.1 * ring);
            float lamp = smoothstep(radius + aa, radius - aa, size) * lit * step(0.001, open);
            float idle = smoothstep(0.2 + aa, 0.2 - aa, size) * (1.0 - lit) * fade * (wave * 0.28 + ring * 0.6);
            float a = mix(ink(vUv + vec2(0.0, (1.0 - uShow) * 1.05)), max(lamp, idle), uNight);
            float boost = 1.0 + uNight * (wave * 0.45 + ring * 1.1);
            float t = clamp(vX / 5.0, -1.0, 1.0);
            vec3 neon = mix(uHue[1], t < 0.0 ? uHue[0] : uHue[2], smoothstep(0.0, 1.0, abs(t)));
            gl_FragColor = vec4(mix(vec3(1.0), mix(neon, vec3(1.0), 0.07), uNight) * uLight * boost, a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    }
  }, [])
  useEffect(() => () => { texture.dispose(); material.dispose() }, [texture, material])

  useFrame(({ clock, size, camera }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const s = state.current
    const { phase, winner, answers, controller, reading, focus } = useClash.getState()
    if (controller !== s.controller) { s.controller = controller; s.started = clock.elapsedTime }

    const aspect = size.width / size.height
    const narrow = aspect < 0.95
    // a phone shows one machine at a time, so the score on the wall is that machine's
    const shown = narrow && winner ? IDS[focus] : winner

    const { uShow, uNight, uLight, uTime, uFrom, uRipple, uScatter, uRing } = material.uniforms
    const dots = fx.room.night > 0.5 && !calm // the moments belong to the board of lamps
    const gone = clock.elapsedTime - s.started
    const count = phase === 'answering' && dots ? COUNTDOWN.find(([, end]) => gone < end) : null

    let kind = count ? `count ${count[0]}` : phase, text = 'AI Clash'
    if (count) text = count[0]
    else if (phase === 'answering') text = `${Math.max(0, gone).toFixed(1)} sec`
    else if (phase === 'judging') text = 'Hmm'
    else if (phase === 'error') text = 'Oops'
    else if (phase === 'verdict') text = shown ? (answers[shown].score == null ? 'Out' : `${(fx.machines[shown].score || 0).toFixed(1)}/10`) : IDS.some((id) => answers[id].score != null) ? 'Tie' : 'Oops'
    if (kind !== s.kind) { s.kind = kind; s.since = clock.elapsedTime; s.show = calm ? 1 : 0 }
    if (text !== s.text) { s.text = text; letter(ctx, text); texture.needsUpdate = true }

    s.show = damp(s.show, 1, count ? 11 : 5.5, dt)
    uShow.value = s.show > 0.998 ? 1 : s.show
    uNight.value = fx.room.night
    uTime.value = clock.elapsedTime % 1000
    uRipple.value = damp(uRipple.value, phase === 'judging' && dots ? 1 : 0, 4, dt)
    uScatter.value = phase === 'verdict' && dots ? 1 : 0
    // a ring of light runs through the board the moment the score is final
    const ring = phase === 'verdict' && dots ? clock.elapsedTime - s.since - REVEAL : -1
    uRing.value.set(ring * 7.5, ring > 0 ? Math.max(0, 1 - ring / 1.1) : 0)
    uLight.value = THREE.MathUtils.lerp(0.4 + 0.6 * fx.room.lamps, 1.5, fx.room.night)

    const g = ref.current
    if (narrow) {
      // stand behind the machine that is in front of the camera
      const m = MODELS[IDS[focus]]
      const back = 3.2
      const view = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * aspect * (camera.position.distanceTo(g.position) || 11)
      g.position.x = damp(g.position.x, m.x - Math.sin(m.turn) * back, 4, dt)
      g.position.z = damp(g.position.z, m.z - Math.cos(m.turn) * back, 4, dt)
      // shorter phones have less room between the theme switch and the machine
      g.position.y = THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(aspect, 0.46, 0.6), 0.46, 0.6, 4.15, 3.6)
      g.rotation.y = damp(g.rotation.y, m.turn, 4, dt)
      g.scale.setScalar((view * 0.9) / 12)
    } else {
      g.position.set(count?.[2] ?? 0, damp(g.position.y, phase === 'idle' ? 4.02 : 3.86, 4, dt), -3)
      g.rotation.y = 0
      g.scale.setScalar(size.height < 480 ? 0.82 : 1) // keeps clear of the theme switch
    }
    uFrom.value = narrow ? 0 : spot.x / g.scale.x // ripples start at the machine being judged
    g.visible = narrow || !reading
    // the lit sign shows in the wet floor, the painted one does not
    if (fx.room.night > 0.5) g.layers.enable(0)
    else g.layers.disable(0)
  })

  return (
    <mesh ref={ref} material={material} layers={FRONT} renderOrder={-5}>
      <planeGeometry args={[12, (12 * H) / W]} />
    </mesh>
  )
}

const ray = new THREE.Vector3()
// World x where a screen edge meets the wall
function edge(camera, side) {
  ray.set(side, 0, 0.5).unproject(camera).sub(camera.position)
  const reach = ray.z < -0.01 ? (-3 - camera.position.z) / ray.z : 60
  return THREE.MathUtils.clamp(camera.position.x + ray.x * reach, -14, 14)
}

// Decides whose colour the set wears, once per frame, before anything is drawn
function SetColour() {
  const tint = useRef({ lead: null, amount: 0 })
  useFrame(({ gl, camera }, rawDelta) => {
    gl.getDrawingBufferSize(uniforms.uRes.value)
    const { phase, winner, reading } = useClash.getState()
    const t = tint.current
    const revealed = phase === 'verdict' && winner && fx.machines[winner].happy > 0.2
    const lead = reading ?? (revealed ? winner : phase === 'verdict' ? null : fx.hover)
    const amount = !lead ? 0 : lead === fx.hover && lead !== reading && !revealed ? 0.6 : 1
    if (lead) t.lead = lead
    t.amount = damp(t.amount, amount, 4, Math.min(rawDelta, 0.05))
    uniforms.uLamps.value = THREE.MathUtils.lerp(0.35 + 0.65 * fx.room.lamps, 0.55 + 0.45 * fx.room.lamps, fx.room.night)
    paintSet(t.lead, t.amount, Math.min(rawDelta, 0.05))
    uniforms.uNight.value = fx.room.night
    const { show } = fx
    if (show.winner) {
      uniforms.uWave.value.set(MODELS[show.winner].x, MODELS[show.winner].z, show.wave, calm ? 0 : show.win)
      uniforms.uWaveHue.value.copy(KIT[show.winner].glow)
    }
    uniforms.uEdge.value.set(edge(camera, -1), edge(camera, 1))
    uniforms.uHorizon.value = ray.set(camera.position.x, 0, -5).project(camera).y * 0.5 + 0.5
    IDS.forEach((id, i) => {
      const m = fx.machines[id]
      uniforms.uPool.value[i].z = m.light * m.power * (1 - m.sad * 0.6)
    })
  }, -2)
  return null
}

export function Backdrop() {
  return (
    <>
      <SetColour />
      <Wall />
      <Headline />
      <Floor />
      <Shadows />
    </>
  )
}
