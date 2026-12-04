import { describe, expect, it } from 'vitest';
import { initialState } from '../store';
import { MOCK_PET, PET_DIARY_TEMPLATES, pickPetDiary } from './mockPet';
import { clampStat, mapDayLogToPetState, WEEKLY_GROWTH_CAP } from './source';

describe('pet/source', () => {
  it('clamps stats between 30 and 100', () => {
    expect(clampStat(0)).toBe(30);
    expect(clampStat(25)).toBe(30);
    expect(clampStat(64.6)).toBe(65);
    expect(clampStat(130)).toBe(100);
  });

  it('uses mock fallback values when day has no records', () => {
    const s = initialState();
    const pet = mapDayLogToPetState(MOCK_PET, s, '2026-12-02');
    expect(pet.species).toBe('cat');
    expect(pet.stats).toEqual(MOCK_PET.stats);
    expect(pet.action).toBe('idle');
    expect(pet.weeklyGrowthCap).toBe(WEEKLY_GROWTH_CAP);
  });

  it('maps today meals, water, sleep, and steps and triggers miss when any stat < 50', () => {
    const s = initialState();
    s.profile = {
      name: '测试',
      cls: 'warrior',
      sex: 'male',
      age: 28,
      height: 175,
      startWeight: 75,
      targetWeight: 70,
      workoutDays: 4,
    };
    s.hero.coins = 350;
    s.hero.level = 5;
    s.days['2026-12-02'] = {
      meals: {
        breakfast: {
          items: [{ name: '鸡蛋', portion: '1个', kcal: 75 }],
          total_kcal: 75,
          protein_g: 6,
          carb_g: 1,
          fat_g: 5,
          comment: '好',
          text: '鸡蛋',
          at: '08:00',
        },
      },
      water: 3,
      health: { total_min: 360, steps: 8000 },
      quests: [],
    };

    const pet = mapDayLogToPetState(MOCK_PET, s, '2026-12-02');
    // 1 meal * 25 = 25 -> clamped to 30; 3 cups * 10 = 30
    expect(pet.stats.satiety).toBe(30);
    expect(pet.stats.hygiene).toBe(30);
    expect(pet.stats.energy).toBe(75);
    expect(pet.stats.mood).toBe(80);
    expect(pet.action).toBe('miss');
    expect(pet.pawCoins).toBe(350);
    expect(pet.stage).toBe('teen');
  });

  it('respects overrideAction such as eat and happy and caps weeklyGrowth at 60', () => {
    const s = initialState();
    s.days['2026-12-02'] = {
      meals: {
        breakfast: { items: [], total_kcal: 300, protein_g: 15, carb_g: 30, fat_g: 10, comment: '', text: '', at: '08:00' },
        lunch: { items: [], total_kcal: 500, protein_g: 25, carb_g: 50, fat_g: 15, comment: '', text: '', at: '12:00' },
        dinner: { items: [], total_kcal: 450, protein_g: 25, carb_g: 40, fat_g: 15, comment: '', text: '', at: '18:00' },
        snack: { items: [], total_kcal: 150, protein_g: 5, carb_g: 20, fat_g: 5, comment: '', text: '', at: '15:00' },
      },
      water: 10,
      health: { total_min: 480, steps: 10000 },
      quests: [],
    };
    const pet = mapDayLogToPetState(MOCK_PET, s, '2026-12-02', 'eat');
    expect(pet.stats).toEqual({ satiety: 100, hygiene: 100, energy: 100, mood: 100 });
    expect(pet.action).toBe('eat');
    expect(pet.weeklyGrowth).toBe(60);
  });

  it('has at least 8 diary templates covering different states', () => {
    expect(PET_DIARY_TEMPLATES.length).toBeGreaterThanOrEqual(8);
    const d = { meals: {}, water: 0, quests: [] };
    expect(pickPetDiary({ satiety: 40, hygiene: 80, energy: 80, mood: 80 }, 'miss', '橘丸', d)).toContain('记一餐');
    expect(pickPetDiary({ satiety: 80, hygiene: 80, energy: 80, mood: 80 }, 'eat', '橘丸', d)).toContain('吃');
  });
});
