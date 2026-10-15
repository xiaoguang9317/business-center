import { api, getSettings, localize, normalizeServer, originPattern, t } from './lib.js'

localize()
const $ = (id) => document.getElementById(id)

function show(kind, text) {
  $('status').hidden = false
  $('status').className = `status ${kind}`
  $('statusText').textContent = text
}

const s = await getSettings()
$('server').value = s.server
$('key').value = s.key
$('watch').value = s.watch
$('allowFrom').value = s.allowFrom

// the hand-off snippet for the apply-tool extension
const myId = chrome.runtime.id
$('myId').textContent = myId
const snippet = `// in the apply tool's background script, after the outcome call succeeds:
chrome.runtime.sendMessage('${myId}', {
  type: 'tianxia.applied',
  generationId,          // the {generationId} of /api/applications/{generationId}/outcome
  url: jobTab.url,       // optional: the job page (default: the active tab)
  title: jobTab.title,   // optional
  applied: true,
}, () => void chrome.runtime.lastError)`
$('snippet').textContent = snippet
$('copyId').addEventListener('click', () => navigator.clipboard.writeText(myId))
$('copySnippet').addEventListener('click', () => navigator.clipboard.writeText(snippet))
if (s.server && s.key) check()

async function check() {
  try {
    const me = await api('/api/jobs/capture/me')
    show('ok', t('optConnected', [me.full_name + (me.role ? ` · ${me.role}` : '')]))
  } catch (err) {
    show('err', err.message)
  }
}

$('form').addEventListener('submit', async (e) => {
  e.preventDefault()
  const server = normalizeServer($('server').value)
  const key = $('key').value.trim()
  const watchRaw = $('watch').value.trim()
  if (!server) return show('err', t('errServer'))
  if (!key.startsWith('txk_')) return show('err', t('errKey'))
  const watch = watchRaw ? originPattern(watchRaw) : ''
  if (watchRaw && !watch) return show('err', t('errWatch'))

  // the browser asks the user once: our server, and where the outcome calls go
  const origins = [`${server}/*`, ...(watch ? [watch] : ['http://*/*', 'https://*/*'])]
  const granted = await chrome.permissions.request({ origins })
  if (!granted) return show('warn', t('errPermission'))

  const allowFrom = $('allowFrom').value.trim()
  if (allowFrom && !/^[a-p]{32}([\s,]+[a-p]{32})*$/.test(allowFrom)) return show('err', t('errAllow'))
  await chrome.storage.sync.set({ server, key, watch: watchRaw, allowFrom })
  $('server').value = server
  await check()
})
