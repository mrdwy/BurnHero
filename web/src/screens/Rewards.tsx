import { useState } from 'react';
import { IonContent, IonPage } from '@ionic/react';
import { day, latestWeight, setState, useStore } from '../store';
import { COZY_SHOP, SHOP, badges, openDailyChest } from '../game';
import { Ico, Modal, toast } from '../components/ui';
import { CozyPanel, SectionHeader } from '../components/cozy';
import { hapticSuccess } from '../platform';
import './Rewards.css';

export default function Rewards() {
  const s = useStore((x) => x);
  const d = day(s);
  const [chest, setChest] = useState<ReturnType<typeof openDailyChest>>(null);
  const [showHistory, setShowHistory] = useState(false);
  const canOpen = !d.chestOpened && d.quests.some((q) => q.claimed);
  const p = s.profile!;
  const w = latestWeight(s);
  const shopItems = COZY_SHOP;
  const redeemedItems = SHOP.filter((item) => (s.tickets[item.id] ?? 0) > 0);
  const badgeItems = badges(s);
  const todayQuestCoins = d.quests.reduce((total, quest) => total + (quest.claimed ? quest.reward_coin : 0), 0);

  // 体重里程碑：起点到目标之间每 2kg 一个旗子（最多 4 个）
  const span = p.startWeight - p.targetWeight;
  const n = Math.max(1, Math.min(4, Math.round(span / 2)));
  const flags = Array.from({ length: n }, (_, i) => +(p.startWeight - (span * (i + 1)) / n).toFixed(1));
  const pos = Math.max(0, Math.min(1, (p.startWeight - w) / Math.max(0.1, span)));

  const buy = (id: string, cost: number, name: string) => {
    if (s.hero.coins < cost) return toast('爪印币不足');
    hapticSuccess();
    setState((x) => {
      x.hero.coins -= cost;
      x.tickets[id] = (x.tickets[id] ?? 0) + 1;
    });
    toast(`获得 ${name}`);
  };

  return (
    <IonPage>
      <IonContent>
        <div className="screen cozy-rewards-screen">
          <header className="cozy-rewards-topbar">
            <img src="/assets/cozy/icons/paw-gold.png" width={16} height={16} alt="" />
            <h1>奖励与小窝商店</h1>
            <span className="cozy-rewards-coin-chip" aria-label={`${s.hero.coins} 爪印币`}>
              <img src="/assets/cozy/icons/coin.png" width={16} height={16} alt="" />
              {s.hero.coins}
            </span>
          </header>

          <CozyPanel className="cozy-rewards-balance-card">
            <img src="/assets/cozy/icons/paw-gold.png" width={32} height={32} alt="" />
            <div className="cozy-rewards-balance-content">
              <span>当前可用爪印币</span>
              <div className="cozy-rewards-balance-line">
                <strong className="cozy-rewards-balance">{s.hero.coins}</strong>
                <span className="cozy-rewards-muted">今日任务获得 +{todayQuestCoins}</span>
              </div>
            </div>
            <button className="cozy-rewards-button cozy-rewards-history" type="button" onClick={() => setShowHistory(true)}>兑换记录</button>
          </CozyPanel>

          <section className="cozy-rewards-section">
            <SectionHeader title="小窝兑换商店" trailing={`${shopItems.length} 件商品`} />
            <div className="cozy-rewards-shop">
              {shopItems.map((item) => (
                <CozyPanel key={item.id} className="cozy-rewards-product">
                  <div className="cozy-rewards-product-art"><img src={item.icon} width={item.width} height={item.height} alt="" /></div>
                  <h3>{item.name}</h3>
                  <p className="cozy-rewards-product-description">{item.desc}</p>
                  <span className="cozy-rewards-price">
                    <img src="/assets/cozy/icons/paw-gold.png" width={16} height={16} alt="" />
                    {item.cost} 爪印币
                  </span>
                  <span className="cozy-rewards-owned">{s.tickets[item.id] ? `已拥有 ×${s.tickets[item.id]}` : '尚未拥有'}</span>
                  <button className="cozy-rewards-button cozy-rewards-redeem" type="button" onClick={() => buy(item.id, item.cost, item.name)}>
                    <img src="/assets/cozy/ui/sq-dollar-tan.png" width={28} height={28} alt="" />
                    兑换
                  </button>
                </CozyPanel>
              ))}
            </div>
          </section>

          <section className="cozy-rewards-section">
            <SectionHeader title="成长成就图鉴" trailing={`已点亮 ${badgeItems.filter((badge) => badge.ok).length} / ${badgeItems.length}`} />
            <CozyPanel>
              <div className="cozy-rewards-badges">
                {badgeItems.map((badge) => (
                  <article key={badge.name} className="cozy-rewards-badge" data-unlocked={badge.ok} aria-label={`${badge.name} · ${badge.ok ? '已解锁' : '未解锁'}`}>
                    <img src={`/assets/cozy/icons/paw-${badge.ok ? badge.icon === 'water' ? 'blue' : badge.icon === 'bolt' ? 'pink' : 'gold' : 'grey'}.png`} width={32} height={32} alt="" />
                    <span>{badge.name}</span>
                    <span className="cozy-rewards-muted">{badge.ok ? '已解锁' : '未解锁'}</span>
                  </article>
                ))}
              </div>
            </CozyPanel>
          </section>

          <CozyPanel className="cozy-rewards-chest">
            <Ico n="chest_lg" s={64} className={d.chestOpened ? 'locked' : ''} />
            <div className="cozy-rewards-chest-content">
              <h2>每日宝箱</h2>
              <span className="cozy-rewards-muted">{d.chestOpened ? '今日已开启' : canOpen ? '已可开启' : '完成任意 1 个任务后解锁'}</span>
            </div>
            <button
              className="cozy-rewards-button"
              type="button"
              disabled={!canOpen}
              onClick={() => {
                const opened = openDailyChest();
                if (opened) {
                  hapticSuccess();
                  setChest(opened);
                }
              }}
            >
              开启
            </button>
          </CozyPanel>

          <CozyPanel className="cozy-rewards-milestones">
            <SectionHeader title="体重里程碑" />
            <div className="cozy-rewards-milestone-track">
              <div className="cozy-rewards-milestone-line" />
              {flags.map((flag, index) => (
                <div key={flag} className="cozy-rewards-milestone-flag" style={{ left: `${((index + 1) / n) * 100}%` }}>
                  <div>{flag}kg</div>
                  <Ico n="flag" s={32} className={w <= flag ? '' : 'locked'} />
                </div>
              ))}
              <div className="cozy-rewards-milestone-pet" style={{ left: `${pos * 100}%` }}>
                <Ico n="knight" s={32} />
              </div>
            </div>
            <span>当前 {w}kg · 已减 {(p.startWeight - w).toFixed(1)}kg · 每到一面旗子奖励一个传说宝箱（开发中）</span>
          </CozyPanel>

          {showHistory && (
            <Modal onClose={() => setShowHistory(false)}>
              <CozyPanel className="cozy-rewards-history-dialog">
                <h2>兑换记录</h2>
                <span className="cozy-rewards-muted">累计兑换数量</span>
                {redeemedItems.length ? redeemedItems.map((item) => (
                  <div className="cozy-rewards-balance-line" key={item.id}>
                    <span>{item.name}</span>
                    <span>×{s.tickets[item.id]}</span>
                  </div>
                )) : <span>暂无兑换记录</span>}
                <button className="cozy-rewards-button cozy-rewards-history" type="button" onClick={() => setShowHistory(false)}>关闭</button>
              </CozyPanel>
            </Modal>
          )}

          {chest && (
            <Modal onClose={() => setChest(null)}>
              <CozyPanel className="cozy-rewards-chest-dialog">
                <h2>宝箱开启!</h2>
                <Ico n="chest_lg" s={128} />
                <span>+{chest.coins} 爪印币</span>
                {chest.gems > 0 && <span>+{chest.gems} 宝石</span>}
                {chest.drop && <span>获得饰品：{chest.drop.name}</span>}
                <button className="cozy-rewards-button" type="button" onClick={() => setChest(null)}>收下</button>
              </CozyPanel>
            </Modal>
          )}
        </div>
      </IonContent>
    </IonPage>
  );
}
