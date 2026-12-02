import { z } from 'zod';

const weightSchema = z.number().min(20).max(300);
const mealCaloriesSchema = z.number().min(0).max(5000);
const macronutrientSchema = z.number().min(0).max(1000);
const sleepMinutesSchema = z.number().min(0).max(1440);
const waterCupsSchema = z.number().min(0).max(30);

export const ClassIdSchema = z.enum(['warrior', 'ranger', 'monk']);
export const MealSlotSchema = z.enum(['breakfast', 'lunch', 'dinner', 'snack']);
export const ConfSchema = z.enum(['high', 'low']);
export const QuestTypeSchema = z.enum(['steps', 'water', 'meal', 'workout', 'sleep', 'record']);

export const ProfileSchema = z.object({
  name: z.string().refine((name) => name.trim().length > 0, '姓名不能为空'),
  cls: ClassIdSchema,
  sex: z.enum(['male', 'female']),
  age: z.number().int().min(10).max(100),
  height: z.number().min(100).max(250),
  startWeight: weightSchema,
  targetWeight: weightSchema,
  workoutDays: z.number().int().min(0).max(7),
});

export const BodyMetricsSchema = z.object({
  weight_kg: weightSchema.optional(),
  body_fat_pct: z.number().min(3).max(70).optional(),
  muscle_kg: z.number().min(5).max(150).optional(),
  visceral_fat: z.number().min(1).max(60).optional(),
  bmr_kcal: z.number().min(500).max(5000).optional(),
  bmi: z.number().optional(),
});

export const BodyAssessmentSchema = z.object({
  id: z.string(),
  measuredDate: z.string(),
  recordedAt: z.string(),
  metrics: BodyMetricsSchema.refine(
    (metrics) => Object.values(metrics).some((value) => value !== undefined),
    '身体报告至少需要一项有效指标',
  ),
  condition: z.string(),
  sleepHours: z.union([z.string(), z.number()]),
  availableMinutes: z.union([z.string(), z.number()]),
  reportResponse: z.string().optional(),
});

export const FoodItemSchema = z.object({
  name: z.string(),
  portion: z.string(),
  grams: z.number().optional(),
  kcal: mealCaloriesSchema,
  protein_g: macronutrientSchema.optional(),
  carb_g: macronutrientSchema.optional(),
  fat_g: macronutrientSchema.optional(),
  confidence: ConfSchema.optional(),
});

export const MealEntrySchema = z.object({
  items: z.array(FoodItemSchema),
  total_kcal: mealCaloriesSchema,
  protein_g: macronutrientSchema,
  carb_g: macronutrientSchema,
  fat_g: macronutrientSchema,
  comment: z.string(),
  text: z.string(),
  at: z.string(),
});

export const HealthDataSchema = z.object({
  steps: z.number().min(0).max(100000).nullable().optional(),
  active_kcal: z.number().nullable().optional(),
  distance_km: z.number().min(0).max(200).nullable().optional(),
  avg_heart_rate: z.number().min(30).max(230).nullable().optional(),
  exercise_min: z.number().nullable().optional(),
  bed_time: z.string().nullable().optional(),
  wake_time: z.string().nullable().optional(),
  total_min: sleepMinutesSchema.nullable().optional(),
  deep_min: sleepMinutesSchema.nullable().optional(),
  light_min: sleepMinutesSchema.nullable().optional(),
  rem_min: sleepMinutesSchema.nullable().optional(),
  awake_min: sleepMinutesSchema.nullable().optional(),
  score: z.number().nullable().optional(),
  importedAt: z.string().optional(),
});

export const QuestSchema = z.object({
  id: z.string(),
  type: QuestTypeSchema,
  title: z.string(),
  target: z.number(),
  unit: z.string(),
  difficulty: z.number(),
  reward_power: z.number(),
  reward_coin: z.number(),
  auto_check: z.string(),
  manualProgress: z.number().optional(),
  claimed: z.boolean().optional(),
});

export const TimelineItemSchema = z.object({
  time: z.string(),
  type: z.string(),
  text: z.string(),
  kcal: z.number().optional(),
  done: z.boolean().optional(),
});

export const PlanSchema = z.object({
  assessmentId: z.string().optional(),
  rawResponse: z.string().optional(),
  coach_message: z.string(),
  status_effect: z.object({ name: z.string(), effect: z.string() }).nullable().optional(),
  targets: z.object({
    intake_kcal: z.number(),
    burn_kcal: z.number(),
    protein_g: macronutrientSchema.optional(),
    water_cups: waterCupsSchema,
    difficulty: z.number(),
  }),
  timeline: z.array(TimelineItemSchema),
  quests: z.array(QuestSchema),
  boss: z.object({ name: z.string(), desc: z.string(), days: z.number() }).nullable().optional(),
});

export const DayLogSchema = z.object({
  meals: z.partialRecord(MealSlotSchema, MealEntrySchema),
  health: HealthDataSchema.optional(),
  weight: weightSchema.optional(),
  bodyAssessment: BodyAssessmentSchema.optional(),
  water: waterCupsSchema,
  plan: PlanSchema.optional(),
  accepted: z.boolean().optional(),
  quests: z.array(QuestSchema),
  chestOpened: z.boolean().optional(),
  bossChecked: z.boolean().optional(),
});

export type ClassId = z.infer<typeof ClassIdSchema>;
export type MealSlot = z.infer<typeof MealSlotSchema>;
export type Conf = z.infer<typeof ConfSchema>;
export type QuestType = z.infer<typeof QuestTypeSchema>;
export type Profile = z.infer<typeof ProfileSchema>;
export type BodyMetrics = z.infer<typeof BodyMetricsSchema>;
export type BodyAssessment = z.infer<typeof BodyAssessmentSchema>;
export type FoodItem = z.infer<typeof FoodItemSchema>;
export type MealEntry = z.infer<typeof MealEntrySchema>;
export type HealthData = z.infer<typeof HealthDataSchema>;
export type Quest = z.infer<typeof QuestSchema>;
export type TimelineItem = z.infer<typeof TimelineItemSchema>;
export type Plan = z.infer<typeof PlanSchema>;
export type DayLog = z.infer<typeof DayLogSchema>;
