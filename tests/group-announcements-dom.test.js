import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { state } from '../src/state.js';
import { renderGroup, setSidebarDeps } from '../src/ui/sidebar.js';

global.chrome = { runtime: { id: 'test', lastError: null }, storage: { local: { get: vi.fn((keys, cb) => cb?.({})), set: vi.fn((data, cb) => cb?.()) } } };

beforeEach(() => {
  document.body.replaceChildren();
  state.ui.searchQuery = ''; state.collapsedGroups = {}; state.user_data = {}; state.posts = [];
  state.settings.syncLikes = false; state.settings.autoMarkOpen = false;
  state.settings.openTitlesInCurrentTab = false; state.settings.titleSort = 'name_asc';
  setSidebarDeps({ getPlayerProgressForPost: () => ({ time: 20, duration: 300 }) });
  const setter = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML').set;
  vi.spyOn(Element.prototype, 'innerHTML', 'set').mockImplementation(function(value) {
    if (this.classList.contains('lf-group-header') || this.classList.contains('lf-chapter-row')) throw new Error('HTML sink');
    setter.call(this, value);
  });
});
afterEach(() => vi.restoreAllMocks());

it('безопасно выводит заголовок группы и сохраняет состояние раскрытия', () => {
  const name = '<img src=x onerror=alert(1)>';
  renderGroup(document.body, name, []);
  const header = document.querySelector('.lf-group-header');
  expect(header.querySelector('span').textContent).toBe(name);
  expect(header.querySelector('img')).toBeNull();
  expect(header.querySelector('.lf-group-count').textContent).toBe('0');
  expect(header.querySelector('svg path').namespaceURI).toBe('http://www.w3.org/2000/svg');
  header.click(); expect(state.collapsedGroups[name]).toBe(false);
  expect(header.parentElement.classList.contains('lf-collapsed')).toBe(false);
  header.click(); expect(state.collapsedGroups[name]).toBe(true);
  expect(chrome.storage.local.set).toHaveBeenCalled();
});

it('объявления сохраняют данные, ссылки, прогресс и переключение прочитанного без HTML', () => {
  const id = 'x" autofocus onfocus="alert(1)';
  const title = '<img src=x onerror=alert(1)>';
  const manga = { name: 'Объявления', readCount: 0, readPosts: [], posts: [{ id, title, publishTime: 1700000000, isLiked: false }] };
  renderGroup(document.body, 'Объявления', [manga]);
  const header = document.querySelector('.lf-group-header');
  const row = document.querySelector('.lf-chapter-row');
  const box = row.querySelector('input'); const link = row.querySelector('a');
  expect(header.querySelector('.lf-group-count').textContent).toBe('0/1');
  expect(box.dataset.postId).toBe(id); expect(box.hasAttribute('autofocus')).toBe(false);
  expect(link.textContent.trim()).toBe(title); expect(link.title).toBe(title);
  expect(link.getAttribute('href')).toBe(`https://boosty.to/lightfoxmanga/posts/${encodeURIComponent(id)}`);
  expect(link.target).toBe('_blank'); expect(row.querySelector('img')).toBeNull();
  const progress = row.querySelector('.lf-chapter-player-progress');
  expect(progress.textContent).toContain('0:20'); expect(progress.textContent).toContain('5:00');
  expect(progress.querySelector('svg path').namespaceURI).toBe('http://www.w3.org/2000/svg');
  box.click(); expect(box.checked).toBe(true); expect(progress.style.display).toBe('none');
  box.click(); expect(box.checked).toBe(false); expect(progress.style.display).toBe('');
});

it('клик по объявлению автоматически отмечает его и открывает в текущей вкладке', () => {
  state.settings.autoMarkOpen = true;
  state.settings.openTitlesInCurrentTab = true;
  const manga = { name: 'Объявления', readCount: 0, readPosts: [], posts: [{ id: 'post-1', title: 'Новость', publishTime: 1700000000, isLiked: false }] };
  renderGroup(document.body, 'Объявления', [manga]);
  const link = document.querySelector('.lf-chapter-title-link');
  expect(link.hasAttribute('target')).toBe(false);
  const push = vi.spyOn(history, 'pushState').mockImplementation(() => {});
  const event = new MouseEvent('click', { bubbles: true, cancelable: true });
  link.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
  expect(document.querySelector('.lf-chapter-checkbox').checked).toBe(true);
  expect(push).toHaveBeenCalledWith({}, '', '/lightfoxmanga/posts/post-1');
});

it('синхронизация лайков блокирует изменение галочки объявления', () => {
  state.settings.syncLikes = true;
  const manga = { name: 'Объявления', readCount: 1, readPosts: [], posts: [{ id: '1', title: 'Новость', publishTime: 1700000000, isLiked: true }] };
  renderGroup(document.body, 'Объявления', [manga]);
  const box = document.querySelector('.lf-chapter-checkbox');
  expect(box.checked).toBe(true); expect(box.classList.contains('lf-checkbox-locked')).toBe(true);
  box.click(); expect(box.checked).toBe(true);
  expect(document.querySelector('.lf-chapter-player-progress')).toBeNull();
});
