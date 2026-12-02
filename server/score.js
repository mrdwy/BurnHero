import { z } from "zod";
import {
  BodyMetricsSchema,
  HealthDataSchema,
  MealEntrySchema,
  ProfileSchema,
} from "@burnpal/shared";
import { dailyXp } from "./rules/growth.js";
export const slots = ["breakfast", "lunch", "dinner", "scale"];
export const sharing = z.array(z.enum([...slots, "weight", "band"])).max(6);
const amount = (max) => z.number().min(0).max(max).optional();
const profile = ProfileSchema.omit({ name: true, cls: true }).extend({
  age: ProfileSchema.shape.age.min(18),
});
const mealCalories = MealEntrySchema.shape.total_kcal.optional();
export const report = z.strictObject({
  profile: profile.optional(),
  weight: BodyMetricsSchema.shape.weight_kg,
  meals: z
    .object({
      breakfast: mealCalories,
      lunch: mealCalories,
      dinner: mealCalories,
    })
    .default({}),
  band: z
    .object({
      steps: HealthDataSchema.shape.steps.unwrap().unwrap().optional(),
      total_min: HealthDataSchema.shape.total_min.unwrap().unwrap().optional(),
      exercise_min: HealthDataSchema.shape.exercise_min
        .unwrap()
        .unwrap()
        .min(0)
        .max(600)
        .optional(),
    })
    .default({}),
  training: z
    .object({
      resistance: amount(600),
      stretch: amount(600),
      hiit: amount(600),
      aerobic: amount(600),
    })
    .default({}),
  shares: sharing.default([]),
});
export function log(row, photos = []) {
  const d = row.data;
  return {
    weight: d.weight,
    meals: Object.fromEntries(
      Object.entries(d.meals).map(([slot, kcal]) => [
        slot,
        {
          total_kcal: kcal,
          meta: { source: photos.includes(slot) ? "screenshot" : "manual" },
        },
      ]),
    ),
    training: d.training,
    health: d.band,
    quests: [],
  };
}
export function damage(rows, date) {
  const profile = rows.find((row) => row.day === date)?.data.profile;
  if (!profile) return 0;
  const days = Object.fromEntries(rows.map((r) => [r.day, log(r, r.photos)]));
  const { xp, belowFloor } = dailyXp({ profile, days }, date);
  return belowFloor
    ? 0
    : Math.min(
        40,
        Object.values(xp).reduce((sum, v) => sum + v, 0),
      );
}
