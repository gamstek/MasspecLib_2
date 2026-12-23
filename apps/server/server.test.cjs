const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os')
const { start } = require('./server.cjs')
const {fixture, headers} = require('../../tests/fixture-oidc.cjs')
const {createAuth} = require('./oidc.cjs')
const { createLibrary } = require('../../packages/delivery/file-libraries.cjs')
const { randomUUID, createHash } = require('node:crypto')
test('native OIDC: signed code flow, current UserInfo group and session isolation', async t => {
  const {customFetch} = require('openid-client')
  const {generateKeyPair, exportJWK, SignJWT} = require('jose')
  const {publicKey,privateKey} = await generateKeyPair('RS256')
  const issuer='https://sso.gamstek.info', group='dt-dept-1057337582'
  let nonce, challenge, allowed=true, rotations=0
  t.mock.timers.enable({apis:['Date'],now:Date.now()})
  const auth=createAuth(group,{[customFetch]:async (url,options)=>{
    const path=new URL(url).pathname
    if(path==='/.well-known/openid-configuration') return Response.json({issuer,authorization_endpoint:issuer+'/authorize',token_endpoint:issuer+'/token',jwks_uri:issuer+'/keys',userinfo_endpoint:issuer+'/userinfo',id_token_signing_alg_values_supported:['RS256']})
    if(path==='/keys')return Response.json({keys:[{...await exportJWK(publicKey),kid:'test',alg:'RS256'}]})
    if(path==='/token'){
      const params=new URLSearchParams(options.body)
      assert.equal(params.get('client_id'),'masspec')
      if(params.get('grant_type')==='refresh_token') {
        assert.equal(params.get('refresh_token'),'fixture-'+rotations)
        rotations++
        return Response.json({refresh_token:'fixture-'+rotations,access_token:'new-'+rotations,token_type:'Bearer',expires_in:3600})
      }
      assert.equal(createHash('sha256').update(params.get('code_verifier')).digest('base64url'),challenge)
      const id_token=await new SignJWT({nonce,owner:'gamstek'}).setProtectedHeader({alg:'RS256',kid:'test'}).setIssuer(issuer).setSubject('employee').setAudience('masspec').setIssuedAt().setExpirationTime('5m').sign(privateKey)
      return Response.json({id_token,access_token:'test-token',refresh_token:'fixture-0',token_type:'Bearer',expires_in:3600})
    }
    assert.equal(path,'/userinfo')
    if(rotations) assert.equal(new Headers(options.headers).get('authorization').toLowerCase(),'bearer new-'+rotations)
    return Response.json({iss:issuer,aud:'masspec',sub:'employee',groups:allowed?[group]:[],userId:'employee',activeAccountBlocked:false,accountDeleted:false})
  }})
  t.after(auth.close)
  const response={setHeader(){},writeHead(status,headers){this.status=status;this.headers=headers;return this},end(){}}
  await auth.login({},response)
  const params=new URL(response.headers.Location).searchParams
  nonce=params.get('nonce');challenge=params.get('code_challenge')
  const req={url:'/oauth2/callback?state='+params.get('state')+'&code=fixture',headers:{}}
  const binding=response.headers['Set-Cookie'].split(';')[0]
  await auth.complete(req,response);assert.equal(response.status,403)
  req.headers.cookie=binding
  await auth.complete(req,response);assert.equal(response.status,303)
  const sid=auth.session({headers:{cookie:response.headers['Set-Cookie'][1].split(';')[0]}})
  assert.match(response.headers['Set-Cookie'][1],/Max-Age=28800/)
  for(let i=1;i<=2;i++){
    t.mock.timers.tick(3600000)
    const results=await Promise.all([auth.verify(sid),auth.verify(sid)])
    assert.deepEqual(results.map(r=>r.status),[202,202])
    assert.equal(rotations,i)
  }
  assert.equal((await auth.verify(sid)).subject,'employee')
  await auth.complete(req,response);assert.equal(response.status,403)
  allowed=false
  assert.equal((await auth.verify(sid)).status,403)
})
test('SSO requires a verifier, an authorized department and same-origin web requests', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'msl-sso-'))
  let server
  t.after(async () => {
    if (server) await new Promise(resolve => server.close(resolve))
    fs.rmSync(dir, {recursive:true,force:true})
  })
  assert.throws(()=>createAuth(''), /MSL_SSO_GROUP/)
  server = await fixture(t,dir,dir)
  const host = `127.0.0.1:${server.address().port}`
  const request = (route, extra={}, method='GET') => fetch(`http://${host}${route}`, {method,headers:{
    ...headers(server),'x-forwarded-email':'employee1','x-forwarded-groups':'dt-dept-1057337582', ...extra
  }})
  assert.equal((await request('/session',{cookie:'__Host-masspec-session=other'})).status,403)
  assert.equal((await request('/admin/state',{cookie:'',authorization:'Bearer old'})).status,401)
  assert.equal((await request('/admin/libraries',{cookie:'__Host-masspec-session=expired'})).status,401)
  for (const path of ['/login','/password','/admin/view-credentials']) assert.equal((await request(path,{},'POST')).status,404)
  assert.equal((await request('/logout',{origin:'https://other.invalid'},'POST')).status,403)
  const {user} = await (await request('/session')).json()
  assert.equal(user.id,'sso:verified')
  assert.equal(user.role,'admin')
  assert.ok(!user.passwordHash)
  assert.equal((await request('/admin/libraries')).status,200)
  assert.match((await request('/logout',{},'POST')).headers.get('set-cookie'),/Max-Age=0/)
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
  let server = await fixture(t,state,source)
  const stop = () => new Promise((resolve) => server.close(resolve))
  t.after(async () => {
    await stop()
    fs.rmSync(dir, { recursive: true, force: true })
  })
  async function api(route, body, status = 200) {
    const res = await fetch(`http://127.0.0.1:${server.address().port}${route}`, {
      method: body ? 'POST' : 'GET',
      headers: headers(server),
      body: JSON.stringify(body)
    })
    const data = await res.json()
    assert.equal(res.status, status, `${route}: ${data.error}`)
    return data
  }
  assert.deepEqual(await api('/admin/libraries'), [])
  const publish = (id, action, body, status) =>
    api(
      '/admin/publication/' + id,
      { method: 'POST', route: '/admin/file-sources/' + action, body },
      status
    )
  await publish(randomUUID(), 'register', { directory: source }, 403)
  // Cross multiple builder yields so the original HTTP response has closed before commit.
  const records = Array.from({length: 75}, (_, i) => ({ compound: { main_name: '甲'+i }, ms: [{ q1: 10, q3: 5 }] }))
  const input = {
    id: randomUUID(),
    title: '管理库',
    hash: createHash('sha256').update(JSON.stringify(records)).digest('hex'),
    records
  }
  const op = randomUUID()
  const { libraryId } = await publish(op, 'create-import', input, 201)
  await stop()
  server = await fixture(t,state,source)
  assert.equal((await publish(op, 'create-import', input, 201)).libraryId, libraryId)
  const { rows, revision } = await api('/admin/file-sources/records', { libraryId })
  assert.ok(rows.length > 0)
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
    onlySelected: false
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
  const delivered = await api(route + '/records')
  assert.ok(delivered.rows.some(row => row.compound.main_name === '乙'))
  assert.equal((await api(route + '/publish', {})).state, 'published')
  if (testWix) {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${route}/installer`, {
      method: 'POST',
      headers: headers(server)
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
        assert.equal(session.manifest.total,records.length)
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
test('web admin: authenticated read-only search and detail', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'msl-web-'))
  const source = path.join(dir, 'source')
  createLibrary(path.join(source, 'library.sqlite'), {
    title: 'test',
    records: [{ id: '1', compound: { main_name: '测试' }, ms: [] }]
  })
  const server = await fixture(t,path.join(dir, 'state'), source)
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve))
    fs.rmSync(dir, { recursive: true, force: true })
  })
  const api = (route, body) =>
    fetch('http://127.0.0.1:' + server.address().port + route, {
      method: body ? 'POST' : 'GET',
      headers: headers(server),
      body: JSON.stringify(body)
    })
  const base = '/admin/file-sources'
  const { libraries } = await (await api(base)).json()
  const [{ libraryId, readOnly }] = libraries
  assert.equal(readOnly, true)
  assert.equal((await api(base + '/access', { libraryId, readOnly: false })).status, 404)
  const { rows } = await (await api(base + '/records', { libraryId, keyword: '测' })).json()
  assert.equal(rows.length, 1)
  assert.equal((await api(base + '/record', { libraryId, id: rows[0].id })).status, 200)
})
