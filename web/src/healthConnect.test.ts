import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getState, resetAll } from './store';
import {
  consumeNativeSharedImages,
  setPendingShared,
  syncHealthConnectToStore,
  takePendingShared,
} from './healthConnect';

describe('Health Connect & Pedometer & Share bridge', () => {
  beforeEach(() => {
    const map = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => void map.set(k, v),
      removeItem: (k: string) => void map.delete(k),
      clear: () => map.clear(),
    });
    resetAll();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('requests permissions when not yet granted, writes steps/sleep/weight to today log, and awards first-time import XP', async () => {
    const requestPermSpy = vi.fn(async () => ({
      granted: ['android.permission.health.READ_STEPS'],
      hasAnyGranted: true,
      allGranted: false,
    }));

    vi.stubGlobal('Capacitor', {
      isNativePlatform: () => true,
      Plugins: {
        HealthConnect: {
          checkAvailability: async () => ({ status: 'available', hasAnyGranted: false, allGranted: false, activityPermissionGranted: true }),
          requestPermissions: requestPermSpy,
          openSettings: async () => ({ ok: true }),
          syncToday: async () => ({
            steps: 9420,
            active_kcal: 360,
            total_min: 445,
            deep_min: 105,
            light_min: 230,
            rem_min: 95,
            awake_min: 15,
            bed_time: '23:20',
            wake_time: '07:00',
            weight_kg: 73.4,
            weight_is_today: true,
            body_fat_pct: 19.2,
            sources: ['手机自带计步'],
          }),
        },
      },
    });

    const res = await syncHealthConnectToStore();
    expect(requestPermSpy).toHaveBeenCalledTimes(1);
    expect(res.sources).toEqual(['手机自带计步']);
    expect(res.reward?.coins).toBe(5);

    const state = getState();
    const dayEntry = Object.values(state.days)[0];
    expect(dayEntry.health?.steps).toBe(9420);
    expect(dayEntry.health?.total_min).toBe(445);
    expect(dayEntry.weight).toBe(73.4);

    const second = await syncHealthConnectToStore();
    expect(second.reward).toBeNull();
  });

  it('auto-syncs local device steps silently on launch even before Health Connect is granted', async () => {
    vi.stubGlobal('Capacitor', {
      isNativePlatform: () => true,
      Plugins: {
        HealthConnect: {
          checkAvailability: async () => ({ status: 'available', hasAnyGranted: false, allGranted: false }),
          requestPermissions: async () => ({ granted: [], hasAnyGranted: false, allGranted: false }),
          openSettings: async () => ({ ok: true }),
          syncToday: async () => ({}),
          readDeviceSteps: async () => ({ steps: 6180, source: '手机自带计步', permissionGranted: true, hasStepSensor: true }),
        },
      },
    });

    const res = await syncHealthConnectToStore({ silent: true });
    expect(res.updatedFields).toEqual(['步数']);
    const dayEntry = Object.values(getState().days)[0];
    expect(dayEntry.health?.steps).toBe(6180);
  });

  it('consumes native shared images and routes to target screen once', async () => {
    vi.stubGlobal('Capacitor', {
      isNativePlatform: () => true,
      Plugins: {
        HealthConnect: {
          checkAvailability: async () => ({ status: 'available', hasAnyGranted: true, allGranted: true }),
          requestPermissions: async () => ({ granted: [], hasAnyGranted: true, allGranted: true }),
          openSettings: async () => ({ ok: true }),
          syncToday: async () => ({}),
          consumeSharedImages: async () => ({ images: ['data:image/jpeg;base64,AAA'] }),
        },
      },
    });

    const imgs = await consumeNativeSharedImages();
    expect(imgs).toEqual(['data:image/jpeg;base64,AAA']);
    setPendingShared('import', imgs);
    expect(takePendingShared('meal')).toBeNull();
    expect(takePendingShared('import')).toEqual(['data:image/jpeg;base64,AAA']);
    expect(takePendingShared('import')).toBeNull();
  });
});
