import { useEffect, useRef, useState } from 'react';
import { Navigate, Route as RouterRoute, Routes, useLocation } from 'react-router-dom';
import {
  IonApp,
  IonLabel,
  IonRouterOutlet,
  IonTabBar,
  IonTabButton,
  IonTabs,
  useIonRouter,
} from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { App as CapApp } from '@capacitor/app';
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
import { hapticTap, isStandaloneApp } from './platform';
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

const TAB_ROOTS = new Set(['/', '/home', '/char', '/record', '/rewards', '/plan']);

const ROUTE_PATH: Record<Route, string> = {
  home: '/home',
  char: '/char',
  record: '/record',
  rewards: '/rewards',
  plan: '/plan',
  meal: '/record/meal',
  import: '/record/import',
  sleep: '/record/sleep',
  settings: '/char/settings',
  onlineGuild: '/char/onlineGuild',
  body: '/body',
};

const SUB_ROUTE_FALLBACK: Record<string, string> = {
  '/record/meal': '/record',
  '/record/import': '/record',
  '/record/sleep': '/record',
  '/char/settings': '/char',
  '/char/onlineGuild': '/char',
  '/body': '/plan',
  '/setup/settings': '/',
};

function AppShell() {
  const state = useStore((s) => s);
  const session = useSession();
  const standalone = isStandaloneApp();
  const hasProfile = !!state.profile;
  const needsAssessment = !latestAssessment(state);
  const ionRouter = useIonRouter();
  const location = useLocation();
  const pathnameRef = useRef(location.pathname);
  pathnameRef.current = location.pathname;

  const [shareSeq, setShareSeq] = useState(0);
  const [incomingShared, setIncomingShared] = useState<string[] | null>(null);

  const go: Go = (r, a) => {
    hapticTap();
    if (r === 'settings' && (needsAssessment || !hasProfile)) {
      ionRouter.push('/setup/settings', 'forward', 'push');
      return;
    }
    const base = ROUTE_PATH[r];
    const target = r === 'meal' && a ? `${base}/${encodeURIComponent(a)}` : base;
    if (TAB_ROOTS.has(target)) {
      ionRouter.push(target, 'none', 'replace');
    } else {
      ionRouter.push(target, 'forward', 'push');
    }
  };

  useEffect(() => {
    let listenerHandle: { remove: () => Promise<void> } | null = null;
    let disposed = false;

    if (standalone) {
      void CapApp.addListener('backButton', () => {})
        .then((handle) => {
          if (disposed) void handle.remove();
          else listenerHandle = handle;
        })
        .catch(() => {});
    }

    const onIonBackButton = (ev: Event) => {
      const detail = (ev as CustomEvent<{ register?: (priority: number, handler: () => void) => void }>).detail;
      detail?.register?.(10, () => {
        const cur = pathnameRef.current;
        if (!TAB_ROOTS.has(cur)) {
          if (ionRouter.canGoBack()) {
            ionRouter.goBack();
            return;
          }
          const fallback = SUB_ROUTE_FALLBACK[cur] ?? (cur.startsWith('/record/meal/') ? '/record' : undefined);
          if (fallback) {
            ionRouter.push(fallback, 'back', 'replace');
            return;
          }
        }
        if (standalone) {
          void CapApp.exitApp().catch(() => {});
        }
      });
    };

    document.addEventListener('ionBackButton', onIonBackButton);
    return () => {
      disposed = true;
      document.removeEventListener('ionBackButton', onIonBackButton);
      void listenerHandle?.remove().catch(() => {});
    };
  }, [ionRouter, standalone]);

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

  if (!session && !standalone) {
    return (
      <IonRouterOutlet>
        <Routes>
          <RouterRoute path="*" element={<Auth />} />
        </Routes>
      </IonRouterOutlet>
    );
  }

  if (!apiReady(state.llm)) {
    return (
      <IonRouterOutlet>
        <Routes>
          <RouterRoute path="*" element={<ApiSetup />} />
        </Routes>
      </IonRouterOutlet>
    );
  }

  if (needsAssessment || !hasProfile) {
    return (
      <IonRouterOutlet>
        <Routes>
          <RouterRoute
            path="/setup/settings"
            element={<Settings go={(next, value) => go(next === 'char' ? 'plan' : next, value)} backHref="/" />}
          />
          <RouterRoute
            path="*"
            element={
              needsAssessment ? (
                <BodyCheck
                  key={shareSeq}
                  onSettings={() => go('settings')}
                  onDone={() => go('plan')}
                />
              ) : (
                <Onboarding />
              )
            }
          />
        </Routes>
      </IonRouterOutlet>
    );
  }

  const isBodyRoute = location.pathname === '/body';

  return (
    <>
      <VersionNotice />
      <IonTabs>
        <IonRouterOutlet>
          <Routes>
            <RouterRoute path="/home" element={<Home go={go} />} />
            <RouterRoute path="/char" element={<Character go={go} />} />
            <RouterRoute path="/char/settings" element={<Settings go={go} />} />
            <RouterRoute path="/char/onlineGuild" element={<OnlineGuild go={go} />} />
            <RouterRoute path="/record" element={<Record go={go} />} />
            <RouterRoute path="/record/meal" element={<Meal key={shareSeq} go={go} />} />
            <RouterRoute path="/record/meal/:slot" element={<Meal key={shareSeq} go={go} />} />
            <RouterRoute path="/record/import" element={<Import key={shareSeq} go={go} />} />
            <RouterRoute path="/record/sleep" element={<Sleep go={go} />} />
            <RouterRoute path="/rewards" element={<Rewards />} />
            <RouterRoute path="/plan" element={<PlanScreen go={go} />} />
            <RouterRoute
              path="/body"
              element={
                <BodyCheck
                  key={shareSeq}
                  onSettings={() => go('settings')}
                  onDone={() => go('plan')}
                  onCancel={() => (ionRouter.canGoBack() ? ionRouter.goBack() : go('plan'))}
                />
              }
            />
            <RouterRoute path="/" element={<Navigate to="/plan" replace />} />
            <RouterRoute path="*" element={<Navigate to="/plan" replace />} />
          </Routes>
        </IonRouterOutlet>
        <IonTabBar slot="bottom" className="hero-tabbar" style={isBodyRoute ? { display: 'none' } : undefined}>
          <IonTabButton tab="home" href="/home" className="hero-tab-btn" onClick={hapticTap}>
            <Ico n="sword" s={24} />
            <IonLabel>任务</IonLabel>
          </IonTabButton>
          <IonTabButton tab="char" href="/char" className="hero-tab-btn" onClick={hapticTap}>
            <Ico n="helmet" s={24} />
            <IonLabel>角色</IonLabel>
          </IonTabButton>
          <IonTabButton tab="record" href="/record" className="hero-tab-btn plus-tab" onClick={hapticTap}>
            <span className="fs-l" style={{ lineHeight: 1 }}>＋</span>
            <IonLabel>记录</IonLabel>
          </IonTabButton>
          <IonTabButton tab="rewards" href="/rewards" className="hero-tab-btn" onClick={hapticTap}>
            <Ico n="chest" s={24} />
            <IonLabel>奖励</IonLabel>
          </IonTabButton>
          <IonTabButton tab="plan" href="/plan" className="hero-tab-btn" onClick={hapticTap}>
            <Ico n="scroll" s={24} />
            <IonLabel>计划</IonLabel>
          </IonTabButton>
        </IonTabBar>
      </IonTabs>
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
    </>
  );
}

export default function App() {
  const motion = useStore((s) => s.prefs?.motion !== false);
  return (
    <IonApp className={motion ? '' : 'no-motion'}>
      <IonReactRouter>
        <AppShell />
      </IonReactRouter>
      <ToastHost />
    </IonApp>
  );
}
