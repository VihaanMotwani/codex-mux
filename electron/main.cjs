const { app, BrowserWindow, ipcMain, shell } = require('electron')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { createStateStore } = require('./state-store.cjs')

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) app.quit()

let mainWindow = null
let localServer = null

async function getLocalUrl() {
  const devUrl = process.env.CODEX_MUX_DEV_URL?.trim()
  if (devUrl) return devUrl

  const serverModuleUrl = pathToFileURL(
    path.join(__dirname, '..', 'dist-electron', 'server.js'),
  ).href
  const { startLocalMuxServer } = await import(serverModuleUrl)
  localServer = await startLocalMuxServer()
  return localServer.url
}

async function createWindow() {
  const localUrl = await getLocalUrl()
  const allowedOrigin = new URL(localUrl).origin

  mainWindow = new BrowserWindow({
    width: 1500,
    height: 940,
    minWidth: 1000,
    minHeight: 680,
    backgroundColor: '#0b0c0a',
    title: 'Codex Mux',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 14, y: 18 },
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      preload: path.join(__dirname, 'preload.cjs'),
      sandbox: true,
      webviewTag: false,
    },
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      if (new URL(url).origin !== allowedOrigin) void shell.openExternal(url)
    } catch {
      // Ignore malformed popup URLs.
    }
    return { action: 'deny' }
  })

  mainWindow.webContents.on('will-navigate', (event, url) => {
    try {
      if (new URL(url).origin === allowedOrigin) return
    } catch {
      // Deny malformed navigation URLs.
    }
    event.preventDefault()
    void shell.openExternal(url)
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.on('closed', () => {
    mainWindow = null
  })

  const url = new URL(localUrl)
  url.searchParams.set('native', '1')
  await mainWindow.loadURL(url.toString())
}

app.whenReady().then(async () => {
  const stateStore = createStateStore(app.getPath('userData'))
  ipcMain.handle('codex-mux:state-load', () => stateStore.load())
  ipcMain.handle('codex-mux:state-save', (_event, serialized) => stateStore.save(serialized))
  await createWindow()
}).catch((error) => {
  console.error('Failed to launch Codex Mux:', error)
  app.quit()
})

app.on('second-instance', () => {
  if (!mainWindow) return
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.focus()
})

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) void createWindow()
})

app.on('before-quit', () => {
  void localServer?.stop()
  localServer = null
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
