const input = document.getElementById('server')
const error = document.getElementById('error')
const go = document.getElementById('go')
input.value = query.get('server') || ''
input.select()

document.getElementById('form').addEventListener('submit', async (e) => {
  e.preventDefault()
  error.textContent = ''
  go.disabled = true
  go.textContent = tr('checking')
  const res = await window.desktop.setServer(input.value)
  go.disabled = false
  go.textContent = tr('connect')
  if (!res.ok) error.textContent = tr(res.error)
})
