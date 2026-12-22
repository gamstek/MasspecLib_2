const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const { start } = require('./server.cjs')
const { createLibrary } = require('../../packages/delivery/file-libraries.cjs')
const { randomUUID, createHash } = require('node:crypto')
test('SSO requires local proxy, explicit group and same-origin web requests', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'msl-sso-'))
  const group = 'masspec-admin'
  const old = process.env.MSL_SSO_GROUP
  process.env.MSL_SSO_GROUP = group
  let server
  t.after(async () => {
    if (old === undefined) delete process.env.MSL_SSO_GROUP
    else process.env.MSL_SSO_GROUP = old
    if (server) await new Promise(resolve => server.close(resolve))
    fs.rmSync(dir, {recursive:true,force:true})
  })
  await assert.rejects(start(dir,dir,'test-password',0,'0.0.0.0'), /loopback/)
  server = await start(dir,dir,'test-password',0)
  const host = `127.0.0.1:${server.address().port}`
  const request = (route, headers={}, method='GET') => fetch(`http://${host}${route}`, {method,headers:{
    'x-forwarded-email':'employee1','x-forwarded-groups':group,'x-masspec-client':'web',
    origin:`https://${host}`,'sec-fetch-site':'same-origin', ...headers
  }})
  assert.equal((await request('/session',{'x-forwarded-groups':'masspec-admin2'})).status,403)
  assert.equal((await request('/admin/state',{'x-forwarded-email':''})).status,403)
  assert.equal((await request('/login',{},'POST')).status,403)
  assert.equal((await request('/logout',{origin:'https://other.invalid'},'POST')).status,403)
  const {user} = await (await request('/session')).json()
  assert.equal(user.id,'sso:employee1')
  assert.equal(user.role,'admin')
  assert.ok(!user.passwordHash)
  assert.equal((await request('/admin/libraries')).status,200)
  assert.match((await request('/logout',{},'POST')).headers.get('set-cookie'),/Max-Age=0/)
})
test('edge mode verifies the session cookie and group rather than trusting forwarded headers', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'msl-edge-'))
  const verifier = require('node:http').createServer((req,res) => {
    if (req.headers.cookie === '__Host-edge-sso=staff') {
      return res.writeHead(202, {'X-Auth-Request-User':'employee', 'X-Auth-Request-Groups':'staff'}).end()
    }
    if (req.headers.cookie !== '__Host-edge-sso=fixture') return res.writeHead(401).end()
    res.writeHead(202, {'X-Auth-Request-User':'verified', 'X-Auth-Request-Groups':'staff,masspec-admin'}).end()
  })
  await new Promise(resolve=>verifier.listen(0,'127.0.0.1',resolve))
  const previous = {...process.env}
  let server
  t.after(async()=>{
    for (const k of ['MSL_SSO_GROUP','MSL_SSO_URL']) {
      if (previous[k]===undefined) delete process.env[k]
      else process.env[k]=previous[k]
    }
    for (const s of [server,verifier]) if (s) await new Promise(resolve=>s.close(resolve))
    fs.rmSync(dir,{recursive:true,force:true})
  })
  process.env.MSL_SSO_GROUP='masspec-admin'
  process.env.MSL_SSO_URL=`http://127.0.0.1:${verifier.address().port}/oauth2/auth`
  server=await start(dir,dir,'test-password',0)
  const query=cookie=>fetch(`http://127.0.0.1:${server.address().port}/session`,{headers:{
    'X-Masspec-Client':'web','Sec-Fetch-Site':'same-origin','X-Forwarded-Email':'fake',
    'X-Forwarded-Groups':'masspec-admin',cookie
  }})
  assert.equal((await query('')).status,401)
  assert.equal((await query('__Host-edge-sso=expired')).status,401)
  assert.equal((await query('__Host-edge-sso=staff')).status,403)
  const session=await (await query('other=ignored; __Host-edge-sso=fixture')).json()
  assert.equal(session.user.id,'sso:verified')
})
test('managed library survives restart, stale edits conflict, delivery snapshot publishes', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'msl-publish-'))
  const state = path.join(dir, 'state'),
    source = path.join(dir, 'source')
  fs.mkdirSync(source)
  const password = 'test-password'
  const testWix = process.env.MSL_TEST_MSI==='1' ||
    process.platform === 'win32' &&
    fs.existsSync(path.join(__dirname, '../../.runtime/wix-3.14.1/tools/light.exe'))
  if (testWix) {
    const template = path.join(dir, 'client')
    fs.mkdirSync(path.join(template, 'resources'), { recursive: true })
    fs.writeFileSync(path.join(template, 'MasspecLib2.exe'), 'test fixture only')
    process.env.MSL_CLIENT_DIR = process.env.MSL_TEST_CLIENT_DIR || template
    t.after(() => {
      delete process.env.MSL_CLIENT_DIR
    })
  }
  let server = await start(state, source, password, 0),
    token = ''
  const stop = () => new Promise((resolve) => server.close(resolve))
  t.after(async () => {
    await stop()
    fs.rmSync(dir, { recursive: true, force: true })
  })
  async function api(route, body, status = 200) {
    const res = await fetch(`http://127.0.0.1:${server.address().port}${route}`, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
    const data = await res.json()
    assert.equal(res.status, status, `${route}: ${data.error}`)
    return data
  }
  const login = async () => {
    token = (await api('/login', { username: 'admin', password })).token
  }
  await login()
  assert.deepEqual(await api('/admin/libraries'), [])
  const publish = (id, action, body, status) =>
    api(
      '/admin/publication/' + id,
      { method: 'POST', route: '/admin/file-sources/' + action, body },
      status
    )
  await publish(randomUUID(), 'register', { directory: source }, 403)
  const records = [{ compound: { main_name: '甲' }, ms: [{ q1: 10, q3: 5 }] }]
  const input = {
    id: randomUUID(),
    title: '管理库',
    hash: createHash('sha256').update(JSON.stringify(records)).digest('hex'),
    records
  }
  const op = randomUUID()
  const { libraryId } = await publish(op, 'create-import', input, 201)
  await stop()
  server = await start(state, source, undefined, 0)
  await login()
  assert.equal((await publish(op, 'create-import', input, 201)).libraryId, libraryId)
  const { rows, revision } = await api('/admin/file-sources/records', { libraryId })
  assert.equal(rows.length, 1)
  const edit = {
    action: 'update',
    revision,
    libraryId,
    id: rows[0].id,
    record: { compound: { main_name: '乙' } }
  }
  const saved = await publish(randomUUID(), 'mutate', edit)
  await publish(randomUUID(), 'mutate', edit, 409)
  const access = await api(
    '/admin/access-credentials',
    {
      customerName: '测试',
      mode: 'offline',
      username: 'reader',
      password,
      passwordConfirm: password
    },
    201
  )
  const selection = {
    libraryId,
    revision: saved.revision,
    onlySelected: true,
    compoundIds: [rows[0].id]
  }
  const job = await api(
    '/admin/releases',
    {
      tenantId: access.tenantId,
      customerName: '测试',
      deliveryAt: new Date().toISOString(),
      access: access.access,
      selections: [selection],
      policy: { fields: { compound: ['main_name'], ms: ['q1'] }, features: { spectra: true } }
    },
    202
  )
  let task
  for (let i = 0; i < 100; i++) {
    task = (await api('/admin/state')).jobs.find((j) => j.id === job.id)
    if (task.state !== 'building') break
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
  assert.equal(task.state, 'ready', task.error)
  const route = `/admin/releases/${task.releaseId}`
  assert.equal((await api(route + '/records')).rows[0].compound.main_name, '乙')
  assert.equal((await api(route + '/publish', {})).state, 'published')
  if (testWix) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${route}/installer`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token }
    })
    const content = Buffer.from(await response.arrayBuffer())
    assert.equal(response.status, 200, content.subarray(0, 150).toString())
    assert.equal(content.subarray(0, 8).toString('hex'), 'd0cf11e0a1b11ae1')
    if(process.platform==='linux'){
      const msi=path.join(dir,'test.msi')
      fs.writeFileSync(msi,content)
      const {execFileSync}=require('node:child_process')
      const bin=process.env.MSL_WIX_DIR||''
      const entries=execFileSync(path.join(bin,'msiextract'),['-l',msi],{encoding:'utf8'})
      for(const name of ['MasspecLib2.exe','delivery-profile.json','offline-delivery.msldelivery','delivery-contents.json'])assert.ok(entries.includes(name),entries)
      const extracted = path.join(dir,'unpacked')
      fs.mkdirSync(extracted)
      execFileSync(path.join(bin,'msiextract'),['-C',extracted,msi],{stdio:['ignore','ignore','pipe']})
      const profiles=fs.globSync('**/resources/delivery-profile.json',{cwd:extracted})
      assert.equal(profiles.length,1)
      const resource=path.join(extracted,path.dirname(profiles[0]))
      const profile=JSON.parse(fs.readFileSync(path.join(resource,'delivery-profile.json'),'utf8'))
      assert.equal(profile.tenantId,access.tenantId)
      assert.equal(profile.edition,'customer')
      assert.equal(profile.defaultReleaseId,task.releaseId)
      const {openIndexedOffline}=require('@masspec/shared/indexedOffline.mjs')
      const reader=await openIndexedOffline(path.join(resource,'offline-delivery.msldelivery'),profile.publicKey,profile.tenantId)
      assert.ok(reader,'missing offline index in extracted MSI')
      try {
        const session=await reader.unlock(profile.loginUsername,password)
        assert.equal(session.manifest.total,1)
        assert.equal(session.manifest.id,task.releaseId)
        assert.ok(!session.manifest.policy.features.export)
        assert.ok(!session.manifest.policy.features.offline)
        const [row]=await reader.rows()
        assert.equal((await reader.detail(row)).compound.main_name,'乙')
      }finally{await reader.close()}
    }
    assert.equal(
      createHash('sha256').update(content).digest('hex'),
      response.headers.get('x-checksum-sha256')
    )
    const cleaning = () => fs.readdirSync(state).some((f) => f.startsWith('.msi-'))
    for (let i = 0; i < 100 && cleaning(); i++)
      await new Promise((resolve) => setTimeout(resolve, 25))
    assert.equal(cleaning(), false)
  }
})
test('web admin: authenticate, read-only search and detail, revoke session', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'msl-web-'))
  const source = path.join(dir, 'source')
  createLibrary(path.join(source, 'library.sqlite'), {
    title: 'test',
    records: [{ id: '1', compound: { main_name: '测试' }, ms: [] }]
  })
  const password = 'test-password'
  const server = await start(path.join(dir, 'state'), source, password, 0)
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    fs.rmSync(dir, { recursive: true, force: true })
  })
  let token = ''
  const api = (route, body) =>
    fetch('http://127.0.0.1:' + server.address().port + route, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    })
  const base = '/admin/file-sources'
  assert.equal((await api(base)).status, 401)
  token = (await (await api('/login', { username: 'admin', password })).json()).token
  const { libraries } = await (await api(base)).json()
  const [{ libraryId, readOnly }] = libraries
  assert.equal(readOnly, true)
  assert.equal((await api(base + '/access', { libraryId, readOnly: false })).status, 404)
  const { rows } = await (await api(base + '/records', { libraryId, keyword: '测' })).json()
  assert.equal(rows.length, 1)
  assert.equal((await api(base + '/record', { libraryId, id: rows[0].id })).status, 200)
  await api('/logout', {})
  assert.equal((await api(base)).status, 401)
})
