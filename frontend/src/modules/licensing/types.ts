// Licensing module API shapes (backend/internal/modules/licensing).

export type Product = {
  id: string
  name: string
  code: string
  description: string
  created_at: string
  license_count: number
  active_count: number
}

export type LicenseState = 'active' | 'expired' | 'revoked'

export type License = {
  id: string
  product_id: string
  product_name: string
  product_code: string
  payload: string
  license_key: string
  customer_name: string
  customer_email: string
  features: string[]
  notes: string
  status: 'active' | 'revoked'
  state: LicenseState
  issued_at: string
  expires_at: string | null
  revoked_at: string | null
  kid: string
  created_by: string | null
  created_at: string
  signature: string
  claims: string
  activation_token: string
}

export type Page<T> = {
  items: T[]
  total: number
  limit: number
  offset: number
}

export type LicenseFilters = {
  q?: string
  state?: LicenseState | ''
  product?: string
  page?: number
  /** rows per page */
  size?: number
}

export type NewLicense = {
  product_id: string
  payload: string
  customer_name: string
  customer_email: string
  features: string[]
  notes: string
  expires_at: string
}

export type VerifyReason =
  | 'valid'
  | 'malformed'
  | 'unknown_key'
  | 'payload_mismatch'
  | 'product_mismatch'
  | 'bad_signature'
  | 'unknown_signer'
  | 'revoked'
  | 'expired'

export type VerifyResult = {
  valid: boolean
  reason: VerifyReason
  message: string
  product?: string
  customer?: string
  features?: string[]
  issued_at?: string
  expires_at?: string | null
  kid?: string
  // only on /api/verify/token
  payload?: string
  license_key?: string
}

export type Verification = {
  license_id: string | null
  license_key: string
  payload: string
  result: VerifyReason
  product_name: string | null
  customer: string | null
  created_at: string
}

export type Stats = {
  licenses: number
  active: number
  revoked: number
  expired: number
  expiring_soon: number
  products: number
  verifications_24h: number
  failed_verifications_24h: number
  issued_by_day: { day: string; count: number }[]
  recent_verifications: Verification[]
}

export type PublicKey = {
  algorithm: 'Ed25519'
  kid: string
  public_key: string
  hex: string
  pem: string
}
