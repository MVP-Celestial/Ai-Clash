import { useRef, useState } from 'react'
import { IDS, MODELS } from '../app/models'
import { SAMPLE } from '../app/sample'
import { useClash } from '../app/store'
import { poke } from '../scene/fx'
import { useKeyboardInset } from './useKeyboardInset'

const one = new Intl.NumberFormat(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })

const STATUS = {
  waiting: 'Thinking…',
  writing: 'Writing…',
  done: 'Finished',
  failed: 'No answer',
}

// One button per contestant: shows progress, then the score, and opens the answer.
export function Contestants() {
  const answers = useClash((s) => s.answers)
  const reading = useClash((s) => s.reading)
  const winner = useClash((s) => s.winner)
  const read = useClash((s) => s.read)
  return (
    <div className="contestants">
      {IDS.map((id) => {
        const a = answers[id]
        return (
          <button
            key={id}
            type="button"
            className="contestant"
            aria-pressed={reading === id}
            data-winner={winner === id || undefined}
            disabled={!a.text}
            onClick={() => read(reading === id ? null : id)}
          >
            <span className="contestant-name">{MODELS[id].name}</span>
            <span className="contestant-state">{a.score != null ? one.format(a.score) : STATUS[a.status]}</span>
          </button>
        )
      })}
    </div>
  )
}

function headline({ phase, winner, answers, error }) {
  if (phase === 'answering') return 'All three are answering.'
  if (phase === 'judging') return 'The judge is reading.'
  if (phase === 'error') return error
  if (phase === 'verdict') {
    const scored = IDS.filter((id) => answers[id].score != null)
    if (scored.length === 1) return `Only ${MODELS[scored[0]].name} answered. It scored ${one.format(answers[scored[0]].score)}.`
    if (winner) return `${MODELS[winner].name} wins with ${one.format(answers[winner].score)}.`
    return 'It’s a tie at the top.'
  }
  return 'Ask once. Three models compete, one judge decides.'
}

export function Console() {
  const clash = useClash()
  const { phase, ask, reset, sample, focus, setFocus } = clash
  const [draft, setDraft] = useState('')
  const input = useRef(null)
  useKeyboardInset()
  const busy = phase === 'answering' || phase === 'judging'

  const submit = (e) => {
    e?.preventDefault()
    const question = draft.trim()
    if (busy) return
    if (!question) {
      input.current.focus()
      return
    }
    ask(question)
    setDraft('')
    input.current.blur()
  }

  const step = (d) => {
    const next = Math.min(IDS.length - 1, Math.max(0, focus + d))
    setFocus(next)
    poke(IDS[next])
  }

  const samples = (
    <p className="aside">
      <button type="button" onClick={() => ask(SAMPLE.question, { sample: true })}>Play a sample round</button>
      <a href="/credits.html">Credits</a>
    </p>
  )

  return (
    <section className="console" aria-label="Ask the three AIs">
      <div className="switcher">
        <button type="button" aria-label="Previous machine" disabled={focus === 0} onClick={() => step(-1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </button>
        <span aria-live="polite" className="sr-only">{MODELS[IDS[focus]].name}</span>
        <button type="button" aria-label="Next machine" disabled={focus === IDS.length - 1} onClick={() => step(1)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg>
        </button>
      </div>

      <div className="status">
        <h1 aria-live="polite" data-error={phase === 'error' || undefined}>{headline(clash)}</h1>
        {phase !== 'idle' && clash.question && <p className="asked">{sample && 'Sample: '}{clash.question}</p>}
        {phase !== 'idle' && !busy && samples}
      </div>

      <form onSubmit={submit}>
        <label className="sr-only" htmlFor="question">Your question</label>
        <textarea
          id="question"
          name="question"
          ref={input}
          rows={1}
          maxLength={4000}
          autoComplete="off"
          placeholder={phase === 'idle' ? 'Ask anything…' : 'Ask again…'}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e)
          }}
        />
        {busy
          ? <button type="button" className="key" onClick={reset}>Stop</button>
          : <button type="submit" className="key">Ask all three</button>}
      </form>

      {phase === 'idle' ? samples : <Contestants />}
    </section>
  )
}
