import { beforeEach, describe, expect, it } from 'vitest';
import { state } from '../src/state.js';
import { renderListContent } from '../src/ui/sidebar.js';
import { t } from '../src/locales.js';

beforeEach(() => {
  document.body.replaceChildren();
  const container = document.createElement('div');
  container.id = 'lf-body-content';
  Object.defineProperty(container, 'innerHTML', { set() { throw new Error('HTML sink'); } });
  document.body.append(container);
  state.ui.activeTab = 'all';
  state.ui.searchQuery = '';
});

describe('Пустые состояния без разбора HTML', () => {
  it('показывает пустую базу, SVG и кнопку синхронизации', () => {
    state.posts = [];
    renderListContent();
    const container = document.getElementById('lf-body-content');
    expect(container.textContent).toContain(t('empty_db_notice'));
    expect(container.querySelector('#lf-empty-sync-btn').textContent).toBe(t('empty_db_run_btn'));
    expect(container.querySelector('linearGradient').namespaceURI).toBe('http://www.w3.org/2000/svg');
  });
  it('показывает отсутствие результатов с SVG', () => {
    state.posts = [{ id: '1', title: 'Пост', tags: [] }];
    state.ui.searchQuery = 'несуществующий запрос';
    renderListContent();
    const container = document.getElementById('lf-body-content');
    expect(container.textContent).toContain(t('empty_search_results'));
    expect(container.querySelector('svg path').namespaceURI).toBe('http://www.w3.org/2000/svg');
  });
});
