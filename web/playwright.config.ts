import { defineConfig, devices } from '@playwright/test'

// End-to-end tests of the built viewer (`npm run build` first) against a live API, in two setups:
// - `npm run e2e`: smoke.spec.ts against the real `bsim serve` (the real results DB, so it needs
//   the pipeline's artifacts);
// - `npm run e2e:fixture` (CI; playwright.fixture.config.ts): fixture.spec.ts against
//   `bsim fixture-serve`, the tiny synthetic DB of `bsim.fixture` (no data, no model).
//   Its third project, `touch`, is a phone under a finger and runs touch.spec.ts alone.
// Locally both run in the installed Microsoft Edge (no browser download); CI uses Playwright's
// own Chromium (`npx playwright install chromium`).
export const PUBLIC_PORT = 8779

/** A browser whose viewer chose English: the tests read the English strings, and set Hebrew where
 * they test it. A test of the default (Hebrew) starts from an empty `storageState`. */
export const englishAt = (...origins: string[]) => ({
  cookies: [],
  origins: origins.map((origin) => ({ origin, localStorage: [{ name: 'bsim.locale', value: 'en' }] })),
})

export function e2eConfig(fixture: boolean) {
  const port = fixture ? 8778 : 8777
  const channel = process.env.CI ? undefined : 'msedge'
  return defineConfig({
    testDir: 'e2e',
    // public.spec.ts: the fixture as a public read-only server serves it (DEPLOY.md), on PUBLIC_PORT
    testMatch: fixture ? /(fixture|public)\.spec\.ts$/ : 'smoke.spec.ts',
    timeout: 30_000,
    expect: { timeout: 10_000 },
    // the fixture's tests are independent (its two writers run on desktop only, on separate
    // stores), so they spread over the workers; CI also shards them over runners (`--shard`)
    fullyParallel: fixture,
    retries: process.env.CI ? 1 : 0,
    reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
    use: {
      baseURL: `http://127.0.0.1:${port}`,
      channel,
      trace: 'retain-on-failure',
      storageState: englishAt(`http://127.0.0.1:${port}`, `http://127.0.0.1:${PUBLIC_PORT}`),
      // the offline app's service worker would answer /api from its cache; only the tests of
      // the offline app itself let it run (`test.use({ serviceWorkers: 'allow' })`)
      serviceWorkers: 'block',
    },
    projects: [
      { name: 'desktop', use: { ...devices[channel ? 'Desktop Edge' : 'Desktop Chrome'], channel } },
      { name: 'phone', use: { viewport: { width: 390, height: 800 }, isMobile: false, channel } },
      // a phone under a finger (M182): touch and no hover, a coarse pointer. It runs its own file,
      // the rules of a touch screen on every route (touch.spec.ts), on the fixture.
      ...(fixture
        ? [
            {
              name: 'touch',
              testMatch: /touch\.spec\.ts$/,
              use: { viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, channel },
            },
          ]
        : []),
    ],
    webServer: [
      {
        command: fixture ? `uv run bsim fixture-serve --port ${port}` : `uv run bsim serve --port ${port}`,
        cwd: '..',
        url: `http://127.0.0.1:${port}/api/books`,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
      },
      ...(fixture
        ? [
            {
              command: `uv run bsim fixture-serve --public --port ${PUBLIC_PORT}`,
              cwd: '..',
              url: `http://127.0.0.1:${PUBLIC_PORT}/api/books`,
              reuseExistingServer: !process.env.CI,
              timeout: 180_000,
            },
          ]
        : []),
    ],
  })
}

export default e2eConfig(false)
