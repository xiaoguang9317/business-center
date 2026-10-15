import { useQuery } from '@tanstack/react-query'
import { useState, type CSSProperties } from 'react'
import { cn } from '@/core/lib/cn'
import { PERSON_SLOTS, personColor } from '@/core/lib/palette'
import { useToast } from '@/core/toast/useToast'
import { Field, Switch } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { categoriesQuery, useSaveCategory } from '@/modules/time/api'
import { useT } from '@/modules/time/i18n'
import { ICONS, ICON_KEYS } from '@/modules/time/lib/icons'
import type { Category } from '@/modules/time/types'

const GOAL_PRESETS = [0, 15, 30, 45, 60, 90, 120, 180, 240]

/** Create or edit a category: name, icon, color, daily goal, archived. */
export function CategoryForm({ category: c, onClose }: { category?: Category; onClose: () => void }) {
  const t = useT()
  const toast = useToast()
  const save = useSaveCategory()
  const all = useQuery(categoriesQuery)
  const used = new Set((all.data ?? []).map((x) => x.color))
  const [name, setName] = useState(c?.name ?? '')
  const [icon, setIcon] = useState(c?.icon ?? 'clock')
  const [color, setColor] = useState(c?.color ?? (Array.from({ length: PERSON_SLOTS }, (_, i) => i).find((i) => !used.has(i)) ?? 0))
  const [hours, setHours] = useState(String(Math.floor((c?.daily_goal_minutes ?? 60) / 60)))
  const [minutes, setMinutes] = useState(String((c?.daily_goal_minutes ?? 60) % 60))
  const [archived, setArchived] = useState(c?.archived ?? false)
  const [touched, setTouched] = useState(false)

  const goal = Math.min(24 * 60, Math.max(0, (Number(hours) || 0) * 60 + (Number(minutes) || 0)))
  const setGoal = (m: number) => {
    setHours(String(Math.floor(m / 60)))
    setMinutes(String(m % 60))
  }

  return (
    <Modal
      title={c ? t('cat.editTitle', { name: c.name }) : t('cat.newTitle')}
      confirmLabel={c ? t('common.save') : t('common.add')}
      onClose={onClose}
      onConfirm={async () => {
        setTouched(true)
        if (!name.trim()) return false
        await save.mutateAsync({ id: c?.id, name: name.trim(), icon, color, daily_goal_minutes: goal, archived })
        toast(c ? t('cat.saved') : t('cat.created'))
      }}
    >
      <Field label={t('cat.name')} htmlFor="tm-cat-name" error={touched && !name.trim() ? t('cat.nameRequired') : null}>
        <input id="tm-cat-name" className="input" maxLength={60} placeholder={t('cat.namePh')} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>

      <Field label={t('cat.icon')}>
        <div className="tm-icons" role="radiogroup" aria-label={t('cat.icon')} style={{ '--c': personColor(color) } as CSSProperties}>
          {ICON_KEYS.map((k) => {
            const Icon = ICONS[k]
            return (
              <button key={k} type="button" role="radio" aria-checked={icon === k} aria-label={k} title={k} className={cn('tm-icon-opt', icon === k && 'on')} onClick={() => setIcon(k)}>
                <Icon size={17} />
              </button>
            )
          })}
        </div>
      </Field>

      <Field label={t('cat.color')}>
        <div className="swatches" role="radiogroup" aria-label={t('cat.color')}>
          {Array.from({ length: PERSON_SLOTS }, (_, i) => (
            <button
              key={i}
              type="button"
              className="swatch"
              role="radio"
              aria-checked={color === i}
              aria-pressed={color === i}
              aria-label={t('cat.colorN', { n: i + 1 })}
              style={{ '--c': personColor(i) } as CSSProperties}
              onClick={() => setColor(i)}
            />
          ))}
        </div>
      </Field>

      <Field label={t('cat.goal')} hint={t('cat.goalHint')}>
        <div className="tm-goal-row">
          <label className="tm-num">
            <input className="input" type="number" min={0} max={24} inputMode="numeric" aria-label={t('cat.hours')} value={hours} onChange={(e) => setHours(e.target.value)} />
            <span>{t('cat.h')}</span>
          </label>
          <label className="tm-num">
            <input className="input" type="number" min={0} max={59} step={5} inputMode="numeric" aria-label={t('cat.minutes')} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            <span>{t('cat.m')}</span>
          </label>
        </div>
        <div className="tm-presets">
          {GOAL_PRESETS.map((m) => (
            <button key={m} type="button" className={cn('tm-preset', goal === m && 'on')} onClick={() => setGoal(m)}>
              {m === 0 ? t('cat.noGoal') : m < 60 ? t('dur.m', { m }) : m % 60 ? t('dur.hm', { h: Math.floor(m / 60), m: m % 60 }) : t('dur.h', { h: m / 60 })}
            </button>
          ))}
        </div>
      </Field>

      {c && (
        <div className="tm-switch-row">
          <span>
            <b>{t('cat.archived')}</b>
            <span>{t('cat.archivedHint')}</span>
          </span>
          <Switch checked={archived} onChange={setArchived} label={t('cat.archived')} />
        </div>
      )}
    </Modal>
  )
}
