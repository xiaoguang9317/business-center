import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

/**
 * A boolean kept in the URL (`?name=1`), e.g. "create dialog open". Links and
 * the command palette can open it, and it survives reloads.
 */
export function useSearchFlag(name: string): [boolean, (on: boolean) => void] {
  const [params, setParams] = useSearchParams()
  const set = useCallback(
    (on: boolean) =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          if (on) next.set(name, '1')
          else next.delete(name)
          return next
        },
        { replace: true },
      ),
    [setParams, name],
  )
  return [params.get(name) === '1', set]
}
