import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  BodyAssessmentSchema,
  BodyMetricsSchema,
  DayLogSchema,
  FoodItemSchema,
  HealthDataSchema,
  MealEntrySchema,
  PlanSchema,
  ProfileSchema,
} from '../src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../../..');

const validProfile = {
  name: '测试燃宠',
  cls: 'warrior' as const,
  sex: 'male' as const,
  age: 28,
  height: 175,
  startWeight: 78,
  targetWeight: 68,
  workoutDays: 4,
};

const validFoodItem = {
  name: '鸡胸肉',
  portion: '150g',
  kcal: 220,
  protein_g: 34,
  carb_g: 2,
  fat_g: 5,
};

const validMeal = {
  items: [validFoodItem],
  total_kcal: 220,
  protein_g: 34,
  carb_g: 2,
  fat_g: 5,
  comment: '不错',
  text: '鸡胸肉 150g',
  at: '12:00',
};

const validPlan = {
  coach_message: '稳步前进',
  targets: {
    intake_kcal: 1800,
    burn_kcal: 350,
    protein_g: 120,
    water_cups: 8,
    difficulty: 2,
  },
  timeline: [{ time: '12:00', type: 'meal', text: '午餐', kcal: 500 }],
  quests: [],
};

const validDayLog = {
  meals: { lunch: validMeal },
  water: 6,
  quests: [],
};

function expectRange(
  min: number,
  max: number,
  parseFn: (val: number) => boolean,
) {
  expect(parseFn(min - 1), `expected ${min - 1} to fail`).toBe(false);
  expect(parseFn(min), `expected ${min} to pass`).toBe(true);
  expect(parseFn(max), `expected ${max} to pass`).toBe(true);
  expect(parseFn(max + 1), `expected ${max + 1} to fail`).toBe(false);
}

describe('@burnpal/shared 数值范围边界测试（下界-1 / 下界 / 上界 / 上界+1）', () => {
  it('ProfileSchema 所有范围字段', () => {
    expectRange(10, 100, (v) => ProfileSchema.safeParse({ ...validProfile, age: v }).success);
    expectRange(100, 250, (v) => ProfileSchema.safeParse({ ...validProfile, height: v }).success);
    expectRange(20, 300, (v) => ProfileSchema.safeParse({ ...validProfile, startWeight: v }).success);
    expectRange(20, 300, (v) => ProfileSchema.safeParse({ ...validProfile, targetWeight: v }).success);
    expectRange(0, 7, (v) => ProfileSchema.safeParse({ ...validProfile, workoutDays: v }).success);
  });

  it('BodyMetricsSchema 所有范围字段与可选缺省', () => {
    expectRange(20, 300, (v) => BodyMetricsSchema.safeParse({ weight_kg: v }).success);
    expectRange(3, 70, (v) => BodyMetricsSchema.safeParse({ body_fat_pct: v }).success);
    expectRange(5, 150, (v) => BodyMetricsSchema.safeParse({ muscle_kg: v }).success);
    expectRange(1, 60, (v) => BodyMetricsSchema.safeParse({ visceral_fat: v }).success);
    expectRange(500, 5000, (v) => BodyMetricsSchema.safeParse({ bmr_kcal: v }).success);
    expect(BodyMetricsSchema.safeParse({}).success).toBe(true);
  });

  it('FoodItemSchema 与 MealEntrySchema 热量及三大营养素范围字段', () => {
    expectRange(0, 5000, (v) => FoodItemSchema.safeParse({ ...validFoodItem, kcal: v }).success);
    expectRange(0, 1000, (v) => FoodItemSchema.safeParse({ ...validFoodItem, protein_g: v }).success);
    expectRange(0, 1000, (v) => FoodItemSchema.safeParse({ ...validFoodItem, carb_g: v }).success);
    expectRange(0, 1000, (v) => FoodItemSchema.safeParse({ ...validFoodItem, fat_g: v }).success);

    expectRange(0, 5000, (v) => MealEntrySchema.safeParse({ ...validMeal, total_kcal: v }).success);
    expectRange(0, 1000, (v) => MealEntrySchema.safeParse({ ...validMeal, protein_g: v }).success);
    expectRange(0, 1000, (v) => MealEntrySchema.safeParse({ ...validMeal, carb_g: v }).success);
    expectRange(0, 1000, (v) => MealEntrySchema.safeParse({ ...validMeal, fat_g: v }).success);

    // 可选三大营养素缺省应允许
    const { protein_g: _p, carb_g: _c, fat_g: _f, ...minimalFood } = validFoodItem;
    expect(FoodItemSchema.safeParse(minimalFood).success).toBe(true);
  });

  it('HealthDataSchema 步数、距离、心率与睡眠各项范围字段', () => {
    expectRange(0, 100000, (v) => HealthDataSchema.safeParse({ steps: v }).success);
    expectRange(0, 200, (v) => HealthDataSchema.safeParse({ distance_km: v }).success);
    expectRange(30, 230, (v) => HealthDataSchema.safeParse({ avg_heart_rate: v }).success);
    expectRange(0, 1440, (v) => HealthDataSchema.safeParse({ total_min: v }).success);
    expectRange(0, 1440, (v) => HealthDataSchema.safeParse({ deep_min: v }).success);
    expectRange(0, 1440, (v) => HealthDataSchema.safeParse({ light_min: v }).success);
    expectRange(0, 1440, (v) => HealthDataSchema.safeParse({ rem_min: v }).success);
    expectRange(0, 1440, (v) => HealthDataSchema.safeParse({ awake_min: v }).success);

    // 可选和 null 缺省应允许
    expect(HealthDataSchema.safeParse({}).success).toBe(true);
    expect(
      HealthDataSchema.safeParse({ steps: null, distance_km: null, avg_heart_rate: null, total_min: null }).success,
    ).toBe(true);
  });

  it('PlanSchema 与 DayLogSchema 范围字段', () => {
    expectRange(0, 1000, (v) =>
      PlanSchema.safeParse({
        ...validPlan,
        targets: { ...validPlan.targets, protein_g: v },
      }).success,
    );
    expectRange(0, 30, (v) =>
      PlanSchema.safeParse({
        ...validPlan,
        targets: { ...validPlan.targets, water_cups: v },
      }).success,
    );
    expectRange(20, 300, (v) => DayLogSchema.safeParse({ ...validDayLog, weight: v }).success);
    expectRange(0, 30, (v) => DayLogSchema.safeParse({ ...validDayLog, water: v }).success);
  });
});

describe('boundary-findings.json 四类异常问题拦截测试', () => {
  it('1. 空报告建角：拒绝空体脂报告指标与空昵称', () => {
    const emptyReport = BodyAssessmentSchema.safeParse({
      id: 'assess-empty',
      measuredDate: '2026-11-30',
      recordedAt: '2026-11-30T10:00:00Z',
      metrics: {},
      condition: '',
      sleepHours: '',
      availableMinutes: '',
    });
    expect(emptyReport.success).toBe(false);

    const emptyName = ProfileSchema.safeParse({ ...validProfile, name: '   ' });
    expect(emptyName.success).toBe(false);
  });

  it('2. 越界资料：拒绝 startWeight=0 与 workoutDays=9', () => {
    expect(ProfileSchema.safeParse({ ...validProfile, startWeight: 0 }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...validProfile, workoutDays: 9 }).success).toBe(false);
  });

  it('3. 负体重：拒绝 weight=-20', () => {
    expect(BodyMetricsSchema.safeParse({ weight_kg: -20 }).success).toBe(false);
    expect(DayLogSchema.safeParse({ ...validDayLog, weight: -20 }).success).toBe(false);
    expect(ProfileSchema.safeParse({ ...validProfile, startWeight: -20 }).success).toBe(false);
  });

  it('4. 负热量：拒绝 kcal=-500 与 total_kcal=-500', () => {
    expect(FoodItemSchema.safeParse({ ...validFoodItem, kcal: -500 }).success).toBe(false);
    expect(MealEntrySchema.safeParse({ ...validMeal, total_kcal: -500 }).success).toBe(false);
  });
});

describe('review/backup.json 真实老数据兼容测试', () => {
  it('profile 与每天的 DayLog 全部通过新 schema', () => {
    const raw = fs.readFileSync(path.join(REPO_ROOT, 'review', 'backup.json'), 'utf8');
    const backup = JSON.parse(raw) as { profile?: unknown; days: Record<string, unknown> };

    if (backup.profile) {
      const pRes = ProfileSchema.safeParse(backup.profile);
      expect(pRes.success, `profile failed: ${JSON.stringify(pRes.error?.issues)}`).toBe(true);
    }

    const entries = Object.entries(backup.days);
    expect(entries.length).toBeGreaterThan(0);
    for (const [dayKey, dayVal] of entries) {
      const dRes = DayLogSchema.safeParse(dayVal);
      expect(dRes.success, `day ${dayKey} failed: ${JSON.stringify(dRes.error?.issues)}`).toBe(true);
    }
  });
});
