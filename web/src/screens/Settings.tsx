import { useState } from 'react';
import { IonBackButton, IonButtons, IonContent, IonHeader, IonPage, IonTitle, IonToolbar } from '@ionic/react';
import type { Go } from '../App';
import { getState, resetAll, setState, useStore } from '../store';
import { Panel, Title, toast } from '../components/ui';
import { ApiConfiguration } from './ApiSetup';
import { clearSession, useSession } from '../session';
import { isStandaloneApp } from '../platform';

export default function Settings({ go, backHref = '/home' }: { go: Go; backHref?: string }) {
  const motion = useStore((s) => s.prefs?.motion !== false);
  const session = useSession();
  const standalone = isStandaloneApp();
  const [confirmReset, setConfirmReset] = useState(false);

  const exportData = async () => {
    const filename = `燃宠-备份-${new Date().toISOString().slice(0, 10)}.json`;
    const json = JSON.stringify({ ...getState(), llm: { ...getState().llm, apiKey: '' } }, null, 2);
    if (standalone && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const file = new File([json], filename, { type: 'application/json' });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({ title: filename, files: [file] });
          return;
        }
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    const blob = new Blob([json], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
    if (standalone) toast('备份已生成');
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar>
          <IonButtons slot="start">
            <IonBackButton defaultHref={backHref} text="" />
          </IonButtons>
          <IonTitle>设置</IonTitle>
        </IonToolbar>
      </IonHeader>
      <IonContent>
        <div className="screen">
      <ApiConfiguration />
      <Panel className="col">
        <Title>账号</Title>
        {session ? (
          <>
            <span className="small dim">退出后{standalone ? '将断开线上战队连接' : '回到登录页'}，本机的角色和记录不会删除。</span>
            <button className="btn ghost" onClick={clearSession}>退出登录</button>
          </>
        ) : (
          <>
            <span className="small dim">当前为单机模式，所有角色与打卡数据保存在手机本地。如需组队讨伐每周 BOSS，可登录线上战队。</span>
            <button className="btn ghost" onClick={() => go('onlineGuild')}>前往线上战队</button>
          </>
        )}
      </Panel>
      <Panel className="col">
        <Title>显示</Title>
        <label className="check"><input type="checkbox" checked={motion} onChange={(e) => setState((s) => void (s.prefs = { ...(s.prefs ?? { motion: true }), motion: e.target.checked }))} />角色待机呼吸动画</label>
        <span className="small dim">系统开启「减少动态效果」时会自动关闭。</span>
      </Panel>
      <Panel className="col">
        <Title>数据</Title>
        <span className="small dim">所有记录保存在本机浏览器（localStorage）。清除浏览器数据会丢失，建议定期导出备份。</span>
        <button className="btn ghost" onClick={exportData}>导出备份（不含 Key）</button>
        {!confirmReset ? (
          <button className="btn ghost" style={{ borderColor: 'var(--hp)' }} onClick={() => setConfirmReset(true)}>重置全部数据</button>
        ) : (
          <div className="row">
            <span className="small grow">确定删除角色和所有记录？无法恢复。</span>
            <button className="btn small danger" onClick={resetAll}>确定删除</button>
            <button className="btn ghost small" onClick={() => setConfirmReset(false)}>取消</button>
          </div>
        )}
      </Panel>
      <Panel className="col">
        <Title>关于</Title>
        <span>燃宠（BurnPal）</span>
        <span className="small dim">像素宠物陪伴减脂记录 · 数据保存在本机</span>
        <span className="small dim">像素字体：Fusion Pixel Font（SIL OFL 1.1）</span>
      </Panel>
        </div>
      </IonContent>
    </IonPage>
  );
}
