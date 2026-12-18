const fs = require('node:fs/promises')
const { createReadStream, createWriteStream } = require('node:fs')
const { openIndexedOffline } = require('@masspec/shared/indexedOffline.mjs')
const { createHash } = require('node:crypto')
const { promisify } = require('node:util')
const run = promisify(require('node:child_process').execFile)
const { pipeline } = require('node:stream/promises')
const path = require('node:path')
const { fail } = require('../../packages/delivery/policy.cjs')

function installer(directory, client, tools) {
  let running = false
  return async ({ response, profile, manifest, writeData, authorize, audit }) => {
    const linux=process.platform==='linux'
    if ((!linux && process.platform !== 'win32') || !client) fail('需要配置打包服务和 Windows 客户模板', 503)
    if (running) fail('已有安装包正在生成，请稍后重试', 409)
    const { generateDeliveryWix } = require('@masspec/shared/deliveryInstaller.ts')
    const controller = new AbortController()
    const abort = () => controller.abort()
    response.once('close', abort)
    let work
    running = true
    try {
      const template = path.resolve(client)
      const wix = path.resolve(tools || path.join(__dirname, '../../.runtime/wix-3.14.1/tools'))
      const icon = path.join(__dirname, '../../build/icon.ico')
      const candle = path.join(wix, 'candle.exe'),
        light = path.join(wix, 'light.exe')
      for (const file of [
        path.join(template, 'MasspecLib2.exe'),
        path.join(template, 'resources'),
        ...(linux ? [] : [candle,light]),
        icon
      ]) {
        await fs.access(file).catch(() => fail('客户模板或 WiX 工具不完整', 503))
      }
      work = await fs.mkdtemp(path.join(directory, '.msi-'))
      const application = path.join(work, 'app'),
        resources = path.join(application, 'resources')
      await fs.cp(template, application, {
        recursive: true,
        filter: async (file) => {
          if ((await fs.lstat(file)).isSymbolicLink()) fail('模板不允许包含符号链接', 422)
          return ![
            'admin-profile.json',
            'shared-server.json',
            'delivery-profile.json',
            'offline-delivery.msldelivery',
            'delivery-contents.json'
          ].includes(path.basename(file).toLowerCase())
        }
      })
      authorize()
      // writeIndexedOffline emits encrypted blocks and returns their signed index separately.
      const blocks = path.join(work, 'offline.blocks')
      const offline = path.join(resources, 'offline-delivery.msldelivery')
      const {prefix, bodyBytes} = await writeData(blocks,controller.signal)
      if(prefix.length+bodyBytes>368*1024*1024) fail('离线数据超过安装包支持的体积，请缩小交付范围',413)
      async function* indexedData(){
        yield prefix
        yield* createReadStream(blocks)
      }
      await pipeline(indexedData(),createWriteStream(offline,{flags:'wx',mode:0o600}),{signal:controller.signal})
      const reader=await openIndexedOffline(offline,profile.publicKey,profile.tenantId)
      if(!reader)fail('客户离线索引无效',500)
      await reader.close()
      await fs.writeFile(path.join(resources, 'delivery-profile.json'), JSON.stringify(profile))
      await fs.writeFile(
        path.join(resources, 'delivery-contents.json'),
        JSON.stringify({
          customerName: profile.customerName,
          title: manifest.title,
          version: manifest.version,
          databases: manifest.sources,
          total: manifest.total,
          fieldLabels: manifest.fieldLabels,
          features: manifest.policy.features
        })
      )
      const output = path.join(work, 'client.wxs'),
        obj = path.join(work, 'client.wixobj'),
        msi = path.join(work, 'client.msi')
      const name = profile.customerName.replace(/[<>:"/\\|?*\x00-\x1f$!]/g, '_').slice(0, 70)
      if(linux) await fs.copyFile(icon,path.join(work,'icon.ico'))
      generateDeliveryWix({
        application,
        output,
        name: linux ? `MasspecLib2 Client ${profile.tenantId.slice(0,8)}` : `MasspecLib2 客户端 ${name}`,
        identity: 'customer-' + profile.tenantId,
        version: profile.version,
        icon:linux?'icon.ico':icon,
        wixl:linux
      })
      const options = { cwd: work, windowsHide: true, timeout: 600000, signal: controller.signal }
      if(linux){
        const compiler=tools ? path.resolve(tools,'wixl') : 'wixl'
        await run(compiler,['-a','x64','-o','client.msi','client.wxs'],options).catch(error=>{
          console.error('wixl',error.code,error.signal,error.stdout,error.stderr)
          throw error
        })
      }else{
        await run(candle, ['-nologo', '-arch', 'x64', '-out', obj, output], options)
        await run(light, ['-nologo', '-sval', '-out', msi, obj], options)
      }
      const hash = createHash('sha256')
      for await (const chunk of createReadStream(msi)) hash.update(chunk)
      const bytes = (await fs.stat(msi)).size,
        sha256 = hash.digest('hex')
      await audit({ generatedAt: new Date().toISOString(), bytes, sha256 })
      authorize()
      response.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="MasspecLib2-${manifest.id}.msi"`,
        'Content-Length': bytes,
        'X-Checksum-Sha256': sha256
      })
      await pipeline(createReadStream(msi), response)
    } finally {
      response.off('close', abort)
      running = false
      if (work) await fs.rm(work, { recursive: true, force: true, maxRetries: 3 })
    }
  }
}
module.exports = { installer }
