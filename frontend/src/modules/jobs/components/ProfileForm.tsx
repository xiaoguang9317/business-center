import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useCan } from '@/core/auth/useAuth'
import { PERSON_SLOTS, personColor } from '@/core/lib/palette'
import { useToast } from '@/core/toast/useToast'
import { Skeleton } from '@/ui/display'
import { CheckCard, Field, Segmented } from '@/ui/inputs'
import { Modal } from '@/ui/Overlay'
import { ProviderMark } from '@/modules/calls/components/ProviderMark'
import { P as CallsP } from '@/modules/calls/permissions'
import { mailboxesQuery, profilesQuery, useSaveProfile } from '@/modules/jobs/api'
import { useT } from '@/modules/jobs/i18n'
import { REGIONS, isRegion, regionLabel } from '@/modules/jobs/lib/regions'
import type { Profile, Region } from '@/modules/jobs/types'
import { PhotoPicker } from '@/ui/PhotoPicker'
import { api } from '@/core/api/client'

/** Create or edit a profile, its color and its mailboxes (jobs.manage). */
export function ProfileForm({ profile: p, onClose }: { profile?: Profile; onClose: () => void }) {
  const t = useT()
  const toast = useToast()
  const can = useCan()
  const save = useSaveProfile()
  const boxes = useQuery(mailboxesQuery)
  const profiles = useQuery(profilesQuery)
  const [name, setName] = useState(p?.full_name ?? '')
  const [location, setLocation] = useState<Region | ''>(isRegion(p?.location) ? p.location : '')
  const [role, setRole] = useState(p?.role ?? '')
  const [notes, setNotes] = useState(p?.notes ?? '')
  // a new profile gets the first color no one uses yet
  const [color, setColor] = useState<number | undefined>(p?.color)
  const [picked, setPicked] = useState<string[]>(p?.mailboxes.map((m) => m.id) ?? [])
  const [touched, setTouched] = useState(false)
  const qc = useQueryClient()
  const [photo, setPhoto] = useState(p?.photo_id ?? null)
  const [pendingPhoto, setPendingPhoto] = useState<File | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const savePhoto = async (run: () => Promise<Profile>) => {
    setPhotoBusy(true)
    try {
      setPhoto((await run()).photo_id)
      await qc.invalidateQueries({ queryKey: ['jobs'] })
    } finally {
      setPhotoBusy(false)
    }
  }

  const used = new Set((profiles.data ?? []).map((x) => x.color))
  const suggested = Array.from({ length: PERSON_SLOTS }, (_, i) => i).find((i) => !used.has(i)) ?? (profiles.data?.length ?? 0) % PERSON_SLOTS
  const shownColor = color ?? suggested
  const ownerName = (id: string) => profiles.data?.find((x) => x.id === id)?.full_name
  const mailLink = (c: ReactNode) => (can(CallsP.Mail, CallsP.Connections) ? <Link to="/calls/mail" onClick={onClose}>{c}</Link> : <b>{c}</b>)

  return (
    <Modal
      title={p ? t('pf.editTitle', { name: p.full_name }) : t('pf.newTitle')}
      confirmLabel={p ? t('common.save') : t('common.add')}
      onClose={onClose}
      onConfirm={async () => {
        setTouched(true)
        if (!name.trim() || !location) return false
        const saved = await save.mutateAsync({
          id: p?.id,
          full_name: name.trim(),
          location,
          role: role.trim(),
          notes: notes.trim(),
          color: shownColor,
          mailbox_ids: picked,
        })
        // a photo picked for a new profile goes up once the profile exists
        if (!p && pendingPhoto) {
          await api<Profile>(`/api/jobs/profiles/${saved.id}/photo`, { method: 'PUT', body: pendingPhoto }).catch((e: Error) => toast(e.message, 'err'))
          await qc.invalidateQueries({ queryKey: ['jobs'] })
        }
        toast(p ? t('pf.saved') : t('pf.created'))
      }}
    >
      <Field label={t('pf.photo')}>
        <PhotoPicker
          name={name || '?'}
          photoId={photo}
          pending={pendingPhoto}
          busy={photoBusy}
          onPick={(file) =>
            p ? savePhoto(() => api<Profile>(`/api/jobs/profiles/${p.id}/photo`, { method: 'PUT', body: file })) : setPendingPhoto(file)
          }
          onRemove={() => (p ? savePhoto(() => api<Profile>(`/api/jobs/profiles/${p.id}/photo`, { method: 'DELETE' })) : setPendingPhoto(null))}
        />
      </Field>
      <Field label={t('pf.fullName')} htmlFor="jp-name" error={touched && !name.trim() ? t('pf.nameRequired') : null}>
        <input id="jp-name" className="input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="row-2">
        <Field label={<>{t('pf.role')} <span className="muted font-normal">{t('common.optional')}</span></>} htmlFor="jp-role">
          <input id="jp-role" className="input" maxLength={120} placeholder={t('pf.rolePh')} value={role} onChange={(e) => setRole(e.target.value)} />
        </Field>
        <Field label={t('pf.location')} error={touched && !location ? t('pf.locationRequired') : null}>
          <Segmented<Region | ''>
            label={t('pf.location')}
            className="jseg-full"
            options={REGIONS.map((r) => ({ value: r, label: regionLabel(r) }))}
            value={location}
            onChange={setLocation}
          />
        </Field>
      </div>
      <Field label={t('pf.color')}>
        <div className="swatches" role="radiogroup" aria-label={t('pf.color')}>
          {Array.from({ length: PERSON_SLOTS }, (_, i) => {
            const label = t(`color.${i as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7}`)
            return (
              <button
                key={i}
                type="button"
                className="swatch"
                role="radio"
                aria-checked={shownColor === i}
                aria-pressed={shownColor === i}
                aria-label={label}
                title={label}
                style={{ '--c': personColor(i) } as CSSProperties}
                onClick={() => setColor(i)}
              />
            )
          })}
        </div>
      </Field>
      <Field label={t('pf.mailboxes')} hint={boxes.data?.length ? t.rich('pf.mailboxesHint', { a: mailLink }) : undefined}>
        {!boxes.data ? (
          boxes.error ? <span className="text-[13px] text-bad">{boxes.error.message}</span> : <Skeleton className="h-12!" />
        ) : !boxes.data.length ? (
          <p className="m-0 text-[13px] text-2">{t.rich('pf.noBoxes', { a: mailLink })}</p>
        ) : (
          <div className="jbox-list">
            {boxes.data.map((b) => {
              const otherOwner = b.profile_id && b.profile_id !== p?.id ? b.profile_id : ''
              const owner = otherOwner ? ownerName(otherOwner) : undefined
              const on = picked.includes(b.id)
              return (
                <CheckCard
                  key={b.id}
                  checked={on}
                  disabled={!!otherOwner}
                  onChange={(v) => setPicked((prev) => (v ? [...prev, b.id] : prev.filter((x) => x !== b.id)))}
                  title={<span className="jbox-title"><ProviderMark provider={b.provider} size={15} /><span className="truncate">{b.email}</span></span>}
                  description={
                    <>
                      {b.person}
                      {b.status === 'error' && <span className="text-bad"> · {t('pf.boxError')}</span>}
                      {otherOwner && <> · {owner ? t('pf.ownedBy', { name: owner }) : t('pf.ownedOther')}</>}
                    </>
                  }
                />
              )
            })}
          </div>
        )}
      </Field>
      <Field label={<>{t('pf.notes')} <span className="muted font-normal">{t('common.optional')}</span></>} htmlFor="jp-notes">
        <textarea id="jp-notes" className="textarea" rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
    </Modal>
  )
}
