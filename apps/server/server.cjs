const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const crypto = require('node:crypto')
const { FileLibraries } = require('@masspec/delivery/file-libraries.cjs')
const { Store } = require('@masspec/delivery/store.cjs')
const { createAuth, callback } = require('./oidc.cjs')

// Only expose the browser workflows, never the server filesystem management APIs.
const routes = new Set([
  '/health',
  '/session',
  '/logout',
  '/schema',
  '/admin/state',
  '/admin/libraries',
  '/admin/file-sources',
  '/admin/file-sources/records',
  '/admin/file-sources/record',
  '/admin/file-sources/peaks',
  '/admin/access-credentials',
  '/admin/users',
  '/admin/file-sources/categories',
  '/admin/workspace',
  '/admin/file-sources/backup',
  '/admin/groups',
  ...['list', 'upload', 'configure', 'remove', 'delete-batch', 'check', 'compare', 'inspect'].map(
    (name) => '/admin/source-updates/' + name
  ),
  '/admin/candidates',
  '/admin/drafts',
  '/admin/drafts/delete',
  '/admin/releases'
])
const releaseRoute =
  /^\/admin\/releases\/[a-zA-Z0-9-]+\/(configuration|records(?:\/[a-zA-Z0-9-]+)?|revoke|delete|restore|purge|publish|installer)$/
const types = {
  html: 'text/html',
  css: 'text/css',
  js: 'text/javascript',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
}

const publicationRoute = /^\/admin\/publication\/[a-f0-9-]{36}$/
function allowPublication(command) {
  if (command?.method !== 'POST') return false
  if (command.route === '/admin/file-sources/restore') return command.body?.confirmation === true
  if (
    command.route === '/admin/file-sources/create-import' ||
    command.route === '/admin/source-updates/publish'
  )
    return true
  return (
    command.route === '/admin/file-sources/mutate' &&
    ['create', 'update', 'import', 'delete', 'restore', 'assign', 'undo-import'].includes(
      command.body?.action
    )
  )
}
async function start(directory, source, port, host = '127.0.0.1', auth = createAuth(process.env.MSL_SSO_GROUP)) {
  fs.mkdirSync(directory, { recursive: true })
  const store = new Store(directory)
  const key = path.join(directory, 'signing.pem')
  if (!fs.existsSync(key))
    fs.writeFileSync(
      key,
      crypto.generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }),
      { flag: 'wx', mode: 0o600 }
    )
  const privateKey = crypto.createPrivateKey(fs.readFileSync(key))
  const publicKey = crypto.createPublicKey(privateKey).export({ type: 'spki', format: 'pem' })
  const fileLibraryRoot = path.join(directory, 'source-libraries')
  const libraries = new FileLibraries(fileLibraryRoot)
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.sqlite')) continue
    const file = path.join(source, entry.name)
    const registered = libraries.state().libraries
    let known = registered.find((item) => item.origin === file || item.sourceFile === file)
    // Early native registrations recorded only the parent directory. Preserve their revisions.
    if (!known && registered.some(item => !item.sourceFile && item.origin === source)) {
      const metadata = libraries.checkFormat({directory:file})
      known = registered.find(item => item.origin === source && !item.sourceFile &&
        item.id === metadata.libraryId && item.sha256 && item.readOnly)
    }
    const libraryId = known ? 'file:' + known.id : libraries.register(file).libraryId
    if (!known?.readOnly) libraries.setAccess({ libraryId, readOnly: true })
  }
  const workspace = path.join(directory, 'admin-workspace.json')
  if (!fs.existsSync(workspace)) {
    const ids = libraries.state().libraries.map((l) => 'file:' + l.id)
    fs.writeFileSync(
      workspace,
      JSON.stringify({
        schemaVersion: 1,
        libraries: ids,
        defaultLibrary: ids[0] ?? null,
        columns: ['name_en', 'cas', 'formula'],
        pageSize: 50,
        navigationWidth: 260,
        expandedCategories: []
      }),
      { flag: 'wx' }
    )
  }
  const { createService } = require('@masspec/delivery/server.cjs')
  const service = createService({
    directory,
    store,
    fileLibraryRoot,
    privateKey,
    publicKey,
    connect: null,
    engine: null,
    requirePublication: true
  })
  const server = createWebServer(service, auth)
  server.once('close', auth.close)
  server.once('close', () => service.closeUpdates())
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, host, resolve))
  return server
}

function createWebServer(service, auth) {
  const buildInstaller = require('./installer.cjs').installer(
    service.store.directory,
    process.env.MSL_CLIENT_DIR,
    process.env.MSL_WIX_DIR
  )
  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Referrer-Policy', 'no-referrer')
    const sid = auth.session(req)
    if (req.method==='GET' && req.url.split('?')[0]===callback) {
      try { return await auth.complete(req,res) }
      catch (error) {
        console.warn('OIDC callback failed', error.code || error.name)
        return res.writeHead(403).end('Login failed. Open the workbench again.')
      }
    }
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
    )
    if (
      routes.has(req.url) ||
      releaseRoute.test(req.url) ||
      publicationRoute.test(req.url) ||
      /^\/admin\/users\/[a-f0-9-]{36}$/.test(req.url)
    ) {
      if (req.url !== '/health') {
        const local = req.socket.localAddress === '127.0.0.1' && /^127\.0\.0\.1:\d+$/.test(req.headers.host || '')
        const origin = `${local ? 'http' : 'https'}://${req.headers.host}`
        if (req.headers['x-masspec-client'] !== 'web' ||
            req.headers['sec-fetch-site'] !== 'same-origin' ||
            (req.method !== 'GET' && req.headers.origin !== origin)) {
          return res.writeHead(403,{'Content-Type':'application/json'}).end(JSON.stringify({error:'请使用已授权的企业账号登录'}))
        }
        const reject = (status, error) => res.writeHead(status, {'Content-Type':'application/json'}).end(JSON.stringify({error}))
        if (req.url === '/logout' && req.method === 'POST') {
          await auth.logout(sid,res)
          return res.writeHead(200,{'Content-Type':'application/json'}).end('{"ok":true}')
        }
        const {status,subject,name} = await auth.verify(sid)
        if (status === 403) res.setHeader('X-Masspec-Session','denied')
        if (status !== 202) return reject(status, status===503?'统一登录服务异常':'请核对账号权限并重新登录')
        if (req.url === '/admin/releases' && req.method === 'POST') {
          // The job outlives this HTTP response. Never persist the cookie in job data.
          req.verifyReleaseActor = async () => {
            const current = await auth.verify(sid)
            return current.status === 202 && current.subject === subject
          }
        }
        // Authorized department members share the workbench, not an audit identity.
        const user = {id:`sso:${subject}`,username:name||`sso-${subject}`,role:'admin',tenantId:null}
        if (req.url === '/session' && req.method === 'GET') {
          res.setHeader('Cache-Control','no-store')
          res.setHeader('Cross-Origin-Resource-Policy','same-origin')
          return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({user:service.store.publicUser(user)}))
        }
        req.headers.authorization = 'Bearer ' + service.store.forRequest(user,res)
      }
      req.allowPublication = allowPublication
      req.buildInstaller = buildInstaller
      return service.handler(req, res)
    }
    const asset = req.url === '/' ? 'index.html' : req.url.slice(1)
    if (req.method !== 'GET' || !/^(index\.html|assets\/[\w.-]+\.(js|css|xlsx))$/.test(asset))
      return res.writeHead(404).end()
    if (asset==='index.html') {
      const {status}=await auth.verify(sid)
      if (status===401) {
        try {return await auth.login(req,res)} catch {return res.writeHead(503).end()}
      }
      if (status!==202) return res.writeHead(status).end()
    }
    const stream = fs.createReadStream(path.join(__dirname, '../admin-web/dist', asset))
    stream
      .on('error', () => (res.headersSent ? res.destroy() : res.writeHead(404).end()))
      .on('open', () => {
        res.setHeader('Content-Type', types[asset.split('.').pop()] + '; charset=utf-8')
        stream.pipe(res)
      })
  })
}
if (require.main === module) {
  const env = process.env
  const state = path.resolve(env.MSL_STATE || path.resolve(__dirname, '../../.runtime/web-admin'))
  const source = path.resolve(
    env.MSL_SOURCE || path.resolve(__dirname, '../../.runtime/web-libraries')
  )
  if (!env.MSL_SOURCE) fs.mkdirSync(source, { recursive: true })
  start(state, source, Number(env.PORT || 8080), env.MSL_HOST).then((s) =>
    console.log('MasspecLib2 Admin', s.address())
  )
}
module.exports = { start, createWebServer }
