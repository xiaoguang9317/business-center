import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Check } from 'lucide-react'
import { PageHeader } from '@/core/layout/PageHeader'
import { Button } from '@/ui/Button'
import { Card, CardHeader, CodeBox, EmptyState, Skeleton } from '@/ui/display'
import { publicKeyQuery } from '@/modules/licensing/api/keys'
import { useT } from '@/modules/licensing/i18n'

const STEPS = [1, 2, 3, 4, 5] as const

function goSnippet(publicKey: string) {
  return `pub, _ := base64.StdEncoding.DecodeString("${publicKey}")

// token = "<claims>.<signature>" (both base64url, no padding)
parts := strings.SplitN(token, ".", 2)
msg, _ := base64.RawURLEncoding.DecodeString(parts[0])
sig, _ := base64.RawURLEncoding.DecodeString(parts[1])
if !ed25519.Verify(ed25519.PublicKey(pub), msg, sig) {
    return errors.New("license signature is invalid")
}

var c struct {
    Payload  string   \`json:"pl"\`  // 16 chars, no dashes
    Product  string   \`json:"prd"\`
    Features []string \`json:"ftr"\`
    Expires  int64    \`json:"exp"\` // unix seconds, 0 = perpetual
}
json.Unmarshal(msg, &c)
// then: c.Product == "YOUR-CODE" && c.Payload == this machine's payload
//       && (c.Expires == 0 || now < c.Expires)`
}

export function SigningKeyPage() {
  const { data: k, error, refetch } = useQuery(publicKeyQuery)
  const t = useT()
  const curl = `curl -X POST ${window.location.origin}/api/verify \\
  -H "Content-Type: application/json" \\
  -d '{"payload":"ABCD-1234-EFGH-5678","license_key":"XXXX-XXXX-XXXX-XXXX","product":"YOUR-CODE"}'`

  return (
    <>
      <PageHeader title={t('nav.signingKey')} subtitle={t('sk.subtitle')} />
      {error && !k ? (
        <Card><EmptyState icon={AlertTriangle} title={t('sk.loadError')} action={<Button onClick={() => refetch()}>{t('common.retry')}</Button>}>{error.message}</EmptyState></Card>
      ) : (
        <div className="keys">
          <Card>
            <CardHeader
              title={t('sk.publicKey')}
              subtitle={t('sk.safe')}
              action={k && <span className="pill active"><Check />kid {k.kid}</span>}
            />
            <div className="card-body flex flex-col gap-4">
              {k ? (
                <>
                  <div><div className="section-title">{t('sk.base64')}</div><CodeBox text={k.public_key} label={t('sk.publicKey')} wrap /></div>
                  <div><div className="section-title">{t('sk.hex')}</div><CodeBox text={k.hex} label={t('sk.hexLabel')} wrap /></div>
                  <div><div className="section-title">PEM (SPKI)</div><CodeBox text={k.pem.trim()} label={t('sk.pemLabel')} /></div>
                </>
              ) : (
                <><Skeleton className="h-10!" /><Skeleton className="h-10!" /><Skeleton className="h-20!" /></>
              )}
              <p className="text-[12.5px] text-muted">
                {t.rich('sk.private', { c: (c) => <span className="mono">{c}</span> })}
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader title={t('sk.howTitle')} subtitle={t('sk.howSubtitle')} />
            <div className="card-body flow">
              {STEPS.map((n) => (
                <div key={n} className="step">
                  <span className="num">{n}</span>
                  <div><b>{t(`sk.step${n}.title`)}</b><p>{t(`sk.step${n}.text`)}</p></div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="col-span-full">
            <CardHeader title={t('sk.integrate')} subtitle={t('sk.integrateSubtitle')} />
            <div className="card-body keys pt-4!">
              <div><div className="section-title">{t('sk.online')}</div><CodeBox text={curl} label={t('sk.curlLabel')} /></div>
              <div><div className="section-title">{t('sk.offline')}</div><CodeBox text={goSnippet(k?.public_key ?? '<public key>')} label={t('sk.goLabel')} /></div>
            </div>
          </Card>
        </div>
      )}
    </>
  )
}
