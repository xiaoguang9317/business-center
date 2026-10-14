import type { ImapLogin, ImapSecurity } from '@/modules/calls/types'

type HintKey = 'qq' | 'netease' | 'exmail' | 'aliyun' | 'sina' | 'gmail' | 'appPassword' | 'zoho' | 'custom'

/** Common mail services: all IMAP over SSL/TLS on port 993. */
export const IMAP_PRESETS = [
  { id: 'qq', host: 'imap.qq.com', hint: 'qq' },
  { id: '163', host: 'imap.163.com', hint: 'netease' },
  { id: '126', host: 'imap.126.com', hint: 'netease' },
  { id: 'yeah', host: 'imap.yeah.net', hint: 'netease' },
  { id: 'exmail', host: 'imap.exmail.qq.com', hint: 'exmail' },
  { id: 'aliyun', host: 'imap.qiye.aliyun.com', hint: 'aliyun' },
  { id: 'sina', host: 'imap.sina.com', hint: 'sina' },
  { id: 'gmail', host: 'imap.gmail.com', hint: 'gmail' },
  { id: 'yahoo', host: 'imap.mail.yahoo.com', hint: 'appPassword' },
  { id: 'icloud', host: 'imap.mail.me.com', hint: 'appPassword' },
  { id: 'zoho', host: 'imap.zoho.com', hint: 'zoho' },
  { id: 'custom', host: '', hint: 'custom' },
] as const satisfies readonly { id: string; host: string; hint: HintKey }[]

export type ImapPresetId = (typeof IMAP_PRESETS)[number]['id']

export type ImapFormValue = {
  preset: ImapPresetId
  person_name: string
  email: string
  username: string
  password: string
  host: string
  port: string
  security: ImapSecurity
}

export function emptyImapForm(personName = ''): ImapFormValue {
  return { preset: 'qq', person_name: personName, email: '', username: '', password: '', host: 'imap.qq.com', port: '993', security: 'tls' }
}

/** What the API expects; the username defaults to the email address. */
export function imapLogin(v: ImapFormValue): ImapLogin {
  const email = v.email.trim()
  return {
    email: email || undefined,
    host: v.host.trim(),
    port: Number(v.port) || (v.security === 'starttls' ? 143 : 993),
    security: v.security,
    username: v.username.trim() || email,
    password: v.password,
  }
}
