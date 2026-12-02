import type { DayLog, Profile } from '@burnpal/shared';

export type {
  BodyAssessment,
  BodyMetrics,
  ClassId,
  Conf,
  DayLog,
  FoodItem,
  HealthData,
  MealEntry,
  MealSlot,
  Plan,
  Profile,
  Quest,
  QuestType,
  TimelineItem,
} from '@burnpal/shared';

export type Attr = 'str' | 'end' | 'agi' | 'wil';

export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  demo: boolean;
}

export interface Field<T> {
  value: T | null;
  confidence: 'high' | 'low';
}

export interface Boss {
  name: string;
  desc: string;
  days: number;
  progress: number;
  startDate: string;
  done?: boolean;
}

export interface Hero {
  level: number;
  xp: number;
  coins: number;
  gems: number;
  attrs: Record<Attr, number>;
  streak: number;
  lastActive?: string;
  title: string;
}

export interface State {
  version: 1;
  profile: Profile | null;
  llm: LlmConfig;
  hero: Hero;
  days: Record<string, DayLog>;
  inventory: string[];
  equipped: Record<string, string>;
  boss?: Boss;
  tickets: Record<string, number>;
  prefs?: { motion: boolean };
}
