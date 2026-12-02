import { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { IonContent, IonPage, useIonViewWillEnter, useIonViewWillLeave } from '@ionic/react';
import type { Go } from '../App';
import { day, dayMut, setState, today, useStore, weekday } from '../store';
import { bossCheckIn, claimQuest, isManual, questProgress, RewardResult } from '../game';
import { Bar, Ico, Panel, RewardModal, fmtMin, toast } from '../components/ui';
import type { Quest } from '../types';
import { hasHealthConnectBridge, syncHealthConnectToStore } from '../healthConnect';
import { PetCanvas } from '../pet/PetCanvas';
import { triggerPetAction, usePetState } from '../pet/source';
import { PET_STAGE_LABEL } from '../pet/types';
import { hapticSuccess, hapticTap } from '../platform';

const QUEST_ICON: Record<string, string> = {
  steps: 'mood',
  water: 'cup_16',
  meal: 'meal_16',
  workout: 'train_16',
  sleep: 'energy',
  record: 'scroll_16',
};

const STAT_ITEMS = [
  { key: 'satiety', label: '饱食', icon: 'satiety', color: 'var(--accent)' },
  { key: 'hygiene', label: '清洁', icon: 'hygiene', color: 'var(--water)' },
  { key: 'energy', label: '体力', icon: 'energy', color: 'var(--stamina)' },
  { key: 'mood', label: '心情', icon: 'mood', color: 'var(--gold)' },
] as const;

export default function Home({ go }: { go: Go }) {
  const s = useStore((x) => x);
  const d = day(s);
  const pet = usePetState();
  const motion = s.prefs?.motion !== false;
  const location = useLocation();
  const [ionActive, setIonActive] = useState(true);
  useIonViewWillEnter(() => setIonActive(true));
  useIonViewWillLeave(() => setIonActive(false));
  const stageActive = ionActive && (location.pathname === '/home' || location.pathname === '/');
  const [reward, setReward] = useState<RewardResult | null>(null);
  const [syncing, setSyncing] = useState(false);
  const canHc = hasHealthConnectBridge();
  const t = today();

  const mealCount = Object.keys(d.meals ?? {}).length;
  const waterCups = Number(d.water) || 0;
  const steps = d.health?.steps;
  const sleepMin = d.health?.total_min;
  const workoutQuest = d.quests.find((q) => q.type === 'workout');

  const handlePetTap = () => {
    hapticTap();
    triggerPetAction('happy', 2400);
  };

  const handleDrinkWater = () => {
    hapticSuccess();
    setState((state) => {
      const entry = dayMut(state);
      entry.water = (Number(entry.water) || 0) + 1;
    });
    triggerPetAction('happy', 2400);
    toast(`${pet.name}洗了个泡泡澡，喝水 +1 杯！`);
  };

  const quickSync = async () => {
    hapticTap();
    if (!canHc) {
      go('import', 'from=home');
      return;
    }
    setSyncing(true);
    try {
      const res = await syncHealthConnectToStore();
      if (res.reward) setReward(res.reward);
      if (res.updatedFields.length) hapticSuccess();
      triggerPetAction('happy', 2400);
      toast(res.updatedFields.length ? `已同步：${res.updatedFields.slice(0, 3).join('、')}` : '暂无新健康数据');
    } catch (e) {
      toast(e instanceof Error ? e.message : '同步失败');
    } finally {
      setSyncing(false);
    }
  };

  const handleTrain = () => {
    if (workoutQuest && !workoutQuest.claimed && isManual(workoutQuest) && questProgress(workoutQuest, d) < workoutQuest.target) {
      hapticSuccess();
      setState((x) => {
        const qq = dayMut(x).quests.find((y) => y.id === workoutQuest.id);
        if (qq) qq.manualProgress = workoutQuest.target;
      });
      triggerPetAction('happy', 2400);
      toast('训练打卡完成！');
      return;
    }
    hapticTap();
    go('plan');
  };

  const claim = (q: Quest) => {
    const r = claimQuest(q.id);
    if (r) {
      hapticSuccess();
      setReward(r);
      triggerPetAction('happy', 2400);
    }
  };

  return (
    <IonPage>
      <IonContent>
        <div className="screen pet-home-screen">
          {/* 顶部栏：爪印币 + 陪伴天数 + 战队/设置 */}
          <div className="row between pet-topbar">
            <div className="row" style={{ gap: 8 }}>
              <span className="pet-chip pet-fs-12">
                <Ico n="paw_coin" s={16} />
                <span className="gold">{pet.pawCoins}</span>
                <span>爪印币</span>
              </span>
              <span className="pet-chip pet-fs-12">
                <span>陪伴第 {pet.companionDays} 天</span>
              </span>
            </div>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn ghost small pet-btn-12" onClick={() => go('onlineGuild')}>
                战队
              </button>
              <button className="btn ghost small pet-btn-12" aria-label="设置" onClick={() => go('settings')}>
                <Ico n="gear_16" s={16} />
                <span>设置</span>
              </button>
            </div>
          </div>

          {/* 上半部：Phaser 4.2.1 像素小窝画布 + 日记气泡 */}
          <Panel className="col pet-stage-panel" style={{ gap: 8, padding: 4 }}>
            <div className="pet-stage-box">
              {stageActive && <PetCanvas action={pet.action} motion={motion} onTap={handlePetTap} />}
              <div className="pet-stage-badge pet-fs-12">
                <span>点击互动</span>
              </div>
            </div>
            <div className="pet-diary-bubble pet-fs-12" role="status">
              {pet.diary}
            </div>
          </Panel>

          {/* 中部：宠物身份 + 羁绊成长 + 四项状态条 */}
          <Panel className="col" style={{ gap: 8, padding: 12 }}>
            <div className="row between wrap" style={{ gap: 8 }}>
              <div className="row" style={{ gap: 8 }}>
                <span className="pet-fs-24 gold">{pet.name}</span>
                <span className="pet-tag pet-fs-12">{PET_STAGE_LABEL[pet.stage]}</span>
              </div>
              <div className="row" style={{ gap: 8 }}>
                <span className="pet-chip pet-fs-12">
                  <Ico n="bond" s={16} />
                  <span>羁绊 Lv.{pet.bondLevel}</span>
                </span>
                <span className="pet-chip pet-fs-12">
                  <span>本周成长 {pet.weeklyGrowth}/{pet.weeklyGrowthCap}</span>
                </span>
              </div>
            </div>

            <div className="pet-stats-grid">
              {STAT_ITEMS.map((item) => {
                const val = pet.stats[item.key];
                const low = val < 50;
                return (
                  <div key={item.key} className="pet-stat-card">
                    <div className="row between" style={{ gap: 4 }}>
                      <span className="row pet-fs-12" style={{ gap: 4 }}>
                        <Ico n={item.icon} s={16} />
                        <span>{item.label}</span>
                      </span>
                      <span className={`pet-fs-16 ${low ? 'red' : ''}`}>{val}</span>
                    </div>
                    <Bar v={val} max={100} color={low ? 'var(--hp)' : item.color} h={12} />
                  </div>
                );
              })}
            </div>
          </Panel>

          {/* 下半部：今日照顾清单（原「任务」tab 合并于此） */}
          <Panel className="col" style={{ gap: 8, padding: 12 }}>
            <div className="row between">
              <h1 className="pet-fs-16 gold" style={{ margin: 0 }}>今日照顾清单</h1>
              <span className="pet-chip pet-fs-12">{t.slice(5).replace('-', '/')} {weekday(t)}</span>
            </div>

            <div className="col" style={{ gap: 8 }}>
              <div className="pet-care-row">
                <Ico n="meal_16" s={16} />
                <div className="grow col" style={{ gap: 4 }}>
                  <span className="pet-fs-16">记一餐（喂食）</span>
                  <span className="pet-fs-12 dim">
                    {mealCount > 0 ? `今日已记 ${mealCount} 餐 · 饱食 ${pet.stats.satiety}` : '记录今日饮食，喂饱小橘丸'}
                  </span>
                </div>
                <button className="btn small pet-btn-12" onClick={() => go('meal', 'from=home')}>
                  去记一餐
                </button>
              </div>

              <div className="pet-care-row">
                <Ico n="cup_16" s={16} />
                <div className="grow col" style={{ gap: 4 }}>
                  <span className="pet-fs-16">喝一杯水（洗澡）</span>
                  <span className="pet-fs-12 dim">今日 {waterCups} / 8 杯 · 清洁 {pet.stats.hygiene}</span>
                </div>
                <button className="btn small pet-btn-12" onClick={handleDrinkWater}>
                  ＋1 杯
                </button>
              </div>

              <div className="pet-care-row">
                <Ico n="sync_16" s={16} />
                <div className="grow col" style={{ gap: 4 }}>
                  <span className="pet-fs-16">同步健康数据</span>
                  <span className="pet-fs-12 dim">
                    {steps != null || sleepMin != null
                      ? `步数 ${steps ?? '--'} · 睡眠 ${fmtMin(sleepMin)}`
                      : '同步步数与睡眠，提升体力心情'}
                  </span>
                </div>
                <button className="btn ghost small pet-btn-12" disabled={syncing} onClick={() => void quickSync()}>
                  {syncing ? '同步中…' : canHc ? '一键同步' : '去导入'}
                </button>
              </div>

              <div className="pet-care-row">
                <Ico n="train_16" s={16} />
                <div className="grow col" style={{ gap: 4 }}>
                  <span className="pet-fs-16">去训练</span>
                  <span className="pet-fs-12 dim">
                    {workoutQuest
                      ? `${workoutQuest.title}${workoutQuest.claimed ? '（已完成）' : ''}`
                      : '查看今日计划，和它一起动起来'}
                  </span>
                </div>
                <button className="btn ghost small pet-btn-12" onClick={handleTrain}>
                  {workoutQuest && !workoutQuest.claimed && isManual(workoutQuest) && questProgress(workoutQuest, d) < workoutQuest.target
                    ? '打卡'
                    : '看计划'}
                </button>
              </div>
            </div>
          </Panel>

          {/* 原每日任务列表（合并保留，确保任务与每周旅程可继续领取） */}
          {d.quests.length > 0 && (
            <Panel className="col" style={{ gap: 8, padding: 12 }}>
              <span className="pet-fs-16 gold">今日打卡任务</span>
              {d.quests.map((q) => {
                const prog = questProgress(q, d);
                const done = prog >= q.target;
                return (
                  <div key={q.id} className="pet-care-row">
                    <Ico n={QUEST_ICON[q.type] ?? 'star'} s={16} />
                    <div className="grow col" style={{ gap: 4 }}>
                      <span className="pet-fs-12">{q.title}</span>
                      <Bar v={prog} max={q.target} h={8} />
                      <span className="pet-fs-12 dim">
                        {q.auto_check.startsWith('meal:')
                          ? done ? '达标' : `≤${q.target}kcal`
                          : `${Math.min(prog, q.target)}/${q.target}${q.unit}`}
                        {' · '}+{q.reward_power} 羁绊 · +{q.reward_coin} 爪印币
                      </span>
                    </div>
                    {q.claimed ? (
                      <span className="stamp pet-fs-12">已完成</span>
                    ) : done ? (
                      <button className="btn green small pet-btn-12" onClick={() => claim(q)}>领取</button>
                    ) : q.type === 'water' ? (
                      <button className="btn small pet-btn-12" onClick={handleDrinkWater}>+1 杯</button>
                    ) : isManual(q) ? (
                      <button
                        className="btn small pet-btn-12"
                        onClick={() => {
                          hapticSuccess();
                          setState((x) => {
                            const qq = dayMut(x).quests.find((y) => y.id === q.id);
                            if (qq) qq.manualProgress = q.target;
                          });
                          triggerPetAction('happy', 2400);
                        }}
                      >
                        完成
                      </button>
                    ) : (
                      <button
                        className="btn ghost small pet-btn-12"
                        onClick={() => go(q.auto_check.startsWith('meal') ? 'meal' : q.auto_check === 'steps' || q.auto_check === 'sleep' ? 'import' : 'record')}
                      >
                        去完成
                      </button>
                    )}
                  </div>
                );
              })}
            </Panel>
          )}

          {s.boss && (
            <Panel className="row boss" style={{ gap: 8, padding: 12 }}>
              <Ico n="bond" s={16} />
              <div className="grow col" style={{ gap: 4 }}>
                <span className="pet-fs-16" style={{ color: 'var(--accent)' }}>每周旅程: {s.boss.name}</span>
                <span className="pet-fs-12">{s.boss.desc}</span>
                <Bar v={s.boss.progress} max={s.boss.days} color="var(--accent)" />
                <span className="pet-fs-12 dim">{s.boss.done ? '已完成！' : `进度 ${s.boss.progress}/${s.boss.days} 天`}</span>
              </div>
              {s.boss.done ? (
                <Ico n="chest_16" s={16} />
              ) : (
                <button
                  className="btn small pet-btn-12"
                  disabled={d.bossChecked}
                  onClick={() => {
                    const r = bossCheckIn();
                    if (r) {
                      hapticSuccess();
                      setReward(r);
                      triggerPetAction('happy', 2400);
                    }
                  }}
                >
                  {d.bossChecked ? '已打卡' : '今日达成'}
                </button>
              )}
            </Panel>
          )}

          {reward && <RewardModal r={reward} onClose={() => setReward(null)} />}
        </div>
      </IonContent>
    </IonPage>
  );
}
