document.getElementById('server').textContent = query.get('server') || ''
document.getElementById('detail').textContent = query.get('error') || ''
document.getElementById('retry').addEventListener('click', () => window.desktop.retry())
document.getElementById('change').addEventListener('click', () => window.desktop.changeServer())
