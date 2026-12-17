const { chromium } = require('playwright');
const assert = require('node:assert/strict');

async function smoke() {
  const browser = await chromium.launch({ executablePath: chromium.executablePath() });
  const page = await browser.newPage({ viewport: { width: 1480, height: 900 } });
  const failures = [];
  page.on('pageerror', (error) => failures.push(error.name));
  page.on('response', (res) => {
    if (res.status() >= 400) failures.push([res.status(), new URL(res.url()).pathname]);
  });
  try {
    await page.goto('https://masspec.gamstek.info/');
    await page.locator('#username').fill('admin');
    const password = process.env.MSL_SMOKE_PASSWORD;
    if (!password) throw Error('缺少 MSL_SMOKE_PASSWORD');
    await page.locator('#password').fill(password);
    const login = page.waitForResponse((r) => r.url().endsWith('/login'));
    await page.getByRole('button', { name: '登录', exact: true }).click();
    assert.equal((await login).status(), 200);
    const books = page.locator('.catalog button');
    await books.nth(3).waitFor({ timeout: 60000 });
    const cookie = (await page.context().cookies()).find((c) => c.name === '__Host-masspec');
    assert.ok(cookie?.httpOnly && cookie.secure && cookie.sameSite === 'Strict');
    await page.reload();
    await books.nth(3).waitFor({ timeout: 60000 });
    const rows = page.locator('.scroll-table tbody tr');
    for (let i = 0; i < 4; i++) {
      const book = books.nth(i);
      if (i) {
        const query = page.waitForResponse((r) => r.url().endsWith('/file-sources/records'), {
          timeout: 90000
        });
        await book.click();
        assert.equal((await query).status(), 200);
      }
      await rows.first().waitFor({ timeout: 60000 });
      await page.locator('.el-loading-mask').waitFor({ state: 'hidden' });
      console.log((await book.innerText()).replaceAll('\n', ' '), '首屏', await rows.count());
      const detail = page.waitForResponse((r) => r.url().endsWith('/file-sources/record'), {
        timeout: 90000
      });
      await rows.first().getByText('查看详情').click();
      assert.equal((await detail).status(), 200);
      await page.locator('.compound-sheet h1').waitFor();
      assert.match(page.url(), /\/compounds\/\d+/);
      assert.equal(await page.locator('#primary .section-active').innerText(), '谱库工作台');
      if (i === 0) {
        await page.reload();
        await page.locator('.compound-sheet h1').waitFor();
        await page.locator('#primary').getByText('谱库工作台').click();
      } else if (i === 1) await page.goBack();
      else await page.getByText('返回列表', { exact: true }).click();
      await rows.first().waitFor();
      assert.equal(await book.getAttribute('aria-pressed'), 'true');
    }
    for (const name of ['客户账号', '客户交付', '任务与审计']) {
      const state = page.waitForResponse((r) => r.url().endsWith('/admin/state'));
      await page.getByRole('link', { name, exact: true }).click();
      assert.equal((await state).status(), 200);
    }
    await page.getByRole('button', { name: '退出 admin' }).click();
    await page.locator('#username').waitFor();
    await page.reload();
    await page.locator('#username').waitFor();
    assert.deepEqual(failures, []);
    console.log('浏览器验收通过');
  } finally {
    await browser.close();
  }
}
smoke().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
