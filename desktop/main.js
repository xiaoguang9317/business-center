// 天下 Business Center — desktop app.
//
// A window around the Business Center web app: it opens the server you use
// (the same backend and frontend as in the browser, so a deploy reaches the
// desktop app too). The server address is set on first start and can be
// changed from the menu; links to other sites open in your browser.

const { app, BrowserWindow, Menu, dialog, ipcMain, nativeTheme, screen, session, shell } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const DEFAULT_SERVER = 'https://business-center-mu.vercel.app'
const CONFIG_FILE = () => path.join(app.getPath('userData'), 'settings.json')

// Google and Microsoft refuse to sign in inside embedded browsers, so their
// pages (calendar and mailbox connections) open in the system browser.
const EXTERNAL_HOSTS = [/(^|\.)google\.com$/, /(^|\.)googleusercontent\.com$/, /(^|\.)microsoftonline\.com$/, /(^|\.)live\.com$/, /(^|\.)microsoft\.com$/]

/** settings.json: { server, bounds: { x, y, width, height }, maximized } */
function readConfig() {
  try {
    return JSON.parse(fs.readFileSync(CONFIG_FILE(), 'utf8'))
  } catch {
    return {}
  }
}
function writeConfig(patch) {
  const next = { ...readConfig(), ...patch }
  fs.mkdirSync(path.dirname(CONFIG_FILE()), { recursive: true })
  fs.writeFileSync(CONFIG_FILE(), JSON.stringify(next, null, 2))
  return next
}

/** "bc.example.com" → "https://bc.example.com"; null when it isn't an http(s) address. */
function normalizeServer(input) {
  let s = String(input || '').trim()
  if (!s) return null
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`
  try {
    const u = new URL(s)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    return u.origin
  } catch {
    return null
  }
}

const serverOrigin = () => normalizeServer(readConfig().server) || DEFAULT_SERVER
const isAppPage = (url) => {
  try {
    return new URL(url).origin === serverOrigin()
  } catch {
    return false
  }
}

let win = null

/** The saved window place, if it's still on a screen. */
function savedBounds() {
  const { bounds } = readConfig()
  if (!bounds) return { width: 1440, height: 900 }
  const visible = screen.getAllDisplays().some(({ workArea: a }) =>
    bounds.x < a.x + a.width && bounds.x + bounds.width > a.x && bounds.y < a.y + a.height && bounds.y + bounds.height > a.y)
  return visible ? bounds : { width: bounds.width, height: bounds.height }
}

function createWindow() {
  win = new BrowserWindow({
    ...savedBounds(),
    minWidth: 380,
    minHeight: 560,
    title: '天下 Business Center',
    icon: path.join(__dirname, 'build', 'icon.png'),
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0f1115' : '#f5f6fa',
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: true,
    },
  })
  if (readConfig().maximized) win.maximize()
  win.once('ready-to-show', () => win.show())

  // remember where the window was
  const save = () => {
    if (!win || win.isDestroyed()) return
    writeConfig({ maximized: win.isMaximized(), ...(win.isMaximized() || win.isMinimized() ? {} : { bounds: win.getBounds() }) })
  }
  win.on('resize', save)
  win.on('move', save)
  win.on('close', save)

  // the app's own pages stay in the window; everything else opens in the browser
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAppPage(url) && !mustOpenOutside(url)) return { action: 'allow' }
    openOutside(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith('file:')) return
    if (!isAppPage(url) || mustOpenOutside(url)) {
      e.preventDefault()
      openOutside(url)
    }
  })

  // can't reach the server: show the offline page (it offers Retry and Change server)
  win.webContents.on('did-fail-load', (_e, code, desc, url, isMainFrame) => {
    if (!isMainFrame || code === -3 /* aborted (a redirect, a new load) */) return
    win.loadFile(path.join(__dirname, 'pages', 'offline.html'), { query: { server: serverOrigin(), error: desc || String(code), url } })
  })

  openApp()
}

const mustOpenOutside = (url) => {
  try {
    const { hostname } = new URL(url)
    return EXTERNAL_HOSTS.some((re) => re.test(hostname))
  } catch {
    return true
  }
}
function openOutside(url) {
  if (/^(https?|mailto|tel):/i.test(url)) shell.openExternal(url)
}

/** Opens the Business Center, or the server setup the first time. */
function openApp(target) {
  if (!readConfig().server) {
    win.loadFile(path.join(__dirname, 'pages', 'setup.html'), { query: { server: DEFAULT_SERVER, first: '1' } })
    return
  }
  // a failed load is handled by did-fail-load (the offline page); don't also warn about it
  win.loadURL(target && isAppPage(target) ? target : serverOrigin()).catch(() => {})
}

function changeServer() {
  win.loadFile(path.join(__dirname, 'pages', 'setup.html'), { query: { server: serverOrigin() } })
}

// the setup and offline pages talk to us through the preload bridge
ipcMain.handle('bc:set-server', async (_e, input) => {
  const origin = normalizeServer(input)
  if (!origin) return { ok: false, error: 'invalid' }
  // check that it answers before switching
  try {
    const res = await session.defaultSession.fetch(`${origin}/healthz`, { cache: 'no-store' })
    if (!res.ok) {
      const root = await session.defaultSession.fetch(origin, { cache: 'no-store' })
      if (!root.ok) return { ok: false, error: 'unreachable' }
    }
  } catch {
    return { ok: false, error: 'unreachable' }
  }
  writeConfig({ server: origin })
  win.loadURL(origin).catch(() => {})
  return { ok: true }
})
ipcMain.handle('bc:retry', () => openApp())
ipcMain.handle('bc:change-server', () => changeServer())

function buildMenu() {
  const isMac = process.platform === 'darwin'
  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    {
      label: 'File',
      submenu: [
        { label: 'Home', accelerator: 'CmdOrCtrl+Shift+H', click: () => openApp() },
        { label: 'Change server…', click: changeServer },
        { label: 'Open in browser', click: () => win && shell.openExternal(isAppPage(win.webContents.getURL()) ? win.webContents.getURL() : serverOrigin()) },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forceReload' },
        { type: 'separator' },
        { label: 'Back', accelerator: 'Alt+Left', click: () => win?.webContents.navigationHistory.canGoBack() && win.webContents.navigationHistory.goBack() },
        { label: 'Forward', accelerator: 'Alt+Right', click: () => win?.webContents.navigationHistory.canGoForward() && win.webContents.navigationHistory.goForward() },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools' },
      ],
    },
    { role: 'windowMenu' },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About',
          click: () =>
            dialog.showMessageBox(win, {
              type: 'info',
              title: '天下 Business Center',
              message: `天下 Business Center ${app.getVersion()}`,
              detail: `Server: ${serverOrigin()}\nElectron ${process.versions.electron} · Chrome ${process.versions.chrome}`,
            }),
        },
      ],
    },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

// one window: a second start focuses the first
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (!win) return
    if (win.isMinimized()) win.restore()
    win.focus()
  })
  app.whenReady().then(() => {
    app.setAppUserModelId('com.tianxia.businesscenter')
    buildMenu()
    createWindow()
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
