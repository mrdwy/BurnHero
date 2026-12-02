import { dayMut, getState, setState, today } from './store';
import { smallReward, type RewardResult } from './game';
import type { HealthData } from './types';

export interface HealthConnectStatus {
  status: 'available' | 'update_required' | 'unavailable';
  sdkStatus?: number;
  granted?: string[];
  hasAnyGranted: boolean;
  allGranted: boolean;
  activityPermissionGranted?: boolean;
}

export interface HealthConnectSyncPayload {
  date?: string;
  steps?: number;
  active_kcal?: number;
  distance_km?: number;
  avg_heart_rate?: number;
  total_min?: number;
  deep_min?: number;
  light_min?: number;
  rem_min?: number;
  awake_min?: number;
  bed_time?: string;
  wake_time?: string;
  weight_kg?: number;
  weight_date?: string;
  weight_is_today?: boolean;
  body_fat_pct?: number;
  body_fat_date?: string;
  sources?: string[];
}

export interface DeviceStepsResult {
  steps: number;
  source?: string;
  permissionGranted: boolean;
  hasStepSensor: boolean;
}

interface NativeHealthConnectPlugin {
  checkAvailability: () => Promise<HealthConnectStatus>;
  requestPermissions: () => Promise<{ granted: string[]; hasAnyGranted: boolean; allGranted: boolean }>;
  openSettings: () => Promise<{ ok: boolean }>;
  syncToday: () => Promise<HealthConnectSyncPayload>;
  readDeviceSteps?: (opts?: { promptPermission?: boolean }) => Promise<DeviceStepsResult>;
  consumeSharedImages?: () => Promise<{ images?: string[] }>;
  addListener?: (eventName: string, listenerFunc: (data: unknown) => void) => Promise<{ remove: () => Promise<void> }>;
}

function getPlugin(): NativeHealthConnectPlugin | undefined {
  const cap = (globalThis as { Capacitor?: { isNativePlatform?: () => boolean; Plugins?: { HealthConnect?: NativeHealthConnectPlugin } } }).Capacitor;
  if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) return undefined;
  return cap.Plugins?.HealthConnect;
}

export function hasHealthConnectBridge(): boolean {
  return Boolean(getPlugin());
}

export async function checkHealthConnect(): Promise<HealthConnectStatus> {
  const plugin = getPlugin();
  if (!plugin) return { status: 'unavailable', hasAnyGranted: false, allGranted: false };
  return plugin.checkAvailability();
}

export async function openHealthConnectSettings(): Promise<void> {
  const plugin = getPlugin();
  if (!plugin) return;
  await plugin.openSettings();
}

export interface SyncApplyResult {
  raw: HealthConnectSyncPayload;
  updatedFields: string[];
  sources: string[];
  reward: RewardResult | null;
}

export async function syncHealthConnectToStore(options?: { silent?: boolean }): Promise<SyncApplyResult> {
  const plugin = getPlugin();
  if (!plugin) {
    throw new Error('当前环境不支持安卓健康数据同步');
  }

  const avail = await plugin.checkAvailability();

  // 静默启动同步时：若尚未授权 Health Connect，仍尝试无弹窗读取手机自带计步（如小米系统计步或已授权传感器）
  if (options?.silent && !avail.hasAnyGranted) {
    if (typeof plugin.readDeviceSteps === 'function') {
      const dev = await plugin.readDeviceSteps({ promptPermission: false });
      if (dev.steps > 0) {
        setState((s) => {
          const d = dayMut(s);
          const prevSteps = d.health?.steps ?? 0;
          if (dev.steps >= prevSteps) {
            d.health = {
              ...(d.health ?? {}),
              steps: dev.steps,
              importedAt: new Date().toTimeString().slice(0, 5),
            };
          }
        });
        const src = dev.source ? [dev.source] : ['手机自带计步'];
        try { localStorage.setItem('burnhero-hc-sources', src.join(' / ')); } catch {}
        return { raw: { steps: dev.steps, sources: src }, updatedFields: ['步数'], sources: src, reward: null };
      }
    }
    return { raw: {}, updatedFields: [], sources: [], reward: null };
  }

  // 用户主动点击同步：请求身体活动计步权限 + Health Connect 权限
  if (!options?.silent) {
    if (avail.activityPermissionGranted === false && typeof plugin.readDeviceSteps === 'function') {
      await plugin.readDeviceSteps({ promptPermission: true }).catch(() => {});
    }
    if (avail.status === 'available' && !avail.hasAnyGranted) {
      await plugin.requestPermissions().catch(() => {});
    }
  }

  const data = await plugin.syncToday();
  const prevState = getState();
  const t = today();
  const hadHealth = Boolean(prevState.days[t]?.health);
  const hadWeight = Boolean(prevState.days[t]?.weight);

  const healthPatch: HealthData = { importedAt: new Date().toTimeString().slice(0, 5) };
  const updatedFields: string[] = [];

  const healthKeys: [keyof HealthConnectSyncPayload, keyof HealthData, string][] = [
    ['steps', 'steps', '步数'],
    ['active_kcal', 'active_kcal', '运动消耗'],
    ['distance_km', 'distance_km', '距离'],
    ['avg_heart_rate', 'avg_heart_rate', '心率'],
    ['total_min', 'total_min', '睡眠时长'],
    ['deep_min', 'deep_min', '深睡'],
    ['light_min', 'light_min', '浅睡'],
    ['rem_min', 'rem_min', 'REM'],
    ['awake_min', 'awake_min', '清醒'],
    ['bed_time', 'bed_time', '入睡时间'],
    ['wake_time', 'wake_time', '起床时间'],
  ];

  for (const [srcKey, dstKey, label] of healthKeys) {
    const val = data[srcKey];
    if (val != null && val !== '') {
      (healthPatch as Record<string, unknown>)[dstKey] = val;
      updatedFields.push(label);
    }
  }

  let syncedWeightToday = false;
  if (typeof data.weight_kg === 'number' && data.weight_kg >= 25 && data.weight_kg <= 350) {
    if (data.weight_is_today || !hadWeight) {
      syncedWeightToday = true;
      updatedFields.push('体重');
    }
  }
  if (typeof data.body_fat_pct === 'number' && data.body_fat_pct > 0 && data.body_fat_pct < 80) {
    updatedFields.push('体脂率');
  }

  const sources = Array.isArray(data.sources) ? data.sources.filter(Boolean) : [];

  if (updatedFields.length > 0) {
    setState((s) => {
      const d = dayMut(s);
      if (Object.keys(healthPatch).length > 1) {
        d.health = { ...(d.health ?? {}), ...healthPatch };
      }
      if (syncedWeightToday && typeof data.weight_kg === 'number') {
        d.weight = data.weight_kg;
      }
      if (d.bodyAssessment && typeof data.body_fat_pct === 'number') {
        d.bodyAssessment.metrics = {
          ...d.bodyAssessment.metrics,
          body_fat_pct: data.body_fat_pct,
          ...(typeof data.weight_kg === 'number' ? { weight_kg: data.weight_kg } : {}),
        };
      }
    });
  }

  try {
    if (sources.length > 0) {
      localStorage.setItem('burnhero-hc-sources', sources.join(' / '));
    }
  } catch {}

  let reward: RewardResult | null = null;
  if (!options?.silent && !hadHealth && Object.keys(healthPatch).length > 1) {
    reward = smallReward('同步健康数据', 10, 5, 'end');
  }

  return { raw: data, updatedFields, sources, reward };
}

export function readLastHealthConnectSources(): string {
  try {
    return localStorage.getItem('burnhero-hc-sources') || '';
  } catch {
    return '';
  }
}

// ---------- 系统图片分享（ACTION_SEND / ACTION_SEND_MULTIPLE）队列 ----------
export type SharedTarget = 'import' | 'body' | 'meal';

let pendingShared: { target: SharedTarget; images: string[] } | null = null;

export function setPendingShared(target: SharedTarget, images: string[]) {
  pendingShared = { target, images: images.slice(0, 4) };
}

export function takePendingShared(target: SharedTarget): string[] | null {
  if (!pendingShared || pendingShared.target !== target) return null;
  const imgs = pendingShared.images;
  pendingShared = null;
  return imgs;
}

export async function consumeNativeSharedImages(): Promise<string[]> {
  const plugin = getPlugin();
  if (!plugin || typeof plugin.consumeSharedImages !== 'function') return [];
  try {
    const res = await plugin.consumeSharedImages();
    return Array.isArray(res?.images) ? res.images.filter((x) => typeof x === 'string' && x.startsWith('data:image/')) : [];
  } catch {
    return [];
  }
}

export function subscribeNativeSharedImages(onReady: () => void): () => void {
  const plugin = getPlugin();
  if (!plugin || typeof plugin.addListener !== 'function') return () => {};
  let handle: { remove?: () => unknown } | null = null;
  let disposed = false;
  try {
    Promise.resolve(
      plugin.addListener('sharedImages', () => {
        if (!disposed) onReady();
      })
    )
      .then((h) => {
        if (disposed) void h?.remove?.();
        else handle = h;
      })
      .catch(() => {});
  } catch {}
  return () => {
    disposed = true;
    try {
      void handle?.remove?.();
    } catch {}
  };
}
