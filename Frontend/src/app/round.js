import { SAMPLE } from './sample'

const OFFLINE = import.meta.env.PROD
  ? 'The server could not be reached. Try again in a moment, or play the sample round.'
  : 'The server is not running. Start it with “npm run dev” in the Backend folder, or play the sample round.'

// Runs one round and reports each event. Real rounds read the server's stream of
// one JSON object per line; sample rounds replay a written example.
export async function playRound(question, { sample, signal, onEvent }) {
  if (sample) return playSample(signal, onEvent)

  let res
  try {
    res = await fetch('/api/clash', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question }),
      signal,
    })
  } catch {
    throw new Error(OFFLINE)
  }
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.error ?? OFFLINE)
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += value
    const lines = buffer.split('\n')
    buffer = lines.pop()
    for (const line of lines) if (line) onEvent(JSON.parse(line))
  }
}

const wait = (ms, signal) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      clearTimeout(t)
      reject(signal.reason)
    })
  })

async function playSample(signal, onEvent) {
  onEvent({ type: 'start', models: {} })
  await Promise.all(
    Object.entries(SAMPLE.answers).map(async ([id, { text, delay, pace }]) => {
      await wait(delay, signal)
      const started = performance.now()
      for (const word of text.match(/\s*\S+/g)) {
        onEvent({ type: 'token', id, text: word })
        await wait(pace * (0.5 + Math.random()), signal)
      }
      onEvent({ type: 'done', id, ms: Math.round(performance.now() - started + delay) })
    }),
  )
  await wait(500, signal)
  onEvent({ type: 'judging' })
  await wait(5200, signal)
  onEvent({ type: 'verdict', scores: SAMPLE.scores })
}
