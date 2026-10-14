import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Image, ImageOff, Paperclip } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/ui/Button'
import { EmptyState, Skeleton } from '@/ui/display'
import { mailMessageQuery } from '@/modules/calls/api'
import { fmtIn } from '@/modules/calls/lib/tz'
import { useTzSettings } from '@/modules/calls/lib/tzSettings'
import { useT } from '@/modules/calls/i18n'

/**
 * Builds the sandboxed document for an HTML email. Scripts never run (the
 * iframe has no allow-scripts) and remote images stay blocked unless the
 * reader opts in — they can be used to track that an email was opened.
 */
function emailDocument(html: string, showImages: boolean) {
  const img = showImages ? 'data: https: http:' : 'data:'
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${img}; style-src 'unsafe-inline'; font-src data:">
<base target="_blank">
<style>body{margin:16px;font:14px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#111;background:#fff;word-wrap:break-word}img{max-width:100%;height:auto}</style>
</head><body>${html}</body></html>`
}

/** Shows one email (read-only). */
export function MailReader({ connectionId, messageId }: { connectionId: string; messageId: string }) {
  const t = useT()
  const tz = useTzSettings().primary
  const msg = useQuery(mailMessageQuery(connectionId, messageId))
  const [showImages, setShowImages] = useState(false)
  const [asText, setAsText] = useState(false)

  if (msg.error) return <EmptyState icon={AlertTriangle} title={t('mail.openFailed')}>{msg.error.message}</EmptyState>
  if (!msg.data) {
    return <div className="flex flex-col gap-3 p-5"><Skeleton className="h-6! w-2/3" /><Skeleton className="w-1/2" /><Skeleton className="h-40!" /></div>
  }
  const m = msg.data
  const hasHTML = !!m.html
  const html = hasHTML && !asText
  const blockedImages = html && /<img\b[^>]*\bsrc=["']?https?:/i.test(m.html)

  return (
    <div className="mail-reader">
      <div className="mail-head">
        <h2>{m.subject || t('common.noSubject')}</h2>
        <dl>
          <dt>{t('mail.from')}</dt><dd>{m.from}</dd>
          <dt>{t('mail.to')}</dt><dd>{m.to || '—'}</dd>
          {m.cc && <><dt>{t('mail.cc')}</dt><dd>{m.cc}</dd></>}
          <dt>{t('common.date')}</dt><dd>{fmtIn(new Date(m.date), tz, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</dd>
        </dl>
        {m.attachment_names.length > 0 && (
          <div className="mail-attach">
            {m.attachment_names.map((a, i) => <span key={i} className="chip"><Paperclip size={12} /> {a}</span>)}
          </div>
        )}
        <div className="mail-tools">
          {hasHTML && m.text && <Button size="sm" variant="ghost" onClick={() => setAsText((v) => !v)}>{asText ? t('mail.showFormatted') : t('mail.showPlain')}</Button>}
          {blockedImages && (
            <Button size="sm" variant="ghost" onClick={() => setShowImages((v) => !v)}>
              {showImages ? <><ImageOff size={14} /> {t('mail.hideImages')}</> : <><Image size={14} /> {t('mail.showImages')}</>}
            </Button>
          )}
          <span className="text-[12px] text-muted">{t('mail.readOnly')}</span>
        </div>
      </div>
      {html ? (
        <iframe
          key={showImages ? 'img' : 'noimg'}
          className="mail-frame"
          title={m.subject || t('mail.frameTitle')}
          sandbox="allow-popups allow-popups-to-escape-sandbox"
          srcDoc={emailDocument(m.html, showImages)}
        />
      ) : (
        <pre className="mail-text">{m.text || t('mail.empty')}</pre>
      )}
    </div>
  )
}
