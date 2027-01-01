// Records the front page's clips (DESIGN.md D173; `src/components/Clip.tsx` plays them).
//
//   uv run bsim deploy-bundle --no-nc --out <dir>     the public data, without the CC BY-NC parts
//   uv run bsim serve --config <its config>           the public server over it (docs/DEPLOY.md)
//   npm run clips -- --base=http://127.0.0.1:8801     every clip, into src/assets/clips/
//
// Each clip is a short script of steps over the real site, recorded in Hebrew and English and in
// two sizes: a desktop window with a pointer, and a phone with a finger's touch. One picture is
// taken for each frame that differs, so the motion is even however slow the page is, and ffmpeg
// (on the PATH) makes them an H.264 file without sound, its index first so that it starts at once.
// A clip's poster is its last step, or the picture its script chose. `clips.json` has when each step begins, in seconds.
//
// Options: `--only=similar,map`, `--langs=he,en`, `--sizes=wide,narrow`, `--out=<dir>` (elsewhere
// than the sources), `--jobs=4`. Runs in the installed Edge, as `shots.mjs` does.
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { chromium } from '@playwright/test'

const run = promisify(execFile)
const web = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const flags = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')))
const list = (v, all) => (v ? v.split(',') : all)
const base = flags.base ?? 'http://127.0.0.1:8801'
const out = resolve(flags.out ?? join(web, 'src/assets/clips'))

const FPS = 25
const CRF = 34
// The windows, in CSS pixels: as `clipSize` of src/lib/clips.ts has them
const SIZES = {
  wide: { w: 900, h: 560, scale: 1.5 },
  beside: { w: 960, h: 600, scale: 1.5 }, // the tree and the map, from where their panel stands beside them
  narrow: { w: 390, h: 600, scale: 2 },
}
const WORDS = {
  he: { psalm: 'תהילים יד', david: 'דוד', jordan: 'ירדן', keyWords: 'מילים מנחות', names: 'שמות האל' },
  en: { psalm: 'Psalms 14', david: 'דוד', jordan: 'ירדן', keyWords: 'Leitworte', names: 'Names of God' },
}

// ---------- the scripts ----------

const CLIPS = {
  similar: async (r) => {
    await r.open('/')
    r.step()
    const field = r.page.locator('.jump-inline').getByRole('combobox')
    await r.click(field)
    await r.type(r.t.psalm)
    const option = r.page.locator('.jump-pop').getByRole('option').first()
    await option.waitFor()
    await r.hold(0.7)
    r.step()
    await r.click(option)
    await r.page.waitForURL(/\/unit\//)
    await r.settle()
    await r.hold(1.4)
    r.step()
    await r.scrollTo('#unit-similar', 1.5)
    await r.hold(0.6)
    r.step()
    await r.point(r.page.locator('#unit-similar .hit-ref').first())
    await r.hold(2.4)
  },

  compare: async (r) => {
    await r.open('/compare?a=c%3A26%3A14&b=c%3A26%3A53')
    const row = (side, n) => r.page.locator('section.column').nth(side).locator('.align-row').nth(n)
    r.step()
    await r.hold(0.7)
    await r.scrollTo('.columns', 1.2)
    await r.hold(0.8)
    r.step()
    // the verse that differs in the name of God first
    if (r.narrow) await r.click(row(0, 1))
    else await r.point(row(0, 1))
    await r.settle()
    await r.hold(r.narrow ? 1.4 : 0.5)
    r.step()
    if (r.narrow) {
      await r.scrollTo('section.column >> nth=1', 1.4)
      await r.hold(3)
      return
    }
    await r.hold(2.2)
    await r.point(row(0, 0))
    await r.settle()
    await r.hold(2.2)
  },

  layers: async (r) => {
    await r.open('/read/c%3A26%3A29?layers=')
    r.step()
    await r.hold(1.2)
    r.step()
    const fold = r.page.locator('.layer-fold')
    const toggle = (name) => r.page.getByRole('button', { name, exact: true })
    if (r.narrow) {
      await r.click(fold)
      await r.hold(0.4)
      await r.scrollIntoWindow(toggle(r.t.keyWords))
    }
    await r.click(toggle(r.t.keyWords))
    await r.settle()
    await r.hold(1)
    r.step()
    if (r.narrow) await r.scrollIntoWindow(toggle(r.t.names))
    await r.click(toggle(r.t.names))
    await r.settle()
    await r.hold(0.8)
    if (r.narrow) {
      await r.scrollTo('.layer-fold', 0.8)
      await r.click(fold)
    }
    await r.scrollTo('.reader-text', 1.1)
    await r.hold(0.9)
    r.step()
    // "voice", seven times in the psalm: one near the end, so that its panel is close
    const word = r.page.locator('.reader-text li').nth(8).locator('.lw').first()
    await r.scrollIntoWindow(word)
    await r.click(word)
    await r.settle()
    await r.hold(0.4)
    await r.scrollTo('.word-panel', 1.2, 0.42)
    await r.hold(2.6)
  },

  tree: async (r) => {
    await r.open('/genealogy')
    r.step()
    await r.hold(0.5)
    if (r.narrow) await r.scrollTo('.gt-stage', 0.8)
    await r.click(r.page.locator('.gt-stage').getByRole('searchbox'))
    await r.type(r.t.david)
    const found = r.page.locator('.gt-matches button').first()
    await found.waitFor()
    await r.hold(0.7)
    r.step()
    await r.click(found)
    await r.settle()
    await r.hold(2.2)
    r.step()
    await r.scrollIn('.gt-side', 0.8, 1.6)
    await r.hold(2.2)
  },

  map: async (r) => {
    await r.open('/places')
    r.step()
    await r.hold(0.4)
    await r.scrollTo('.places-map', 1.2)
    await r.hold(1)
    r.step()
    const title = r.page.locator('title', { hasText: new RegExp(`^${r.t.jordan}(?![א-ת])`) })
    await r.click(r.page.locator('.geo-pt').filter({ has: title }).first())
    await r.settle()
    r.poster = r.frames.length // the map with the place open beside it
    await r.page.locator('.place-panel .word-head', { hasText: r.t.jordan }).waitFor({ timeout: 3000 }) // the dot, not a neighbour's
    await r.hold(1.8)
    r.step()
    await r.scrollTo('.place-verse', 1.8, r.narrow ? 0.25 : 0.5)
    await r.hold(2.4)
  },
}

// ---------- the recorder ----------

const ease = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2)

/** One clip being recorded: a page, its pointer and its frames. */
class Recorder {
  constructor(page, dir, lang, size) {
    Object.assign(this, { page, dir, lang, size, t: WORDS[lang], narrow: size === 'narrow' })
    this.frames = [] // [file, how many frames it stays]
    this.steps = []
    this.at = { x: SIZES[size].w * 0.55, y: SIZES[size].h * 0.62 }
  }

  now = () => this.frames.reduce((n, [, k]) => n + k, 0) / FPS
  step = () => this.steps.push(Number(this.now().toFixed(2)))

  async open(path) {
    await this.page.goto(base + path)
    await this.page.locator('h1').first().waitFor()
    await this.settle()
    await this.page.evaluate((finger) => {
      const el = document.createElement('div')
      el.id = 'clip-pointer'
      el.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none'
      el.innerHTML = finger
        ? '<div data-ring style="position:absolute;left:-22px;top:-22px;width:44px;height:44px;border-radius:50%;background:rgb(40 30 15 / .28);border:2px solid rgb(255 255 255 / .85);opacity:0"></div>'
        : '<div data-ring style="position:absolute;left:-20px;top:-20px;width:40px;height:40px;border-radius:50%;border:3px solid #b9721f;opacity:0"></div>' +
          '<svg width="26" height="30" viewBox="0 0 26 30" style="position:absolute;left:-3px;top:-2px;filter:drop-shadow(0 1px 2px rgb(0 0 0 / .4))"><path d="M3 2v21l5.4-5 3.7 8.6 3.9-1.7-3.7-8.4H20z" fill="#1d1710" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/></svg>'
      document.documentElement.append(el)
    }, this.narrow)
    await this.place()
  }

  async settle() {
    await this.page.waitForLoadState('networkidle')
    await this.page.evaluate(() => document.fonts.ready)
    await this.page.waitForTimeout(250)
  }

  place = (ring) =>
    this.page.evaluate(
      ([x, y, ring]) => {
        const el = document.getElementById('clip-pointer')
        el.style.transform = `translate(${x}px, ${y}px)`
        const r = el.querySelector('[data-ring]')
        r.style.opacity = ring === null ? 0 : 1 - ring * 0.8
        r.style.transform = `scale(${ring === null ? 1 : 0.55 + ring * 0.7})`
      },
      [this.at.x, this.at.y, ring ?? null],
    )

  async frame(times = 1) {
    const file = join(this.dir, `${String(this.frames.length).padStart(5, '0')}.png`)
    await this.page.screenshot({ path: file, type: 'png' })
    this.frames.push([file, times])
  }

  hold = (seconds) => this.frame(Math.max(1, Math.round(seconds * FPS)))

  /** The pointer to the middle of an element (near its start, when it is wide). */
  async point(locator) {
    const b = await locator.boundingBox()
    if (!b) throw new Error(`nothing to point at: ${locator}`)
    const rtl = this.lang === 'he'
    const inset = Math.min(b.width / 2, 90)
    const to = { x: rtl ? b.x + b.width - inset : b.x + inset, y: b.y + Math.min(b.height / 2, 40) }
    const { w, h } = SIZES[this.size]
    if (to.x < 0 || to.y < 0 || to.x > w || to.y > h) throw new Error(`outside the window: ${locator} at ${to.x},${to.y}`)
    const from = this.at
    if (this.narrow) {
      this.at = to // a finger does not travel over the screen
      return
    }
    const n = Math.round(10 + Math.hypot(to.x - from.x, to.y - from.y) / 45)
    for (let i = 1; i <= n; i++) {
      const k = ease(i / n)
      this.at = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }
      await this.page.mouse.move(this.at.x, this.at.y)
      await this.place()
      await this.frame()
    }
  }

  async click(locator) {
    await this.point(locator)
    await this.hold(0.15)
    for (let i = 0; i < 4; i++) {
      await this.place(i / 8)
      await this.frame()
    }
    // a finger leaves nothing behind it to hover with
    if (this.narrow) await this.page.touchscreen.tap(this.at.x, this.at.y)
    else await this.page.mouse.click(this.at.x, this.at.y)
    await this.page.waitForTimeout(120)
    for (let i = 4; i <= 8; i++) {
      await this.place(i / 8)
      await this.frame()
    }
    await this.place()
  }

  async type(text) {
    for (const ch of text) {
      await this.page.keyboard.type(ch)
      await this.page.waitForTimeout(40)
      await this.frame(3)
    }
    await this.settle()
  }

  /** The page (or a box in it) scrolled evenly to a height. */
  async glide(read, write, to, seconds) {
    const from = await this.page.evaluate(read.fn, read.arg)
    const n = Math.max(2, Math.round(seconds * FPS))
    for (let i = 1; i <= n; i++) {
      await this.page.evaluate(write.fn, [write.arg, from + (to - from) * ease(i / n)])
      await this.frame()
    }
  }

  scrollPage = async (to, seconds) => {
    const most = await this.page.evaluate(() => document.documentElement.scrollHeight - innerHeight)
    return this.glide({ fn: () => scrollY }, { fn: ([, y]) => window.scrollTo({ top: y, behavior: 'instant' }) }, Math.max(0, Math.min(to, most)), seconds)
  }

  async scrollTo(selector, seconds, down = 0) {
    // under the bar that stays at the top, as a link to the element would leave it, or `down` the window
    const to = await this.page.locator(selector).first().evaluate((el, down) => {
      const bar = document.querySelector('.topbar').getBoundingClientRect().height + 12
      return scrollY + el.getBoundingClientRect().top - Math.max(bar, innerHeight * down, parseFloat(getComputedStyle(el).scrollMarginTop) || 0)
    }, down)
    await this.scrollPage(to, seconds)
  }

  scrollBy = async (by, seconds) => this.scrollPage((await this.page.evaluate(() => scrollY)) + by, seconds)

  /** Only as far as the element needs to be seen. */
  async scrollIntoWindow(locator) {
    const b = await locator.boundingBox()
    const { h } = SIZES[this.size]
    if (b.y < 60 || b.y + b.height > h - 40) await this.scrollBy(b.y - h / 2, 0.6)
  }

  /** A box scrolled inside the page, by a share of its own height. */
  async scrollIn(selector, share, seconds) {
    const to = await this.page.evaluate(([s, k]) => {
      const el = document.querySelector(s)
      return Math.min(el.scrollTop + el.clientHeight * k, el.scrollHeight - el.clientHeight)
    }, [selector, share])
    await this.glide(
      { fn: (s) => document.querySelector(s).scrollTop, arg: selector },
      { fn: ([s, y]) => document.querySelector(s).scrollTo({ top: y, behavior: 'instant' }), arg: selector },
      to,
      seconds,
    )
  }
}

async function record(browser, name, lang, size) {
  const window = size === 'wide' && (name === 'tree' || name === 'map') ? 'beside' : size
  const { w, h, scale } = SIZES[window]
  const dir = mkdtempSync(join(tmpdir(), 'bsim-clip-'))
  const context = await browser.newContext({
    viewport: { width: w, height: h },
    deviceScaleFactor: scale,
    hasTouch: size === 'narrow',
    isMobile: size === 'narrow',
    reducedMotion: 'reduce', // the motion is the recorder's own
    serviceWorkers: 'block',
  })
  try {
    await context.addInitScript((l) => {
      localStorage.setItem('bsim.locale', l)
      localStorage.setItem('bsim.theme', 'light')
      document.addEventListener('DOMContentLoaded', () => {
        const s = document.createElement('style')
        s.textContent = '*{scrollbar-width:none !important} ::-webkit-scrollbar{display:none !important}'
        document.head.append(s)
      })
    }, lang)
    // a tap leaves its verse lit, but a screenshot makes the browser look again for a pointer that
    // is not there, and the verse would go out
    if (size === 'narrow') await context.addInitScript(() => addEventListener('mouseout', (e) => e.stopImmediatePropagation(), true))
    const r = new Recorder(await context.newPage(), dir, lang, window)
    await CLIPS[name](r)
    const key = `${name}.${lang}.${size}`
    const concat = join(dir, 'frames.txt')
    writeFileSync(concat, r.frames.map(([f, n]) => `file '${f.replaceAll('\\', '/')}'\nduration ${n / FPS}\n`).join('') + `file '${r.frames.at(-1)[0].replaceAll('\\', '/')}'\n`)
    const even = `scale=${Math.round((w * scale) / 2) * 2}:${Math.round((h * scale) / 2) * 2}:out_color_matrix=bt709:out_range=tv:flags=lanczos,format=yuv420p`
    const video = join(out, `${key}.mp4`)
    await run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', concat, '-vf', `fps=${FPS},${even}`, '-t', String(r.now()), '-an', '-map_metadata', '-1',
      '-c:v', 'libx264', '-preset', 'veryslow', '-tune', 'animation', '-crf', String(CRF), '-profile:v', 'high', '-g', String(FPS * 5),
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', video]) // prettier-ignore
    await run('ffmpeg', ['-v', 'error', '-y', '-i', r.frames.at(r.poster ?? -1)[0], '-vf', `scale=${w}:-2`, '-c:v', 'libwebp', '-quality', '72', join(out, `${key}.webp`)])
    console.log(`${key}  ${r.now().toFixed(1)} s  ${Math.round(statSync(video).size / 1024)} KB  steps ${r.steps.join(' ')}`)
    return [key, r.steps]
  } catch (e) {
    throw new Error(`${name}.${lang}.${size}: ${e.message}`)
  } finally {
    await context.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

mkdirSync(out, { recursive: true })
const todo = list(flags.only, Object.keys(CLIPS)).flatMap((n) => list(flags.langs, ['he', 'en']).flatMap((l) => list(flags.sizes, ['wide', 'narrow']).map((s) => [n, l, s])))
const times = existsSync(join(out, 'clips.json')) ? JSON.parse(readFileSync(join(out, 'clips.json'), 'utf8')) : {}
const browser = await chromium.launch({ channel: process.env.CI ? undefined : 'msedge' })
let failed = 0
await Promise.all(
  Array.from({ length: Number(flags.jobs ?? 4) }, async () => {
    for (let job = todo.shift(); job; job = todo.shift()) {
      try {
        const [key, steps] = await record(browser, ...job)
        times[key] = steps
      } catch (e) {
        failed++
        console.error(`FAILED ${e.message}`)
      }
    }
  }),
)
await browser.close()
writeFileSync(join(out, 'clips.json'), `{\n${Object.keys(times).sort().map((k) => `  ${JSON.stringify(k)}: ${JSON.stringify(times[k]).replaceAll(',', ', ')}`).join(',\n')}\n}\n`)
process.exitCode = failed ? 1 : 0
