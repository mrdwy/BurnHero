import { useEffect, useSyncExternalStore } from 'react';
import { day, today, useStore } from '../store';
import type { DayLog, State } from '../types';
import { MOCK_PET, pickPetDiary } from './mockPet';
import type { PetAction, PetStage, PetState, PetStats } from './types';

export const WEEKLY_GROWTH_CAP = 60;

export const clampStat = (value: number): number => Math.max(30, Math.min(100, Math.round(value)));

function stageFromLevel(level: number, fallback: PetStage): PetStage {
  if (level >= 10) return 'adult';
  if (level >= 5) return 'teen';
  if (level >= 1) return 'baby';
  return fallback;
}

// TODO(T19): 换成 @burnpal/shared/pet applyEvents
export function mapDayLogToPetState(
  base: PetState,
  appState: State,
  dayKey = today(),
  overrideAction: PetAction | null = null,
): PetState {
  const d: DayLog = day(appState, dayKey);
  const mealCount = Object.keys(d.meals ?? {}).length;
  const waterCups = Number(d.water) || 0;
  const sleepMin = d.health?.total_min;
  const steps = d.health?.steps;

  const stats: PetStats = {
    satiety: mealCount > 0 ? clampStat(mealCount * 25) : base.stats.satiety,
    hygiene: waterCups > 0 ? clampStat(waterCups * 10) : base.stats.hygiene,
    energy: sleepMin != null ? clampStat((sleepMin / 480) * 100) : base.stats.energy,
    mood: steps != null ? clampStat((steps / 10000) * 100) : base.stats.mood,
  };

  const hasLowStat = stats.satiety < 50 || stats.hygiene < 50 || stats.energy < 50 || stats.mood < 50;
  const derivedAction: PetAction = hasLowStat ? 'miss' : 'idle';
  const action: PetAction = overrideAction ?? derivedAction;

  const dayEntries = Object.keys(appState.days ?? {}).length;
  const companionDays = Math.max(base.companionDays, dayEntries, appState.hero?.streak ?? 0);
  const bondLevel = Math.max(1, appState.hero?.level ?? base.bondLevel);
  const pawCoins = appState.profile ? (appState.hero?.coins ?? base.pawCoins) : base.pawCoins;
  const name = base.name;

  // 本周成长值粗略按记录进度计算，上限 60
  const carePoints =
    mealCount * 6 +
    Math.min(8, waterCups) * 2 +
    (sleepMin != null ? 10 : 0) +
    (steps != null && steps >= 5000 ? 10 : steps != null ? 5 : 0);
  const weeklyGrowth = Math.min(WEEKLY_GROWTH_CAP, Math.max(base.weeklyGrowth, carePoints));
  const growth = Math.max(base.growth, weeklyGrowth + (bondLevel - 1) * 20);

  return {
    ...base,
    name,
    stage: stageFromLevel(bondLevel, base.stage),
    stats,
    growth,
    weeklyGrowth,
    weeklyGrowthCap: WEEKLY_GROWTH_CAP,
    bondLevel,
    companionDays,
    pawCoins,
    action,
    diary: pickPetDiary(stats, action, name, d),
  };
}

interface TransientAction {
  action: PetAction;
  until: number;
}

let transient: TransientAction | null = null;
const actionSubs = new Set<() => void>();
let clearTimer: ReturnType<typeof setTimeout> | null = null;

function notifyActionSubs() {
  actionSubs.forEach((fn) => fn());
}

export function triggerPetAction(action: PetAction, durationMs = 2400) {
  if (clearTimer) {
    clearTimeout(clearTimer);
    clearTimer = null;
  }
  transient = { action, until: Date.now() + durationMs };
  notifyActionSubs();
  clearTimer = setTimeout(() => {
    if (transient && Date.now() >= transient.until) {
      transient = null;
      notifyActionSubs();
    }
  }, durationMs + 20);
}

export function clearPetAction() {
  if (clearTimer) {
    clearTimeout(clearTimer);
    clearTimer = null;
  }
  if (transient) {
    transient = null;
    notifyActionSubs();
  }
}

function getActiveAction(): PetAction | null {
  if (!transient) return null;
  if (Date.now() >= transient.until) {
    transient = null;
    return null;
  }
  return transient.action;
}

export function usePetState(): PetState {
  const appState = useStore((s) => s);
  const overrideAction = useSyncExternalStore(
    (cb) => {
      actionSubs.add(cb);
      return () => actionSubs.delete(cb);
    },
    getActiveAction,
  );

  useEffect(() => {
    if (!transient) return;
    const remain = transient.until - Date.now();
    if (remain <= 0) {
      clearPetAction();
    }
  }, [overrideAction]);

  return mapDayLogToPetState(MOCK_PET, appState, today(), overrideAction);
}
