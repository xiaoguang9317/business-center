import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router'
import { ApiError } from '@/core/api/client'
import { AuthProvider } from '@/core/auth/AuthProvider'
import { ThemeProvider } from '@/core/theme/ThemeProvider'
import { ToastProvider } from '@/core/toast/ToastProvider'
import { MODULES } from '@/app/modules'
import { router } from '@/app/router'
import { useLocale } from '@/core/i18n/locale'
import { ModulesContext } from '@/core/module'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      // don't retry client errors (401/404/…); retry network blips once
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 1,
    },
  },
})

export function App() {
  // re-mount the pages on a language switch so every text is re-read
  const locale = useLocale()
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <ModulesContext.Provider value={MODULES}>
              <RouterProvider key={locale} router={router} />
            </ModulesContext.Provider>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
