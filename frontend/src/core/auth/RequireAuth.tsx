import { Navigate, Outlet, useLocation } from 'react-router'
import { Spinner } from '@/ui/Button'
import { useAuth } from '@/core/auth/useAuth'

/** Gate for authenticated routes; sends anonymous users to /login. */
export function RequireAuth() {
  const auth = useAuth()
  const location = useLocation()
  if (auth.status === 'loading') {
    return (
      <div className="grid h-screen place-items-center text-muted">
        <Spinner />
      </div>
    )
  }
  if (auth.status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return <Outlet />
}
