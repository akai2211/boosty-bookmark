// Создаёт только разметку; обработчики подключаются вызывающим кодом.
export function createSettingsDom({ state, webdavConfig: config, t, formatSyncDate, TAB_NAMES }) {
  const ui = state.ui, settings = state.settings;
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value !== false && value != null) node.setAttribute(key, value === true ? '' : String(value));
    }
    node.append(...children.filter(child => child != null));
    return node;
  };
  const div = (attrs, ...children) => el('div', attrs, ...children);
  const svg = (path, attrs = {}) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    node.setAttribute('viewBox', '0 0 24 24');
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', path); node.append(p); return node;
  };
  const title = key => el('h3', { class: 'lf-settings-title' }, t(key));
  const desc = key => div({ class: 'lf-settings-desc' }, t(key));
  const row = (id, label, description, checked) => div({ class: 'lf-settings-row' },
    el('label', { class: 'lf-settings-label', for: id }, t(label), desc(description)),
    el('input', { type: 'checkbox', id, class: 'lf-settings-checkbox', checked }));
  const collapsible = (expanded, id, key, ...children) => div({ class: `lf-settings-section lf-collapsible ${expanded ? 'lf-expanded' : ''}` },
    div({ class: 'lf-settings-section-header', id }, el('h3', { class: 'lf-settings-title', style: 'margin: 0;' }, t(key)),
      svg('M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z', { class: 'lf-collapse-arrow' })),
    div({ class: 'lf-settings-section-body' }, ...children));
  const busy = ui.webdavSyncing || ui.webdavTesting;
  const buttonStyle = 'flex: 1; margin: 0; padding: 6px 10px; font-size: 11px; height: 28px; display: inline-flex; align-items: center; justify-content: center; gap: 4px;';
  const smallSvg = path => svg(path, { style: 'width: 12px; height: 12px; fill: currentColor;' });
  const provider = config.provider === 'yandex' ? 'yandex' : 'other';
  // В инструкциях словаря разрешены только известные элементы и адреса.
  const guideText = key => {
    const text = t(key);
    const fragment = document.createDocumentFragment();
    const pattern = /<strong>([^<>]*)<\/strong>|<code>([^<>]*)<\/code>|<a href="(https:\/\/id\.yandex\.(?:ru|com)\/security\/app-passwords)" target="_blank" class="lf-link">([^<>]*)<\/a>/g;
    let last = 0;
    for (const match of text.matchAll(pattern)) {
      fragment.append(text.slice(last, match.index));
      if (match[1] !== undefined) fragment.append(el('strong', {}, match[1]));
      else if (match[2] !== undefined) fragment.append(el('code', {}, match[2]));
      else fragment.append(el('a', { href: match[3], target: '_blank', class: 'lf-link' }, match[4]));
      last = match.index + match[0].length;
    }
    fragment.append(text.slice(last));
    return fragment;
  };
  const field = (id, value, placeholder, type, autocomplete, padding, extra = {}) => div({ class: 'lf-input-wrapper' },
    el('input', { type, id, class: `lf-settings-input${extra.password ? ' lf-settings-input-password' : ''}`, style: `padding-right: ${padding}px;`, value: value || '', placeholder, autocomplete }),
    extra.hasValue ? el('button', { class: 'lf-input-clear-btn', 'data-clear': id, type: 'button', style: extra.clearStyle }, '×') : null,
    extra.eye || null);
  const accessEye = el('button', { id: 'lf-webdav-toggle-code-btn', class: 'lf-input-eye-btn', type: 'button' }, svg(ui.showAccessCode ? 'M11.83,9L15,12.17C14.83,12.62 14.47,12.97 14,13.17L10.83,10C11,9.5 11.37,9.13 11.83,9M12,17A5,5 0 0,1 7,12C7,11.53 7.13,11.1 7.35,10.74L5.8,9.2C5.3,10 5,11 5,12A7,7 0 0,0 12,19C13,19 14,18.7 14.8,18.2L13.26,16.65C12.9,16.87 12.47,17 12,17M2,4.27L5.11,7.39C3.12,8.6 1.57,10.21 1,12C2.73,16.39 7,19.5 12,19.5C13.8,19.5 15.5,19 17,18.15L19.73,20.88L21,19.6L3.27,1.87L2,3.15M12,7.5C14.48,7.5 16.5,9.5 16.5,12C16.5,12.75 16.3,13.46 16,14.06L18.66,16.72C20.67,15.19 22.18,13.16 22.68,11C20.95,7.61 16.68,4.5 11.68,4.5C10.22,4.5 8.84,4.82 7.6,5.39L9.6,7.39C10.26,7.15 10.96,7.5 11.68,7.5M12,9A3,3 0 0,0 9,12C9,12.23 9.07,12.44 9.17,12.63L11.37,10.43C11.56,10.13 11.77,10 12,10' : 'M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,4.5C7,4.5 2.73,7.61 1,12C2.73,16.39 7,19.5 12,19.5C17,19.5 21.27,16.39 23,12C21.27,7.61 17,4.5 12,4.5M12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17Z', { style: 'width: 14px; height: 14px; fill: currentColor;' }));
  const label = (id, key, style, ...children) => el('label', { class: 'lf-settings-label', for: id, style }, t(key), ...children);
  const fields = div({ class: 'lf-webdav-fields', style: 'margin-bottom: 12px;' });
  if (config.provider === 'webdav') fields.append(label('lf-webdav-base-url', 'settings_webdav_url'), field('lf-webdav-base-url', config.baseUrl, 'https://cloud.example.com/remote.php/dav/files/user/', 'url', 'off', 28, { hasValue: config.baseUrl }), div({ class: 'lf-settings-hint', style: 'font-size:10px;color:#8a8a92;margin:2px 0 0;' }, t('settings_webdav_url_hint')));
  fields.append(label('lf-webdav-username', 'settings_webdav_username', 'margin-top: 8px;'), field('lf-webdav-username', config.username, t(config.provider === 'yandex' ? 'settings_webdav_username_yandex_placeholder' : 'settings_webdav_username_placeholder'), 'text', 'username', 28, { hasValue: config.username }), label('lf-webdav-access-code', 'settings_webdav_access_code', 'margin-top: 8px;', desc(config.provider === 'yandex' ? 'settings_webdav_code_desc_yandex' : 'settings_webdav_code_desc_other')), field('lf-webdav-access-code', config.accessCode ? (ui.showAccessCode ? config.accessCode : '••••••••') : '', t('settings_webdav_code_placeholder'), 'text', 'off', 48, { password: !ui.showAccessCode, hasValue: config.accessCode, clearStyle: 'right: 26px;', eye: accessEye }));
  const sync = collapsible(ui.syncBackupExpanded, 'lf-toggle-sync-backup', 'settings_title_sync',
    div({ style: 'display: flex; gap: 8px; margin-bottom: 8px;' }, el('button', { id: 'lf-export-btn', class: 'lf-btn-secondary', style: buttonStyle }, smallSvg('M5,20H19V18H5M19,9H15V3H9V9H5L12,16L19,9Z'), t('settings_export_btn')), el('button', { id: 'lf-import-btn', class: 'lf-btn-secondary', style: buttonStyle }, smallSvg('M9,16V10H5L12,3L19,10H15V16H9M5,20V18H19V20H5Z'), t('settings_import_btn')), el('input', { type: 'file', id: 'lf-import-input', accept: '.zip', style: 'display: none;' })),
    div({ style: 'margin-bottom: 12px;' }, el('button', { id: 'lf-full-sync-btn', class: 'lf-btn-secondary', style: 'width: 100%; margin: 0; padding: 6px 10px; font-size: 11px; height: 28px; display: flex; justify-content: center; align-items: center;' }, t('settings_full_sync_btn'))),
    div({ class: 'lf-settings-divider' }), el('h4', { class: 'lf-settings-subtitle' }, t('settings_cloud_sync_title')), div({ class: 'lf-settings-desc', style: 'margin-bottom: 10px;' }, t('settings_cloud_sync_desc')),
    el('label', { class: 'lf-settings-label', style: 'margin-top: 8px;' }, t('settings_select_cloud')),
    el('select', { id: 'lf-provider-select', class: 'lf-settings-select', style: 'margin-top: 4px; margin-bottom: 12px; width: 100%;', disabled: busy }, ...['yandex', 'webdav'].map(p => el('option', { value: p, selected: config.provider === p }, t(p === 'yandex' ? 'settings_yandex_disk' : 'settings_other_webdav')))),
    el('details', { class: 'lf-webdav-guide' }, el('summary', {}, t(`webdav_guide_${provider}_title`)), el('ol', { class: 'lf-webdav-guide-list' }, ...[1, 2, 3, 4].map(n => el('li', {}, guideText(`webdav_guide_${provider}_step${n}`))))),
    row('lf-webdav-enabled', 'settings_auto_sync_label', 'settings_auto_sync_desc', config.enabled), fields,
    div({ class: 'lf-settings-buttons', style: 'margin-top: 16px; margin-bottom: 12px; position: relative; flex-direction: column;' }, el('button', { id: 'lf-webdav-sync-btn', class: 'lf-btn-primary', style: 'width: 100%; display: flex; justify-content: center; align-items: center;', disabled: busy }, t(ui.webdavSyncing ? 'settings_webdav_syncing_btn' : 'settings_webdav_sync_btn')), ui.webdavSyncing ? div({ class: 'lf-sync-progress-bar-container' }, div({ class: 'lf-sync-progress-bar' })) : null),
    div({ class: 'lf-webdav-status' }, el('span', {}, t('settings_webdav_last_sync', config.lastSyncAt ? formatSyncDate(config.lastSyncAt) : t('settings_webdav_never_sync'))), config.lastSyncStatus ? el('span', { class: 'lf-webdav-status-note' }, config.lastSyncStatus) : null));
  const tracking = div({ class: 'lf-settings-section' }, title('settings_title_tracking'));
  for (const [id, key, prop] of [['sync-likes','sync_likes','syncLikes'], ['sync-title-from-url','sync_title_from_url','syncTitleFromUrl'], ['open-titles','open_titles','openTitlesInCurrentTab'], ['open-chapters-in-feed','open_chapters_feed','openChaptersInFeed'], ['group-all-viewed','group_all_viewed','groupAllViewed'], ['save-player','save_player','savePlayerTime'], ['force-video-quality','force_video_quality','forceVideoQuality']]) tracking.append(row(`lf-setting-${id}`, `settings_${key}_label`, `settings_${key}_desc`, prop === 'groupAllViewed' ? settings[prop] !== false : settings[prop]));
  tracking.append(div({ class: 'lf-settings-row', id: 'lf-setting-video-quality-container', style: settings.forceVideoQuality ? '' : 'opacity: 0.5; pointer-events: none;' }, label('lf-setting-video-quality', 'settings_video_quality_label'), el('select', { id: 'lf-setting-video-quality', class: 'lf-settings-select', disabled: !settings.forceVideoQuality }, ...['1080p','720p','480p','360p','240p','144p'].map(v => el('option', { value: v, selected: settings.videoQuality === v }, v)))), row('lf-setting-auto-mark', 'settings_auto_mark_label', 'settings_auto_mark_desc', settings.autoMarkOpen));
  const appearance = div({ class: 'lf-settings-section' }, title('settings_title_interface'), div({ class: 'lf-settings-row' }, label('lf-setting-zoom', 'settings_zoom_label', undefined, desc('settings_zoom_desc')), el('select', { id: 'lf-setting-zoom', class: 'lf-settings-select' }, ...['1.0','1.125','1.25','1.375','1.5','1.625','1.75','1.875'].map((v, i) => el('option', { value: v, selected: settings.zoom === Number(v) }, `${80 + i * 10}%`)))));
  const order = collapsible(ui.tabOrderExpanded, 'lf-toggle-tab-order', 'settings_title_tab_order', div({ class: 'lf-settings-desc', style: 'margin-bottom: 12px;' }, t('settings_tab_order_desc')), div({ class: 'lf-tab-order-list' }, ...settings.tabOrder.map((key, idx) => div({ class: 'lf-tab-order-item', 'data-index': idx }, div({ style: 'display: flex; align-items: center; gap: 8px;' }, div({ class: 'lf-drag-handle', title: t('settings_drag_handle_tooltip') }, svg('M9,3H11V5H9V3M13,3H15V5H13V3M9,7H11V9H9V7M13,7H15V9H13V7M9,11H11V13H9V11M13,11H15V13H13V11M9,15H11V17H9V15M13,15H15V17H13V15M9,19H11V21H9V19M13,19H15V21H13V19Z')), el('span', { class: 'lf-tab-order-name' }, String(Object.hasOwn(TAB_NAMES, key) ? TAB_NAMES[key] : key))), div({ class: 'lf-tab-order-btns' }, el('button', { class: 'lf-tab-order-btn lf-tab-up', 'data-index': idx, disabled: idx === 0, title: t('settings_tab_up_tooltip') }, '▲'), el('button', { class: 'lf-tab-order-btn lf-tab-down', 'data-index': idx, disabled: idx === settings.tabOrder.length - 1, title: t('settings_tab_down_tooltip') }, '▼'))))));
  return div({ class: 'lf-settings-container' }, sync, tracking, appearance, order, div({ class: 'lf-settings-section', style: 'padding: 0; border: none; background: none;' }, el('button', { id: 'lf-about-btn', class: 'lf-btn-secondary', style: 'width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 12px; padding: 8px 12px; font-weight: 600; margin: 0;' }, svg('M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z', { style: 'width: 16px; height: 16px; fill: currentColor;' }), t('settings_about_btn'))), div({ id: 'lf-delete-container', style: 'margin-top: 12px; display: flex; flex-direction: column; gap: 6px;' }, el('button', { id: 'lf-delete-data-btn', class: 'lf-btn-secondary', style: 'width: 100%; border-color: rgba(211, 47, 47, 0.2); color: rgba(211, 47, 47, 0.7); font-size: 11px; padding: 6px 10px; margin: 0;' }, t('settings_delete_data_btn'))));
}
