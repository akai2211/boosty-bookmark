import { describe, it, expect, vi } from 'vitest';
import { createDetailDom } from '../src/ui/detail-dom.js';

const t = (key, ...args) => `${key}${args.length ? ':' + args.join('/') : ''}`;
const tCategory = value => `category:${value}`;
const manga = { name: 'Название', category: 'Тир', status: 'watching', notes: 'Заметка', readCount: 2, posts: [{}, {}, {}] };
const build = (overrides = {}, options = {}) => createDetailDom({ manga: { ...manga, ...overrides }, t, tCategory, sortAsc: true, openTitlesInCurrentTab: false, ...options });

describe('DOM подробной карточки', () => {
  it('строит поля и сохраняет локализацию и прогресс', () => {
    const root = build();
    expect(root.className).toBe('lf-detail');
    expect(root.querySelector('.lf-detail-title-link').getAttribute('href')).toBe(`https://boosty.to/lightfoxmanga?media=all&tag=${encodeURIComponent(manga.name)}`);
    expect(root.querySelector('.lf-detail-title-link').target).toBe('_blank');
    expect(root.querySelector('.lf-detail-category').textContent).toBe('category:Тир');
    expect(root.querySelector('#lf-status-select').value).toBe('watching');
    expect(root.querySelector('#lf-notes-textarea').value).toBe('Заметка');
    expect(root.querySelector('.lf-chapters-header .lf-field-label').textContent).toBe('detail_chapters_count_label:2/3');
    expect(root.querySelector('#lf-chapters-list').style.marginTop).toBe('10px');
  });
  it.each(['favorite', 'watching', 'completed', 'dropped', 'none'])('сохраняет статус %s', status => {
    expect(build({ status }).querySelector('#lf-status-select').value).toBe(status);
  });
  it('не интерпретирует опасные название, заметку и переводы как HTML', () => {
    const unsafe = '</textarea><img src=x onerror=alert(1)>';
    const setter = vi.spyOn(Element.prototype, 'innerHTML', 'set').mockImplementation(() => { throw Error('innerHTML запрещён'); });
    try {
      const root = build({ name: unsafe, notes: unsafe, category: unsafe }, { t: () => unsafe, tCategory: () => unsafe });
      expect(root.querySelector('img')).toBeNull();
      expect(root.querySelector('.lf-detail-title-link span').textContent).toBe(unsafe);
      expect(root.querySelector('#lf-notes-textarea').value).toBe(unsafe);
      expect(root.querySelector('.lf-detail-category').textContent).toBe(unsafe);
      expect(root.querySelector('#lf-notes-textarea').placeholder).toBe(unsafe);
    } finally { setter.mockRestore(); }
  });
  it('обрабатывает объявления и обратную сортировку', () => {
    const root = build({ name: 'Объявления', category: '' }, { sortAsc: false });
    expect(root.querySelector('.lf-detail-title span').textContent).toBe('category:Объявления');
    expect(root.querySelector('.lf-detail-title-link, #lf-status-select')).toBeNull();
    expect(root.querySelector('.lf-detail-category').textContent).toBe('detail_category_undefined');
    expect(root.querySelector('#lf-sort-btn svg').style.transform).toBe('rotate(180deg)');
    expect(root.querySelector('#lf-sort-btn').textContent).toContain('detail_chapters_sort_newest');
  });
  it('кодирует id тега и учитывает открытие в текущей вкладке', () => {
    const link = build({ tagId: '1&"<x>' }, { openTitlesInCurrentTab: true }).querySelector('a');
    expect(link.getAttribute('href')).toBe(`https://boosty.to/lightfoxmanga?postsTagsIds=${encodeURIComponent('1&"<x>')}`);
    expect(link.hasAttribute('target')).toBe(false);
    expect(link.querySelector('svg path')).not.toBeNull();
  });
});
