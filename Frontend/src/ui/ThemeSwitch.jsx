import { THEMES, useTheme } from '../app/theme'
import { useSound } from '../audio/sound'

export function ThemeSwitch() {
  const theme = useTheme((s) => s.theme)
  const choose = useTheme((s) => s.choose)
  return (
    <div className="themes" role="group" aria-label="Theme">
      {Object.entries(THEMES).map(([id, { name }]) => (
        <button key={id} type="button" aria-pressed={theme === id} onClick={() => choose(id)}>{name}</button>
      ))}
    </div>
  )
}

// Only the arcade has sounds, so the button appears there
export function SoundButton() {
  const arcade = useTheme((s) => s.theme === 'arcade')
  const { on, toggle } = useSound()
  if (!arcade) return null
  return (
    <button type="button" className="sound" aria-label="Sound" aria-pressed={on} title={on ? 'Turn sound off' : 'Turn sound on'} onClick={toggle}>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path className="solid" d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z" />
        {on ? <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
      </svg>
    </button>
  )
}
