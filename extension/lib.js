// Shared helpers for the 天下 Job Tracker extension.

export const DEFAULTS = { server: '', key: '', watch: '', allowFrom: '' }

export async function getSettings() {
  const s = await chrome.storage.sync.get(DEFAULTS)
  return { ...DEFAULTS, ...s }
}

/** "https://bc.example.com/" → "https://bc.example.com" (or "" if invalid). */
export function normalizeServer(raw) {
  try {
    const u = new URL(raw.trim())
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return ''
    return u.origin
  } catch {
    return ''
  }
}

/** Host-permission pattern for a URL's origin, e.g. "https://api.tool.com/*". */
export function originPattern(raw) {
  try {
    const u = new URL(raw.trim())
    return `${u.protocol}//${u.host}/*`
  } catch {
    return ''
  }
}

/** Calls the Business Center API with the extension key. */
export async function api(path, { method = 'GET', body } = {}) {
  const { server, key } = await getSettings()
  if (!server || !key) throw new Error(chrome.i18n.getMessage('errNotConfigured'))
  const res = await fetch(server + path, {
    method,
    headers: { Authorization: `Bearer ${key}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error || `HTTP ${res.status}`)
    err.status = res.status
    throw err
  }
  return data
}

export const t = (key, subs) => chrome.i18n.getMessage(key, subs) || key

/** Fills [data-i18n] / [data-i18n-placeholder] elements from _locales. */
export function localize(root = document) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n)
  for (const el of root.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder)
  document.documentElement.lang = chrome.i18n.getUILanguage()
}
