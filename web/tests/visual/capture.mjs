import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, '../..');
const REPO_DIR = path.resolve(WEB_DIR, '..');

const phase = process.argv[2] || 'baseline';
const outRoot = path.resolve(REPO_DIR, 'review', 'ionic-shell', phase);

const FIXED_DATE = '2026-12-01';
const PREV_DATE = '2026-11-30';
const FIXED_ISO = '2026-12-01T10:30:00+08:00';
const PORT = Number(process.env.VISUAL_PORT || 4173);
const BASE_URL = process.env.BASE_URL || `http://127.0.0.1:${PORT}`;

const VIEWPORTS = [
  { name: '375x812', width: 375, height: 812 },
  { name: '360x740', width: 360, height: 740 },
  { name: '1280x800', width: 1280, height: 800 },
];

const MOCK_ASSESSMENT = {
  id: 'assess-20261201',
  measuredDate: FIXED_DATE,
  recordedAt: '2026-12-01T08:00:00.000Z',
  metrics: {
    weight_kg: 80.2,
    body_fat_pct: 24.5,
    muscle_kg: 34.2,
    visceral_fat: 9,
    bmr_kcal: 1720,
    bmi: 26.2,
  },
  condition: '昨晚休息不错，右膝轻微酸痛',
  sleepHours: '7.5',
  availableMinutes: '40',
  reportResponse: '体重 80.2kg，体脂率 24.5%，骨骼肌 34.2kg，基础代谢 1720kcal。',
};

const MOCK_LLM_READY = {
  baseUrl: 'https://api.example.com/v1',
  apiKey: 'mock-visual-test-key',
  model: 'gpt-4o-mini',
  demo: false,
};

const MOCK_LLM_EMPTY = {
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
  demo: false,
};

const MOCK_QUESTS = [
  {
    id: 'q-steps',
    type: 'steps',
    title: '今日快走 8000 步',
    target: 8000,
    unit: '步',
    difficulty: 2,
    reward_power: 20,
    reward_coin: 15,
    auto_check: 'steps',
  },
  {
    id: 'q-water',
    type: 'water',
    title: '饮水 8 杯',
    target: 8,
    unit: '杯',
    difficulty: 1,
    reward_power: 10,
    reward_coin: 10,
    auto_check: 'water',
  },
  {
    id: 'q-meal-lunch',
    type: 'meal',
    title: '午餐控制 600kcal 内',
    target: 600,
    unit: 'kcal',
    difficulty: 2,
    reward_power: 15,
    reward_coin: 10,
    auto_check: 'meal:lunch',
  },
  {
    id: 'q-workout',
    type: 'workout',
    title: '核心力量训练 20 分钟',
    target: 1,
    unit: '次',
    difficulty: 3,
    reward_power: 25,
    reward_coin: 20,
    auto_check: 'manual',
    manualProgress: 1,
  },
];

function makeFullState() {
  return {
    version: 1,
    profile: {
      name: '勇者阿飞',
      cls: 'warrior',
      sex: 'male',
      age: 28,
      height: 175,
      startWeight: 82.0,
      targetWeight: 72.0,
      workoutDays: 4,
    },
    llm: MOCK_LLM_READY,
    hero: {
      level: 3,
      xp: 140,
      coins: 320,
      gems: 4,
      attrs: { str: 12, end: 10, agi: 8, wil: 9 },
      streak: 5,
      lastActive: PREV_DATE,
      title: '燃脂新兵',
    },
    days: {
      [PREV_DATE]: {
        meals: {},
        water: 6,
        quests: [],
        weight: 80.6,
        health: {
          steps: 8200,
          active_kcal: 380,
          total_min: 440,
          deep_min: 105,
          light_min: 230,
          rem_min: 80,
          awake_min: 25,
          score: 84,
          importedAt: '22:10',
        },
      },
      [FIXED_DATE]: {
        meals: {
          breakfast: {
            items: [
              { name: '全麦吐司', portion: '2片', grams: 70, kcal: 180, protein_g: 6, carb_g: 34, fat_g: 2 },
              { name: '水煮蛋', portion: '2个', grams: 100, kcal: 144, protein_g: 12, carb_g: 1, fat_g: 10 },
            ],
            total_kcal: 324,
            protein_g: 18,
            carb_g: 35,
            fat_g: 12,
            comment: '优质蛋白搭配复合碳水，开局很稳！',
            text: '两片全麦吐司加两个水煮蛋',
            at: '08:15',
          },
        },
        water: 5,
        weight: 80.2,
        bodyAssessment: MOCK_ASSESSMENT,
        health: {
          steps: 6540,
          active_kcal: 310,
          distance_km: 4.8,
          avg_heart_rate: 118,
          bed_time: '23:15',
          wake_time: '06:55',
          total_min: 460,
          deep_min: 110,
          light_min: 240,
          rem_min: 85,
          awake_min: 25,
          score: 86,
          importedAt: '07:30',
        },
        plan: {
          assessmentId: MOCK_ASSESSMENT.id,
          rawResponse: '今日建议：控制总摄入 1750 kcal，完成 8000 步快走与核心拉伸。',
          coach_message: '精神不错！今天以中低强度有氧和稳定饮食为主。',
          status_effect: { name: '精力充沛', effect: '全属性 +1' },
          targets: { intake_kcal: 1750, burn_kcal: 420, protein_g: 125, water_cups: 8, difficulty: 3 },
          timeline: [
            { time: '08:00', type: 'meal', text: '高蛋白早餐', kcal: 350, done: true },
            { time: '12:30', type: 'meal', text: '鸡胸肉糙米饭', kcal: 550 },
            { time: '18:30', type: 'workout', text: '快走 40 分钟', kcal: 280 },
            { time: '23:00', type: 'sleep', text: '准备入睡' },
          ],
          quests: MOCK_QUESTS,
          boss: { name: '懒惰史莱姆王', desc: '连续 5 天完成热量缺口与步数', days: 5 },
        },
        accepted: true,
        quests: MOCK_QUESTS,
      },
    },
    inventory: ['helm1', 'sword1', 'boots1'],
    equipped: { 头盔: 'helm1', 武器: 'sword1', 鞋子: 'boots1' },
    boss: { name: '懒惰史莱姆王', desc: '连续 5 天完成热量缺口与步数', days: 5, progress: 3, startDate: '2026-11-29' },
    tickets: { rest: 1 },
    prefs: { motion: false },
  };
}

function makeApiSetupState() {
  return {
    version: 1,
    profile: null,
    llm: MOCK_LLM_EMPTY,
    hero: { level: 1, xp: 0, coins: 100, gems: 0, attrs: { str: 5, end: 5, agi: 5, wil: 5 }, streak: 0, title: '新手勇者' },
    days: {},
    inventory: [],
    equipped: {},
    tickets: {},
    prefs: { motion: false },
  };
}

function makeBodyCheckState() {
  return {
    ...makeApiSetupState(),
    llm: MOCK_LLM_READY,
  };
}

function makeOnboardingState() {
  return {
    ...makeBodyCheckState(),
    days: {
      [FIXED_DATE]: {
        meals: {},
        water: 0,
        quests: [],
        bodyAssessment: MOCK_ASSESSMENT,
      },
    },
  };
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function startPreviewServer() {
  const cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const child = spawn(cmd, ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    cwd: WEB_DIR,
    stdio: 'pipe',
    shell: process.platform === 'win32',
  });
  return child;
}

async function setupMockPage(browser, viewport, stateObj) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 2,
  });

  await context.addInitScript(
    ({ fixedIso, stateJson, sessionJson }) => {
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

      try {
        localStorage.clear();
        sessionStorage.clear();
        localStorage.setItem('guild-session', sessionJson);
        localStorage.setItem('fat-burn-hero/v1', stateJson);
      } catch {}
    },
    {
      fixedIso: FIXED_ISO,
      stateJson: JSON.stringify(stateObj),
      sessionJson: JSON.stringify({ origin: BASE_URL, id: 'mock-user-1', token: 'mock-session-token' }),
    },
  );

  const page = await context.newPage();

  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    if (url.endsWith('/api/me')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          guild: { name: '燃脂小分队', code: 'BURN88', capacity: 4 },
          consent: true,
        }),
      });
    }
    if (url.endsWith('/api/feed')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'feed-1',
            name: '队友小凯',
            day: FIXED_DATE,
            weight: 74.5,
            band: { steps: 9120, kcal: 420 },
            photos: {},
            likes: 3,
            comments: [{ name: '勇者阿飞', body: '今天配速很稳！' }],
          },
        ]),
      });
    }
    if (url.endsWith('/api/boss')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ week: '2026-W49', hp: 1000, remaining: 640 }),
      });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
  });

  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      Array.from(document.images).map((img) =>
        img.complete ? Promise.resolve() : new Promise((res) => { img.onload = res; img.onerror = res; }),
      ),
    );
  });

  return { context, page };
}

async function settleAndShoot(page, outDir, name) {
  await page.waitForTimeout(350);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      Array.from(document.images).map((img) =>
        img.complete ? Promise.resolve() : new Promise((res) => { img.onload = res; img.onerror = res; }),
      ),
    );
  });
  await page.screenshot({ path: path.join(outDir, `${name}.png`), fullPage: false });
}

async function clickTab(page, label) {
  const ionTab = page.locator(`ion-tab-button:has-text("${label}")`).first();
  if ((await ionTab.count()) > 0) {
    await ionTab.click();
    return;
  }
  await page.locator(`nav.nav button:has-text("${label}")`).first().click();
}

async function clickBack(page, fallbackTabLabel) {
  const backBtn = page.locator('ion-back-button:visible, button[aria-label="返回"]:visible').first();
  if ((await backBtn.count()) > 0) {
    await backBtn.click();
    return;
  }
  if (fallbackTabLabel) {
    await clickTab(page, fallbackTabLabel);
  }
}

async function waitVisibleText(page, text) {
  await page.locator(`text=${text} >> visible=true`).first().waitFor();
}

async function run() {
  fs.mkdirSync(outRoot, { recursive: true });
  let serverProc = null;
  if (!process.env.BASE_URL) {
    serverProc = startPreviewServer();
    await waitForServer(BASE_URL);
  }

  let browser;
  try {
    try {
      browser = await chromium.launch({ channel: 'chrome' });
    } catch {
      browser = await chromium.launch({ channel: 'msedge' });
    }

    for (const vp of VIEWPORTS) {
      const vpDir = path.join(outRoot, vp.name);
      fs.mkdirSync(vpDir, { recursive: true });
      console.log(`[visual:${phase}] Viewport ${vp.name}`);

      // Round 1: API Setup
      {
        const { context, page } = await setupMockPage(browser, vp, makeApiSetupState());
        await waitVisibleText(page, '连接你的 AI 教练');
        await settleAndShoot(page, vpDir, 'api-setup');
        await context.close();
      }

      // Round 2: BodyCheck
      {
        const { context, page } = await setupMockPage(browser, vp, makeBodyCheckState());
        await waitVisibleText(page, '身体状况与报告');
        await settleAndShoot(page, vpDir, 'body');
        await context.close();
      }

      // Round 3: Onboarding
      {
        const { context, page } = await setupMockPage(browser, vp, makeOnboardingState());
        await waitVisibleText(page, '完善勇者资料');
        await settleAndShoot(page, vpDir, 'onboarding');
        await context.close();
      }

      // Round 4: All main tabs and subpages
      {
        const { context, page } = await setupMockPage(browser, vp, makeFullState());

        // 1. Plan (initial route)
        await waitVisibleText(page, '今日建议依据');
        await settleAndShoot(page, vpDir, 'plan');

        // 2. Home
        await clickTab(page, '任务');
        await waitVisibleText(page, '今日任务');
        await settleAndShoot(page, vpDir, 'home');

        // 3. Character
        await clickTab(page, '角色');
        await waitVisibleText(page, '连续打卡');
        await settleAndShoot(page, vpDir, 'char');

        // 4. Settings (from Character)
        await page.locator('button:has-text("设置") >> visible=true').first().click();
        await waitVisibleText(page, '导出备份（不含 Key）');
        await settleAndShoot(page, vpDir, 'settings');
        await clickBack(page, '角色');
        await waitVisibleText(page, '连续打卡');

        // 5. OnlineGuild (from Character)
        await page.locator('button:has-text("线上战队") >> visible=true').first().click();
        await waitVisibleText(page, '燃脂小分队');
        await settleAndShoot(page, vpDir, 'online-guild');
        await clickBack(page, '角色');
        await waitVisibleText(page, '连续打卡');

        // 6. Rewards
        await clickTab(page, '奖励');
        await waitVisibleText(page, '每日宝箱');
        await settleAndShoot(page, vpDir, 'rewards');

        // 7. Record
        await clickTab(page, '记录');
        await waitVisibleText(page, '记录中心');
        await settleAndShoot(page, vpDir, 'record');

        // 8. Meal (from Record)
        await page.locator('text=早餐 >> visible=true').first().click();
        await waitVisibleText(page, '提交餐饮');
        await settleAndShoot(page, vpDir, 'meal');
        await clickBack(page, '记录');
        await waitVisibleText(page, '记录中心');

        // 9. Import (from Record)
        await page.locator('button:has-text("上传截图") >> visible=true').first().click();
        await waitVisibleText(page, '截图导入');
        await settleAndShoot(page, vpDir, 'import');
        await clickBack(page, '记录');
        await waitVisibleText(page, '记录中心');

        // 10. Sleep (from Record)
        await page.locator('.panel:has(h3:has-text("睡眠")) >> visible=true').first().click();
        await waitVisibleText(page, '近 7 天睡眠');
        await settleAndShoot(page, vpDir, 'sleep');

        await context.close();
      }
    }

    console.log(`[visual:${phase}] Done -> ${outRoot}`);
  } finally {
    if (browser) await browser.close();
    if (serverProc) {
      if (process.platform === 'win32') {
        spawn('taskkill', ['/pid', String(serverProc.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        serverProc.kill('SIGTERM');
      }
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
