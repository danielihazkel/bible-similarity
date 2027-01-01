import { passagePath, refOf } from './address'

/** A passage's page (`/psalms/14/1`), and the same passage in the reader (`/read/psalms/14`). */
export const unitLink = (id: string, search = '') => `${passagePath('unit', id)}${search}`

export const readLink = (id: string, search = '') => `${passagePath('read', id)}${search}`

/** A unit's neighbourhood graph (§11.1, D149), with its settings (k, hops, off) if any. */
export const neighbourhoodLink = (id: string, params?: URLSearchParams) => {
  const q = params?.toString()
  return `${passagePath('neighbourhood', id)}${q ? `?${q}` : ''}`
}

export const lemmaLink = (lemma: string) => `/lemma/${encodeURIComponent(lemma)}`
export const rootLink = (root: string) => `/root/${encodeURIComponent(root)}`

export const compareLink = (a: string, b: string) =>
  `/compare?a=${encodeURIComponent(refOf(a))}&b=${encodeURIComponent(refOf(b))}`

export const nameLink = (lemma: string) => `/names?e=${encodeURIComponent(lemma)}`

export const domainLink = (code: string) => `/domains/${encodeURIComponent(code)}`

export const sequenceLink = (id: number) => `/sequences/${id}`

export const placeLink = (id: number) => `/places?p=${id}`

export const personLink = (id: number | string) => `/genealogy?p=${id}`
