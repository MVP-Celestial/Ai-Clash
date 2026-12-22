import { Component, lazy, Suspense, useCallback, useEffect, useState } from 'react'
import '@fontsource-variable/mona-sans/standard.css'
import '@fontsource-variable/martian-mono/wght.css'
import './App.css'
import { useClash } from './store'
import { useSwipe } from './useSwipe'
import { useArcadeSound } from '../audio/useArcadeSound'
import { Console } from '../ui/Console'
import { Reader } from '../ui/Reader'
import { SoundButton, ThemeSwitch, Wipe } from '../ui/ThemeSwitch'

const Stage = lazy(() => import('../scene/Stage'))

// The tool still works without WebGL: the question bar and answers do not need the scene.
class SceneBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error) {
    console.error('3D scene failed', error)
    this.props.onFail()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

// Screens, names and the wall type are drawn on canvases, so their fonts must load first.
const fontsReady = Promise.allSettled([
  document.fonts.load('900 expanded 40px "Mona Sans Variable"'),
  document.fonts.load('500 40px "Mona Sans Variable"'),
  document.fonts.load('450 25px "Martian Mono Variable"'),
])

export default function App() {
  const reading = useClash((s) => s.reading)
  const idle = useClash((s) => s.phase === 'idle')
  const [flat, setFlat] = useState(false)
  const [fonts, setFonts] = useState(false)
  const [open, setOpen] = useState(false)
  const swipe = useSwipe()
  useArcadeSound()
  const show = useCallback(() => setOpen(true), [])
  const fail = useCallback(() => { setFlat(true); setOpen(true) }, [])

  useEffect(() => {
    let live = true
    fontsReady.then(() => live && setFonts(true))
    return () => { live = false }
  }, [])

  return (
    <div className="app" data-reading={reading || undefined} data-title={(idle && !flat) || undefined}>
      <div className="stage" {...swipe}>
        {fonts && (
          <SceneBoundary onFail={fail}>
            <Suspense fallback={null}><Stage onReady={show} /></Suspense>
          </SceneBoundary>
        )}
      </div>
      <p className="wordmark" translate="no">AI Clash</p>
      <div className="settings">
        <SoundButton />
        <ThemeSwitch />
      </div>
      <Wipe />
      <main>
        <Console />
        <Reader />
      </main>
      <div className="curtain" data-open={open} />
    </div>
  )
}
