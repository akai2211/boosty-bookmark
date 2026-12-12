import { describe, it, expect, vi } from 'vitest';
import { locales } from '../src/locales.js';
import { createSettingsDom } from '../src/ui/settings-dom.js';

const make = (provider, lang, ui = {}, overrides = {}) => {
  const state = { ui, settings: { tabOrder: ['favorite', 'unknown', '__proto__'], syncLikes: true, forceVideoQuality: true, videoQuality: '480p', zoom: 1.5, ...overrides } };
  const webdavConfig = { provider, enabled: true, baseUrl: 'https://cloud.example/a?x=1&y=2', username: '<user>', accessCode: '<secret>', lastSyncAt: 123, lastSyncStatus: '<ok>' };
  const t = (key, ...args) => args.reduce((text, arg, i) => text.replace(`{${i}}`, arg), locales[lang][key] || key);
  return createSettingsDom({ state, webdavConfig, t, formatSyncDate: value => `date:${value}`, TAB_NAMES: { favorite: 'Избранное' } });
};

describe('каркас настроек', () => {
  for (const lang of ['ru', 'en']) for (const provider of ['yandex', 'webdav']) {
    it(`${lang}: ${provider}, поля, локализация и форматирование инструкций`, () => {
      const node = make(provider, lang);
      expect(node.className).toBe('lf-settings-container');
      expect(node.querySelector('.lf-settings-title').textContent).toBe(locales[lang].settings_title_sync);
      expect(node.querySelector('#lf-provider-select').value).toBe(provider);
      expect(node.querySelector('#lf-webdav-base-url') !== null).toBe(provider === 'webdav');
      expect(node.querySelector('#lf-webdav-username').value).toBe('<user>');
      expect(node.querySelector('#lf-webdav-access-code').value).toBe('••••••••');
      expect(node.querySelector('#lf-webdav-access-code').classList.contains('lf-settings-input-password')).toBe(true);
      expect(node.querySelector('.lf-webdav-status-note').textContent).toBe('<ok>');
      expect(node.querySelector('.lf-webdav-status').textContent).toContain('date:123');
      expect(node.querySelector('.lf-webdav-guide strong')).not.toBeNull();
      expect(node.querySelector('.lf-webdav-guide a') !== null).toBe(provider === 'yandex');
      expect(node.querySelector('.lf-webdav-guide code') !== null).toBe(provider === 'webdav');
      expect(node.querySelector('#lf-setting-video-quality').value).toBe('480p');
      expect(node.querySelector('#lf-setting-zoom').value).toBe('1.5');
      expect(node.querySelector('#lf-setting-sync-likes').checked).toBe(true);
      expect(node.querySelector('#lf-setting-group-all-viewed').checked).toBe(true);
      expect([...node.querySelectorAll('.lf-tab-order-name')].map(e => e.textContent)).toEqual(['Избранное', 'unknown', '__proto__']);
      expect(node.querySelector('.lf-tab-up').disabled).toBe(true);
      expect(node.querySelectorAll('.lf-tab-down')[2].disabled).toBe(true);
      expect(node.querySelector('user, secret, ok')).toBeNull();
    });
  }
  it('отражает состояние синхронизации, пароля и параметров', () => {
    const node = make('webdav', 'ru', { webdavSyncing: true, showAccessCode: true, syncBackupExpanded: true, tabOrderExpanded: true }, { groupAllViewed: false, forceVideoQuality: false, syncLikes: false });
    expect(node.querySelector('#lf-provider-select').disabled).toBe(true);
    expect(node.querySelector('#lf-webdav-sync-btn').disabled).toBe(true);
    expect(node.querySelector('.lf-sync-progress-bar')).not.toBeNull();
    expect(node.querySelector('#lf-webdav-access-code').value).toBe('<secret>');
    expect(node.querySelector('#lf-webdav-access-code').classList.contains('lf-settings-input-password')).toBe(false);
    expect(node.querySelectorAll('.lf-expanded')).toHaveLength(2);
    expect(node.querySelector('#lf-setting-video-quality').disabled).toBe(true);
    expect(node.querySelector('#lf-setting-group-all-viewed').checked).toBe(false);
    expect(node.querySelector('#lf-setting-sync-likes').checked).toBe(false);
    expect(node.querySelectorAll('.lf-input-clear-btn')).toHaveLength(3);
  });
  it('строит элементы без HTML-парсеров и не интерпретирует неизвестную разметку', () => {
    const setter = vi.spyOn(Element.prototype, 'innerHTML', 'set').mockImplementation(() => { throw Error('innerHTML'); });
    const adjacent = vi.spyOn(Element.prototype, 'insertAdjacentHTML').mockImplementation(() => { throw Error('insertAdjacentHTML'); });
    try {
      const t = key => key === 'webdav_guide_other_step1' ? '<img src=x onerror=alert(1)>' : key;
      const node = createSettingsDom({ state: { ui: { webdavTesting: true }, settings: { tabOrder: [] } }, webdavConfig: { provider: 'webdav' }, t, formatSyncDate: String, TAB_NAMES: {} });
      expect(node.querySelector('img')).toBeNull();
      expect(node.querySelector('.lf-webdav-guide li').textContent).toBe('<img src=x onerror=alert(1)>');
      expect(node.querySelector('#lf-provider-select').disabled).toBe(true);
      expect(node.querySelector('.lf-sync-progress-bar')).toBeNull();
    } finally { setter.mockRestore(); adjacent.mockRestore(); }
  });
});
