import { create } from 'zustand'
import { useTheme } from '../app/theme'
import { createSynth } from './synth'

const KEY = 'ai-clash-sound'

function saved() {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export const useSound = create((set, get) => ({
  on: saved(),
  toggle: () => {
    const on = !get().on
    try { localStorage.setItem(KEY, on ? 'on' : 'off') } catch { /* private mode: the choice lasts until reload */ }
    set({ on })
  },
}))

let synth = null

// Browsers keep audio silent until someone clicks or types, so it starts then.
export function unlock() {
  if (!useSound.getState().on) return
  if (!synth) {
    const Context = window.AudioContext ?? window.webkitAudioContext
    if (!Context) return
    synth = createSynth(new Context({ latencyHint: 'interactive' }))
    if (import.meta.env.DEV) window.__synth = synth
  }
  if (synth.ctx.state !== 'running' && !document.hidden) synth.ctx.resume().catch(() => {})
}

// The synth when sound may play now: switched on, in the arcade, page in view
export function audible() {
  return synth && useSound.getState().on && useTheme.getState().theme === 'arcade' && !document.hidden ? synth : null
}

// The last sound on the way out of the arcade, when audible() already says no
export const farewell = () => { if (useSound.getState().on) synth?.play('powerDown') }
export const hush = () => synth?.cut()
export const sleep = () => synth?.ctx.suspend().catch(() => {})

const last = {}
// Plays one sound, unless the same one started less than `gap` ms ago
export function play(name, arg, gap = 60) {
  const now = performance.now()
  const key = `${name}-${arg}`
  if (now - (last[key] ?? -1e9) < gap) return
  last[key] = now
  audible()?.play(name, arg)
}
