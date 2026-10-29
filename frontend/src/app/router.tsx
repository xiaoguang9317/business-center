import { createBrowserRouter } from 'react-router'
import { RequireAuth } from '@/core/auth/RequireAuth'
import { t } from '@/core/i18n/strings'
import { AppShell } from '@/core/layout/AppShell'
import { crumb } from '@/core/module'
import { HomePage } from '@/modules/home/HomePage'
import { ErrorPage } from './ErrorPage'
import { LegalPage } from './legal/LegalPage'
import { MODULES } from './modules'
import { NotFoundPage } from './NotFoundPage'

/** Routes are assembled from the installed modules (see ./modules.ts). */
export const router = createBrowserRouter([
  {
    // catches render errors anywhere below and shows a friendly page
    errorElement: <ErrorPage />,
    children: [
      ...MODULES.flatMap((m) => m.publicRoutes ?? []),
      // public, for Google's OAuth verification
      { path: '/privacy', element: <LegalPage doc="privacy" /> },
      { path: '/terms', element: <LegalPage doc="terms" /> },
      {
        element: <RequireAuth />,
        children: [
          {
            element: <AppShell />,
            children: [
              { index: true, element: <HomePage /> },
              ...MODULES.flatMap((m) => m.routes ?? []),
              { path: '*', handle: crumb(() => t('crumb.notFound')), element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
])
