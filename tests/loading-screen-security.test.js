import { beforeEach, afterEach, expect, it, vi } from 'vitest';

global.chrome = { runtime: { id: 'test', lastError: null }, storage: { local: { get: vi.fn((keys, cb) => cb?.({})), set: vi.fn((data, cb) => cb?.()) } } };
const { render } = await import('../src/ui/sidebar.js');
const { state } = await import('../src/state.js');
const { t } = await import('../src/locales.js');

beforeEach(() => {
  document.body.replaceChildren();
  const sidebar = document.createElement('div');
  sidebar.id = 'lf-sidebar';
  sidebar.appendChild(document.createElement('span'));
  document.body.appendChild(sidebar);
  state.ui.isSyncing = true;
  state.ui.syncProgress = 49;
});
afterEach(() => { state.ui.isSyncing = false; vi.restoreAllMocks(); });

it('экран загрузки создаётся без innerHTML с корректным прогрессом', () => {
  const setter = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML').set;
  vi.spyOn(Element.prototype, 'innerHTML', 'set').mockImplementation(function(value) {
    if (this.id === 'lf-sidebar') throw new Error('Недопустимый innerHTML');
    setter.call(this, value);
  });
  render();
  const sidebar = document.getElementById('lf-sidebar');
  expect(sidebar.querySelector('.lf-spinner')).not.toBeNull();
  expect(sidebar.querySelector('.lf-loading-text').textContent).toContain(t('loading_db'));
  expect(sidebar.querySelector('.lf-loading-text').textContent).toContain(t('loading_page', 7));
  expect(sidebar.querySelector('.lf-loading-progress-bar').style.width).toBe('49%');
  expect(sidebar.textContent).toContain(t('loading_once_notice'));
  expect(sidebar.querySelectorAll('.lf-loading-overlay')).toHaveLength(1);
  render();
  expect(sidebar.querySelectorAll('.lf-loading-overlay')).toHaveLength(1);
});
