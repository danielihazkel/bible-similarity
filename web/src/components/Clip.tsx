import { useEffect, useRef, useState } from 'react'
import { useLocale } from '../context/localeContext'
import { clipFile, type ClipName, clipSize, mayAutoplay, stepAt } from '../lib/clips'
import { NARROW, useMedia } from '../lib/media'
import '../i18n/pages/front'
import '../styles/components/Clip.css'

const NEAR = '400px' // how far under the window a clip starts loading

/** A silent looping recording of the site with its steps beside it, the one on screen marked. The
 * steps say everything the picture shows, so the picture is hidden from a screen reader. The file
 * is asked for when it nears the window, plays while it is in view, and waits for a click where
 * less motion or less data was asked for. */
export function Clip({ name, title, steps }: { name: ClipName; title: string; steps: string[] }) {
  const { locale } = useLocale()
  const size = useMedia(NARROW) ? 'narrow' : 'wide'
  // another language or size is another file: start over
  return <Player key={`${locale}.${size}`} name={name} title={title} size={size} steps={steps} />
}

function Player({ name, title, size, steps }: { name: ClipName; title: string; size: 'wide' | 'narrow'; steps: string[] }) {
  const { m, locale } = useLocale()
  const file = clipFile(name, locale, size)
  const frame = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [near, setNear] = useState(false)
  const [seen, setSeen] = useState(false)
  const [wanted, setWanted] = useState(mayAutoplay)
  const [asked, setAsked] = useState(wanted) // once asked for, the file stays: a pause keeps the picture
  const [playing, setPlaying] = useState(false)
  const [step, setStep] = useState(0)

  useEffect(() => {
    const el = frame.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const close = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setNear(true), { rootMargin: NEAR })
    const view = new IntersectionObserver((es) => setSeen(es[es.length - 1].isIntersecting), { threshold: 0.3 })
    close.observe(el)
    view.observe(el)
    return () => {
      close.disconnect()
      view.disconnect()
    }
  }, [])

  const run = wanted && seen && near
  useEffect(() => {
    const v = video.current
    if (!v) return
    if (run) v.play()?.catch(() => {}) // refused by the browser (a battery saver): the button stays
    else v.pause()
  }, [run])

  const { w, h } = clipSize(name, size)
  return (
    <div className={`clip clip-${size}`}>
      {file && (
        <div className="clip-frame" ref={frame} style={{ aspectRatio: `${w} / ${h}` }}>
          <video
            ref={video}
            src={near && asked ? file.video : undefined}
            poster={near ? file.poster : undefined}
            width={w}
            height={h}
            muted
            loop
            playsInline
            preload="none"
            disablePictureInPicture
            aria-hidden="true"
            tabIndex={-1}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onTimeUpdate={(e) => setStep(stepAt(file.steps, e.currentTarget.currentTime))}
          />
          <button type="button" className="clip-button" aria-label={playing ? m.fr.pause(title) : m.fr.play(title)} onClick={() => {
              setAsked(true)
              setWanted(!playing)
            }}>
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              {playing ? <path d="M4 3h3v10H4zM9 3h3v10H9z" /> : <path d="M5 3l8 5-8 5z" />}
            </svg>
          </button>
        </div>
      )}
      <ol className="clip-steps">
        {steps.map((s, i) => (
          <li key={s} className={file && i === step ? 'on' : undefined}>
            {s}
          </li>
        ))}
      </ol>
    </div>
  )
}
