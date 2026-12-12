import { beforeEach, afterEach, expect, it, vi } from 'vitest';

global.chrome = { runtime: { id: 'test', lastError: null }, storage: { local: { get: vi.fn((keys, cb) => cb?.({})), set: vi.fn((data, cb) => cb?.()) } } };
const { state } = await import('../src/state.js');
const { initPlayerTracking, applyChapterProgressVisibility } = await import('../src/players.js');

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = '<div class="lf-chapter-row"><input type="checkbox" class="lf-chapter-checkbox" data-post-id="abc"><div class="lf-chapter-title-container"></div></div><div class="Post-scss--module_root"><a href="https://boosty.to/lightfoxmanga/posts/abc"></a><audio src="https://example.test/test.mp3"></audio></div>';
  state.settings.savePlayerTime = true;
  state.playerTimestamps = {};
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

it('создаёт, обновляет и восстанавливает прогресс без записи innerHTML', () => {
  const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  vi.spyOn(Element.prototype, 'innerHTML', 'set').mockImplementation(function(value) {
    if (this.classList.contains('lf-chapter-player-progress')) throw new Error('Недопустимый innerHTML');
    descriptor.set.call(this, value);
  });
  const player = document.querySelector('audio');
  Object.defineProperty(player, 'duration', { value: 300, configurable: true });
  player.currentTime = 0;
  initPlayerTracking();
  vi.advanceTimersByTime(1000);
  player.currentTime = 20;
  player.dispatchEvent(new Event('timeupdate'));
  const badge = document.querySelector('.lf-chapter-player-progress');
  expect(badge).not.toBeNull();
  expect(badge.textContent).toContain('0:20');
  expect(badge.querySelector('svg path')).not.toBeNull();
  player.currentTime = 40;
  player.dispatchEvent(new Event('timeupdate'));
  expect(badge.textContent).toContain('0:40');
  badge.remove();
  applyChapterProgressVisibility('abc', false);
  const restored = document.querySelector('.lf-chapter-player-progress');
  expect(restored.textContent).toContain('0:40');
  expect(restored.querySelector('svg path')).not.toBeNull();
  applyChapterProgressVisibility('abc', true);
  expect(restored.style.display).toBe('none');
  applyChapterProgressVisibility('abc', false);
  expect(restored.style.display).toBe('');
});
