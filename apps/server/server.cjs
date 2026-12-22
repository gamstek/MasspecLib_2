const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const crypto = require('node:crypto')
const { FileLibraries } = require('@masspec/delivery/file-libraries.cjs')
const { Store } = require('@masspec/delivery/store.cjs')

// Only expose the browser workflows, never the server filesystem management APIs.
const routes = new Set([
  '/health',
  '/login',
  '/session',
  '/logout',
  '/password',
  '/schema',
  '/admin/state',
  '/admin/libraries',
  '/admin/file-sources',
  '/admin/file-sources/records',
  '/admin/file-sources/record',
  '/admin/file-sources/peaks',
  '/admin/access-credentials',
  '/admin/view-credentials',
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
async function start(directory, source, password, port, host = '127.0.0.1') {
  fs.mkdirSync(directory, { recursive: true })
  const store = new Store(directory)
  if (!store.data.users.length)
    await store.createUser({ username: 'admin', role: 'admin', password })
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
  const sso = process.env.MSL_SSO_GROUP
  const authURL = process.env.MSL_SSO_URL
  if (sso && !authURL && host !== '127.0.0.1') throw Error('SSO requires a loopback-only backend or a verifier')
  const server = createWebServer(service, sso, authURL)
  server.once('close', () => service.closeUpdates())
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, host, resolve))
  return server
}

function createWebServer(service, ssoGroup, authURL) {
  const buildInstaller = require('./installer.cjs').installer(
    service.store.directory,
    process.env.MSL_CLIENT_DIR,
    process.env.MSL_WIX_DIR
  )
  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-store')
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
      if (ssoGroup && req.url !== '/health') {
        if (req.headers['x-masspec-client'] !== 'web' ||
            req.headers['sec-fetch-site'] !== 'same-origin' ||
            (req.method !== 'GET' && req.headers.origin !== `https://${req.headers.host}`) ||
            req.url === '/login' || req.url === '/password') {
          return res.writeHead(403,{'Content-Type':'application/json'}).end(JSON.stringify({error:'请使用已授权的企业账号登录'}))
        }
        // Recheck the session independently of client-supplied identity headers.
        let subject, groups
        if (authURL) {
          const cookie = req.headers.cookie?.split(/;\s*/).find(c=>c.startsWith('__Host-edge-sso='))
          if (!cookie) return res.writeHead(401).end()
          try {
            const method = req.url === '/logout' && req.method === 'POST' ? 'POST' : 'GET'
            const auth = await fetch(authURL,{method,headers:{cookie},redirect:'error',signal:AbortSignal.timeout(4000)})
            await auth.body?.cancel()
            if (auth.status !== 202) return res.writeHead(auth.status===401?401:403).end()
            subject = auth.headers.get('x-auth-request-user')
            groups = auth.headers.get('x-auth-request-groups')
          } catch { return res.writeHead(503).end() }
        } else if (req.socket.remoteAddress === '127.0.0.1') {
          subject = req.headers['x-forwarded-email']
          groups = req.headers['x-forwarded-groups']
        }
        if (!/^[a-zA-Z0-9_-]{1,128}$/.test(subject || '') || !groups?.split(',').includes(ssoGroup)) {
          return res.writeHead(403).end()
        }
        if (req.url === '/logout' && req.method === 'POST') {
          const cookieName = authURL ? '__Host-edge-sso' : '__Host-masspec-sso'
          res.setHeader('Set-Cookie',`${cookieName}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`)
          return res.writeHead(200,{'Content-Type':'application/json'}).end('{"ok":true}')
        }
        const admin = service.store.data.users.find(u => u.role === 'admin' && u.username === 'admin' && !u.disabled)
        if (!admin) return res.writeHead(403).end()
        // Keep password confirmation for destructive operations and separate per-user audit IDs.
        const user = {id:`sso:${subject}`,username:`sso-${subject}`,role:'admin',tenantId:null,passwordHash:admin.passwordHash}
        if (req.url === '/session' && req.method === 'GET') {
          return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({user:service.store.publicUser(user)}))
        }
        req.headers.authorization = 'Bearer ' + service.store.forRequest(user,res)
      } else if (req.headers['x-masspec-client'] === 'web') {
        // Only same-origin fetch requests opt into browser cookie authentication.
        if ((req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') ||
          (req.headers.origin && ![`https://${req.headers.host}`,`http://${req.headers.host}`].includes(req.headers.origin))) {
          return res.writeHead(403).end()
        }
        const local=/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')
        const name=local?'masspec-local':'__Host-masspec'
        const cookie=req.headers.cookie?.split(/;\s*/).find(item=>item.startsWith(name+'='))
        req.headers.authorization=cookie?'Bearer '+cookie.slice(name.length+1):''
        req.setWebSession=(value='')=>res.setHeader('Set-Cookie',
          `${name}=${value}; Path=/; HttpOnly; SameSite=Strict${local?'':'; Secure'}${value?'':'; Max-Age=0'}`)
        if(req.url==='/logout')req.setWebSession()
        if(req.url==='/session' && req.method==='GET'){
          let user=null
          try {
            const current=service.store.authenticate(req.headers.authorization.slice(7))
            if(current.role==='admin')user=service.store.publicUser(current)
          } catch(error){if(error.status!==401)return res.writeHead(500).end()}
          if(!user && cookie)req.setWebSession()
          return res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({user}))
        }
      }
      req.allowPublication = allowPublication
      req.buildInstaller = buildInstaller
      return service.handler(req, res)
    }
    const asset = req.url === '/' ? 'index.html' : req.url.slice(1)
    if (req.method !== 'GET' || !/^(index\.html|assets\/[\w.-]+\.(js|css|xlsx))$/.test(asset))
      return res.writeHead(404).end()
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
  start(state, source, env.INITIAL_PASSWORD, Number(env.PORT || 8080), env.MSL_HOST).then((s) =>
    console.log('MasspecLib2 Admin', s.address())
  )
}
module.exports = { start, createWebServer }
