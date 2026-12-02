export type PetSpecies = 'cat';

export type PetStage = 'egg' | 'baby' | 'teen' | 'adult';

export type PetAction = 'idle' | 'eat' | 'sleep' | 'happy' | 'miss';

export interface PetStats {
  /** 饱食 (30-100) */
  satiety: number;
  /** 清洁 (30-100) */
  hygiene: number;
  /** 体力 (30-100) */
  energy: number;
  /** 心情 (30-100) */
  mood: number;
}

export interface PetState {
  name: string;
  species: PetSpecies;
  stage: PetStage;
  stats: PetStats;
  growth: number;
  weeklyGrowth: number;
  weeklyGrowthCap: number;
  bondLevel: number;
  companionDays: number;
  pawCoins: number;
  action: PetAction;
  diary: string;
}

export const PET_STAGE_LABEL: Record<PetStage, string> = {
  egg: '蛋蛋期',
  baby: '幼年期',
  teen: '成长期',
  adult: '完全体',
};
