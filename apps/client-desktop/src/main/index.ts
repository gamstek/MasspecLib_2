import { app, BrowserWindow, ipcMain, nativeImage, Menu, Tray, dialog } from 'electron'
import { join } from 'node:path'
import { createWindowIcon } from '@masspec/shared/windowIcon.mjs'
import {
  deliveryProfile,
  registerDeliveryIPC,
  restoreDeliverySession,
  logoutDelivery
} from './delivery'

const profile = deliveryProfile()
if (!profile || (profile.tenantId && !/^[\w-]{1,128}$/.test(profile.tenantId)))
  throw Error('客户配置无效')
const name = 'MasspecLib2-customer' + (profile.tenantId ? '-' + profile.tenantId : '')
app.setName(name)
app.setPath('userData', join(app.getPath('appData'), name))

let tray: Tray | undefined
let closing = false
let exiting = false
async function exit() {
  if (exiting) return
  exiting = true
  try {
    await logoutDelivery()
  } finally {
    tray?.destroy()
    app.quit()
  }
}

async function start() {
  const icon = createWindowIcon(nativeImage)
  const win = new BrowserWindow({
    icon,
    width: 1360,
    height: 880,
    minWidth: 980,
    minHeight: 650,
    frame: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  win.webContents.on('will-navigate', (event) => event.preventDefault())
  const restore = () => {
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  }
  app.on('second-instance', restore)
  ipcMain.on('window-minimize', () => win.minimize())
  ipcMain.on('window-toggle-maximize', () =>
    win.isMaximized() ? win.unmaximize() : win.maximize()
  )
  ipcMain.on('window-close', () => win.close())
  win.on('close', async (event) => {
    if (exiting) return
    event.preventDefault()
    if (closing) return
    closing = true
    try {
      const { response } = await dialog.showMessageBox(win, {
        message: '关闭客户端',
        buttons: ['最小化到托盘', '退出软件', '取消'],
        cancelId: 2
      })
      if (response === 1) await exit()
      if (response === 0) {
        if (!tray) {
          tray = new Tray(icon.resize({ width: 16, height: 16 }))
          tray.on('click', restore)
          tray.setContextMenu(
            Menu.buildFromTemplate([
              { label: '打开谱库', click: restore },
              { label: '退出', click: exit }
            ])
          )
        }
        win.hide()
      }
    } finally {
      closing = false
    }
  })
  registerDeliveryIPC()
  void restoreDeliverySession()
  if (!app.isPackaged && process.env.ELECTRON_RENDERER_URL)
    await win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else await win.loadFile(join(__dirname, '../renderer/index.html'))
}
if (!app.requestSingleInstanceLock()) app.quit()
else
  app
    .whenReady()
    .then(start)
    .catch((error) => {
      dialog.showErrorBox('启动失败', String(error))
      app.exit(1)
    })
