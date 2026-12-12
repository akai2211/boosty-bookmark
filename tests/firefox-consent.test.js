import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const manifest = JSON.parse(readFileSync('manifest.firefox.json', 'utf8'));
const categories = manifest.browser_specific_settings.gecko.data_collection_permissions.optional;

function setup({ firefox = true, granted = [], fail = false } = {}) {
  let handler;
  const fetch = vi.fn().mockResolvedValue({ ok: true, status: 201, headers: { get: () => null } });
  const chrome = { runtime: {
    getManifest: () => firefox ? manifest : {},
    onInstalled: { addListener: vi.fn() },
    onMessage: { addListener: fn => { handler = fn; } }
  }, permissions: { contains: (_query, cb) => cb(true) } };
  const browser = { permissions: { getAll: vi.fn(async () => {
    if (fail) throw new Error('test');
    return { data_collection: granted };
  }) } };
  runInNewContext(readFileSync('background.js', 'utf8'), { chrome, browser, fetch, URL, setTimeout, Uint8Array, atob, btoa });
  return { handler, fetch };
}

async function call(handler, message) {
  return new Promise(resolve => handler(message, {}, resolve));
}

describe('Согласие Firefox для WebDAV', () => {
  const request = { type: 'WEBDAV_REQUEST', url: 'https://example.test/a', method: 'PUT', headers: {} };
  it('не передаёт данные без полного согласия', async () => {
    const { handler, fetch } = setup({ granted: categories.slice(1) });
    expect(await call(handler, request)).toMatchObject({ success: false });
    expect(fetch).not.toHaveBeenCalled();
  });
  it('разрешает запрос после согласия', async () => {
    const { handler, fetch } = setup({ granted: categories });
    expect(await call(handler, request)).toMatchObject({ success: true });
    expect(fetch).toHaveBeenCalledOnce();
  });
  it('останавливается при ошибке API разрешений', async () => {
    const { handler, fetch } = setup({ fail: true });
    expect(await call(handler, request)).toMatchObject({ success: false });
    expect(fetch).not.toHaveBeenCalled();
  });
  it('учитывает отзыв согласия между запросами', async () => {
    const granted = [...categories];
    const { handler, fetch } = setup({ granted });
    await call(handler, request);
    granted.pop();
    expect(await call(handler, request)).toMatchObject({ success: false });
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it('не требует Firefox API в Chrome', async () => {
    const { handler, fetch } = setup({ firefox: false });
    expect(await call(handler, request)).toMatchObject({ success: true });
    expect(fetch).toHaveBeenCalledOnce();
  });
  it('не считает разрешение на хост согласием на данные', async () => {
    const { handler } = setup();
    expect(await call(handler, { type: 'WEBDAV_CHECK_PERMISSION', origin: 'https://example.test/*' })).toMatchObject({ granted: false });
  });
});
