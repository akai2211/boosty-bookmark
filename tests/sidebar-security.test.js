import { beforeEach, describe, expect, it, vi } from 'vitest';

global.chrome = { runtime: { id: 'test', lastError: null }, storage: { local: { get: vi.fn((keys, cb) => cb?.({})), set: vi.fn((data, cb) => cb?.()) } } };
const { state } = await import('../src/state.js');
const { renderGroup, renderChaptersList } = await import('../src/ui/sidebar.js');
const { createSidebarShell } = await import('../src/ui/templates.js');

describe('Безопасный вывод данных библиотеки', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="lf-chapters-list"></div><div id="groups"></div>';
    state.settings.syncLikes = false;
    state.settings.openChaptersInFeed = false;
    state.settings.openTitlesInCurrentTab = true;
    state.ui.searchQuery = '';
    state.ui.sortAsc = true;
    state.collapsedGroups = {};
  });

  it('название категории показывается текстом, а не создаёт HTML-элементы', () => {
    const group = '<img src=x onerror=alert(1)>';
    renderGroup(document.getElementById('groups'), group, []);
    expect(document.querySelector('#groups img')).toBeNull();
    expect(document.querySelector('.lf-group-header-left span').textContent).toBe(group);
  });

  it('ID главы не может добавить атрибуты или новые элементы', () => {
    const id = '1" autofocus onfocus="alert(1)';
    renderChaptersList({ name: 'Тайтл', tagId: '42', readPosts: [], posts: [{ id, title: 'Глава', publishTime: 1700000000, isLiked: false }] });
    const box = document.querySelector('.lf-chapter-checkbox');
    const link = document.querySelector('.lf-chapter-title-link');
    expect(box.dataset.postId).toBe(id);
    expect(box.hasAttribute('autofocus')).toBe(false);
    expect(box.hasAttribute('onfocus')).toBe(false);
    expect(link.getAttribute('href')).toBe(`https://boosty.to/lightfoxmanga/posts/${encodeURIComponent(id)}`);
  });

  it('опасные ID тега и поста кодируются для ссылок в ленте', () => {
    state.settings.openChaptersInFeed = true;
    const tagId = '42" onclick="alert(1)';
    const id = 'x" onmouseover="alert(1)';
    renderChaptersList({ name: 'Тайтл', tagId, readPosts: [], posts: [{ id, title: 'Глава', publishTime: 1700000000, isLiked: false }] });
    const link = document.querySelector('.lf-chapter-title-link');
    expect(link.hasAttribute('onclick')).toBe(false);
    expect(link.hasAttribute('onmouseover')).toBe(false);
    expect(link.getAttribute('href')).toBe(`https://boosty.to/lightfoxmanga?postsTagsIds=${encodeURIComponent(tagId)}#post-${encodeURIComponent(id)}`);
  });

  it('обычные числовой тег и UUID главы не меняют ссылку', () => {
    state.settings.openChaptersInFeed = true;
    const id = '67457a5f-95fa-4c0c-9f44-b5e585dfd46c';
    renderChaptersList({ name: 'Тайтл', tagId: 12227107, readPosts: [], posts: [{ id, title: 'Глава', publishTime: 1700000000, isLiked: false }] });
    expect(document.querySelector('.lf-chapter-title-link').getAttribute('href')).toBe(`https://boosty.to/lightfoxmanga?postsTagsIds=12227107#post-${id}`);
  });

  it('ID объявления не добавляет атрибуты в списке объявлений', () => {
    const id = '1" autofocus onfocus="alert(1)';
    const manga = { name: 'Объявления', tagId: '', readPosts: [], readCount: 0, posts: [{ id, title: 'Новость', publishTime: 1700000000, isLiked: false }] };
    renderGroup(document.getElementById('groups'), 'Объявления', [manga]);
    const box = document.querySelector('.lf-chapter-checkbox');
    expect(box.dataset.postId).toBe(id);
    expect(box.hasAttribute('onfocus')).toBe(false);
  });

  it('порядок вкладок из импорта не может внедрить HTML или атрибуты', () => {
    const original = state.settings.tabOrder;
    try {
      state.settings.tabOrder = ['all', '<img src=x onerror=alert(1)>', 'x" autofocus onfocus="alert(1)'];
      const wrapper = document.createElement('div');
      wrapper.append(createSidebarShell(0));
      expect(wrapper.querySelector('img')).toBeNull();
      expect(wrapper.querySelector('[onfocus]')).toBeNull();
      expect(wrapper.querySelectorAll('.lf-tab-btn')[2].dataset.tab).toBe('x" autofocus onfocus="alert(1)');
    } finally {
      state.settings.tabOrder = original;
    }
  });
});
