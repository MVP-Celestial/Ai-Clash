import gsap from 'gsap'
import { IDS } from '../app/models'
import { useClash } from '../app/store'
import { useTheme } from '../app/theme'
import { play } from '../audio/sound'

// GSAP stretches time after a slow frame; keep the show in step with the clock instead
gsap.ticker.lagSmoothing(0)

export const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Live animation values. React never reads these: GSAP writes them when the round
// changes, and the scene reads them every frame.
const machine = () => ({
  power: 0, // screen off .. on
  type: 0, // face only .. typing the answer
  think: 0, // twins merged / blown by wind / broken into cells
  happy: 0,
  sad: 0,
  smug: 0,
  talk: 0,
  grow: 0, // how much of its answer is written, 0 .. 1
  glitch: 0,
  lost: 0, // gave no answer
  light: 0, // how brightly the screen and edges shine
  poke: 0,
  drop: -1, // the token: 1 high above .. 0 at the slot .. -1 inside
  coin: 0, // flash of the buttons as it goes in
  hop: 0, // height of the winner's jump
  score: 0,
  lookX: 0, // a glance the face adds to wherever it looks, after a push of the joystick
  lookY: 0,
})

export const fx = {
  machines: Object.fromEntries(IDS.map((id) => [id, machine()])),
  judge: { awake: 0, x: 0 },
  room: { lamps: 0.45, night: useTheme.getState().theme === 'arcade' ? 1 : 0, switching: false },
  // the light show of a round, see lightshow.js
  show: {
    lit: 1, // how far along the row the tubes are switched on
    round: 0, // drifting on their own .. following the machines
    hush: 0, // dimmed for the judge
    tally: 0, // showing progress .. showing scores
    win: 0, // the winner's colour is in play
    wave: 0, // how far it has rolled out, in metres
    winner: null,
  },
  // arcade, after a while with nobody at the controls: one machine at a time shows a card
  attract: { on: false, feature: null, card: null, step: -1 },
  controls: {}, // buttons and joysticks someone pressed, see control() below
  pointer: { x: 0, y: 0 },
  hover: null, // the machine under the cursor
  swipe: 0, // how far a finger has dragged the set sideways, in screen widths
}

if (import.meta.env.DEV) window.__fx = fx

const to = (target, vars) => gsap.to(target, { overwrite: 'auto', ease: 'power2.out', ...vars, duration: calm ? 0.01 : vars.duration, delay: calm ? 0 : vars.delay })

const BASE_LIGHT = 0.6

// Opening moment: the studio lights come up and the machines wake one by one.
let opened = false
export function powerUp() {
  if (opened) return
  opened = true
  to(fx.room, { lamps: 1, duration: 1.4, ease: 'power2.inOut' })
  IDS.forEach((id, i) => {
    const m = fx.machines[id]
    const delay = 0.5 + i * 0.22
    to(m, { power: 1, duration: 0.6, delay, ease: 'expo.out' })
    to(m, { light: BASE_LIGHT, duration: 0.8, delay })
    if (!calm) gsap.fromTo(m, { hop: 0 }, { keyframes: [{ hop: 0.16, duration: 0.2, ease: 'power2.out' }, { hop: 0, duration: 0.6, ease: 'bounce.out' }], delay, overwrite: false })
  })
}

export function poke(id) {
  play('voice', id, 250)
  const m = fx.machines[id]
  gsap.fromTo(m, { poke: 1 }, { poke: 0, duration: 1.1, ease: 'elastic.out(1, 0.3)' })
}

// The state of one button or joystick: how far it is held down, which way it leans
export function control(id, name) {
  const key = `${id}:${name}`
  return (fx.controls[key] ??= { down: 0, x: 0, y: 0 })
}

// Someone pressed a button or pushed a joystick on a machine
export function press(id, name) {
  const c = control(id, name)
  const m = fx.machines[id]
  if (name.startsWith('stick')) {
    const a = Math.random() * Math.PI * 2
    const x = Math.cos(a), y = Math.sin(a)
    play('stick', id, 90)
    if (calm) return
    gsap.fromTo(c, { x, y }, { x: 0, y: 0, duration: 1.3, ease: 'elastic.out(1, 0.3)', overwrite: true })
    // the face holds a look the way the stick went, then lets go
    gsap.fromTo(m, { lookX: x * 0.9, lookY: y * 0.7 }, { lookX: 0, lookY: 0, duration: 1.5, ease: 'power3.in', overwrite: false })
    return
  }
  play('press', `${id}:${name}`, 40)
  gsap.fromTo(c, { down: 1 }, { down: 0, duration: calm ? 0.15 : 0.3, ease: 'power3.in', overwrite: true })
  if (!calm) gsap.fromTo(m, { poke: 0.4 }, { poke: 0, duration: 0.8, ease: 'elastic.out(1, 0.35)', overwrite: false })
}

const drops = new Set() // tokens on their way

// Drop everything queued by the previous phase, including tweens that have not started.
function clearQueue() {
  drops.forEach((drop) => drop.kill())
  drops.clear()
  gsap.killTweensOf([...Object.values(fx.machines), fx.judge, fx.show])
  gsap.killTweensOf(fx.room, 'lamps')
  for (const id of IDS) {
    fx.machines[id].drop = -1
    to(fx.machines[id], { hop: 0, coin: 0, poke: 0, lookX: 0, lookY: 0, duration: 0.2 })
  }
}

// Arcade: the screen goes off, a token drops into the machine and it flickers back on.
// This fits inside the sign's "Ready" (see Backdrop.jsx), while the models already work.
function insertCoin(id, i) {
  const m = fx.machines[id]
  const later = { immediateRender: false }
  to(m, { power: 0, duration: 0.12 })
  const drop = gsap.timeline({ delay: 0.04 + i * 0.1, onComplete: () => drops.delete(drop) })
  drops.add(drop)
  drop
    .fromTo(m, { drop: 1 }, { drop: 0, duration: 0.46, ease: 'power1.in', ...later })
    .to(m, { drop: -1, duration: 0.12, ease: 'none' })
    .addLabel('in', '-=0.05')
    .fromTo(m, { coin: 1 }, { coin: 0, duration: 0.9, ease: 'power2.out', ...later }, 'in')
    .fromTo(m, { poke: 0.7 }, { poke: 0, duration: 0.9, ease: 'elastic.out(1, 0.4)', ...later }, 'in')
    .fromTo(m, { glitch: 0.9 }, { glitch: 0, duration: 0.55, ...later }, 'in')
    .to(m, { keyframes: [{ power: 0.6, duration: 0.05 }, { power: 0.1, duration: 0.07 }, { power: 0.85, duration: 0.06 }, { power: 0.4, duration: 0.06 }, { power: 1, duration: 0.18 }] }, 'in')
}

function toIdle() {
  clearQueue()
  for (const id of IDS) {
    to(fx.machines[id], { type: 0, think: 0, happy: 0, sad: 0, smug: 0, talk: 0, grow: 0, glitch: 0, lost: 0, light: BASE_LIGHT, power: 1, duration: 0.7 })
  }
  to(fx.judge, { awake: 0, duration: 0.7, ease: 'power2.in' })
  to(fx.show, { lit: 1, round: 0, hush: 0, tally: 0, win: 0, duration: 0.7 })
  to(fx.room, { lamps: 1, duration: 0.8 })
}

function toAnswering() {
  clearQueue()
  const coins = fx.room.night > 0.5 && !calm
  IDS.forEach((id, i) => {
    const m = fx.machines[id]
    m.score = m.grow = 0
    to(m, { type: 0, happy: 0, sad: 0, smug: 0, glitch: 0, lost: 0, duration: 0.4 })
    if (coins) insertCoin(id, i)
    else to(m, { power: 1, duration: 0.4 })
    to(m, { think: 1, light: 0.9, duration: 0.7, delay: 0.85 })
  })
  to(fx.judge, { awake: 0, duration: 0.6, ease: 'power2.in' })
  to(fx.show, { round: 1, hush: 0, tally: 0, win: 0, duration: 0.35 })
  if (calm) fx.show.lit = 1
  else gsap.to(fx.show, { keyframes: [{ lit: 0, duration: 0.35, ease: 'power2.in' }, { lit: 1, duration: 1.15, delay: 0.12, ease: 'none' }], overwrite: false })
  to(fx.room, { lamps: 1, duration: 0.8 })
}

function toJudging() {
  for (const id of IDS) to(fx.machines[id], { smug: 0, talk: 0, light: 0.5, duration: 0.8 })
  to(fx.judge, { awake: 1, duration: 1, ease: 'power3.out' })
  to(fx.show, { lit: 1, hush: 1, duration: 1.1, ease: 'power2.inOut' })
  to(fx.room, { lamps: 0.7, duration: 0.9 })
}

function toVerdict({ winner, answers }) {
  clearQueue()
  to(fx.judge, { awake: 0, duration: 0.8, ease: 'power2.in' })
  // the lights drop, the score counts up, then the set turns to the winner's colour
  to(fx.room, { lamps: 0.42, duration: 0.35 })
  Object.assign(fx.show, { winner, win: 0, wave: 0 })
  to(fx.show, { lit: 1, round: 1, hush: 0.25, tally: 1, duration: 0.4 })
  for (const id of IDS) {
    const m = fx.machines[id]
    const { score, status } = answers[id]
    if (status === 'failed' || score == null) continue
    const won = id === winner
    to(m, { light: 0.25, duration: 0.3 })
    to(m, { score, duration: 1.1, delay: 0.5, ease: 'power3.out' })
    to(m, { light: won ? 1.5 : winner ? 0.3 : 0.8, duration: 0.6, delay: 1.6 })
    to(m, { happy: won ? 1 : 0, sad: winner && !won ? 1 : 0, type: 0, duration: 0.5, delay: 1.6 })
    to(m, { power: winner && !won ? 0.8 : 1, duration: 0.6, delay: 1.7 })
    if (winner && !won && !calm) gsap.fromTo(m, { glitch: 1 }, { glitch: 0, duration: 1.2, delay: 1.7 })
  }
  to(fx.room, { lamps: 1, duration: 0.7, delay: 1.6 })
  to(fx.show, { hush: 0, duration: 0.5, delay: 1.6 })
  if (winner) {
    to(fx.show, { win: 1, duration: 0.2, delay: 1.5 })
    to(fx.show, { wave: 15, duration: 2.2, delay: 1.65, ease: 'sine.in' })
  }
  // the jump is timed to the thuds in audio/synth.js
  if (winner && !calm) {
    gsap.to(fx.machines[winner], {
      keyframes: [{ hop: 0.55, duration: 0.32, ease: 'power2.out' }, { hop: 0, duration: 1.1, ease: 'bounce.out' }],
      delay: 1.78, overwrite: false,
    })
  }
}

// Follow the round and the theme, and translate each change into motion.
export function directScene() {
  const stopTheme = useTheme.subscribe(({ theme }) => {
    fx.room.switching = true
    gsap.to(fx.room, {
      night: theme === 'arcade' ? 1 : 0, duration: calm ? 0.01 : 0.9, ease: 'power2.inOut', overwrite: 'auto',
      onComplete: () => { fx.room.switching = false },
    })
  })
  const stopRound = useClash.subscribe((s, prev) => {
    if (s.controller !== prev.controller && s.phase === 'answering') toAnswering()
    else if (s.phase !== prev.phase) {
      if (s.phase === 'idle') toIdle()
      if (s.phase === 'judging') toJudging()
      if (s.phase === 'verdict') toVerdict(s)
      if (s.phase === 'error') {
        to(fx.judge, { awake: 0, duration: 0.5 })
        to(fx.room, { lamps: 1, duration: 0.8 })
        to(fx.show, { round: 0, hush: 0, tally: 0, duration: 0.8 })
        for (const id of IDS) to(fx.machines[id], { think: 0, talk: 0, grow: 0, light: BASE_LIGHT, duration: 0.6 })
      }
    }
    for (const id of IDS) {
      // answers have no known length, so the climb is quick at first and slows down
      if (s.answers[id].text !== prev.answers[id].text) fx.machines[id].grow = 1 - Math.exp(-s.answers[id].text.length / 450)
      const now = s.answers[id].status
      const before = prev.answers[id].status
      if (now === before) continue
      const m = fx.machines[id]
      if (now === 'writing' || now === 'failed') gsap.killTweensOf(m, 'think,light,type,lost')
      if (now === 'writing') to(m, { type: 1, think: 0, talk: 1, light: 1, duration: 0.55 })
      if (now === 'done') to(m, { talk: 0, smug: s.finishOrder.length === 0 ? 1 : 0, light: 0.75, duration: 0.5 })
      if (now === 'failed') {
        to(m, { type: 1, think: 0, talk: 0, grow: 0, light: 0.22, duration: 0.4 })
        to(m, { lost: 1, duration: 0.25 })
      }
    }
  })
  return () => { stopTheme(); stopRound() }
}
