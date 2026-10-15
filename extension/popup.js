import { api, getSettings, localize, t } from './lib.js'

localize()
const $ = (id) => document.getElementById(id)

$('settings').addEventListener('click', (e) => {
  e.preventDefault()
  chrome.runtime.openOptionsPage()
})

const { server } = await getSettings()
$('dashboard').addEventListener('click', (e) => {
  e.preventDefault()
  if (server) chrome.tabs.create({ url: `${server}/jobs` })
})

async function connection() {
  const box = $('conn')
  try {
    const me = await api('/api/jobs/capture/me')
    box.className = 'status ok'
    $('connText').textContent = t('popConnected', [me.full_name])
    return true
  } catch (err) {
    box.className = 'status err'
    $('connText').textContent = err.message
    $('capture').disabled = true
    return false
  }
}

function ago(ms) {
  const s = (Date.now() - ms) / 1000
  if (s < 60) return t('agoNow')
  if (s < 3600) return t('agoMin', [String(Math.round(s / 60))])
  if (s < 86400) return t('agoHour', [String(Math.round(s / 3600))])
  return new Date(ms).toLocaleDateString()
}

async function render() {
  const { history = [], queue = [] } = await chrome.storage.local.get(['history', 'queue'])
  const list = $('history')
  list.replaceChildren()
  $('empty').hidden = history.length > 0
  for (const h of history) {
    const li = document.createElement('li')
    const main = document.createElement('div')
    main.className = 'grow'
    const title = document.createElement('div')
    title.className = 'ellipsis'
    title.title = h.url
    title.textContent = [h.company, h.title].filter(Boolean).join(' · ') || h.url
    const meta = document.createElement('div')
    meta.className = 'small muted ellipsis'
    meta.textContent = [h.source, new URL(h.url).hostname, ago(h.at)].filter(Boolean).join(' · ')
    main.append(title, meta)
    const pill = document.createElement('span')
    pill.className = `pill ${h.status}`
    pill.textContent = t(`st_${h.status}`)
    if (h.error) pill.title = h.error
    li.append(main, pill)
    list.append(li)
  }
  $('queue').hidden = queue.length === 0
  $('queue').textContent = t('popQueued', [String(queue.length)])
}

$('capture').addEventListener('click', async () => {
  $('capture').disabled = true
  const res = await chrome.runtime.sendMessage({ type: 'capture-tab' })
  $('captureMsg').hidden = false
  $('captureMsg').textContent = res?.ok ? (res.res.duplicate ? t('popDuplicate') : t('popSaved')) : t('popFailed')
  $('capture').disabled = false
  render()
})

chrome.action.setBadgeText({ text: '' })
render()
if (await connection()) chrome.runtime.sendMessage({ type: 'flush' }).then(render)
