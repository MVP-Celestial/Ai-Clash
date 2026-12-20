import gsap from 'gsap'
import { IDS } from '../app/models'
import { useClash } from '../app/store'

// GSAP stretches time after a slow frame; keep the show in step with the clock instead
gsap.ticker.lagSmoothing(0)

export const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Live animation values. React never reads these: GSAP writes them when the round
// changes, and the scene reads them every frame.
const machine = () => ({
  power: 0, // screen off .. on
  type: 0, // face only .. typing the answer
  think: 0, // twins merged / wind strong / cells scattered
  happy: 0,
  sad: 0,
  smug: 0,
  talk: 0,
  glitch: 0,
  lost: 0, // no signal
  light: 0, // how much the screen lights the room
  feed: 0, // power running through the cable
  pulse: 1, // question travelling down the cable, 0 = plug, 1 = arrived
  poke: 0,
  score: 0,
  showScore: 0,
  crown: 0, // arcade prize, 0 = out of sight above, 1 = landed
})

export const fx = {
  machines: Object.fromEntries(IDS.map((id) => [id, machine()])),
  judge: { awake: 0, beam: 0, x: -1.8 },
  room: { lamps: 0, burst: 0 },
  pointer: { x: 0, y: 0 },
  swipe: 0, // how far a finger has dragged the room sideways, in screen widths
}

if (import.meta.env.DEV) window.__fx = fx

const to = (target, vars) => gsap.to(target, { overwrite: 'auto', ease: 'power2.out', ...vars, duration: calm ? 0.01 : vars.duration, delay: calm ? 0 : vars.delay })

const BASE_LIGHT = 0.55

// Opening moment: lamps buzz on, then the machines start one by one.
export function powerUp() {
  if (fx.room.lamps > 0) return
  to(fx.room, { lamps: 1, duration: 1.6, ease: 'bounce.out', delay: 0.2 })
  const order = ['mistral', 'gemini', 'cohere']
  order.forEach((id, i) => {
    const m = fx.machines[id]
    const delay = 0.9 + i * 0.55
    to(m, { power: 1, duration: 0.7, delay, ease: 'expo.out' })
    to(m, { light: BASE_LIGHT, duration: 0.9, delay, ease: 'elastic.out(1, 0.4)' })
  })
}

export function poke(id) {
  const m = fx.machines[id]
  gsap.fromTo(m, { poke: 1 }, { poke: 0, duration: 1.1, ease: 'elastic.out(1, 0.3)' })
}

// Drop everything queued by the previous phase, including tweens that have not started.
function clearQueue() {
  gsap.killTweensOf([...Object.values(fx.machines), fx.judge, fx.room])
}

// Put the arcade prizes away
function clearPrizes() {
  fx.room.burst = 0
  for (const id of IDS) to(fx.machines[id], { crown: 0, duration: 0.3 })
}

function toIdle() {
  clearQueue()
  clearPrizes()
  for (const id of IDS) {
    to(fx.machines[id], { type: 0, think: 0, happy: 0, sad: 0, smug: 0, talk: 0, glitch: 0, lost: 0, feed: 0, showScore: 0, light: BASE_LIGHT, power: 1, duration: 0.7 })
  }
  to(fx.judge, { awake: 0, beam: 0, duration: 0.6 })
  to(fx.room, { lamps: 1, duration: 1 })
}

function toAnswering() {
  clearQueue()
  clearPrizes()
  IDS.forEach((id, i) => {
    const m = fx.machines[id]
    m.score = 0
    m.pulse = 0
    to(m, { pulse: 1, duration: 0.9, ease: 'power1.in', delay: i * 0.08 })
    to(m, { type: 0, happy: 0, sad: 0, smug: 0, glitch: 0, lost: 0, feed: 0, showScore: 0, power: 1, duration: 0.4 })
    to(m, { think: 1, light: 0.9, duration: 0.7, delay: 0.85 })
  })
  to(fx.judge, { awake: 0.25, beam: 0, duration: 0.6 })
  to(fx.room, { lamps: 0.75, duration: 1 })
}

function toJudging() {
  for (const id of IDS) to(fx.machines[id], { smug: 0, talk: 0, light: 0.4, duration: 0.8 })
  to(fx.judge, { awake: 1, beam: 1, duration: 0.8 })
  to(fx.room, { lamps: 0.3, duration: 0.9 })
}

function toVerdict({ winner, answers }) {
  clearQueue()
  to(fx.judge, { awake: 0.5, beam: 0, duration: 0.5 })
  // everything drops out, then power surges into the winner
  to(fx.room, { lamps: 0.06, duration: 0.35 })
  for (const id of IDS) {
    const m = fx.machines[id]
    const { score, status } = answers[id]
    if (status === 'failed' || score == null) continue
    const won = id === winner
    to(m, { light: 0.06, duration: 0.3 })
    to(m, { showScore: 1, duration: 0.2, delay: 0.7 })
    to(m, { score, duration: 1.5, delay: 0.7, ease: 'power3.out' })
    to(m, { feed: won ? 1 : 0, duration: 0.8, delay: 1.2 })
    to(m, { light: won ? 1.9 : winner ? 0.16 : 0.8, duration: 0.9, delay: 1.6, ease: won ? 'elastic.out(1, 0.45)' : 'power2.out' })
    to(m, { happy: won ? 1 : 0, sad: winner && !won ? 1 : 0, type: 0, duration: 0.5, delay: 1.7 })
    to(m, { power: winner && !won ? 0.72 : 1, duration: 0.6, delay: 1.7 })
    if (winner && !won && !calm) gsap.fromTo(m, { glitch: 1 }, { glitch: 0.08, duration: 1.6, delay: 1.7 })
  }
  to(fx.room, { lamps: 0.35, duration: 1.4, delay: 2 })
  if (!winner) return
  to(fx.machines[winner], { crown: 1, duration: 1.1, delay: 2.1, ease: 'bounce.out' })
  if (!calm) gsap.fromTo(fx.room, { burst: 0 }, { burst: 1, duration: 5, delay: 1.8, ease: 'none', overwrite: false })
}

// Follow the round and translate each change into motion.
export function directScene() {
  return useClash.subscribe((s, prev) => {
    if (s.controller !== prev.controller && s.phase === 'answering') toAnswering()
    else if (s.phase !== prev.phase) {
      if (s.phase === 'idle') toIdle()
      if (s.phase === 'judging') toJudging()
      if (s.phase === 'verdict') toVerdict(s)
      if (s.phase === 'error') {
        to(fx.judge, { awake: 0, beam: 0, duration: 0.5 })
        to(fx.room, { lamps: 1, duration: 1 })
        for (const id of IDS) to(fx.machines[id], { think: 0, light: BASE_LIGHT, duration: 0.6 })
      }
    }
    for (const id of IDS) {
      const now = s.answers[id].status
      const before = prev.answers[id].status
      if (now === before) continue
      const m = fx.machines[id]
      if (now === 'writing' || now === 'failed') gsap.killTweensOf(m, 'think,light,type,lost')
      if (now === 'writing') to(m, { type: 1, think: 0, talk: 1, light: 1, duration: 0.55 })
      if (now === 'done') to(m, { talk: 0, smug: s.finishOrder.length === 0 ? 1 : 0, light: 0.75, duration: 0.5 })
      if (now === 'failed') {
        to(m, { type: 1, think: 0, talk: 0, light: 0.22, duration: 0.4 })
        to(m, { lost: 1, duration: 0.25 })
      }
    }
  })
}
