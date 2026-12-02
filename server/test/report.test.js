import test from "node:test";
import assert from "node:assert/strict";
import { ProfileSchema } from "@burnpal/shared";
import { report } from "../score.js";
import { makeApp } from "../app.js";

const profile = {
  sex: "male",
  age: 28,
  height: 175,
  startWeight: 72,
  targetWeight: 70,
  workoutDays: 3,
};

test("上报保留默认值、简化资料、数字餐食和嵌套未知字段处理", () => {
  assert.deepEqual(report.parse({}), {
    meals: {}, band: {}, training: {}, shares: [],
  });
  assert.deepEqual(report.parse({
    profile: { ...profile, name: "ignored", cls: "warrior" },
    meals: { breakfast: 5000, snack: 100 },
    band: { steps: 100000, total_min: 1440, exercise_min: 600, score: 80 },
    training: { resistance: 600 },
    shares: ["breakfast", "scale", "weight", "band"],
  }), {
    profile,
    meals: { breakfast: 5000 },
    band: { steps: 100000, total_min: 1440, exercise_min: 600 },
    training: { resistance: 600 },
    shares: ["breakfast", "scale", "weight", "band"],
  });
  assert.equal(report.safeParse({ extra: true }).success, false);
});

const profileFields = ["height", "startWeight", "targetWeight", "workoutDays"];
for (const field of profileFields) {
  test(`上报资料 ${field} 复用共享字段规则`, () => {
    for (const value of [9, 10, 17, 18, 19, 20, 24, 25, 99, 100, 101, 110, 250, 300, 301, 350]) {
      assert.equal(
        report.safeParse({ profile: { ...profile, [field]: value } }).success,
        ProfileSchema.shape[field].safeParse(value).success,
      );
    }
  });
}

test("上报资料 age 保持 18 岁产品策略下限（共享包仍为 10-100）", () => {
  assert.equal(ProfileSchema.shape.age.safeParse(10).success, true);
  assert.equal(ProfileSchema.shape.age.safeParse(17).success, true);
  assert.equal(report.safeParse({ profile: { ...profile, age: 10 } }).success, false);
  assert.equal(report.safeParse({ profile: { ...profile, age: 17 } }).success, false);
  assert.equal(report.safeParse({ profile: { ...profile, age: 18 } }).success, true);
  assert.equal(report.safeParse({ profile: { ...profile, age: 100 } }).success, true);
  assert.equal(report.safeParse({ profile: { ...profile, age: 101 } }).success, false);
});

test("上报拒绝越界体重并保留原有餐食、手环、训练、分享限制", () => {
  for (const weight of [20, 300]) assert.equal(report.safeParse({ weight }).success, true);
  for (const payload of [
    { weight: 19 }, { weight: 301 },
    { meals: { lunch: -1 } }, { meals: { dinner: 5001 } },
    { band: { steps: -1 } }, { band: { steps: 100001 } },
    { band: { total_min: 1441 } }, { band: { exercise_min: 601 } },
    { band: { steps: null } }, { band: { total_min: null } },
    { band: { exercise_min: null } }, { training: { aerobic: 601 } },
    { shares: ["snack"] }, { shares: Array(7).fill("weight") },
  ]) assert.equal(report.safeParse(payload).success, false);
});

test("共享规则校验失败仍返回原有 400 JSON", async (context) => {
  const app = await makeApp({
    pool: { async query() { return { rows: [{ id: "player", team: "team" }] }; } },
    images: {},
    secret: "shared-schema-test-secret-at-least-32-bytes",
  });
  context.after(() => app.close());
  await app.ready();
  const token = app.jwt.sign({ sub: "player" });
  const response = await app.inject({
    method: "PUT",
    url: "/api/days/2026-11-21",
    headers: { authorization: `Bearer ${token}` },
    payload: { weight: 19 },
  });
  assert.equal(response.statusCode, 400);
  assert.deepEqual(response.json(), { error: "输入格式无效" });
});
