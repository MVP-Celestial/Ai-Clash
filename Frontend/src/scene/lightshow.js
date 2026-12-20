import * as THREE from 'three'
import { IDS, MODELS } from '../app/models'
import { calm, fx } from './fx'
import { KIT, NEON, live, neonAt } from './materials'

// The light show of one round, played on a row of neon tubes:
//   start      the tubes go out, then light up one by one
//   answering  each machine's tubes climb as its answer grows, and hold still when it is done
//   judging    the row dims, and one soft light follows the judge from machine to machine
//   verdict    the tubes count up with the scores, then the winner's colour rolls out
// fx.show holds the timing (see fx.js). The wall and the floor take their light from
// `wash`, so the whole room follows the tubes.

export const COUNT = 45
const GAP = 0.42
const { damp, lerp, smoothstep } = THREE.MathUtils
const white = new THREE.Color('#ffffff')
const wave = new THREE.Color()

export const TUBES = Array.from({ length: COUNT }, (_, i) => {
  const x = (i - (COUNT - 1) / 2) * GAP
  return {
    x, height: 0, level: 0, flash: 0, on: true, colour: new THREE.Color(), shine: new THREE.Color(),
    near: IDS.map((id) => Math.exp(-((x - MODELS[id].x) ** 2) / 3.2)), // how much each machine drives it
  }
})

// One row of pixels: the colour of the light at each tube, blurred, for the shaders
const pixels = new Uint16Array(COUNT * 4)
export const wash = new THREE.DataTexture(pixels, COUNT, 1, THREE.RGBAFormat, THREE.HalfFloatType)
wash.minFilter = wash.magFilter = THREE.LinearFilter
export const WIDTH = COUNT * GAP
const BLUR = [0.2, 0.17, 0.12, 0.07, 0.04]

export const spot = { x: 0, z: -2.7 } // the judge's light, and how far back the row stands

export function playLights(t, dt) {
  const { show, judge } = fx
  const time = calm ? 0 : t
  spot.x = damp(spot.x, MODELS[judge.looking]?.x ?? 0, 2.4, dt)
  const from = show.winner ? MODELS[show.winner].x : 0

  TUBES.forEach((tube, i) => {
    const { x, near } = tube
    const drift = 0.5 + 0.5 * Math.sin(i * 0.55 + time * 0.7) * Math.sin(i * 0.23 - time * 0.45)
    const beat = 0.5 + 0.5 * Math.sin(i * 2.4 + time * (5 + (i % 5)))

    let work = 0, tally = 0, ripple = 0, lost = 0
    IDS.forEach((id, k) => {
      const m = fx.machines[id]
      const n = near[k]
      work += n * (m.grow * 1.75 + m.talk * beat * 0.4 + m.think * (0.15 + drift * 0.35))
      tally += n * ((m.score / 10) ** 2 * 1.9 + m.happy * 0.8)
      ripple += n * m.talk * Math.sin(Math.abs(x - MODELS[id].x) * 2.6 - time * 7)
      lost += n * m.lost
    })

    const on = show.lit * COUNT > i
    if (on && !tube.on && !calm) tube.flash = 1
    tube.on = on
    tube.flash = Math.max(0, tube.flash - dt * 2.2)

    // the winner's colour travels outwards; its front edge is the crest
    const far = Math.abs(x - from)
    const reached = show.win * smoothstep(show.wave - far, -0.4, 0.8)
    const crest = calm ? 0 : show.win * Math.exp(-(((far - show.wave) / 0.8) ** 2))
    const beam = calm ? 0 : show.hush * judge.awake * Math.exp(-(((x - spot.x) / 1.15) ** 2))

    const idle = 0.45 + drift * 1.1
    const round = lerp(0.38 + drift * 0.2 + work, 0.34 + drift * 0.2 + tally, show.tally)
    const height = lerp(idle, round, show.round) * (1 - show.hush * 0.3) + beam * 0.5 + crest * 1.1
    tube.height = damp(tube.height, on ? Math.max(0.1, height) : 0, on ? 7 : 16, dt)

    const level = (1 + ripple * 0.22) * (1 - show.hush * 0.8) * (1 - Math.min(1, lost) * 0.75) + beam * 1.25 + crest * 1.3
    tube.level = damp(tube.level, on ? level : 0, 16, dt)

    neonAt(tube.colour, x)
    if (show.win > 0) {
      neonAt(wave, x, NEON)
      if (show.winner) wave.lerp(KIT[show.winner].glow, reached * 0.88)
      tube.colour.lerp(wave, show.win)
    }
    tube.colour.lerp(white, 0.05 + 0.3 * Math.max(tube.flash, crest, beam * 0.6))
    tube.level += tube.flash * dt * 14 // a tube flares as it strikes
  })

  for (let i = 0; i < COUNT; i++) {
    let r = 0, g = 0, b = 0
    for (let k = -4; k <= 4; k++) {
      const tube = TUBES[Math.min(COUNT - 1, Math.max(0, i + k))]
      const amount = BLUR[Math.abs(k)] * tube.level * (0.75 + 0.25 * Math.min(tube.height, 1.7)) * live.neon
      r += tube.colour.r * amount
      g += tube.colour.g * amount
      b += tube.colour.b * amount
    }
    pixels[i * 4] = THREE.DataUtils.toHalfFloat(r)
    pixels[i * 4 + 1] = THREE.DataUtils.toHalfFloat(g)
    pixels[i * 4 + 2] = THREE.DataUtils.toHalfFloat(b)
    pixels[i * 4 + 3] = 15360 // 1.0
  }
  wash.needsUpdate = true
}
