import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { calm, fx } from './fx'
import { IDS, MODELS } from '../app/models'
import { useClash } from '../app/store'
import { useWins } from '../app/wins'

const { damp, clamp } = THREE.MathUtils

// Drives one machine's screens: gaze, blinking, and the values from fx.
// `faces` is a list of { material, lag } so twins do not move as one.
export function useFaces(id, faces, terminal) {
  const state = useRef({ x: 0, y: 0, nextBlink: 2, blinkAt: -1, glance: null, nextGlance: 5, typed: 0, card: null })

  useEffect(() => () => {
    terminal.texture.dispose()
    faces.forEach((f) => f.material.dispose())
  }, [faces, terminal])

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05)
    const t = clock.elapsedTime
    const s = state.current
    const m = fx.machines[id]
    const { phase, answers, winner } = useClash.getState()
    const me = MODELS[id]

    let tx, ty
    if (phase === 'answering') {
      const thinking = m.think > 0.4
      tx = thinking ? Math.sin(t * 2.3 + me.x) * 0.9 : -0.5 + Math.sin(t * 3) * 0.3
      ty = thinking ? 0.7 : -0.6
    } else if (phase === 'judging') {
      tx = clamp((fx.judge.x - me.x) * 0.35, -1, 1)
      ty = 0.8
    } else if (phase === 'verdict' && winner && winner !== id) {
      tx = Math.sign(MODELS[winner].x - me.x) * 0.9
      ty = -0.1
    } else if (fx.attract.feature) {
      // attract mode: the others watch the one putting on the show
      const star = fx.attract.feature
      tx = star === id ? 0 : Math.sign(MODELS[star].x - me.x) * 0.9
      ty = star === id ? -0.3 : 0.1
    } else {
      // idle: watch the cursor, and now and then check on a rival
      if (t > s.nextGlance) {
        const other = IDS[(IDS.indexOf(id) + 1 + Math.floor(Math.random() * 2)) % 3]
        s.glance = { x: Math.sign(MODELS[other].x - me.x) * 0.95, until: t + 0.9 + Math.random() }
        s.nextGlance = t + 6 + Math.random() * 7
      }
      if (s.glance && t > s.glance.until) s.glance = null
      tx = s.glance ? s.glance.x : clamp(fx.pointer.x * 1.15 - me.x * 0.22, -1, 1)
      ty = s.glance ? 0.05 : clamp(fx.pointer.y * 1.1, -1, 1)
    }
    s.x = damp(s.x, clamp(tx + m.lookX, -1, 1), 7, dt)
    s.y = damp(s.y, clamp(ty + m.lookY, -1, 1), 7, dt)

    if (t > s.nextBlink) {
      s.blinkAt = t
      s.nextBlink = t + (Math.random() < 0.2 ? 0.28 : 2 + Math.random() * 4)
    }
    const since = t - s.blinkAt
    const blink = since < 0.2 ? Math.sin((since / 0.2) * Math.PI) : 0

    for (const { material, lag = 0 } of faces) {
      const u = material.uniforms
      const look = u.uLook.value
      if (lag) look.set(damp(look.x, s.x, 6 - lag, dt), damp(look.y, s.y, 6 - lag, dt))
      else look.set(s.x, s.y)
      u.uTime.value = calm ? 1 : t
      u.uBlink.value = blink
      u.uPower.value = m.power
      u.uType.value = m.type
      u.uThink.value = m.think
      u.uHappy.value = m.happy
      u.uSad.value = m.sad
      u.uSmug.value = m.smug
      u.uTalk.value = calm ? 0 : m.talk
      u.uGlitch.value = calm ? 0 : m.glitch
      u.uLost.value = m.lost
      u.uPoke.value = m.poke
      u.uPix.value = THREE.MathUtils.smoothstep(fx.room.night, 0.45, 0.55)
    }

    // redrawing text is the costly part, so it runs about 14 times a second
    if (t - s.typed > 0.07) {
      s.typed = t
      // an attract card stays up while it fades, after the spotlight has moved on
      const card = fx.attract.feature === id ? fx.attract.card : phase === 'idle' && m.type > 0.02 ? s.card : null
      s.card = card
      if (card) terminal.card(card, id, useWins.getState().wins, Math.floor(t * 2.2) % 2 === 0)
      else {
        const a = answers[id]
        terminal.draw(a.text, a.status, a.reason)
      }
    }
  })
}
