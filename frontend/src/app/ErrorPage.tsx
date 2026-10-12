import { AlertTriangle, Home, RotateCw } from 'lucide-react'
import { isRouteErrorResponse, useRouteError } from 'react-router'
import { Button } from '@/ui/Button'

/** Shown when a page throws while rendering, instead of the router's raw error screen. */
export function ErrorPage() {
  const error = useRouteError()
  const message = isRouteErrorResponse(error)
    ? `${error.status} ${error.statusText}`
    : error instanceof Error
      ? error.message
      : 'Unknown error'

  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="card w-full max-w-[480px] p-8 text-center">
        <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-bad-soft text-bad">
          <AlertTriangle size={26} />
        </div>
        <h1 className="text-xl">Something went wrong</h1>
        <p className="mt-2 text-text-2">
          This page hit an unexpected error. If you just updated the app, make sure the backend server was restarted too.
        </p>
        <pre className="mt-4 overflow-x-auto rounded-lg border border-border bg-surface-2 p-3 text-left font-mono text-xs text-muted">{message}</pre>
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={() => window.location.assign('/')}><Home size={15} /> Go home</Button>
          <Button variant="primary" onClick={() => window.location.reload()}><RotateCw size={15} /> Reload</Button>
        </div>
      </div>
    </div>
  )
}
