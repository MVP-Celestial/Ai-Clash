import { useMemo } from 'react'
import { fx, poke } from '../scene/fx'
import { IDS } from './models'
import { useClash } from './store'

// Matches the layout that shows one machine at a time (see App.css and Stage.jsx)
const narrow = window.matchMedia('(max-aspect-ratio: 95/100)')

// Drag the room sideways on a phone to walk to the next machine
export function useSwipe() {
  return useMemo(() => {
    let from = null
    const end = (e) => {
      if (!from || e.pointerId !== from.id) return
      const moved = e.clientX - from.x
      const speed = Math.abs(moved) / Math.max(1, e.timeStamp - from.at) // pixels per ms
      from = null
      fx.swipe = 0
      if (Math.abs(moved) < 24 || (Math.abs(moved) < window.innerWidth * 0.22 && speed < 0.45)) return
      const { focus, setFocus } = useClash.getState()
      const next = focus - Math.sign(moved)
      if (next < 0 || next >= IDS.length) return
      setFocus(next)
      poke(IDS[next])
    }
    return {
      onPointerDown: (e) => {
        if (narrow.matches && e.isPrimary) from = { id: e.pointerId, x: e.clientX, at: e.timeStamp }
      },
      onPointerMove: (e) => {
        if (!from || e.pointerId !== from.id) return
        const { focus } = useClash.getState()
        const drag = (e.clientX - from.x) / window.innerWidth
        // at either end the room resists, so it is clear there is nothing further
        const edge = (drag > 0 && focus === 0) || (drag < 0 && focus === IDS.length - 1)
        fx.swipe = drag * (edge ? 0.25 : 1)
      },
      onPointerUp: end,
      onPointerCancel: () => { from = null; fx.swipe = 0 },
    }
  }, [])
}
