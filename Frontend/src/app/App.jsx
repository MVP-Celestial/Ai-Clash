import { Component, lazy, Suspense, useCallback, useEffect, useState } from 'react'
import '@fontsource-variable/saira/wdth.css'
import '@fontsource-variable/martian-mono/wght.css'
import '@fontsource/bungee/latin-400.css'
import '@fontsource/vt323/latin-400.css'
import './App.css'
import { useClash } from './store'
import { useSwipe } from './useSwipe'
import { Console } from '../ui/Console'
import { Reader } from '../ui/Reader'
import { ThemeSwitch, Wipe } from '../ui/ThemeSwitch'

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

// Screens and name plates are drawn on canvases, so their fonts must load first.
const fontsReady = Promise.allSettled([
  document.fonts.load('800 40px "Saira Variable"'),
  document.fonts.load('500 25px "Martian Mono Variable"'),
  document.fonts.load('40px Bungee'),
  document.fonts.load('25px VT323'),
])

export default function App() {
  const reading = useClash((s) => s.reading)
  const [fonts, setFonts] = useState(false)
  const [open, setOpen] = useState(false)
  const swipe = useSwipe()
  const show = useCallback(() => setOpen(true), [])

  useEffect(() => {
    let live = true
    fontsReady.then(() => live && setFonts(true))
    return () => { live = false }
  }, [])

  return (
    <div className="app" data-reading={reading || undefined}>
      <div className="stage" {...swipe}>
        {fonts && (
          <SceneBoundary onFail={show}>
            <Suspense fallback={null}><Stage onReady={show} /></Suspense>
          </SceneBoundary>
        )}
      </div>
      <p className="wordmark" translate="no">AI Clash</p>
      <ThemeSwitch />
      <main>
        <Console />
        <Reader />
      </main>
      <Wipe />
      <div className="curtain" data-open={open} />
    </div>
  )
}
