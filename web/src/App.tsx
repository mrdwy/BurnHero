import { useEffect, useState } from 'react';
import { latestAssessment, useStore } from './store';
import { apiReady } from './validate';
import { Ico, Modal, Panel, ToastHost, toast } from './components/ui';
import Onboarding from './screens/Onboarding';
import Home from './screens/Home';
import Character from './screens/Character';
import Rewards from './screens/Rewards';
import PlanScreen from './screens/Plan';
import Record from './screens/Record';
import Meal from './screens/Meal';
import Import from './screens/Import';
import Sleep from './screens/Sleep';
import Settings from './screens/Settings';
import ApiSetup from './screens/ApiSetup';
import BodyCheck from './screens/BodyCheck';
import VersionNotice from './components/VersionNotice';

import OnlineGuild from './screens/OnlineGuild';
import Auth from './screens/Auth';
import { useSession } from './session';
import { isStandaloneApp } from './platform';
import {
  consumeNativeSharedImages,
  hasHealthConnectBridge,
  setPendingShared,
  subscribeNativeSharedImages,
  syncHealthConnectToStore,
  type SharedTarget,
} from './healthConnect';

export type Route = 'onlineGuild' | 'home' | 'char' | 'record' | 'rewards' | 'plan' | 'meal' | 'import' | 'sleep' | 'settings' | 'body';
export type Go = (r: Route, arg?: string) => void;

export default function App() {
  const state = useStore((s) => s);
  const session = useSession();
  const standalone = isStandaloneApp();
  const hasProfile = !!state.profile;
  const motion = useStore((s) => s.prefs?.motion !== false);
  const [route, setRoute] = useState<Route>('plan');
  const [arg, setArg] = useState<string | undefined>();
  const [shareSeq, setShareSeq] = useState(0);
  const [incomingShared, setIncomingShared] = useState<string[] | null>(null);
  const go: Go = (r, a) => {
    setRoute(r);
    setArg(a);
    try {
      window.history.pushState({ burnheroRoute: r, burnheroArg: a }, '');
    } catch {}
    window.scrollTo(0, 0);
  };

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const next = event.state?.burnheroRoute as Route | undefined;
      if (next) {
        setRoute(next);
        setArg(event.state?.burnheroArg);
        window.scrollTo(0, 0);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (!hasHealthConnectBridge()) return;
    const autoSync = () => {
      void syncHealthConnectToStore({ silent: true }).catch(() => {});
    };
    const checkShared = async () => {
      const imgs = await consumeNativeSharedImages();
      if (imgs.length > 0) setIncomingShared(imgs);
    };
    autoSync();
    void checkShared();
    const unsubShare = subscribeNativeSharedImages(() => {
      void checkShared();
    });
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        autoSync();
        void checkShared();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      unsubShare();
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const routeSharedTo = (target: SharedTarget, imgs: string[]) => {
    setPendingShared(target, imgs);
    setIncomingShared(null);
    setShareSeq((n) => n + 1);
    go(target);
  };

  useEffect(() => {
    if (!incomingShared || !incomingShared.length) return;
    if (!apiReady(state.llm)) {
      toast('已收到分享图片，保存 API 配置后将自动识别');
      return;
    }
    if (!latestAssessment(state)) {
      routeSharedTo('body', incomingShared);
      return;
    }
    if (incomingShared.length > 1 && state.profile) {
      routeSharedTo('import', incomingShared);
    }
  }, [incomingShared, state.llm, state.profile]);

  if (!session && !standalone) return <div className="app"><Auth /><ToastHost /></div>;
  if (!apiReady(state.llm)) return <div className="app"><ApiSetup /><ToastHost /></div>;
  const needsAssessment = !latestAssessment(state);
  if ((needsAssessment && route !== 'settings') || route === 'body') return <div className={'app' + (motion ? '' : ' no-motion')}><BodyCheck key={shareSeq} onSettings={() => go('settings')} onDone={() => go('plan')} onCancel={needsAssessment ? undefined : () => go('plan')} /><ToastHost /></div>;
  if (!hasProfile && route !== 'settings') return (<div className="app"><Onboarding /><ToastHost /></div>);
  if (needsAssessment || !hasProfile) return <div className="app"><Settings go={(next, value) => go(next === 'char' ? 'plan' : next, value)} /><ToastHost /></div>;

  const tab = ['meal', 'import', 'sleep'].includes(route) ? 'record' : route === 'settings' ? 'char' : route;
  return (
    <div className={'app' + (motion ? '' : ' no-motion')}>
      <VersionNotice />
      {route === 'onlineGuild' && <OnlineGuild go={go} />}
      {route === 'home' && <Home go={go} />}
      {route === 'char' && <Character go={go} />}
      {route === 'rewards' && <Rewards />}
      {route === 'plan' && <PlanScreen go={go} />}
      {route === 'record' && <Record go={go} />}
      {route === 'meal' && <Meal key={shareSeq} go={go} slot={arg} />}
      {route === 'import' && <Import key={shareSeq} go={go} />}
      {route === 'sleep' && <Sleep go={go} />}
      {route === 'settings' && <Settings go={go} />}
      {incomingShared && incomingShared.length === 1 && (
        <Modal onClose={() => setIncomingShared(null)}>
          <Panel className="col g8">
            <h2>收到分享图片 · 请选择识别用途</h2>
            <img className="photo" src={incomingShared[0]} alt="收到的分享截图" />
            <button className="btn big" onClick={() => routeSharedTo('import', incomingShared)}>导入手环 / 睡眠 / 步数</button>
            <button className="btn ghost big" onClick={() => routeSharedTo('meal', incomingShared)}>识别今日餐饮热量</button>
            <button className="btn ghost big" onClick={() => routeSharedTo('body', incomingShared)}>更新体脂秤报告</button>
          </Panel>
        </Modal>
      )}
      <nav className="nav">
        <NavBtn on={tab === 'home'} icon="sword" label="任务" onClick={() => go('home')} />
        <NavBtn on={tab === 'char'} icon="helmet" label="角色" onClick={() => go('char')} />
        <button className={'plus' + (tab === 'record' ? ' on' : '')} onClick={() => go('record')}><span className="fs-xl" style={{ lineHeight: 1 }}>＋</span>记录</button>
        <NavBtn on={tab === 'rewards'} icon="chest" label="奖励" onClick={() => go('rewards')} />
        <NavBtn on={tab === 'plan'} icon="scroll" label="计划" onClick={() => go('plan')} />
      </nav>
      <ToastHost />
    </div>
  );
}

const NavBtn = ({ on, icon, label, onClick }: { on: boolean; icon: string; label: string; onClick: () => void }) => (
  <button className={on ? 'on' : ''} onClick={onClick}>
    <Ico n={icon} s={28} />
    {label}
  </button>
);
