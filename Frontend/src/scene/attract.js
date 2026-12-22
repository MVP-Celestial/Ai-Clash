import gsap from 'gsap'
import { IDS } from '../app/models'
import { useClash } from '../app/store'
import { useTheme } from '../app/theme'
import { calm, fx } from './fx'

const WAIT = 20000 // ms with nobody at the controls before the show starts
const TURN = 5000 // ms each machine has the spotlight

// Arcade attract mode. Like a cabinet nobody is playing, the machines take turns
// to show a card on their screen: the high scores, or PRESS START. Any input ends it.
// useFaces draws the card; the marquee of the machine on show shines brightest.
export function directAttract() {
  const a = fx.attract
  let quiet = performance.now()
  let started = 0

  const stop = () => {
    Object.assign(a, { on: false, feature: null, card: null, step: -1 })
    for (const id of IDS) gsap.to(fx.machines[id], { type: 0, duration: 0.35, overwrite: 'auto' })
  }
  const wake = () => {
    quiet = performance.now()
    if (a.on) stop()
  }

  const feature = (step) => {
    const before = a.feature
    const id = IDS[step % IDS.length]
    Object.assign(a, { step, feature: id, card: step % 2 ? 'start' : 'scores' })
    if (before && before !== id) gsap.to(fx.machines[before], { type: 0, duration: 0.4, overwrite: 'auto' })
    gsap.to(fx.machines[id], { type: 1, duration: 0.5, delay: before ? 0.25 : 0, overwrite: 'auto' })
    gsap.fromTo(fx.machines[id], { poke: 0.5 }, { poke: 0, duration: 0.9, delay: before ? 0.25 : 0, ease: 'elastic.out(1, 0.35)', overwrite: false })
  }

  const tick = () => {
    const now = performance.now()
    const round = useClash.getState()
    const ready = !calm && round.phase === 'idle' && !round.reading && !document.hidden
      && useTheme.getState().theme === 'arcade' && fx.room.night > 0.95
    if (!ready) {
      if (a.on) stop()
      quiet = now
      return
    }
    if (!a.on) {
      if (now - quiet < WAIT) return
      a.on = true
      started = now
    }
    const step = Math.floor((now - started) / TURN)
    if (step !== a.step) feature(step)
  }

  const inputs = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart']
  inputs.forEach((e) => window.addEventListener(e, wake, { passive: true }))
  const timer = setInterval(tick, 250)
  return () => {
    clearInterval(timer)
    inputs.forEach((e) => window.removeEventListener(e, wake))
    if (a.on) stop()
  }
}
