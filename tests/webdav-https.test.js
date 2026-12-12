import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { normalizeWebDavBaseUrl } = await import('../src/sync.js');
const { WebDavProvider } = await import('../src/webdav-sync.js');

describe('WebDAV использует только HTTPS', () => {
  it('отклоняет HTTP, в том числе адреса локальной сети', () => {
    expect(() => normalizeWebDavBaseUrl('http://192.168.1.10/webdav')).toThrow(/https/i);
  });

  it('сохраняет HTTPS и добавляет его при отсутствии схемы', () => {
    expect(normalizeWebDavBaseUrl('https://example.test/dav/')).toBe('https://example.test/dav');
    expect(normalizeWebDavBaseUrl('example.test/dav')).toBe('https://example.test/dav');
  });

  it('манифесты не запрашивают доступ к HTTP-хостам', () => {
    for (const file of ['manifest.json', 'manifest.firefox.json']) {
      const manifest = JSON.parse(readFileSync(file, 'utf8'));
      expect(manifest.optional_host_permissions).toContain('https://*/*');
      expect(manifest.optional_host_permissions).not.toContain('http://*/*');
    }
  });

  it('класс WebDAV не допускает HTTP в обход основной проверки', () => {
    expect(() => new WebDavProvider({ baseUrl: 'http://example.test', username: 'test', accessCode: 'test' })).toThrow(/https/i);
  });

  it('фоновый обработчик не отправляет HTTP-запрос', async () => {
    let handler;
    const fetch = vi.fn().mockResolvedValue({ ok: true, status: 201, headers: { get: () => null } });
    const chrome = { runtime: { onInstalled: { addListener: vi.fn() }, onMessage: { addListener: fn => { handler = fn; } } } };
    runInNewContext(readFileSync('background.js', 'utf8'), { chrome, fetch, URL, setTimeout, Uint8Array, atob, btoa });
    const response = vi.fn();
    handler({ type: 'WEBDAV_REQUEST', url: 'http://example.test/file', method: 'PUT', headers: {} }, {}, response);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(fetch).not.toHaveBeenCalled();
    expect(response).toHaveBeenCalledWith(expect.objectContaining({ success: false }));
  });

  it('фоновый HTTPS-запрос запрещает автоматические редиректы', async () => {
    let handler;
    const fetch = vi.fn().mockResolvedValue({ ok: true, status: 201, headers: { get: () => null } });
    const chrome = { runtime: { onInstalled: { addListener: vi.fn() }, onMessage: { addListener: fn => { handler = fn; } } } };
    runInNewContext(readFileSync('background.js', 'utf8'), { chrome, fetch, URL, setTimeout, Uint8Array, atob, btoa });
    handler({ type: 'WEBDAV_REQUEST', url: 'https://example.test/file', method: 'PUT', headers: {} }, {}, vi.fn());
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(fetch).toHaveBeenCalledWith('https://example.test/file', expect.objectContaining({ redirect: 'error' }));
  });
});
