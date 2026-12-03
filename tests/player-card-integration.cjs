// Read-only backend smoke + isolated browser fixtures. Never registers accounts
// or changes the existing test user's profile, avatar or training data.
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { mkdir, readFile, writeFile } = require('node:fs/promises')
const path = require('node:path')
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright')
const base = process.env.TEST_URL || 'http://127.0.0.1:5174'
const output =
  process.env.TEST_OUTPUT_DIR || path.resolve(__dirname, '../test-results/player-cards')
const created = '2026-10-21T00:00:00.000Z'
const alice = {
  id: 101,
  username: 'card_alice',
  nickname: 'Alice <img src=x onerror=alert(1)>',
  avatar_url: null,
  created_at: created,
}
const bob = {
  id: 102,
  username: 'card_bob',
  nickname: 'Bob',
  avatar_url: null,
  created_at: created,
}
function card(user) {
  return {
    user_id: user.id,
    username: user.username,
    nickname: user.nickname,
    avatar_url: user.avatar_url,
    steam_id: '76561198000000001',
    steam_friend_code: '00123456',
    wanmei_id: null,
    '5E_id': null,
    signature: '一起认真训练，一起复盘。',
    skill_level: '完美 C+ / 5E 2200',
    looking_for: '周末晚间五排，友好沟通。',
    other_game_ids: [{ game: 'Faceit', account: 'alice_01' }],
    has_platform_id: true,
    updated_at: created,
  }
}
function session(id, mode = 'gridshot', value = 100, changed = false) {
  return {
    schemaVersion: 1,
    id,
    completedAt: created,
    durationMs: 30000,
    parametersChanged: changed,
    config: {
      rulesVersion: mode === 'reaction' ? 3 : 2,
      mode,
      duration: 30,
      difficulty: 'normal',
      input: 'locked',
      sensitivity: 1,
      fov: 64,
    },
    metrics: {
      hits: 10,
      shots: 20,
      accuracy: 0.5,
      score: ['reaction', 'tracking'].includes(mode) ? null : value,
      reactionMs: mode === 'reaction' ? value : null,
      trackingRatio: mode === 'tracking' ? value : null,
    },
    events: [{ ignoredInputEvent: true }],
  }
}
;(async () => {
  await mkdir(output, { recursive: true })
  const browser = await chromium.launch({
    executablePath:
      process.env.BROWSER_EXECUTABLE || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
  })
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1050 },
    reducedMotion: 'reduce',
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  const page = await context.newPage()
  const errors = []
  const writes = []
  const unsupported = []
  const checks = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => {
    const pathname = new URL(request.url()).pathname
    if (pathname.startsWith('/api/') && request.method() !== 'GET') writes.push(pathname)
    if (
      pathname.startsWith('/api/') &&
      /\/training-bests|\/demo-highlights|\/minigames\//.test(pathname)
    )
      unsupported.push(pathname)
  })
  const check = (message) => {
    checks.push(message)
    console.log('PASS ' + message)
  }
  const ready = async () => page.locator('#startup-splash').waitFor({ state: 'detached' })
  const trainer = () => page.locator('vector-trainer')
  const emit = async (record) =>
    trainer().evaluate(
      (element, detail) =>
        element.dispatchEvent(
          new CustomEvent('training-complete', { detail, bubbles: true, composed: true }),
        ),
      record,
    )
  const values = () => page.locator('.best-value strong').allTextContents()
  const bestHeading = () => page.getByRole('heading', { name: '训练最高战绩', exact: true })
  const themeOptions = () => page.getByRole('group', { name: '背景主题' })
  const selectTheme = (label) => themeOptions().getByText(label, { exact: true }).click()
  const isTheme = (name) => page.locator(`.workspace[data-theme="${name}"]`).waitFor()
  const verifyColors = (colors) =>
    page.waitForFunction((expected) => {
      const selectors = ['.sidebar', '.workspace-main', '.replay-action']
      return selectors.every(
        (selector, index) =>
          getComputedStyle(document.querySelector(selector)).backgroundColor === expected[index],
      )
    }, colors)
  const lightSurface = async (selector) => {
    await ready()
    await page.waitForFunction((target) => {
      const surface = document.querySelector(target)
      const canvas = document.querySelector('.workspace-main')
      return (
        surface &&
        canvas &&
        getComputedStyle(surface).backgroundColor === 'rgb(255, 252, 247)' &&
        getComputedStyle(canvas).backgroundColor === 'rgb(242, 238, 231)'
      )
    }, selector)
  }
  try {
    // Verify the real implemented public-card endpoint anonymously, without fixtures.
    const id = process.env.TEST_PUBLIC_USER_ID || '1'
    const response = await context.request.get(base + `/api/v1/users/${id}/profile`)
    assert.equal(response.status(), 200)
    const existing = (await response.json()).data
    await page.goto(base + `/players/${id}`, { waitUntil: 'networkidle' })
    await ready()
    await page.locator('.player-heading h2').waitFor()
    assert.equal(await page.locator('.player-heading > p').innerText(), '@' + existing.username)
    assert.equal(await bestHeading().count(), 0)
    await page.getByRole('link', { name: '登录后加好友' }).waitFor()
    check('real anonymous public profile endpoint and card page; no invented public scores')
    await page.goto(base + '/', { waitUntil: 'networkidle' })
    await ready()
    assert.equal(await bestHeading().count(), 0)
    check('signed-out overview hides the personal bests panel')
    await page.getByRole('link', { name: '新建复盘', exact: true }).waitFor()
    assert.equal(await page.getByText('打得更多', { exact: false }).count(), 0)
    await isTheme('dark')
    await verifyColors(['rgb(21, 22, 24)', 'rgb(19, 21, 23)', 'rgb(35, 32, 30)'])
    await page.screenshot({ path: path.join(output, 'overview-dark.png'), fullPage: true })
    await selectTheme('浅色')
    await isTheme('light')
    await verifyColors(['rgb(255, 252, 247)', 'rgb(242, 238, 231)', 'rgb(247, 233, 220)'])
    await page.screenshot({ path: path.join(output, 'overview-light.png'), fullPage: true })
    await page.reload({ waitUntil: 'networkidle' })
    await ready()
    await isTheme('light')
    assert.equal(await themeOptions().getByRole('radio', { name: '浅色' }).isChecked(), true)
    await page.setViewportSize({ width: 390, height: 680 })
    await page.getByRole('button', { name: '打开导航', exact: true }).click()
    await selectTheme('深色')
    await isTheme('dark')
    await page
      .getByRole('button', { name: '关闭导航', exact: true })
      .click({ position: { x: 320, y: 300 } })
    await page.setViewportSize({ width: 1440, height: 1050 })
    await selectTheme('浅色')
    check('overview and sidebar switch palettes, remember the selection, and switch on mobile')
    await page.goto(base + '/login')
    await lightSurface('.auth-panel')

    let current = alice
    let cloudAnalyses = []
    // Friend writes are covered by social-backend-integration.cjs; this read-only
    // training/card fixture supplies the now-supported relationship reads.
    await context.route(/\/api\/v1\/friends(?:\?.*)?$/, (route) =>
      route.fulfill({
        json: { code: 0, message: 'success', data: { items: [], page: 1, pageSize: 50, total: 0 } },
      }),
    )
    await context.route('**/api/v1/friends/requests', (route) =>
      route.fulfill({
        json: {
          code: 0,
          message: 'success',
          data: { incoming: [], outgoing: [], incoming_count: 0 },
        },
      }),
    )
    await context.route('**/api/v1/users/me', (route) =>
      route.fulfill({ json: { code: 0, message: 'success', data: current } }),
    )
    await context.route('**/api/v1/users/me/profile', (route) =>
      route.fulfill({ json: { code: 0, message: 'success', data: card(current) } }),
    )
    await context.route('**/api/v1/users/me/demo-showcase', (route) =>
      route.fulfill({
        json: {
          code: 0,
          message: 'success',
          data: { enabled: false, mode: 'stats', snapshot: null },
        },
      }),
    )
    await context.route(/\/api\/v1\/lobbies(?:\?.*)?$/, (route) =>
      route.fulfill({ json: { code: 0, data: { items: [], page: 1, pageSize: 12, total: 0 } } }),
    )
    await context.route('**/api/v1/demo-analyses/parser', (route) =>
      route.fulfill({
        json: { code: 0, data: { available: true, capabilities: ['player_selection'] } },
      }),
    )
    await context.route(/\/api\/v1\/(?:matches|demo-analyses)(?:\?.*)?$/, (route) => {
      const items = new URL(route.request().url()).pathname.endsWith('/demo-analyses')
        ? cloudAnalyses
        : []
      return route.fulfill({
        json: {
          code: 0,
          message: 'success',
          data: { items, page: 1, pageSize: 100, total: items.length },
        },
      })
    })
    await context.route('**/api/v1/demo-analyses/replay-theme-fixture/**', (route) =>
      route.fulfill({ status: 404, json: { code: 40400, message: 'Fixture detail unavailable' } }),
    )
    await context.route(/\/api\/v1\/users\/\d+\/profile$/, (route) => {
      const match = new URL(route.request().url()).pathname.match(/\/users\/(\d+)\/profile$/)
      const user = match[1] === '101' ? alice : match[1] === '102' ? bob : null
      return route.fulfill({
        status: user ? 200 : 404,
        json: user
          ? { code: 0, message: 'success', data: card(user) }
          : { code: 40400, message: 'Resource not found', data: null },
      })
    })
    await page.goto(base + '/training', { waitUntil: 'networkidle' })
    await ready()
    await trainer().waitFor()
    await trainer().locator('[data-view="history"]').first().click()
    await trainer().locator('.records-panel').waitFor()
    assert.equal(
      await trainer()
        .locator('.records-panel')
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      'rgb(255, 252, 247)',
    )
    await trainer().locator('[data-view="guide"]').first().click()
    const guide = trainer().locator('.guide-panel').first()
    await guide.waitFor()
    assert.equal(
      await guide.evaluate((el) => getComputedStyle(el).backgroundColor),
      'rgb(255, 252, 247)',
    )
    await selectTheme('深色')
    await page.waitForFunction(
      () => document.querySelector('vector-trainer')?.dataset.theme === 'dark',
    )
    assert.equal(
      await guide.evaluate((el) => getComputedStyle(el).backgroundColor),
      'rgb(47, 56, 49)',
    )
    await selectTheme('浅色')
    await trainer().locator('[data-view="practice"]').first().click()
    check('training history and guide follow the theme inside the trainer')
    await emit(session('guest-shared', 'gridshot', 9900))
    assert.equal(
      await page.evaluate(
        () =>
          Object.keys(localStorage).filter((key) => key.startsWith('csdm.training.bests.')).length,
      ),
      0,
    )
    await page.evaluate(() => {
      localStorage.setItem('csdm.token', 'card-fixture-a')
      // Existing shared history must not automatically become Alice's record.
      localStorage.setItem('vector.trainer.sessions.v1', '[]')
    })
    await page.reload({ waitUntil: 'networkidle' })
    await ready()
    await trainer().waitFor()
    for (const record of [
      session('g1', 'gridshot', 120),
      session('g2', 'gridshot', 240),
      session('g3', 'gridshot', 80),
      session('r1', 'reaction', 260),
      session('r2', 'reaction', 180),
      session('s1', 'spidershot', 360),
      session('m1', 'microshot', 420),
      session('t1', 'tracking', 0.45),
      session('t2', 'tracking', 0.75),
      session('excluded', 'gridshot', 9900, true),
    ])
      await emit(record)
    await emit(session('g2', 'gridshot', 9999))
    await page.evaluate(() => localStorage.setItem('csdm.token', 'changed-during-round'))
    await emit(session('wrong-owner', 'gridshot', 9999))
    await page.evaluate(() => localStorage.setItem('csdm.token', 'card-fixture-a'))
    await page.locator('nav a[href="/"]').click()
    await bestHeading().waitFor()
    assert.deepEqual(await values(), ['240', '180', '360', '420', '75.0'])
    assert.equal(
      await page
        .locator('.best-card[data-mode="gridshot"] .best-footer')
        .innerText()
        .then((text) => text.includes('3 轮')),
      true,
    )
    await page.screenshot({ path: path.join(output, 'my-bests-desktop.png'), fullPage: true })
    await selectTheme('深色')
    await page.waitForFunction(() => {
      const user = document.querySelector('.user-pill')
      return user && getComputedStyle(user).color === 'rgb(233, 235, 237)'
    })
    await page.screenshot({ path: path.join(output, 'my-bests-dark-desktop.png'), fullPage: true })
    await selectTheme('浅色')
    await page.reload({ waitUntil: 'networkidle' })
    await ready()
    await bestHeading().waitFor()
    assert.deepEqual(await values(), ['240', '180', '360', '420', '75.0'])
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForFunction(
      () => document.querySelector('.sidebar').getBoundingClientRect().right <= 0,
    )
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.screenshot({ path: path.join(output, 'my-bests-mobile.png'), fullPage: true })
    await page.setViewportSize({ width: 1440, height: 1050 })
    check('overview shows five personal bests, persists after reload, and fits mobile width')

    cloudAnalyses = [
      {
        demo_id: 'replay-theme-fixture',
        status: 'completed',
        message: '报告已保存',
        report_available: true,
        target_player_id: '101',
        map: 'de_anubis',
        created_at: created,
        summary: { target_player_name: '训练示例' },
      },
    ]
    await page.locator('nav a[href="/replays"]').click()
    const replayRow = page.getByTestId('analysis-entry').first()
    await replayRow.getByRole('link', { name: '查看复盘', exact: true }).waitFor()
    const verifyReplayTheme = (canvas, card) =>
      page.waitForFunction(
        ([canvasColor, cardColor]) => {
          const backdrop = document.querySelector('.workspace-main')
          const row = document.querySelector('[data-testid="analysis-entry"]')
          return (
            backdrop &&
            row &&
            getComputedStyle(backdrop).backgroundColor === canvasColor &&
            getComputedStyle(row).backgroundColor === cardColor
          )
        },
        [canvas, card],
      )
    await isTheme('light')
    await verifyReplayTheme('rgb(242, 238, 231)', 'rgb(255, 252, 247)')
    await page.screenshot({ path: path.join(output, 'replays-light.png'), fullPage: true })
    await selectTheme('深色')
    await verifyReplayTheme('rgb(19, 21, 23)', 'rgb(25, 27, 29)')
    await selectTheme('浅色')
    await page.reload({ waitUntil: 'networkidle' })
    await ready()
    await isTheme('light')
    await verifyReplayTheme('rgb(242, 238, 231)', 'rgb(255, 252, 247)')
    cloudAnalyses = []
    check(
      'replay library canvas and saved report cards follow the selected theme after navigation and reload',
    )

    await page.goto(base + '/replays/new')
    await lightSurface('.automatic-upload')
    await lightSurface('.drop-zone')
    await page.screenshot({ path: path.join(output, 'upload-light.png'), fullPage: true })
    await page.goto(base + '/lobbies')
    await page.getByRole('button', { name: '发布车队', exact: true }).click()
    await lightSurface('.lobby-create')
    await page.screenshot({ path: path.join(output, 'lobbies-light.png'), fullPage: true })
    await page.goto(base + '/profile')
    await lightSurface('.profile-form')
    await page.goto(base + '/friends')
    await lightSurface('.people-panel')
    check('login, upload, lobby creation, profile and friends use the same light workspace palette')

    const sample = JSON.parse(
      await readFile(path.join(__dirname, '../docs/analysis-handoff/sample-report.json'), 'utf8'),
    )
    const details = {
      match: sample.match,
      source: { match_id: sample.match_id, package_id: sample.package_id },
      target_player_id: sample.target_player_id,
      target_player: { player_id: sample.target_player_id, name: '训练示例', team_id: 'team_a' },
      statistics: { modules: sample.report.modules },
      rounds: [
        {
          round_num: 1,
          target_side: 'ct',
          winner_side: 'ct',
          target_summary: { kills: 1, deaths: 0 },
        },
      ],
      findings: [],
      key_rounds: [],
      movement: { status: 'unavailable' },
      map: { counts: {} },
    }
    const reply = (route, data) => route.fulfill({ json: { code: 0, message: 'success', data } })
    await context.route('**/api/v1/analyses/sample-analysis-001/report', (route) =>
      reply(route, sample),
    )
    await context.route('**/api/v1/analyses/sample-analysis-001/details', (route) =>
      reply(route, details),
    )
    await context.route('**/api/v1/analyses/sample-analysis-001/ai', (route) =>
      reply(route, { ai_status: 'not_configured' }),
    )
    await context.route(`**/api/v1/analysis-packages/${sample.package_id}/events`, (route) =>
      reply(route, { match_id: sample.match_id, package_id: sample.package_id, events: [] }),
    )
    await context.route(/\/api\/v1\/matches\/.+\/analyses(?:\?.*)?$/, (route) =>
      reply(route, { items: [] }),
    )
    await context.route('**/local/library/**', (route) =>
      route.request().method() === 'POST'
        ? reply(route, { complete: true })
        : route.fulfill({ status: 404, json: { code: 40400, message: 'No cached fixture' } }),
    )
    await page.evaluate(() =>
      localStorage.setItem('csdm.token', 'fixture.' + btoa('{"sub":"101"}') + '.local'),
    )
    await page.goto(base + '/replays/sample-analysis-001')
    await lightSurface('.review-panel.performance-panel')
    await page.getByRole('img', { name: '逐回合击杀与死亡' }).locator('svg').waitFor()
    await page.screenshot({ path: path.join(output, 'report-light.png'), fullPage: true })
    await selectTheme('深色')
    await page.waitForFunction(
      () =>
        getComputedStyle(document.querySelector('.performance-panel')).backgroundColor ===
        'rgb(24, 35, 44)',
    )
    await selectTheme('浅色')
    await lightSurface('.review-panel.performance-panel')
    check('populated report and its rendered charts switch themes without leaving the report')

    await page.locator('nav a[href="/friends"]').click()
    await page.getByRole('heading', { name: '玩家与好友.' }).waitFor()
    await page.getByRole('link', { name: '我的名片', exact: true }).click()
    await page.locator('.player-heading h2').waitFor()
    assert.equal(await bestHeading().count(), 0)
    assert.equal(await page.locator('.player-heading h2 img').count(), 0)
    await page.getByText('00123456', { exact: true }).waitFor()
    await page.getByRole('link', { name: '编辑名片', exact: true }).waitFor()
    await page.getByRole('heading', { name: 'Demo 分析档案', exact: true }).waitFor()
    check(
      'native completion callback records all five modes with correct best direction, deduplication, ownership and parameter-change exclusion',
    )
    await page.getByRole('button', { name: '复制名片链接', exact: true }).click()
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), base + '/players/101')
    await page.screenshot({ path: path.join(output, 'my-card-desktop.png'), fullPage: true })
    await page.reload({ waitUntil: 'networkidle' })
    await ready()
    await page.locator('.player-heading h2').waitFor()
    assert.equal(await bestHeading().count(), 0)
    await page.setViewportSize({ width: 390, height: 844 })
    await page.waitForFunction(
      () => document.querySelector('.sidebar').getBoundingClientRect().right <= 0,
    )
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.screenshot({ path: path.join(output, 'my-card-mobile.png'), fullPage: true })
    check(
      'read-only card survives refresh, safely escapes player text, copies its link and fits mobile width',
    )

    current = bob
    await page.evaluate(() => localStorage.setItem('csdm.token', 'card-fixture-b'))
    await page.goto(base + '/', { waitUntil: 'networkidle' })
    await ready()
    await bestHeading().waitFor()
    assert.deepEqual(await values(), ['—', '—', '—', '—', '—'])
    await page.goto(base + '/players/101', { waitUntil: 'networkidle' })
    await ready()
    await page.locator('.player-heading h2').waitFor()
    assert.equal(await bestHeading().count(), 0)
    check('switching accounts or viewing another player never exposes local training records')
    await page.goto(base + '/friends', { waitUntil: 'networkidle' })
    await ready()
    assert.equal(await page.getByLabel('用户名或昵称', { exact: true }).isEnabled(), true)
    assert.equal(await page.getByRole('button', { name: '搜索', exact: true }).isEnabled(), true)
    await page.getByLabel('玩家 ID', { exact: true }).fill('abc')
    await page.getByRole('button', { name: '查看名片', exact: true }).click()
    await page.getByRole('alert').filter({ hasText: '请输入有效的数字玩家 ID' }).waitFor()
    await page.getByLabel('玩家 ID', { exact: true }).fill('101')
    await page.getByRole('button', { name: '查看名片', exact: true }).click()
    await page.waitForURL('**/players/101')
    await page.locator('.player-heading h2').waitFor()
    await page.setViewportSize({ width: 1440, height: 1050 })
    await page.goto(base + '/friends', { waitUntil: 'networkidle' })
    await ready()
    await page.screenshot({ path: path.join(output, 'friends-desktop.png'), fullPage: true })
    check(
      'friend search is enabled and real ID lookup works; social mutation coverage lives in the real backend suite',
    )
    await page.goto(base + '/players/404', { waitUntil: 'networkidle' })
    await ready()
    await page.getByRole('alert').filter({ hasText: '没有找到这位玩家' }).waitFor()
    assert.equal(await page.locator('.player-hero').count(), 0)
    await page.goto(base + '/players/invalid', { waitUntil: 'networkidle' })
    await ready()
    await page.getByRole('alert').filter({ hasText: '玩家 ID 无效' }).waitFor()
    await page.evaluate(() => localStorage.removeItem('csdm.token'))
    await page.goto(base + '/friends', { waitUntil: 'networkidle' })
    await ready()
    await page.waitForURL('**/login?redirect=/friends')
    assert.deepEqual(writes, [])
    assert.deepEqual(unsupported, [])
    assert.deepEqual(errors, [])
    check(
      'invalid IDs, missing players and protected friends page work; no backend writes or unsupported API requests',
    )

    const manifest = JSON.parse(
      await readFile(
        path.resolve(__dirname, '../public/vector-trainer/integration-source.json'),
        'utf8',
      ),
    )
    for (const file of manifest.files) {
      const data = await readFile(path.resolve(__dirname, '../public/vector-trainer', file.path))
      assert.equal(createHash('sha256').update(data).digest('hex'), file.sha256)
      const original = await readFile(path.resolve(__dirname, '..', manifest.source, file.path))
      assert.equal(createHash('sha256').update(original).digest('hex'), file.sha256)
    }
    check(`all ${manifest.files.length} native game files remain byte-for-byte unchanged`)
    await writeFile(
      path.join(output, 'result.json'),
      JSON.stringify({ checks, errors, writes, unsupported }, null, 2),
    )
    console.log(JSON.stringify({ checks, errors, writes, unsupported }, null, 2))
  } catch (error) {
    await page
      .screenshot({ path: path.join(output, 'failure.png'), fullPage: true })
      .catch(() => {})
    console.error('PAGE', page.url(), 'ERRORS', errors)
    throw error
  } finally {
    await browser.close()
  }
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
