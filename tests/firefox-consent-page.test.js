import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';

it('окно запрашивает согласие Firefox до доступа к новому серверу', async () => {
  const categories = ['websiteActivity', 'technicalAndInteraction'];
  let grantedData = [];
  let grantedHost = false;
  let click;
  const elements = Object.fromEntries(['title', 'desc', 'host', 'grant-btn', 'status'].map(id => [id, { textContent: '', disabled: false, addEventListener: (_event, fn) => { click = fn; } }]));
  const browser = { permissions: { getAll: vi.fn(async () => ({ data_collection: grantedData })), request: vi.fn(async () => { grantedData = categories; return true; }) } };
  const chrome = { runtime: { getManifest: () => ({ browser_specific_settings: { gecko: { data_collection_permissions: { optional: categories } } } }) }, permissions: {
    contains: (_query, cb) => cb(grantedHost),
    request: vi.fn((_query, cb) => { grantedHost = true; cb(true); })
  } };
  runInNewContext(readFileSync('permissions.js', 'utf8'), {
    chrome, browser, URLSearchParams, location: { search: '?origin=https%3A%2F%2Fexample.test%2F*' },
    document: { documentElement: {}, getElementById: id => elements[id] },
    window: { close: vi.fn() }, setTimeout: vi.fn()
  });
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  await tick();
  click();
  await tick();
  expect(browser.permissions.request).toHaveBeenCalledOnce();
  expect(chrome.permissions.request).not.toHaveBeenCalled();
  expect(elements.status.textContent).toContain('ещё раз');
  click();
  await tick();
  expect(chrome.permissions.request).toHaveBeenCalledOnce();
  expect(elements.status.textContent).toContain('Доступ выдан');
});
