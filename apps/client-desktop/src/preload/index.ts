import { contextBridge, ipcRenderer } from 'electron'

const allowed = new Set(
  [
    'configuration',
    'login',
    'logout',
    'restore',
    'call',
    'export',
    'copy-text',
    'local-review',
    'record-change',
    'offline',
    'offline-status',
    'offline-login',
    'offline-logout',
    'offline-record',
    'offline-query',
    'personal-status',
    'personal-trash',
    'personal-restore',
    'personal-backup-raw',
    'personal-purge',
    'personal-record-trash',
    'personal-record-change',
    'personal-list',
    'personal-read',
    'personal-prepare',
    'personal-commit',
    'personal-rename',
    'personal-export-query',
    'personal-cancel',
    'personal-remove',
    'personal-template',
    'personal-export'
  ].map((name) => 'delivery:' + name)
)

contextBridge.exposeInMainWorld('customer', {
  invoke(channel: string, ...args: unknown[]) {
    if (!allowed.has(channel)) throw Error('未知客户端操作')
    return ipcRenderer.invoke(channel, ...args)
  },
  send(channel: string) {
    if (['window-close', 'window-minimize', 'window-toggle-maximize'].includes(channel))
      ipcRenderer.send(channel)
  },
  subscribe(listener: (event: undefined, state: unknown) => void) {
    const receive = (_: unknown, state: unknown) => listener(undefined, state)
    ipcRenderer.on('delivery:updated', receive)
    return () => ipcRenderer.removeListener('delivery:updated', receive)
  }
})
