import { localizeServerError } from '@/core/i18n/serverErrors'
import { nf } from '@/core/lib/format'
import { useToast } from '@/core/toast/useToast'
import { useSync } from '@/modules/jobs/api'
import { useT } from '@/modules/jobs/i18n'

/** A full sync (all profiles, or one) that reports the outcome in a toast. */
export function useRunSync() {
  const sync = useSync()
  const toast = useToast()
  const t = useT()
  const run = (profileId?: string) =>
    sync.mutate(
      { profile_id: profileId },
      {
        onSuccess: (r) => {
          const errors = r.errors ?? []
          const added = r.added ? t('sync.added', { count: r.added, n: nf.format(r.added) }) : t('sync.none')
          if (!errors.length) return toast(added)
          const failed = t('sync.failed', { count: errors.length, message: `${errors[0].email}: ${localizeServerError(errors[0].message)}` })
          toast(`${added} · ${failed}`, 'err')
        },
        onError: (e) => toast(e.message, 'err'),
      },
    )
  return {
    run,
    pending: sync.isPending,
    /** the profile being synced ("" = all), while a sync runs */
    target: sync.isPending ? (sync.variables?.profile_id ?? '') : null,
  }
}
