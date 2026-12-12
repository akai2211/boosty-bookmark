import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { state } from '../src/state.js';
import { renderListContent, renderGroup, renderChaptersList, setSidebarDeps } from '../src/ui/sidebar.js';
import { t } from '../src/locales.js';

global.chrome = { runtime: { id: 'test', lastError: null, sendMessage: vi.fn() }, storage: { local: { get: vi.fn((keys, cb) => cb?.({})), set: vi.fn((data, cb) => cb?.()) } } };
const post = { id: 'abc', title: 'Глава', publishTime: 1700000000, tags: [], isLiked: false };
const manga = { name: 'Объявления', tagId: '', readPosts: ['abc'], readCount: 1, posts: [post] };

beforeEach(() => {
  vi.useFakeTimers();
  document.body.replaceChildren();
  for (const id of ['lf-body-content', 'groups', 'lf-chapters-list']) {
    const el = document.createElement('div'); el.id = id; document.body.append(el);
  }
  state.posts = [post]; state.user_data = {}; state.newTitles = ['Объявления']; state.newChapters = [];
  state.collapsedGroups = {}; state.ui.activeTab = 'new'; state.ui.searchQuery = ''; state.ui.sortAsc = true;
  state.settings.syncLikes = false; state.settings.openChaptersInFeed = false;
  setSidebarDeps({ getPlayerProgressForPost: () => ({ time: 20, duration: 300 }) });
  const descriptor = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
  vi.spyOn(Element.prototype, 'innerHTML', 'set').mockImplementation(function(value) {
    if (this.id === 'lf-clear-all-new-btn' || this.classList.contains('lf-chapter-player-progress')) throw new Error('HTML sink');
    descriptor.set.call(this, value);
  });
});
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

it('кнопка подтверждает очистку, возвращается по таймеру и очищает при повторном нажатии', () => {
  renderListContent();
  const button = document.getElementById('lf-clear-all-new-btn');
  expect(button.textContent.trim()).toBe(t('btn_clear_new_short'));
  expect(button.querySelector('svg path').namespaceURI).toBe('http://www.w3.org/2000/svg');
  button.click();
  expect(button.textContent.trim()).toBe(t('confirm_clear_all_new_short'));
  expect(button.classList.contains('lf-confirming')).toBe(true);
  expect(state.newTitles).toEqual(['Объявления']);
  vi.advanceTimersByTime(3000);
  expect(button.textContent.trim()).toBe(t('btn_clear_new_short'));
  expect(button.classList.contains('lf-confirming')).toBe(false);
  button.click(); button.click();
  expect(state.newTitles).toEqual([]); expect(state.newChapters).toEqual([]);
  expect(chrome.storage.local.set).toHaveBeenCalled();
});

it.each(['список объявлений', 'детали тайтла'])('восстанавливает бейдж при снятии отметки: %s', (view) => {
  if (view === 'список объявлений') renderGroup(document.getElementById('groups'), 'Объявления', [manga]);
  else renderChaptersList(manga);
  const checkbox = document.querySelector('.lf-chapter-checkbox');
  expect(checkbox.checked).toBe(true);
  expect(document.querySelector('.lf-chapter-player-progress')).toBeNull();
  checkbox.click();
  const badge = document.querySelector('.lf-chapter-player-progress');
  expect(badge.textContent).toContain('0:20');
  expect(badge.textContent).toContain('5:00');
  expect(badge.querySelector('svg path').namespaceURI).toBe('http://www.w3.org/2000/svg');
  checkbox.click(); expect(badge.style.display).toBe('none');
  checkbox.click(); expect(badge.style.display).toBe('');
});
