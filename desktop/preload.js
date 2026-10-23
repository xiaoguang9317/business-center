// The bridge for the app's own setup and offline pages (pages/*.html).
// The Business Center pages themselves get nothing extra: they run as in a browser.
const { contextBridge, ipcRenderer } = require('electron')

if (location.protocol === 'file:') {
  contextBridge.exposeInMainWorld('desktop', {
    setServer: (address) => ipcRenderer.invoke('bc:set-server', address),
    retry: () => ipcRenderer.invoke('bc:retry'),
    changeServer: () => ipcRenderer.invoke('bc:change-server'),
  })
}
