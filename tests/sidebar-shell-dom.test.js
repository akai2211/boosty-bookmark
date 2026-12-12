import { beforeEach, describe, expect, it, vi } from 'vitest';

import { state } from '../src/state.js';
import { render } from '../src/ui/sidebar.js';
import { createSidebarShell } from '../src/ui/templates.js';
import { t } from '../src/locales.js';

beforeEach(() => {
  document.body.replaceChildren();
  const sidebar = document.createElement('div');
  sidebar.id = 'lf-sidebar';
  document.body.append(sidebar);
  state.posts = [];
  state.newTitles = ['a'];
  state.newChapters = ['b'];
  state.settings.tabOrder = ['favorite', 'new', 'all', 'completed', 'dropped'];
  state.settings.titleSort = 'name_desc';
  state.ui.activeTab = 'favorite';
  state.ui.activeTitle = null;
  state.ui.searchQuery = '';
  state.ui.isSyncing = false;
  global.chrome = { runtime: { id: 'test', lastError: null }, storage: { local: { set: vi.fn((data, cb) => cb?.()) } } };
});

describe('DOM-каркас сайдбара', () => {
  it('передаёт пользовательские строки как текст и атрибуты без HTML', () => {
    const payload = '\"><img src=x onerror=alert(1)>';
    state.ui.searchQuery = payload;
    state.settings.tabOrder = [payload, '__proto__'];
    const wrapper = document.createElement('div');
    wrapper.append(createSidebarShell(7));
    expect(wrapper.querySelector('#lf-search').value).toBe(payload);
    expect(wrapper.querySelector('.lf-tab-btn').dataset.tab).toBe(payload);
    expect(wrapper.querySelector('.lf-tab-btn').textContent).toBe(payload);
    expect(wrapper.querySelectorAll('.lf-tab-btn')[1].textContent).toBe('__proto__');
    expect(wrapper.querySelector('img')).toBeNull();
    expect(wrapper.querySelector('[onerror]')).toBeNull();
    expect(wrapper.querySelector('.lf-stats').textContent).toBe(`${t('header_titles')}7${t('header_posts')}0`);
  });

  it('скрывает поиск в настройках, вкладки и поиск в детальном виде', () => {
    state.ui.activeTab = 'settings';
    let shell = createSidebarShell(0);
    expect(shell.querySelector('#lf-settings-btn').classList.contains('lf-active')).toBe(true);
    expect(shell.querySelector('#lf-search')).toBeNull();
    expect(shell.querySelector('.lf-tabs')).not.toBeNull();
    state.ui.activeTitle = 'Тайтл';
    shell = createSidebarShell(0);
    expect(shell.querySelector('#lf-search')).toBeNull();
    expect(shell.querySelector('.lf-tabs')).toBeNull();
    expect(shell.querySelector('#lf-detail-back-slot')).not.toBeNull();
  });

  it('строит каркас без записи innerHTML самого сайдбара и сохраняет обработчики', () => {
    const sidebar = document.getElementById('lf-sidebar');
    Object.defineProperty(sidebar, 'innerHTML', { set() { throw new Error('innerHTML сайдбара запрещён'); } });
    render();
    expect(sidebar.querySelector('.lf-logo linearGradient').getAttribute('id')).toBe('boostyGradient');
    expect(sidebar.querySelector('.lf-logo path').namespaceURI).toBe('http://www.w3.org/2000/svg');
    expect(sidebar.querySelector('.lf-tab-badge').textContent).toBe('2');
    expect(sidebar.querySelector('[data-sort="name_desc"]').classList.contains('lf-active')).toBe(true);
    sidebar.querySelector('#lf-archive-btn').click();
    expect(sidebar.querySelector('#lf-archive-dropdown').classList.contains('lf-show')).toBe(true);
    sidebar.querySelector('#lf-search').value = 'тест';
    sidebar.querySelector('#lf-search').dispatchEvent(new Event('input'));
    expect(state.ui.searchQuery).toBe('тест');
    sidebar.querySelector('#lf-search-clear').click();
    expect(state.ui.searchQuery).toBe('');
  });
});
