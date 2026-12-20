import { useEffect } from 'react'
import { IDS } from '../app/models'
import { useClash } from '../app/store'
import { useTheme } from '../app/theme'
import { calm } from '../scene/fx'
import { audible, farewell, hush, play, sleep, unlock, useSound } from './sound'

const GESTURES = ['pointerdown', 'pointerup', 'keydown', 'click']
const busy = (phase) => phase === 'answering' || phase === 'judging'

// Picks the music back up after unmuting, returning to the tab or entering the arcade
function resumeMusic(delay = 0) {
  const { phase } = useClash.getState()
  if (busy(phase)) audible()?.startLoop(phase, delay)
}

function followRound(s, prev) {
  if (s.controller !== prev.controller && s.phase === 'answering') {
    hush()
    play('coin')
    // the scene sends the question down the cables for 0.9 s
    later(() => play('fight'), calm ? 250 : 900)
    audible()?.startLoop('answering', calm ? 0.5 : 1.2)
  } else if (s.phase !== prev.phase) {
    clearTimeout(timer)
    hush()
    if (s.phase === 'judging') {
      play('scan')
      audible()?.startLoop('judging', 0.5)
    }
    if (s.phase === 'verdict') {
      if (s.winner) audible()?.play('win', s.winner, calm)
      else play('draw')
    }
    if (s.phase === 'error') play('error')
    if (s.phase === 'idle' && busy(prev.phase)) play('stop')
  }

  for (const id of IDS) {
    const now = s.answers[id]
    const before = prev.answers[id]
    if (now === before) continue
    if (now.status !== before.status && (now.status === 'done' || now.status === 'failed')) play(now.status, id)
    else if (now.text.length > before.text.length) play('type', id, 75)
  }

  if (s.reading !== prev.reading && s.controller === prev.controller) {
    if (s.reading) play('voice', s.reading, 250)
    else if (s.phase === prev.phase) play('close')
  }
}

let timer
const later = (run, ms) => {
  clearTimeout(timer)
  timer = setTimeout(run, ms)
}

export function useArcadeSound() {
  useEffect(() => {
    const visibility = () => {
      if (document.hidden) {
        hush()
        sleep()
      } else {
        unlock()
        resumeMusic()
      }
    }
    for (const type of GESTURES) window.addEventListener(type, unlock, { capture: true, passive: true })
    document.addEventListener('visibilitychange', visibility)
    const stops = [
      useClash.subscribe(followRound),
      useTheme.subscribe((s) => {
        hush()
        if (s.theme === 'arcade') {
          play('powerUp')
          resumeMusic(0.8)
        } else farewell()
      }),
      useSound.subscribe((s) => {
        if (!s.on) {
          clearTimeout(timer)
          hush()
          return
        }
        unlock()
        play('coin')
        resumeMusic(0.5)
      }),
    ]
    return () => {
      for (const type of GESTURES) window.removeEventListener(type, unlock, { capture: true })
      document.removeEventListener('visibilitychange', visibility)
      stops.forEach((stop) => stop())
      clearTimeout(timer)
      hush()
    }
  }, [])
}
