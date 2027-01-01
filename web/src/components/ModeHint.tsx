import type { Mode } from '../api/types'
import { useT } from '../context/localeContext'

/** What the chosen kind of likeness looks for, in a sentence, and how it is computed for whoever asks. */
export function ModeHint({ mode }: { mode: Mode }) {
  const m = useT()
  return (
    <div className="mode-hint small">
      <p className="muted">{m.modes.hints[mode]}</p>
      <details>
        <summary className="muted">{m.modes.how}</summary>
        <p className="muted">{m.modes.methods[mode]}</p>
      </details>
    </div>
  )
}
