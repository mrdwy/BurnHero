import { useState } from 'react';
import { IonContent, IonPage } from '@ionic/react';
import type { Go } from '../App';
import { day, dayMut, getState, latestAssessment, setState, today, useStore } from '../store';
import { generatePlan } from '../llm';
import { mergeQuests, todayTotals } from '../game';
import { toast } from '../components/ui';
import { CozyListItem, CozyPanel, SectionHeader, StatBar } from '../components/cozy';
import type { CozyListItemProps } from '../components/cozy';
import { hapticSuccess, hapticTap } from '../platform';
import './Plan.css';

const TL_ICON: Record<string, CozyListItemProps['icon']> = {
  meal: { src: '/assets/cozy/icons/apple.png', width: 20, height: 25 },
  water: { src: '/assets/cozy/room/bowl-water-blue.png', width: 32, height: 32 },
  workout: { src: '/assets/cozy/icons/footprint.png', width: 16, height: 16, scale: 2 },
  sleep: { src: '/assets/cozy/pet/pochi-sheet.png', width: 64, height: 64 },
};

export default function PlanScreen({ go }: { go: Go }) {
  const s = useStore((x) => x);
  const d = day(s);
  const assessment = latestAssessment(s);
  const plan = d.plan?.assessmentId === assessment?.id ? d.plan : undefined;
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const totals = todayTotals(s);
  const intakeTarget = plan?.targets.intake_kcal ?? totals.target;
  const waterTarget = plan?.targets.water_cups ?? 8;
  const stepsTarget = plan?.quests.find((quest) => quest.auto_check === 'steps')?.target;
  const hasTasks = !!plan && plan.quests.length > 0;

  const gen = async (n = note) => {
    const startedDate = today();
    const startedAssessment = assessment?.id;
    setBusy(true);
    setErr('');
    try {
      const p = await generatePlan(getState(), n);
      if (today() !== startedDate || latestAssessment(getState())?.id !== startedAssessment) throw new Error('资料已变化，请重新发送');
      setState((x) => {
        const dd = dayMut(x);
        dd.plan = p;
        // 已接受过：替换未完成任务，保留已领取的
        if (dd.accepted) {
          dd.quests = mergeQuests(dd.quests, p.quests);
        }
      });
      setNote('');
    } catch (e: any) {
      setErr('生成失败：' + e.message);
    } finally {
      setBusy(false);
    }
  };

  const accept = () => {
    hapticSuccess();
    setState((x) => {
      const dd = dayMut(x);
      if (!dd.plan) return;
      dd.accepted = true;
      dd.quests = mergeQuests(dd.quests, dd.plan.quests);
      if (dd.plan.boss && (!x.boss || x.boss.done)) x.boss = { ...dd.plan.boss, progress: 0, startDate: today() };
    });
    toast('任务已发布！');
    go('home');
  };

  return (
    <IonPage>
      <IonContent>
        <div className="screen cozy-plan-screen">
          <header className="cozy-plan-topbar">
            <img src="/assets/cozy/icons/tab-check.png" width={16} height={16} alt="" />
            <h1>今日健康与养宠计划</h1>
            <span className="cozy-plan-date">{today().slice(5).replace('-', '/')}</span>
          </header>

          <CozyPanel variant="clip" className="cozy-plan-goals">
            <div className="cozy-plan-summary">
              <span>{today().slice(5).replace('-', '/')} · 今日目标</span>
              <span className="cozy-plan-warm">剩余摄入 {Math.max(0, intakeTarget - totals.kcal)} kcal</span>
            </div>
            <StatBar label="摄入热量（kcal）" value={totals.kcal} max={intakeTarget} variant="hunger" />
            <StatBar label="饮水目标（杯）" value={Number(d.water) || 0} max={waterTarget} variant="clean" />
            {stepsTarget != null && stepsTarget > 0 ? (
              <StatBar label="今日步数（步）" value={d.health?.steps ?? 0} max={stepsTarget} variant="energy" />
            ) : (
              <span className="cozy-plan-muted">今日步数 {d.health?.steps ?? '--'} 步 · 未设置步数目标</span>
            )}
            <div className="cozy-plan-coach" role="status">
              <img src="/assets/cozy/ui/cat-bubble-cream.png" width={42} height={36} alt="" />
              <span>{busy ? '正在根据报告测量数据与身体状况制定计划……' : plan ? plan.coach_message : '身体评估已记录。我会根据今天的报告与自述制定建议，点击下方按钮生成。'}</span>
            </div>
            {plan && <span className="cozy-plan-muted">消耗目标 {plan.targets.burn_kcal} kcal · 难度 {plan.targets.difficulty}</span>}
            {hasTasks && plan?.status_effect && <span>状态：{plan.status_effect.name} · {plan.status_effect.effect}</span>}
          </CozyPanel>

          <section className="cozy-plan-section">
            <SectionHeader title="今日拆解任务" trailing={hasTasks ? `完成 ${plan.timeline.filter((item) => item.done).length} / ${plan.timeline.length}` : '待生成'} />
            <CozyPanel className="cozy-plan-task-list">
              {hasTasks ? plan.timeline.map((item, index) => (
                <CozyListItem
                  key={index}
                  className={item.type === 'sleep' ? 'cozy-plan-sleep' : item.type === 'water' ? 'cozy-plan-water' : undefined}
                  title={item.text}
                  subtitle={`${item.time}${item.kcal ? ` · ${item.kcal} kcal` : ''} · ${item.done ? '已完成' : '待完成'}`}
                  icon={TL_ICON[item.type] ?? { src: '/assets/cozy/icons/paw-gold.png', width: 16, height: 16, scale: 2 }}
                  completed={!!item.done}
                  action={{
                    icon: item.done ? 'check-cream' : item.type === 'water' ? 'plus-tan' : 'play-tan',
                    label: `${item.done ? '取消完成' : '标记完成'}：${item.text}`,
                    onClick: () => {
                      hapticTap();
                      setState((state) => {
                        const timelineItem = dayMut(state).plan!.timeline[index];
                        timelineItem.done = !timelineItem.done;
                      });
                    },
                  }}
                />
              )) : <p className="cozy-plan-muted">根据身体状况生成今日计划后，任务会显示在这里。</p>}
              {hasTasks && !d.accepted && <button className="cozy-plan-button" type="button" disabled={busy} onClick={accept}>接受任务</button>}
              <button className="cozy-plan-button cozy-plan-regenerate" type="button" disabled={busy} onClick={() => gen()}>
                {busy ? '生成中…' : plan ? '根据当前评估重新生成' : '根据身体状况生成今日计划'}
              </button>
            </CozyPanel>
          </section>

          {err && <div className="cozy-plan-error" role="alert">{err}</div>}
          {d.accepted && <span className="cozy-plan-muted">今日任务已接受。告诉教练你的变化，可以调整未完成的任务。</span>}

          <div className="cozy-plan-note">
            <input className="cozy-plan-input" aria-label="补充身体状况或计划要求" disabled={busy} value={note} placeholder="补充你想告诉教练的内容…" onChange={(event) => setNote(event.target.value)}
              onKeyDown={(event) => event.key === 'Enter' && note.trim() && !busy && gen()} />
            <button className="cozy-plan-button" type="button" aria-label="发送" disabled={busy || !note.trim()} onClick={() => gen()}>➤</button>
          </div>

          <details className="cozy-plan-details">
            <summary>今日建议依据</summary>
            <div className="cozy-plan-details-content">
              <span>{assessment?.measuredDate} · 体重 {assessment?.metrics.weight_kg ?? '未提供'}{assessment?.metrics.weight_kg != null ? ' kg' : ''}{assessment?.metrics.body_fat_pct != null && ` · 体脂 ${assessment.metrics.body_fat_pct}%`}</span>
              <span>{assessment?.condition}</span>
              <span>睡眠 {assessment?.sleepHours} 小时 · 可运动 {assessment?.availableMinutes} 分钟</span>
              <button className="cozy-plan-button" type="button" disabled={busy} onClick={() => go('body')}>重新上传并修改身体状况</button>
            </div>
          </details>

          {plan && (
            <details className="cozy-plan-details">
              <summary>LLM 原始回复</summary>
              <div className="cozy-plan-raw-response">{plan.rawResponse ?? plan.coach_message}</div>
            </details>
          )}

          {hasTasks && (
            <details className="cozy-plan-details">
              <summary>今日任务奖励（{plan.quests.length}）</summary>
              <div className="cozy-plan-details-content">
                {plan.quests.map((quest) => <div className="cozy-plan-summary" key={quest.id}><span>{quest.title}</span><span>+{quest.reward_power} 羁绊</span></div>)}
              </div>
            </details>
          )}

          {hasTasks && plan.boss && (!s.boss || s.boss.done) && (
            <CozyPanel>新旅程：{plan.boss.name} · {plan.boss.desc}（{plan.boss.days} 天）</CozyPanel>
          )}
        </div>
      </IonContent>
    </IonPage>
  );
}
