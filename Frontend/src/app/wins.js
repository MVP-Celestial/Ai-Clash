import { create } from 'zustand'
import { IDS } from './models'

const KEY = 'ai-clash-wins'
const none = () => Object.fromEntries(IDS.map((id) => [id, 0]))

function saved() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return Object.fromEntries(IDS.map((id) => [id, Number.isInteger(raw[id]) && raw[id] > 0 ? raw[id] : 0]))
  } catch {
    return none()
  }
}

// How many real rounds each model has won on this browser. Sample rounds do not count.
export const useWins = create((set, get) => ({
  wins: saved(),
  add: (id) => {
    const wins = { ...get().wins, [id]: get().wins[id] + 1 }
    try { localStorage.setItem(KEY, JSON.stringify(wins)) } catch { /* private mode: the tally lasts until reload */ }
    set({ wins })
  },
}))

// The model with the most wins, or null while nobody is ahead on their own
export function leaderOf(wins) {
  const [first, second] = [...IDS].sort((a, b) => wins[b] - wins[a])
  return wins[first] > 0 && wins[first] > wins[second] ? first : null
}

export const anyWins = (wins) => IDS.some((id) => wins[id] > 0)
