import { spawn } from 'node:child_process';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, '../..');
const PORT = 4174;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const FIXED_DATE = '2026-12-01';
const FIXED_ISO = '2026-12-01T10:30:00+08:00';

// 1x1 PNG data URI for mock shared image
const MOCK_SHARED_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

function startPreviewServer() {
  const cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  return spawn(cmd, ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    cwd: WEB_DIR,
    stdio: 'pipe',
    shell: process.platform === 'win32',
  });
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Preview server timeout');
}

function makeLegacyState() {
  // Exact pre-Ionic v1 localStorage schema
  return {
    version: 1,
    profile: {
      name: '老版本勇者',
      cls: 'ranger',
      sex: 'female',
      age: 26,
      height: 165,
      startWeight: 68.0,
      targetWeight: 58.0,
      workoutDays: 5,
    },
    llm: {
      baseUrl: 'https://api.example.com/v1',
      apiKey: 'mock-legacy-key',
      model: 'gpt-4o-mini',
      demo: false,
    },
    hero: {
      level: 4,
      xp: 90,
      coins: 450,
      gems: 7,
      attrs: { str: 9, end: 15, agi: 11, wil: 10 },
      streak: 6,
      title: '疾风行者',
    },
    days: {
      [FIXED_DATE]: {
        meals: {
          breakfast: {
            items: [{ name: '燕麦牛奶', portion: '1碗', kcal: 280 }],
            total_kcal: 280,
            protein_g: 12,
            carb_g: 42,
            fat_g: 6,
            comment: '不错',
            text: '燕麦牛奶',
            at: '08:00',
          },
        },
        water: 4,
        weight: 64.5,
        bodyAssessment: {
          id: 'legacy-assess-1',
          measuredDate: FIXED_DATE,
          recordedAt: '2026-12-01T07:00:00.000Z',
          metrics: { weight_kg: 64.5, body_fat_pct: 23.1 },
          condition: '状态良好',
          sleepHours: '7',
          availableMinutes: '35',
        },
        health: { steps: 5200, active_kcal: 210, total_min: 430, importedAt: '08:10' },
        plan: {
          assessmentId: 'legacy-assess-1',
          coach_message: '老数据计划保持！',
          targets: { intake_kcal: 1550, burn_kcal: 350, water_cups: 8, difficulty: 2 },
          timeline: [{ time: '12:00', type: 'meal', text: '轻食午餐', kcal: 450 }],
          quests: [
            {
              id: 'q-legacy-1',
              type: 'steps',
              title: '今日步数 7000',
              target: 7000,
              unit: '步',
              difficulty: 2,
              reward_power: 20,
              reward_coin: 15,
              auto_check: 'steps',
            },
          ],
        },
        accepted: true,
        quests: [
          {
            id: 'q-legacy-1',
            type: 'steps',
            title: '今日步数 7000',
            target: 7000,
            unit: '步',
            difficulty: 2,
            reward_power: 20,
            reward_coin: 15,
            auto_check: 'steps',
          },
        ],
      },
    },
    inventory: ['boots1'],
    equipped: { 鞋子: 'boots1' },
    tickets: { rest: 2 },
    prefs: { motion: false },
  };
}

async function dispatchIonBack(page) {
  await page.evaluate(() => {
    const handlers = [];
    const ev = new CustomEvent('ionBackButton', {
      bubbles: false,
      detail: {
        register(priority, handler) {
          handlers.push({ priority, handler });
        },
      },
    });
    document.dispatchEvent(ev);
    handlers.sort((a, b) => b.priority - a.priority);
    if (handlers.length > 0) {
      let idx = 0;
      const next = () => {
        const cur = handlers[idx++];
        if (cur) cur.handler(next);
      };
      next();
    }
  });
}

async function run() {
  const serverProc = startPreviewServer();
  await waitForServer(BASE_URL);
  let browser;
  try {
    try {
      browser = await chromium.launch({ channel: 'chrome' });
    } catch {
      browser = await chromium.launch({ channel: 'msedge' });
    }

    // Test 1: Legacy localStorage compatibility + Modal/Subpage/TabRoot ionBackButton + Share Receiver + Health Connect sync
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
    await context.addInitScript(
      ({ fixedIso, stateJson, sessionJson, sharedImg }) => {
        const fixedMs = new Date(fixedIso).valueOf();
        const OrigDate = Date;
        class MockDate extends OrigDate {
          constructor(...args) {
            if (args.length === 0) super(fixedMs);
            else super(...args);
          }
          static now() {
            return fixedMs;
          }
        }
        MockDate.UTC = OrigDate.UTC;
        MockDate.parse = OrigDate.parse;
        window.Date = MockDate;

        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem('guild-session', sessionJson);
        localStorage.setItem('fat-burn-hero/v1', stateJson);

        window.__testMetrics = { exitAppCalls: 0, hcSyncCalls: 0, sharedConsumed: 0 };
        window.CapacitorPlatforms = {
          currentPlatform: {
            name: 'android',
            getPlatform: () => 'android',
            isNativePlatform: () => true,
          },
        };
        window.Capacitor = {
          PluginHeaders: [
            {
              name: 'App',
              methods: [
                { name: 'exitApp', rtype: 'promise' },
                { name: 'addListener', rtype: 'promise' },
                { name: 'removeListener', rtype: 'promise' },
              ],
            },
          ],
          nativePromise: async (pluginName, methodName) => {
            if (pluginName === 'App' && methodName === 'exitApp') {
              window.__testMetrics.exitAppCalls += 1;
            }
            return {};
          },
          nativeCallback: () => '1',
          Plugins: {
            HealthConnect: {
              checkAvailability: async () => ({
                status: 'available',
                hasAnyGranted: true,
                allGranted: true,
                activityPermissionGranted: true,
              }),
              syncToday: async () => {
                window.__testMetrics.hcSyncCalls += 1;
                return { steps: 6600, active_kcal: 260, sources: ['MockHealth'] };
              },
              consumeSharedImages: async () => {
                if (window.__testMetrics.sharedConsumed === 0) {
                  window.__testMetrics.sharedConsumed += 1;
                  return { images: [sharedImg] };
                }
                return { images: [] };
              },
              addListener: async () => ({ remove: async () => {} }),
            },
          },
        };
      },
      {
        fixedIso: FIXED_ISO,
        stateJson: JSON.stringify(makeLegacyState()),
        sessionJson: JSON.stringify({ origin: BASE_URL, id: 'u1', token: 'tok' }),
        sharedImg: MOCK_SHARED_PNG,
      },
    );

    const page = await context.newPage();
    await page.goto(BASE_URL, { waitUntil: 'networkidle' });

    // Verify Share Receiver modal appears immediately from consumeSharedImages
    await page.locator('text=收到分享图片 · 请选择识别用途 >> visible=true').waitFor();
    console.log('[behavior] Share receiver modal appeared');

    // Verify Health Connect auto-sync ran on mount
    const metricsAfterMount = await page.evaluate(() => window.__testMetrics);
    assert.ok(metricsAfterMount.hcSyncCalls >= 1, 'Health Connect auto-sync should run on mount');
    console.log('[behavior] Health Connect auto-sync ran on mount:', metricsAfterMount.hcSyncCalls);

    // Verify ionBackButton closes modal FIRST instead of exiting app
    await dispatchIonBack(page);
    await page.waitForTimeout(200);
    const modalCount = await page.locator('text=收到分享图片 · 请选择识别用途 >> visible=true').count();
    assert.equal(modalCount, 0, 'Modal should be closed by ionBackButton');
    const metricsAfterModalBack = await page.evaluate(() => window.__testMetrics);
    assert.equal(metricsAfterModalBack.exitAppCalls, 0, 'App should NOT exit when closing modal');
    console.log('[behavior] ionBackButton closed modal without exiting app');

    // Verify legacy Plan data is visible
    await page.locator('text=老数据计划保持！ >> visible=true').first().waitFor();

    // Verify legacy Hero & Quests on Home
    await page.locator('ion-tab-button:has-text("任务")').click();
    await page.locator('text=老版本勇者 >> visible=true').first().waitFor();
    await page.locator('text=今日步数 7000 >> visible=true').first().waitFor();
    // Health Connect synced steps=6600 into Home
    await page.locator('text=6600 / 7000 步 >> visible=true').first().waitFor();
    console.log('[behavior] Legacy hero, quests, and HC synced steps verified on Home');

    // Verify legacy Character data
    await page.locator('ion-tab-button:has-text("角色")').click();
    await page.locator('text=疾风行者 >> visible=true').first().waitFor();
    await page.locator('text=疾风跑鞋 >> visible=true').first().waitFor();
    console.log('[behavior] Legacy character & equipment verified');

    // Verify legacy Rewards tickets
    await page.locator('ion-tab-button:has-text("奖励")').click();
    await page.locator('text=已拥有 ×2 >> visible=true').first().waitFor();
    console.log('[behavior] Legacy rewards tickets verified');

    // Verify legacy Record & weight & meal + weigh-in modal back button + subpage back button
    await page.locator('ion-tab-button:has-text("记录")').click();
    await page.locator('text=64.5 kg >> visible=true').first().waitFor();
    await page.locator('text=280kcal >> visible=true').first().waitFor();

    // Open weigh-in modal -> press ionBackButton -> modal closes
    await page.locator('button:has-text("记录") >> visible=true').first().click();
    await page.locator('text=今日体重 >> visible=true').first().waitFor();
    await dispatchIonBack(page);
    await page.waitForTimeout(200);
    assert.equal(await page.locator('text=今日体重 >> visible=true').count(), 0, 'Weigh-in modal closed by back');

    // Navigate to subpage /record/meal -> press ionBackButton -> returns to /record
    await page.locator('text=早餐 >> visible=true').first().click();
    await page.locator('text=提交餐饮 >> visible=true').first().waitFor();
    await page.waitForTimeout(300);
    await dispatchIonBack(page);
    await page.locator('text=记录中心 >> visible=true').first().waitFor();
    assert.ok(page.url().endsWith('/record'), `Expected URL to return to /record, got ${page.url()}`);
    console.log('[behavior] Subpage ionBackButton returned to /record');

    // On tab root /record -> press ionBackButton -> exitApp called
    await dispatchIonBack(page);
    await page.waitForTimeout(200);
    const metricsAfterRootBack = await page.evaluate(() => window.__testMetrics);
    assert.equal(metricsAfterRootBack.exitAppCalls, 1, 'exitApp should be called on tab root back');
    console.log('[behavior] Tab root ionBackButton triggered exitApp');

    // Test 2: Share receiver routes into Meal screen and loads shared image
    const context2 = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2 });
    await context2.addInitScript(
      ({ stateJson, sessionJson, sharedImg }) => {
        localStorage.clear();
        localStorage.setItem('guild-session', sessionJson);
        localStorage.setItem('fat-burn-hero/v1', stateJson);
        let consumed = false;
        window.CapacitorPlatforms = {
          currentPlatform: {
            name: 'android',
            getPlatform: () => 'android',
            isNativePlatform: () => true,
          },
        };
        window.Capacitor = {
          PluginHeaders: [
            {
              name: 'App',
              methods: [
                { name: 'exitApp', rtype: 'promise' },
                { name: 'addListener', rtype: 'promise' },
              ],
            },
          ],
          nativePromise: async () => ({}),
          nativeCallback: () => '1',
          Plugins: {
            HealthConnect: {
              checkAvailability: async () => ({ status: 'available', hasAnyGranted: true, allGranted: true }),
              syncToday: async () => ({}),
              consumeSharedImages: async () => {
                if (!consumed) {
                  consumed = true;
                  return { images: [sharedImg] };
                }
                return { images: [] };
              },
              addListener: async () => ({ remove: async () => {} }),
            },
          },
        };
      },
      {
        stateJson: JSON.stringify(makeLegacyState()),
        sessionJson: JSON.stringify({ origin: BASE_URL, id: 'u1', token: 'tok' }),
        sharedImg: MOCK_SHARED_PNG,
      },
    );
    const page2 = await context2.newPage();
    await page2.route('**/api/llm', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"mock"}' }));
    await page2.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page2.locator('button:has-text("识别今日餐饮热量") >> visible=true').click();
    await page2.locator('text=提交餐饮 >> visible=true').first().waitFor();
    const mealPhotoSrc = await page2.locator('img[alt="餐饮照片"] >> visible=true').getAttribute('src');
    assert.equal(mealPhotoSrc, MOCK_SHARED_PNG, 'Shared image should populate Meal screen');
    console.log('[behavior] Share receiver routing to Meal screen verified');

    await context.close();
    await context2.close();
    console.log('[behavior] ALL BEHAVIORAL CHECKS PASSED');
  } finally {
    if (browser) await browser.close();
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(serverProc.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      serverProc.kill('SIGTERM');
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
