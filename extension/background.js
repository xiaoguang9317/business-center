// 天下 Job Tracker — background service worker.
//
// Two ways an application reaches Business Center as { url, applied: true }:
//  1. A web page calls {API_BASE}/api/applications/{generationId}/outcome
//     and the call succeeds: the job page in that tab is reported.
//  2. An apply-tool EXTENSION sends this extension a message after its own
//     outcome call — Chrome never lets one extension see another
//     extension's network requests, so the tool hands it over:
//       chrome.runtime.sendMessage('<this extension id>',
//         { type: 'tianxia.applied', generationId, url, title, applied: true })
//     url/title are optional (the active tab is used).
// Failed reports are queued and retried every minute.

import { api, getSettings, t } from './lib.js'

const OUTCOME_FILTER = { urls: ['*://*/api/applications/*/outcome*'] }
const OUTCOME_PATH = /\/api\/applications\/([^/?#]+)\/outcome(?:[/?#]|$)/
const MAX_QUEUE = 200
const MAX_HISTORY = 25

// request id → what we learned before the request was sent
const pending = new Map()

function decodeBody(details) {
  try {
    const raw = details.requestBody?.raw?.[0]?.bytes
    if (!raw) return null
    return JSON.parse(new TextDecoder().decode(raw))
  } catch {
    return null
  }
}

chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    const m = OUTCOME_PATH.exec(new URL(details.url).pathname)
    if (!m || details.method === 'GET' || details.method === 'OPTIONS') return
    const body = decodeBody(details)
    // the tool may report a failed attempt: only applied ones count
    if (body && typeof body === 'object' && body.applied === false) return
    pending.set(details.requestId, { generationId: decodeURIComponent(m[1]), tabId: details.tabId, at: Date.now() })
  },
  OUTCOME_FILTER,
  ['requestBody'],
)

chrome.webRequest.onCompleted.addListener(
  (details) => {
    const info = pending.get(details.requestId)
    pending.delete(details.requestId)
    if (info && details.statusCode < 400) report(info)
  },
  OUTCOME_FILTER,
)

chrome.webRequest.onErrorOccurred.addListener((details) => pending.delete(details.requestId), OUTCOME_FILTER)

/** When it happened, in the browser's own time zone: "2026-10-15T14:32:05-05:00" + "America/Chicago". */
function stamp() {
  const d = new Date()
  const p = (n) => String(n).padStart(2, '0')
  const off = -d.getTimezoneOffset()
  const sign = off >= 0 ? '+' : '-'
  const a = Math.abs(off)
  return {
    applied_at: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${sign}${p(Math.floor(a / 60))}:${p(a % 60)}`,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }
}

/** The job page: the tab that made the call, else the active tab. */
async function jobTab(tabId) {
  if (tabId >= 0) {
    try {
      return await chrome.tabs.get(tabId)
    } catch {
      /* tab closed */
    }
  }
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true })
  return tab
}

async function report({ generationId, tabId }) {
  const tab = await jobTab(tabId)
  if (!tab?.url || !/^https?:/.test(tab.url)) return
  // the same generation is reported once per browser session
  const seenKey = `seen:${generationId}`
  if ((await chrome.storage.session.get(seenKey))[seenKey]) return
  await chrome.storage.session.set({ [seenKey]: true })
  await send({ url: tab.url, title: tab.title || '', applied: true, generation_id: generationId, ...stamp() })
}

/** Sends one capture; on failure it goes to the retry queue. */
export async function send(item, { fromQueue = false } = {}) {
  try {
    const res = await api('/api/jobs/capture', { method: 'POST', body: item })
    const a = res.application || {}
    await remember({ ...item, status: res.duplicate ? 'duplicate' : 'saved', source: a.source, company: a.company, at: Date.now() })
    await bumpBadge(!res.duplicate)
    return res
  } catch (err) {
    // a bad key or request won't get better by retrying
    if (err.status && err.status < 500 && err.status !== 429) {
      await remember({ ...item, status: 'error', error: err.message, at: Date.now() })
      return null
    }
    if (!fromQueue) await enqueue(item)
    await remember({ ...item, status: 'queued', error: err.message, at: Date.now() })
    return null
  }
}

async function enqueue(item) {
  const { queue = [] } = await chrome.storage.local.get('queue')
  queue.push(item)
  await chrome.storage.local.set({ queue: queue.slice(-MAX_QUEUE) })
  chrome.alarms.create('flush', { periodInMinutes: 1 })
}

async function flush() {
  const { queue = [] } = await chrome.storage.local.get('queue')
  if (!queue.length) return chrome.alarms.clear('flush')
  const left = []
  for (const item of queue) {
    if (!(await send(item, { fromQueue: true }))) left.push(item)
  }
  await chrome.storage.local.set({ queue: left })
  if (!left.length) chrome.alarms.clear('flush')
}

async function remember(entry) {
  const { history = [] } = await chrome.storage.local.get('history')
  const rest = history.filter((h) => !(entry.generation_id && h.generation_id === entry.generation_id))
  await chrome.storage.local.set({ history: [entry, ...rest].slice(0, MAX_HISTORY) })
}

async function bumpBadge(isNew) {
  if (!isNew) return
  const today = new Date().toDateString()
  const { badge = { day: today, n: 0 } } = await chrome.storage.local.get('badge')
  const n = badge.day === today ? badge.n + 1 : 1
  await chrome.storage.local.set({ badge: { day: today, n } })
  chrome.action.setBadgeBackgroundColor({ color: '#2563C9' })
  chrome.action.setBadgeText({ text: String(n) })
  chrome.action.setTitle({ title: t('badgeTitle', [String(n)]) })
}

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === 'flush') flush()
})

// the popup's "Record this tab" button
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type === 'capture-tab') {
    jobTab(-1)
      .then((tab) => (tab?.url && /^https?:/.test(tab.url) ? send({ url: tab.url, title: tab.title || '', applied: true, ...stamp() }) : null))
      .then((res) => reply({ ok: !!res, res }))
    return true
  }
  if (msg?.type === 'flush') {
    flush().then(() => reply({ ok: true }))
    return true
  }
})

// 2. hand-off from the apply-tool extension
chrome.runtime.onMessageExternal.addListener((msg, sender, reply) => {
  if (msg?.type !== 'tianxia.applied') return
  handleExternal(msg, sender).then(reply, (err) => reply({ ok: false, error: String(err?.message || err) }))
  return true
})

async function handleExternal(msg, sender) {
  const { allowFrom } = await getSettings()
  const allowed = allowFrom.split(/[\s,]+/).filter(Boolean)
  if (allowed.length && !allowed.includes(sender.id)) return { ok: false, error: 'sender not allowed' }
  if (msg.applied === false) return { ok: true, ignored: true }
  const generationId = typeof msg.generationId === 'string' ? msg.generationId.slice(0, 120) : ''
  let url = typeof msg.url === 'string' ? msg.url : ''
  let title = typeof msg.title === 'string' ? msg.title : ''
  if (!/^https?:\/\//.test(url)) {
    const tab = await jobTab(sender.tab?.id ?? -1)
    url = tab?.url || ''
    title = title || tab?.title || ''
  }
  if (!/^https?:\/\//.test(url)) return { ok: false, error: 'no job page url' }
  if (generationId) {
    const seenKey = `seen:${generationId}`
    if ((await chrome.storage.session.get(seenKey))[seenKey]) return { ok: true, duplicate: true }
    await chrome.storage.session.set({ [seenKey]: true })
  }
  const res = await send({ url, title, applied: true, ...(generationId ? { generation_id: generationId } : {}), ...stamp() })
  return { ok: !!res, duplicate: !!res?.duplicate, queued: !res }
}

// first install: open the settings
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  const { server, key } = await getSettings()
  if (reason === 'install' && (!server || !key)) chrome.runtime.openOptionsPage()
})
