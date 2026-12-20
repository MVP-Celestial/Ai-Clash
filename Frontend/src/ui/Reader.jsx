import { useEffect, useRef, useState } from 'react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { MODELS } from '../app/models'
import { useClash } from '../app/store'
import { Contestants } from './Console'

const seconds = new Intl.NumberFormat(undefined, { style: 'unit', unit: 'second', maximumFractionDigits: 1 })
const score = new Intl.NumberFormat(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const t = setTimeout(() => setCopied(false), 1600)
    return () => clearTimeout(t)
  }, [copied])
  return (
    <button type="button" className="quiet" onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true), () => {})}>
      <span aria-live="polite">{copied ? 'Copied' : 'Copy answer'}</span>
    </button>
  )
}

const components = {
  a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>,
  // images in a model's answer could call out to any server, so show their text only
  img: ({ alt }) => <em>{alt}</em>,
  table: ({ children }) => <div className="scroll"><table>{children}</table></div>,
}

export function Reader() {
  const id = useClash((s) => s.reading)
  const answer = useClash((s) => (s.reading ? s.answers[s.reading] : null))
  const modelName = useClash((s) => (s.reading ? s.modelNames[s.reading] : null))
  const read = useClash((s) => s.read)
  const heading = useRef(null)
  const scroller = useRef(null)

  useEffect(() => {
    if (!id) return
    heading.current?.focus({ preventScroll: true })
    scroller.current?.scrollTo(0, 0)
    const close = (e) => { if (e.key === 'Escape') read(null) }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [id, read])

  if (!id) return null
  return (
    <aside className="reader" style={{ '--tone': MODELS[id].color }} aria-label={`Answer from ${MODELS[id].name}`}>
      <header>
        <Contestants />
        <button type="button" className="quiet" onClick={() => read(null)}>Close</button>
      </header>
      <div className="reader-body" ref={scroller}>
        <div className="reader-title">
          <h2 ref={heading} tabIndex={-1}>{MODELS[id].name}</h2>
          {answer.score != null && <p className="big-score">{score.format(answer.score)}<span> out of 10</span></p>}
        </div>
        {answer.reasoning && <p className="ruling"><b>The judge says</b> {answer.reasoning}</p>}
        <div className="answer">
          <Markdown remarkPlugins={[remarkGfm]} components={components}>{answer.text}</Markdown>
        </div>
        <footer>
          <CopyButton text={answer.text} />
          <p>
            {modelName && <span translate="no">{modelName}</span>}
            {answer.ms != null && <span>Answered in {seconds.format(answer.ms / 1000)}</span>}
          </p>
        </footer>
      </div>
    </aside>
  )
}
