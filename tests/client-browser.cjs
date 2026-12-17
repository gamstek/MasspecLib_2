const {test} = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { _electron } = require('playwright')

test('client boots independently and exposes only customer operations',async()=>{
  const app=await _electron.launch(process.env.MSL_PACKAGED_EXE
    ? {executablePath:process.env.MSL_PACKAGED_EXE,timeout:15000}
    : {args:[path.resolve(__dirname,'../apps/client-desktop')],timeout:15000})
  try {
    const page=await app.firstWindow({timeout:10000})
    await page.getByText('客户登录',{exact:true}).waitFor({timeout:8000})
    assert.equal(await page.evaluate(()=>typeof window.electron),'undefined')
    await assert.rejects(page.evaluate(()=>window.customer.invoke('delivery:database-upload')),/未知客户端操作/)
    assert.equal(await page.evaluate(async()=> (await window.customer.invoke('delivery:configuration')).profile.edition),'customer')
  } finally {
    await app.evaluate(({app})=>app.exit(0)).catch(()=>{})
  }
})
