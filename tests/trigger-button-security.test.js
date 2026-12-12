import { beforeEach, afterEach, expect, it, vi } from 'vitest';

global.chrome = { runtime: { id: 'test', lastError: null }, storage: { local: { get: vi.fn((keys, cb) => cb?.({})), set: vi.fn((data, cb) => cb?.()) } } };
const { createTriggerButton } = await import('../src/ui/sidebar.js');
const { BOOKMARK_SVG_PATH } = await import('../src/utils.js');
const { state } = await import('../src/state.js');

beforeEach(() => { document.body.replaceChildren(); state.settings.sidebarOpen = false; });
afterEach(() => vi.restoreAllMocks());

it('создаёт значок без innerHTML и сохраняет работу кнопки', () => {
  const setter = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML').set;
  vi.spyOn(Element.prototype, 'innerHTML', 'set').mockImplementation(function(value) {
    if (this.id === 'lf-trigger-btn') throw new Error('Недопустимый innerHTML');
    setter.call(this, value);
  });
  createTriggerButton();
  const button = document.getElementById('lf-trigger-btn');
  const svg = button.querySelector('svg');
  expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg');
  expect(svg.getAttribute('viewBox')).toBe('550 450 850 1020');
  expect(svg.querySelector('path').getAttribute('d')).toBe(BOOKMARK_SVG_PATH);
  expect(svg.querySelector('path').getAttribute('fill')).toBe('#ffffff');
  button.click();
  expect(state.settings.sidebarOpen).toBe(true);
  createTriggerButton();
  expect(document.querySelectorAll('#lf-trigger-btn')).toHaveLength(1);
});
