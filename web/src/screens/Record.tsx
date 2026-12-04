import { useState } from 'react';
import { IonContent, IonPage } from '@ionic/react';
import type { Go } from '../App';
import { day, dayMut, previousWeight, setState, today, useStore } from '../store';
import { recordCount, smallReward, todayTotals, RewardResult } from '../game';
import { Bar, Modal, RewardModal, fmtMin, toast } from '../components/ui';
import { CozyListItem, CozyPanel, SectionHeader } from '../components/cozy';
import { hasHealthConnectBridge, openHealthConnectSettings, readLastHealthConnectSources, syncHealthConnectToStore } from '../healthConnect';
import { hapticSuccess } from '../platform';
import { triggerPetAction } from '../pet/source';
import './Record.css';

export default function Record({ go }: { go: Go }) {
  const s = useStore((x) => x);
  const d = day(s);
  const tot = todayTotals(s);
  const [weighing, setWeighing] = useState(false);
  const [w, setW] = useState(String(d.weight ?? previousWeight(s) ?? ''));
  const [reward, setReward] = useState<RewardResult | null>(null);
  const [syncingHc, setSyncingHc] = useState(false);
  const [hcSources, setHcSources] = useState(readLastHealthConnectSources);
  const canHc = hasHealthConnectBridge();
  const prev = previousWeight(s);
  const h = d.health;
  const t = today();
  const mealCount = Object.keys(d.meals ?? {}).length;
  const waterCups = Number(d.water) || 0;

  const handleDrinkWater = () => {
    hapticSuccess();
    setState((state) => {
      const entry = dayMut(state);
      entry.water = (Number(entry.water) || 0) + 1;
    });
    triggerPetAction('happy', 2400);
    toast('喝水 +1 杯！');
  };

  const handleSyncHc = async () => {
    setSyncingHc(true);
    try {
      const res = await syncHealthConnectToStore();
      if (res.sources.length) setHcSources(res.sources.join(' / '));
      if (res.reward) setReward(res.reward);
      if (res.updatedFields.length) {
        hapticSuccess();
        toast(`已同步：${res.updatedFields.slice(0, 4).join('、')}`);
      } else {
        toast('未读到今日新数据，请确认华为/小米健康已开启共享');
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : '同步失败');
    } finally {
      setSyncingHc(false);
    }
  };

  const saveWeight = () => {
    const v = +w;
    hapticSuccess();
    const first = !d.weight;
    setState((x) => void (dayMut(x).weight = Math.round(v * 10) / 10));
    setWeighing(false);
    if (first) setReward(smallReward('记录今日体重', 5, 5, 'wil'));
  };

  return (
    <IonPage>
      <IonContent>
        <div className="screen cozy-record-screen">
          <header className="cozy-record-topbar">
            <img src="/assets/cozy/icons/tab-plus.png" width={16} height={16} alt="" />
            <h1>今日健康记录</h1>
            <span className="cozy-record-coins" aria-label={`${s.hero.coins} 爪印币`}>
              <img src="/assets/cozy/icons/coin.png" width={16} height={16} alt="" />
              {s.hero.coins}
            </span>
          </header>

          <CozyPanel variant="clip" className="cozy-record-overview">
            <div className="cozy-record-summary-line">
              <span>{t.slice(5).replace('-', '/')} · 今日打卡概览</span>
              <span>已记录 {recordCount(d)} 项</span>
            </div>
            <div className="cozy-record-summary-stat">
              <div className="cozy-record-summary-line">
                <span>餐饮热量</span>
                <span>{tot.kcal} / {tot.target} kcal（{mealCount} 餐）</span>
              </div>
              <Bar v={tot.kcal} max={tot.target} color={tot.kcal > tot.target ? 'var(--hp)' : 'var(--bar-hunger)'} />
            </div>
            <div className="cozy-record-summary-stat">
              <div className="cozy-record-summary-line"><span>饮水进度</span><span>{waterCups} / 8 杯</span></div>
              <Bar v={waterCups} max={8} color="var(--bar-clean)" />
            </div>
            <div className="cozy-record-hint">
              <img src="/assets/cozy/ui/cat-bubble-cream.png" width={42} height={36} alt="" />
              <span>每次记录都会同步照顾小窝：喂食加饱食，喝水加清洁，早睡回体力！</span>
            </div>
          </CozyPanel>

          <SectionHeader title="今日记录项目" trailing={`已记录 ${recordCount(d)} 项`} />
          <CozyPanel className="cozy-record-list">
            <CozyListItem
              title="记一餐"
              subtitle={mealCount ? `已记 ${mealCount} 餐 · ${tot.kcal} kcal` : '记录今日饮食 · AI 热量识别'}
              icon={{ src: '/assets/cozy/icons/cat-bag.png', width: 32, height: 43 }}
              completed={mealCount > 0}
              action={{ icon: 'plus-tan', label: '记一餐', onClick: () => go('meal') }}
            />
            <CozyListItem
              title={`喝水打卡（${waterCups} / 8 杯）`}
              subtitle={
                <span className="cozy-record-water" role="img" aria-label={`今日已喝 ${waterCups} 杯水，目标 8 杯`}>
                  {Array.from({ length: 8 }, (_, index) => <span key={index} data-filled={index < waterCups} />)}
                </span>
              }
              icon={{ src: '/assets/cozy/room/bowl-water-blue.png', width: 32, height: 32 }}
              action={{ icon: 'plus-tan', label: '喝水 +1 杯', onClick: handleDrinkWater }}
            />
            <CozyListItem
              className="cozy-record-sleep"
              title={h?.total_min != null ? `睡眠记录 · 昨晚 ${fmtMin(h.total_min)}` : '睡眠记录'}
              subtitle={h?.total_min != null ? `深睡 ${fmtMin(h.deep_min)}${h.score != null ? ` · 评分 ${h.score}` : ''}` : '未记录 · 通过手环截图导入'}
              icon={{ src: '/assets/cozy/pet/pochi-sheet.png', width: 64, height: 64 }}
              completed={h?.total_min != null}
              action={{ icon: h?.total_min != null ? 'check-cream' : 'play-tan', label: '查看睡眠记录', onClick: () => go('sleep') }}
            />
            <CozyListItem
              title="体重打卡"
              subtitle={
                <span>
                  <span className="cozy-record-weight">{d.weight ?? '--'}</span> kg
                  {d.weight && prev ? <span> · 较上次 {(d.weight - prev).toFixed(1)} kg</span> : null}
                </span>
              }
              icon={{ src: '/assets/cozy/icons/vitamin.png', width: 16, height: 16, scale: 2 }}
              completed={!!d.weight}
              action={{ icon: d.weight ? 'check-cream' : 'plus-tan', label: '记录今日体重', onClick: () => setWeighing(true) }}
            />
            <CozyListItem
              title="导入运动 / 手环截图"
              subtitle={h ? `步数 ${h.steps ?? '--'} · 消耗 ${h.active_kcal ?? '--'} kcal` : '自动识别步数、心率、消耗与睡眠'}
              icon={{ src: '/assets/cozy/icons/camera.png', width: 16, height: 16, scale: 2 }}
              action={{ icon: 'play-tan', label: '上传截图', onClick: () => go('import') }}
            />
            <button className="cozy-record-button cozy-record-sync" type="button" disabled={syncingHc} onClick={() => canHc ? void handleSyncHc() : go('import')}>
              <img src="/assets/cozy/icons/footprint.png" width={16} height={16} alt="" />
              {syncingHc ? '同步中…' : `同步今日步数到小窝（${h?.steps ?? '--'} 步）`}
            </button>
          </CozyPanel>

          <details className="cozy-record-details">
            <summary>体脂秤与健康数据</summary>
            <div className="cozy-record-details-content">
              <span>测量体重 {d.bodyAssessment?.metrics.weight_kg ?? '--'} kg · 体脂 {d.bodyAssessment?.metrics.body_fat_pct ?? '未识别'}{d.bodyAssessment?.metrics.body_fat_pct != null ? '%' : ''}</span>
              <span>{d.bodyAssessment?.condition ?? '未完成身体评估'}</span>
              <button className="cozy-record-button" type="button" onClick={() => go('body')}>更新体脂秤 App 报告与身体状况</button>
              {canHc && hcSources && <span>已连接数据源：{hcSources}</span>}
              {canHc && <button className="cozy-record-button" type="button" onClick={() => void openHealthConnectSettings()}>共享设置</button>}
              {h?.importedAt && <span>上次更新 {h.importedAt}</span>}
            </div>
          </details>

          {weighing && (
            <Modal onClose={() => setWeighing(false)}>
              <CozyPanel className="cozy-record-weight-dialog">
                <h2>今日体重</h2>
                <label className="cozy-record-weight-field">
                  <input className="cozy-record-weight-input" aria-label="今日体重" type="number" step="0.1" inputMode="decimal" autoFocus value={w} onChange={(e) => setW(e.target.value)} />
                  <span>kg</span>
                </label>
                <button className="cozy-record-button" type="button" onClick={saveWeight}>保存</button>
              </CozyPanel>
            </Modal>
          )}
          {reward && <RewardModal r={reward} onClose={() => setReward(null)} />}
        </div>
      </IonContent>
    </IonPage>
  );
}
