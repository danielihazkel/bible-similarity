import { Link, Navigate, useLocation } from 'react-router'
import { useResolve } from '../api/hooks'
import { ErrorBox, Loading } from '../components/Status'
import { useT } from '../context/localeContext'
import { passagePath, type View } from '../lib/address'
import { BROWSE } from '../lib/nav'

/** What a path asks for when it is read as a reference (`/ps/14/1`, `/read/תהילים/יד`). */
function referenceIn(pathname: string): { view: View; q: string } | undefined {
  let parts: string[]
  try {
    parts = pathname.split('/').filter(Boolean).map(decodeURIComponent)
  } catch {
    return undefined // a malformed escape
  }
  const view = parts[0] === 'read' || parts[0] === 'neighbourhood' ? parts[0] : 'unit'
  if (view !== 'unit') parts.shift()
  if (parts.length < 2 || parts.length > 3) return undefined
  return { view, q: parts.map((p) => p.replaceAll('-', ' ')).join(' ') }
}

/** An address that is no page of the site. One that names a passage in another way (a short or a
 * Hebrew book name) is sent on, as the server does for a page it is asked for. */
export function NotFoundPage() {
  const m = useT()
  const { pathname, search } = useLocation()
  const ref = referenceIn(pathname)
  const found = useResolve(ref?.q ?? '')
  if (ref && found.isPending) return <Loading />
  if (ref && found.error) return <ErrorBox error={found.error} />
  const unit = ref && found.data?.unit
  if (unit) return <Navigate replace to={passagePath(ref.view, unit.unit_id) + search} />
  return (
    <p className="status">
      {m.site.notFound} <Link to={BROWSE}>{m.site.backToBooks}</Link>.
    </p>
  )
}
