import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Check } from 'lucide-react'
import { PageHeader } from '@/core/layout/PageHeader'
import { Button } from '@/ui/Button'
import { Card, CardHeader, CodeBox, EmptyState, Skeleton } from '@/ui/display'
import { publicKeyQuery } from '@/modules/licensing/api/keys'

const STEPS = [
  ['Claims', 'License id, product code, payload, customer, features, issue & expiry time and key id, serialized as JSON.'],
  ['Ed25519 signature', 'The server signs the claims bytes with its private key → 64-byte signature.'],
  ['Fingerprint', 'SHA-256(signature), first 10 bytes (80 bits).'],
  ['License key', 'Encoded in Crockford base32 (no I, L, O, U) → 16 characters, grouped by 4.'],
  ['Verification', "The server finds the license by key, checks the payload, verifies the signature with the public key, and confirms the key is that signature's fingerprint — then checks revocation and expiry."],
]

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
  const curl = `curl -X POST ${window.location.origin}/api/verify \\
  -H "Content-Type: application/json" \\
  -d '{"payload":"ABCD-1234-EFGH-5678","license_key":"XXXX-XXXX-XXXX-XXXX","product":"YOUR-CODE"}'`

  return (
    <>
      <PageHeader title="Signing key" subtitle="The Ed25519 public key that verifies every license this server issues." />
      {error && !k ? (
        <Card><EmptyState icon={AlertTriangle} title="Could not load the public key" action={<Button onClick={() => refetch()}>Retry</Button>}>{error.message}</EmptyState></Card>
      ) : (
        <div className="keys">
          <Card>
            <CardHeader
              title="Public key"
              subtitle="Safe to embed in your application"
              action={k && <span className="pill active"><Check />kid {k.kid}</span>}
            />
            <div className="card-body flex flex-col gap-4">
              {k ? (
                <>
                  <div><div className="section-title">Base64 (32 bytes)</div><CodeBox text={k.public_key} label="Public key" wrap /></div>
                  <div><div className="section-title">Hex</div><CodeBox text={k.hex} label="Hex key" wrap /></div>
                  <div><div className="section-title">PEM (SPKI)</div><CodeBox text={k.pem.trim()} label="PEM key" /></div>
                </>
              ) : (
                <><Skeleton className="h-10!" /><Skeleton className="h-10!" /><Skeleton className="h-20!" /></>
              )}
              <p className="text-[12.5px] text-muted">
                The private key never leaves the server. It&apos;s loaded from <span className="mono">SIGNING_KEY</span> or{' '}
                <span className="mono">SIGNING_KEY_FILE</span> — back it up.
              </p>
            </div>
          </Card>

          <Card>
            <CardHeader title="How a key is made" subtitle="From claims to XXXX-XXXX-XXXX-XXXX" />
            <div className="card-body flow">
              {STEPS.map(([title, text], i) => (
                <div key={title} className="step">
                  <span className="num">{i + 1}</span>
                  <div><b>{title}</b><p>{text}</p></div>
                </div>
              ))}
            </div>
          </Card>

          <Card className="col-span-full">
            <CardHeader title="Integrate" subtitle="Online check via the API, or offline with the activation token" />
            <div className="card-body keys pt-4!">
              <div><div className="section-title">Online — public verify endpoint</div><CodeBox text={curl} label="curl command" /></div>
              <div><div className="section-title">Offline — Go</div><CodeBox text={goSnippet(k?.public_key ?? '<public key>')} label="Go snippet" /></div>
            </div>
          </Card>
        </div>
      )}
    </>
  )
}
