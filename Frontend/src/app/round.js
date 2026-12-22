const OFFLINE = import.meta.env.PROD
  ? 'The server could not be reached. Try again in a moment.'
  : 'The server is not running. Start it with “npm run dev” in the Backend folder.'

// Runs one round and reports each event. The server streams one JSON object per line.
export async function playRound(question, { signal, onEvent }) {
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
