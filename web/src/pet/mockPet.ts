import type { DayLog } from '../types';
import type { PetAction, PetState, PetStats } from './types';

export const MOCK_PET: PetState = {
  name: '橘丸',
  species: 'cat',
  stage: 'baby',
  stats: {
    satiety: 72,
    hygiene: 64,
    energy: 78,
    mood: 80,
  },
  growth: 28,
  weeklyGrowth: 28,
  weeklyGrowthCap: 60,
  bondLevel: 2,
  companionDays: 5,
  pawCoins: 120,
  action: 'idle',
  diary: '今天也在小窝垫子上等你一起打卡喵～',
};

/** 规则模板日记库（至少 8 条，按状态和动作挑选） */
export const PET_DIARY_TEMPLATES: { id: string; match: (stats: PetStats, action: PetAction, day: DayLog) => boolean; text: (name: string) => string }[] = [
  {
    id: 'action-eat',
    match: (_s, action) => action === 'eat',
    text: (name) => `${name}吃得胡须都在抖：好好吃喵，热量也记好啦！`,
  },
  {
    id: 'action-happy',
    match: (_s, action) => action === 'happy',
    text: (name) => `${name}开心得在垫子上踩奶，羁绊又深了一点！`,
  },
  {
    id: 'action-sleep',
    match: (_s, action) => action === 'sleep',
    text: (name) => `${name}蜷成一团打呼噜中，早睡明天才有体力哦～`,
  },
  {
    id: 'low-satiety',
    match: (s) => s.satiety < 50,
    text: (name) => `${name}盯着空饭碗喵呜叫：记得按时记一餐喂喂我呀！`,
  },
  {
    id: 'low-hygiene',
    match: (s) => s.hygiene < 50,
    text: (name) => `${name}舔了舔爪子：有点干巴巴的，陪我多喝水洗洗澡吧～`,
  },
  {
    id: 'low-energy',
    match: (s) => s.energy < 50,
    text: (name) => `${name}揉了揉眼睛：睡眠不太够呢，今晚早点休息恢复体力！`,
  },
  {
    id: 'low-mood',
    match: (s) => s.mood < 50,
    text: (name) => `${name}趴在窗边看星星：今天还没怎么动，一起去散散步吧？`,
  },
  {
    id: 'all-thriving',
    match: (s) => s.satiety >= 80 && s.hygiene >= 80 && s.energy >= 80 && s.mood >= 80,
    text: (name) => `${name}元气满满地摇尾巴：今天每项状态都超棒，继续保持喵！`,
  },
  {
    id: 'water-streak',
    match: (_s, _a, d) => d.water >= 6,
    text: (name) => `${name}在水碗边照了照脸：补水很到位，毛发都亮晶晶的！`,
  },
  {
    id: 'default-cozy',
    match: () => true,
    text: (name) => `${name}窝在温暖的小垫子上，陪你稳稳迈向目标体重～`,
  },
];

export function pickPetDiary(stats: PetStats, action: PetAction, name: string, day: DayLog): string {
  const hit = PET_DIARY_TEMPLATES.find((tpl) => tpl.match(stats, action, day));
  return (hit ?? PET_DIARY_TEMPLATES[PET_DIARY_TEMPLATES.length - 1]).text(name);
}
