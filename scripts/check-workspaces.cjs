const fs = require('node:fs')
const assert = require('node:assert/strict')
for (const [root, prohibited] of [
  ['apps/admin-web/dist', /window\.electron|ipcRenderer|delivery:package-progress/],
  ['apps/client-desktop/out', /delivery:database-upload|delivery:package-progress|\/admin\/file-sources|@prisma\/client|客户交付管理/]
]) {
  const files = fs.globSync(`${root}/**/*.js`)
  assert.ok(files.length, `Missing build output: ${root}`)
  for (const file of files) {
    const match = fs.readFileSync(file, 'utf8').match(prohibited)
    if (match) throw Error(`${file}: unexpected dependency ${match[0]}`)
  }
  console.log(`${root}: ${files.length} bundles checked`)
}
