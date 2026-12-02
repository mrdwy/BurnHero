import { afterEach, describe, expect, it, vi } from 'vitest';
import { directModelUrl, requestModel } from './llmRequest';

describe('directModelUrl & Android native direct requestModel', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('normalizes OpenAI-compatible base URLs without duplicating /chat/completions', () => {
    expect(directModelUrl('https://api.openai.com/v1')).toBe('https://api.openai.com/v1/chat/completions');
    expect(directModelUrl('https://api.diosirapi.co.uk/')).toBe('https://api.diosirapi.co.uk/chat/completions');
    expect(directModelUrl('https://api.example.com/v1/chat/completions')).toBe('https://api.example.com/v1/chat/completions');
    expect(() => directModelUrl('not-a-url')).toThrow(/格式不正确/);
  });

  it('uses CapacitorHttp on native Android platform and bypasses /api/llm', async () => {
    const requestSpy = vi.fn(async () => ({
      status: 200,
      data: JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }),
    }));
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    vi.stubGlobal('Capacitor', {
      isNativePlatform: () => true,
      Plugins: { CapacitorHttp: { request: requestSpy } },
    });

    const out = await requestModel({
      baseUrl: 'https://api.example.org/v1/',
      apiKey: 'sk-test-secret',
      payload: { model: 'vision-1', messages: [] },
    });

    expect(out).toBe('{"ok":true}');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(requestSpy).toHaveBeenCalledTimes(1);
    expect(requestSpy).toHaveBeenCalledWith(expect.objectContaining({
      url: 'https://api.example.org/v1/chat/completions',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer sk-test-secret',
      },
    }));
  });

  it('treats string 401 errors in direct native mode as model API key errors without clearing guild-session', async () => {
    const removeItem = vi.fn();
    vi.stubGlobal('localStorage', { removeItem });
    vi.stubGlobal('Capacitor', {
      isNativePlatform: () => true,
      Plugins: {
        CapacitorHttp: {
          request: async () => ({
            status: 401,
            data: JSON.stringify({ error: 'invalid api key sk-test-secret' }),
          }),
        },
      },
    });

    await expect(
      requestModel({
        baseUrl: 'https://api.example.org/v1',
        apiKey: 'sk-test-secret',
        payload: {},
      })
    ).rejects.toThrow(/请检查 API Key/);
    expect(removeItem).not.toHaveBeenCalled();
  });
});
