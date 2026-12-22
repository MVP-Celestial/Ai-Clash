import { create } from 'zustand'
import { IDS } from './models'
import { playRound } from './round'
import { useWins } from './wins'

const emptyAnswers = () =>
  Object.fromEntries(
    IDS.map((id) => [id, { text: '', status: 'waiting', ms: null, reason: null, score: null, reasoning: null }]),
  )

// phase: idle -> answering -> judging -> verdict (or error)
export const useClash = create((set, get) => ({
  phase: 'idle',
  question: '',
  sample: false,
  answers: emptyAnswers(),
  modelNames: {},
  finishOrder: [],
  winner: null,
  error: null,
  reading: null, // the contestant whose answer is open
  focus: 1, // which machine a narrow screen shows
  controller: null,

  ask: async (question, { sample = false } = {}) => {
    get().controller?.abort()
    const controller = new AbortController()
    set({
      phase: 'answering',
      question,
      sample,
      answers: emptyAnswers(),
      finishOrder: [],
      winner: null,
      error: null,
      reading: null,
      controller,
    })

    const patch = (id, change) =>
      set((s) => ({ answers: { ...s.answers, [id]: { ...s.answers[id], ...change } } }))

    const onEvent = (event) => {
      if (controller.signal.aborted) return
      switch (event.type) {
        case 'start':
          set({ modelNames: event.models })
          break
        case 'model': // its own model failed, so a free stand-in answers for it
          set((s) => ({ modelNames: { ...s.modelNames, [event.id]: event.model } }))
          break
        case 'token':
          patch(event.id, { status: 'writing', text: get().answers[event.id].text + event.text })
          break
        case 'done':
          patch(event.id, { status: 'done', ms: event.ms })
          set((s) => ({ finishOrder: [...s.finishOrder, event.id] }))
          break
        case 'failed':
          patch(event.id, { status: 'failed', reason: event.reason })
          break
        case 'judging':
          set({ phase: 'judging' })
          break
        case 'verdict': {
          for (const [id, v] of Object.entries(event.scores)) patch(id, v)
          const ranked = Object.entries(event.scores).sort((a, b) => b[1].score - a[1].score)
          const tied = ranked.length > 1 && ranked[0][1].score === ranked[1][1].score
          const winner = tied ? null : (ranked[0]?.[0] ?? null)
          if (winner && !sample) useWins.getState().add(winner)
          set((s) => ({ phase: 'verdict', winner, focus: winner ? IDS.indexOf(winner) : s.focus }))
          break
        }
        case 'error':
          set({ phase: 'error', error: event.message })
          break
      }
    }

    try {
      await playRound(question, { sample, signal: controller.signal, onEvent })
      if (controller.signal.aborted) return
      if (get().phase === 'answering') {
        set({
          phase: 'error',
          error: 'None of the three could answer. Check the API keys in Backend/.env, then ask again.',
        })
      } else if (get().phase === 'judging') {
        set({ phase: 'error', error: 'The connection dropped before the verdict. Ask again to rerun the round.' })
      }
    } catch (e) {
      if (controller.signal.aborted) return
      set({ phase: 'error', error: e.message })
    }
  },

  reset: () => {
    get().controller?.abort()
    set({ phase: 'idle', question: '', answers: emptyAnswers(), finishOrder: [], winner: null, error: null, reading: null, sample: false })
  },

  read: (id) => {
    const i = IDS.indexOf(id)
    set(i < 0 ? { reading: null } : { reading: id, focus: i })
  },
  setFocus: (i) => set({ focus: Math.min(IDS.length - 1, Math.max(0, i)) }),
}))
