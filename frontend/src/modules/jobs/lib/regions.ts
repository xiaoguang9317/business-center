import { t } from '@/modules/jobs/i18n'
import type { Region } from '@/modules/jobs/types'

export const REGIONS: Region[] = ['US', 'EU', 'ASIA', 'LATAM']

export const isRegion = (s: string | null | undefined): s is Region => !!s && (REGIONS as string[]).includes(s)

/** "US", "Asia" (美国, 亚洲); "" → "No region". */
export const regionLabel = (r: string) => (isRegion(r) ? t(`region.${r}`) : t('region.none'))
