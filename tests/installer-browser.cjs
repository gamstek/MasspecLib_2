const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { chromium } = require('playwright')
const { start } = require('../apps/server/server.cjs')
const { createLibrary } = require('@masspec/delivery/file-libraries.cjs')

test('MSI action publishes only after confirmation, downloads and allows regeneration without preview', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'msl-msi-ui-'))
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 3 }))
  const source = path.join(root, 'source')
  createLibrary(path.join(source, 'library.sqlite'), {
    title: '测试谱库', records: [{ id: 'one', compound: { main_name: '标准品' }, ms: [] }]
  })
  const template = path.join(root, 'client')
  fs.mkdirSync(path.join(template, 'resources'), { recursive: true })
  fs.writeFileSync(path.join(template, 'MasspecLib2.exe'), 'test fixture')
  process.env.MSL_CLIENT_DIR = process.env.MSL_TEST_CLIENT_DIR || template
  const password = 'test-msi-password'
  const server = await start(path.join(root, 'state'), source, password, 0)
  t.after(() => new Promise(resolve => server.close(resolve)))
  const browser = await chromium.launch({ executablePath: chromium.executablePath() })
  t.after(() => browser.close())
  const page = await browser.newPage({baseURL:`http://127.0.0.1:${server.address().port}`})
  page.setDefaultTimeout(12000)
  const button = name => page.getByRole('button', {name, exact:true})
  const api = async (url, data) => {
    const response = await page.request.fetch(url, {
      method: data ? 'POST' : 'GET', headers: {'X-Masspec-Client':'web'}, data
    })
    const value = await response.json()
    assert.ok(response.ok(), value.error)
    return value
  }
  await api('/login', {username:'admin', password})
  const [library] = await api('/admin/libraries')
  const customerName = '测试单位'
  const {access,tenantId} = await api('/admin/access-credentials', {
    customerName,mode:'offline',username:'reader',password,passwordConfirm:password
  })
  const job = await api('/admin/releases', {
    customerName,access,tenantId,deliveryAt:new Date().toISOString(),
    selections:[{libraryId:library.id,revision:library.revision,onlySelected:true,compoundIds:[1]}],
    policy:{fields:{compound:['main_name']},features:{}}
  })
  let task
  for(let n=0;n<100;n++){
    task=(await api('/admin/state')).jobs.find(j=>j.id===job.id)
    if(task.state!=='building')break
    await new Promise(resolve=>setTimeout(resolve,25))
  }
  assert.equal(task.state,'ready',task.error)
  const actions=[]
  page.on('request',request=>{
    const url=new URL(request.url())
    if(url.pathname.includes('/admin/releases/'))actions.push(url.pathname.split('/').pop())
  })
  await page.goto('/#/delivery')
  const generate=button('生成客户MSI')
  await generate.click()
  await button('取消').click()
  assert.deepEqual(actions,[])
  for(const draft of [true,false]){
    const download=page.waitForEvent('download',{timeout:120000})
    await generate.click()
    if(draft)await button('发布并生成').click()
    const file=await download
    assert.equal(file.suggestedFilename(),`MasspecLib2-${task.releaseId}.msi`)
    const bytes=fs.readFileSync(await file.path())
    assert.equal(bytes.subarray(0,8).toString('hex'),'d0cf11e0a1b11ae1')
    const release=(await api('/admin/state')).releases[0]
    assert.equal(release.packageInfo.sha256,createHash('sha256').update(bytes).digest('hex'))
  }
  assert.deepEqual(actions,['publish','installer','installer'])
  await button('客户预览').click()
  await page.getByRole('dialog',{name:'客户界面预览'}).waitFor()
  assert.equal(actions.at(-1),'records')
})
