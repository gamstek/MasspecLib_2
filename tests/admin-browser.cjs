const { chromium } = require('playwright');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { start } = require('../apps/server/server.cjs');
const { createLibrary } = require('@masspec/delivery/file-libraries.cjs');

test('compound navigation retains page, scroll and checked rows; direct links restore page after reload', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'msl-navigation-'));
  const source = path.join(root, 'source');
  createLibrary(path.join(source, 'navigation.sqlite'), {
    title: '导航验收',
    records: Array.from({ length: 110 }, (_, i) => ({
      id: String(i + 1),
      compound: { main_name: `标准品 ${i + 1}`, cas: '50-00-0', formula: 'CH2O' },
      ms: []
    }))
  });
  const password = 'temporary-navigation-password';
  const server = await start(path.join(root, 'state'), source, password, 0);
  t.after(async () => {
    await new Promise((r) => server.close(r));
    fs.rmSync(root, { recursive: true, force: true });
  });
  const browser = await chromium.launch({ executablePath: chromium.executablePath() });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  await page.goto(`http://127.0.0.1:${server.address().port}`);
  await page.fill('#username', 'admin');
  await page.fill('#password', password);
  await page.getByRole('button', { name: '登录', exact: true }).click();
  await page.getByRole('button', { name: '下一页' }).click();
  const row = page.getByRole('row').filter({ hasText: '标准品 83' });
  await row.getByRole('checkbox').check();
  await row.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const listUrl = page.url();
  assert.match(listUrl, /page=2/);
  const offset = await page.locator('.scroll-table').evaluate((el) => el.scrollTop);
  assert.ok(offset > 0);
  await row.getByText('查看详情').click();
  await page.getByRole('heading', { name: '标准品 83' }).waitFor();
  await page.locator('#primary').getByText('谱库工作台').click();
  await row.waitFor();
  assert.equal(page.url(), listUrl);
  assert.ok(await row.getByRole('checkbox').isChecked());
  assert.equal(await page.locator('.scroll-table').evaluate((el) => el.scrollTop), offset);
  await row.getByText('查看详情').click();
  await page.locator('.compound-sheet').waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByRole('heading', { name: '标准品 83' }).waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.getByRole('link', { name: '返回列表' }).click();
  await row.waitFor();
  assert.equal(page.url(), listUrl);
});
const xlsx = require('xlsx');

test('browser: create, edit, classify, recycle, restore, preview and logout', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'masspec-ui-'));
  const password = 'local-browser-test';
  const server = await start(path.join(root, 'state'), root, password, 0);
  t.after(async () => {
    await new Promise((r) => server.close(r));
    fs.rmSync(root, { recursive: true, force: true });
  });
  const browser = await chromium.launch({ executablePath: chromium.executablePath() });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  const click = (name) => page.getByRole('button', { name, exact: true }).click();
  const navigate = (name) => page.getByRole('link', { name, exact: true }).click();
  const text = (s) => page.getByText(s, { exact: true }).first().waitFor();
  const publish = async () => {
    await click('核对变更');
    await click('确认发布');
  };
  try {
    await page.goto('http://127.0.0.1:' + server.address().port);
    await page.locator('#username').waitFor();
    for (const [width, height] of [
      [375, 667],
      [768, 1024],
      [1024, 600],
      [1920, 650],
      [1366, 768]
    ]) {
      await page.setViewportSize({ width, height });
      assert.ok(
        await page.locator('.spectrum').evaluate((svg) => {
          const box = svg.getBoundingClientRect();
          const brand = document.querySelector('.brand').getBoundingClientRect();
          return (
            box.width > 0 &&
            box.right <= innerWidth &&
            box.y >= brand.bottom &&
            box.bottom <= innerHeight &&
            document.documentElement.scrollWidth <= innerWidth
          );
        }),
        `login art overflow ${width}x${height}`
      );
    }
    if (process.env.MSL_SCREEN)
      await page.screenshot({ path: process.env.MSL_SCREEN + '.login.png' });
    await page.fill('#username', 'admin');
    await page.fill('#password', password);
    await click('登录');
    await click('导入新库');
    await page.fill('#lib-name', '本地测试库');
    const book = xlsx.utils.book_new(),
      sheet = xlsx.utils.aoa_to_sheet;
    xlsx.utils.book_append_sheet(
      book,
      sheet([
        ['谱图编号*', '化合物名称', 'Q1'],
        ['a', '甲', 20]
      ]),
      '谱图信息'
    );
    xlsx.utils.book_append_sheet(
      book,
      sheet([
        ['谱图编号*', 'm/z*', '相对强度*'],
        ['a', 10, 40]
      ]),
      '峰列表'
    );
    await page.setInputFiles('#workbook', {
      name: 'import.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer: xlsx.write(book, { type: 'buffer', bookType: 'xlsx' })
    });
    await publish();
    await text('甲');
    if (process.env.MSL_SCREEN) {
      await page.locator('.el-loading-mask').waitFor({ state: 'hidden' });
      await page.screenshot({ path: process.env.MSL_SCREEN });
    }
    await click('编辑');
    await page.fill('#main_name', '乙');
    await click('添加液相方法');
    await page.fill('#retention_time0', '1.35');
    await publish();
    await text('乙');
    await page.getByRole('checkbox').check();
    await page.selectOption('#category', { index: 1 });
    await click('更改分类');
    await click('确认发布');
    await text('乙');
    await page.getByRole('checkbox').check();
    await click('移入回收站');
    await click('确认发布');
    await click('回收站 (1)');
    await page.getByRole('checkbox').check();
    await click('恢复所选');
    await click('确认发布');
    await navigate('查看详情');
    await text('质谱方法与谱图');
    assert.match(page.url(), /\/compounds\/\d+/);
    assert.equal(await page.locator('#primary .section-active').innerText(), '谱库工作台');
    if (process.env.MSL_SCREEN)
      await page.screenshot({ path: process.env.MSL_SCREEN + '.detail.png' });
    await page.locator('#primary').getByText('谱库工作台').click();
    await page.locator('#term').waitFor();
    await page.goBack();
    await text('质谱方法与谱图');
    await page.goForward();
    await page.locator('#term').waitFor();
    await page.fill('#term', '乙');
    await click('检索');
    await text('乙');
    await navigate('查看详情');
    await text('质谱方法与谱图');
    await page.reload();
    await text('质谱方法与谱图');
    await navigate('返回列表');
    await text('乙');
    assert.equal(await page.inputValue('#term'), '乙');
    await click('跨库检索');
    await click('本地测试库 · 1');
    await text('乙');
    await page.getByRole('checkbox').check();
    await page.fill('#group-name', '交付组');
    await click('加入分组');
    await text('「交付组」已有 1 条，可在客户交付中整组加入。');
    await click('数据源更新');
    await text('数据源更新中心');
    await click('关闭');
    await navigate('客户账号');
    await page.getByText('创建在线账号').waitFor();
    await page.reload();
    assert.ok(page.url().endsWith('#/customers'));
    assert.equal(await page.evaluate(() => document.cookie.includes('masspec-local')), false);
    await click('创建在线账号');
    await page.fill('#customer', '测试客户');
    await page.fill('#login', 'reader');
    await page.fill('#new-password', password);
    await click('保存账号');
    await click('停用并注销会话');
    await text('已停用');
    await navigate('客户交付');
    await click('创建客户交付');
    await click('关闭');
    await navigate('任务与审计');
    await text('最近 200 条操作');
    await navigate('修改密码');
    await page.locator('#next').waitFor();
    await click('退出 admin');
    await text('谱库管理登录');
    await page.reload();
    await text('谱库管理登录');
    assert.deepEqual(errors, []);
  } catch (e) {
    console.error(errors, (await page.locator('body').innerText()).slice(0, 650));
    throw e;
  }
});
