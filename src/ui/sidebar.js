/* ui/sidebar.js — Создание и рендеринг боковой панели: каркас, список тайтлов,
 * детальный вид, настройки, экран «О расширении», уведомления и обработчики UI.
 * Чистые HTML-шаблоны импортируются из ./templates.js (этап 6). */

import { t, tCategory } from '../locales.js';
import {
  TAGS_BLACKLIST,
  TAB_NAMES,
  BOOKMARK_SVG_PATH,
  escapeHtml,
  getUsdtAddress,
  formatDate,
  formatSeconds,
  formatSyncDate
} from '../utils.js';
import {
  state,
  webdavConfig,
  ensureUserData,
  setPostReadState,
  saveStateToStorage,
  exportUserData,
  importBackupFile,
  saveWebDavConfig
} from '../state.js';
import {
  getWebDavOrigin,
  requestWebDavPermission,
  triggerAutoWebDavSync,
  performWebDavSync,
  saveWebDavSettingsFromForm,
  performIncrementalSync,
  performFullSync
} from '../sync.js';
import { getGroupedTitles } from '../grouping.js';
import { setupSyncButton } from './sync-button.js';
import { createSettingsDom } from './settings-dom.js';
import { createDetailDom } from './detail-dom.js';
import {
  createSidebarShell,
  usdtModalTemplate,
  welcomeModalTemplate,
  aboutContentTemplate,
  getStatusTooltip
} from './templates.js';

// Внешние зависимости, остающиеся в content.js (прогресс плеера, dev-эффекты,
// dev-настройки). Внедряются через setSidebarDeps() — разрывает цикл sidebar ↔ content.js.
// Dev-зависимости (applyDevSettingsEffects, devSettings) проводятся только под if (DEV).
let getPlayerProgressForPost = () => null;
let applyDevSettingsEffects = () => {};
let devSettings = { enabled: false, cutoffDate: '', hideAboutAuthor: true, alwaysShowReactions: true };

let _headerResizeObserver = null;

// Диалог выбора режима импорта: возвращает 'merge' | 'replace' | null (отмена).
function showImportChoiceDialog() {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'lf-import-dialog-overlay';
    overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;';

    const dialog = document.createElement('div');
    dialog.className = 'lf-import-dialog';
    dialog.style.cssText = 'background:#1e1e22;color:#eee;border:1px solid #3a3a42;border-radius:10px;max-width:340px;width:90%;padding:18px 18px 14px;box-shadow:0 10px 40px rgba(0,0,0,.5);font-size:13px;';
    const title = document.createElement('h3');
    title.style.cssText = 'margin:0 0 6px;font-size:15px;';
    title.textContent = t('import_dialog_title');
    const description = document.createElement('p');
    description.style.cssText = 'margin:0 0 14px;color:#aaa;';
    description.textContent = t('import_dialog_text');
    dialog.append(title, description);

    for (const [mode, margin] of [['merge', '8px'], ['replace', '12px']]) {
      const button = document.createElement('button');
      button.dataset.mode = mode;
      button.className = 'lf-btn-secondary';
      button.style.cssText = `width:100%;margin:0 0 ${margin};padding:8px 10px;text-align:left;line-height:1.3;`;
      const label = document.createElement('strong');
      label.textContent = t(`import_dialog_${mode}_btn`);
      const hint = document.createElement('span');
      hint.style.cssText = 'color:#9a9aa2;font-size:11px;';
      hint.textContent = t(`import_dialog_${mode}_hint`);
      button.append(label, document.createElement('br'), hint);
      dialog.appendChild(button);
    }
    const cancel = document.createElement('button');
    cancel.dataset.mode = '';
    cancel.className = 'lf-btn-secondary';
    cancel.style.cssText = 'width:100%;margin:0;padding:6px 10px;opacity:.8;';
    cancel.textContent = t('import_dialog_cancel_btn');
    dialog.appendChild(cancel);
    overlay.appendChild(dialog);

    const finish = (mode) => {
      overlay.remove();
      document.removeEventListener('keydown', onKey);
      resolve(mode || null);
    };
    const onKey = (e) => { if (e.key === 'Escape') finish(null); };

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) { finish(null); return; }
      const btn = e.target.closest('button[data-mode]');
      if (btn) finish(btn.getAttribute('data-mode'));
    });
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
  });
}

function updateHeaderTop() {
  const topMenu = document.getElementById('TopMenu');
  const h = topMenu ? topMenu.getBoundingClientRect().bottom : 70;
  document.documentElement.style.setProperty('--lf-header-h', h + 'px');
}

function cleanupHeaderObserver() {
  if (_headerResizeObserver) {
    _headerResizeObserver.disconnect();
    _headerResizeObserver = null;
  }
}

function setSidebarDeps(d) {
  if (d.getPlayerProgressForPost) getPlayerProgressForPost = d.getPlayerProgressForPost;
  if (d.applyDevSettingsEffects) applyDevSettingsEffects = d.applyDevSettingsEffects;
  if (d.devSettings) devSettings = d.devSettings;
}

  function replaceIconAndText(element, pathData, text) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', pathData);
    svg.appendChild(path);
    element.replaceChildren(svg, document.createTextNode(` ${text}`));
  }

  // Создание плавающей кнопки-триггера
  function createTriggerButton() {
    if (document.getElementById('lf-trigger-btn')) return;
    
    const btn = document.createElement('button');
    btn.id = 'lf-trigger-btn';
    btn.title = t('title_bookmarks');
    
    // Иконка закладки с молнией (без внешнего оранжевого квадрата, только сама закладка)
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '550 450 850 1020');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill', '#ffffff');
    path.setAttribute('d', BOOKMARK_SVG_PATH);
    svg.appendChild(path);
    btn.appendChild(svg);
    
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      state.settings.sidebarOpen = !state.settings.sidebarOpen;
      const sidebar = document.getElementById('lf-sidebar');
      if (sidebar) {
        if (state.settings.sidebarOpen) {
          sidebar.classList.add('lf-open');
          detectAndApplyTheme();
          triggerAutoWebDavSync();
        } else {
          sidebar.classList.remove('lf-open');
        }
      }
      saveStateToStorage();
    });
    
    document.body.appendChild(btn);
  }

  // Создание контейнера боковой панели
  function createSidebar() {
    if (document.getElementById('lf-sidebar')) return;
    
    const sidebar = document.createElement('div');
    sidebar.id = 'lf-sidebar';
    sidebar.className = 'lf-dark'; // По умолчанию темная
    
    if (state.settings.sidebarOpen) {
      sidebar.classList.add('lf-open');
    }
    
    // Применяем масштаб из настроек через CSS-переменную
    if (state.settings.zoom) {
      sidebar.style.setProperty('--lf-zoom', state.settings.zoom);
    }
    
    // Предотвращаем закрытие панели при кликах внутри неё, но закрываем дропдаун при клике мимо него
    sidebar.addEventListener('click', (event) => {
      event.stopPropagation();
      if (!event.target.closest('.lf-dropdown')) {
        const dropdown = document.getElementById('lf-archive-dropdown');
        if (dropdown) {
          dropdown.classList.remove('lf-show');
        }
        const sortDropdown = document.getElementById('lf-sort-dropdown');
        if (sortDropdown) {
          sortDropdown.classList.remove('lf-show');
        }
      }
    });
    
    document.body.appendChild(sidebar);
    updateHeaderTop();
    if (!_headerResizeObserver) {
      const topMenu = document.getElementById('TopMenu');
      if (topMenu) {
        _headerResizeObserver = new ResizeObserver(updateHeaderTop);
        _headerResizeObserver.observe(topMenu);
      }
    }
    detectAndApplyTheme();
  }

  // Определение и применение текущей темы Boosty
  function detectAndApplyTheme() {
    const sidebar = document.getElementById('lf-sidebar');
    if (!sidebar) return;
    
    // Проверяем цвет фона страницы Boosty для выбора темы
    const bodyBg = window.getComputedStyle(document.body).backgroundColor;
    // Преобразуем rgb(r, g, b) в яркость
    const rgb = bodyBg.match(/\d+/g);
    if (rgb && rgb.length >= 3) {
      const r = parseInt(rgb[0]);
      const g = parseInt(rgb[1]);
      const b = parseInt(rgb[2]);
      const brightness = (r * 299 + g * 587 + b * 114) / 1000;
      
      if (brightness > 128) {
        // Светлая тема
        sidebar.classList.remove('lf-dark');
        sidebar.classList.add('lf-light');
      } else {
        // Темная тема
        sidebar.classList.remove('lf-light');
        sidebar.classList.add('lf-dark');
      }
    }
  }

  // Вспомогательная функция для всплывающих уведомлений
  function showNotification(text) {
    const toast = document.createElement('div');
    toast.style.cssText = `
      position: fixed;
      bottom: 24px;
      right: 24px;
      background-color: #333;
      color: #fff;
      padding: 12px 20px;
      border-radius: 8px;
      font-size: 13px;
      z-index: 100000;
      box-shadow: 0 4px 12px rgba(0,0,0,0.3);
      border-left: 4px solid var(--lf-primary, #ff5722);
      transition: opacity 0.3s, transform 0.3s;
      transform: translateY(10px);
      opacity: 0;
    `;
    toast.textContent = text;
    document.body.appendChild(toast);
    
    // Анимация появления
    setTimeout(() => {
      toast.style.opacity = '1';
      toast.style.transform = 'translateY(0)';
    }, 10);
    
    // Анимация скрытия и удаление
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  // Дебаунс для автосохранения заметок
  let saveTimeout;
  function debounceSave() {
    clearTimeout(saveTimeout);
    saveTimeout = setTimeout(() => {
      saveStateToStorage();
    }, 500);
  }

  // -------------------------------------------------------------
  // ОТРИСОВКА СОДЕРЖИМОГО (ОСНОВНОЙ РЕНДЕР)
  // -------------------------------------------------------------
  function render() {
    const sidebar = document.getElementById('lf-sidebar');
    if (!sidebar) return;

    const bodyContent = document.getElementById('lf-body-content');
    const savedScrollTop = bodyContent ? bodyContent.scrollTop : 0;
    const savedTab = state.ui.activeTab;
    const savedTitle = state.ui.activeTitle;

    // Сохраняем временное состояние UI в sessionStorage текущей вкладки (для сохранения при перезагрузках)
    try {
      sessionStorage.setItem('lf_active_title', state.ui.activeTitle || '');
      sessionStorage.setItem('lf_active_tab', state.ui.activeTab || 'favorite');
    } catch (e) {
      // Игнорируем ошибки доступа к sessionStorage
    }
    
    // Если идет синхронизация
    if (state.ui.isSyncing) {
      const overlay = document.createElement('div');
      overlay.className = 'lf-loading-overlay';
      const spinner = document.createElement('div');
      spinner.className = 'lf-spinner';
      const text = document.createElement('div');
      text.className = 'lf-loading-text';
      text.append(document.createTextNode(t('loading_db')), document.createElement('br'),
        document.createTextNode(t('loading_page', Math.round(state.ui.syncProgress / 7))));
      const progress = document.createElement('div');
      progress.className = 'lf-loading-progress';
      const bar = document.createElement('div');
      bar.className = 'lf-loading-progress-bar';
      bar.style.width = `${state.ui.syncProgress}%`;
      progress.appendChild(bar);
      const notice = document.createElement('div');
      notice.style.cssText = 'font-size: 11px; color: var(--lf-text-muted);';
      notice.textContent = t('loading_once_notice');
      overlay.append(spinner, text, progress, notice);
      sidebar.replaceChildren(overlay);
      return;
    }
    
    // Вычисляем количество уникальных тайтлов до шаблона
    const uniqueTagCount = new Set(state.posts.flatMap(p =>
      p.tags.map(t => t.title).filter(t => !TAGS_BLACKLIST.includes(t.toLowerCase()))
    )).size;

    // Общая верстка каркаса
    sidebar.replaceChildren(createSidebarShell(uniqueTagCount));

    // Подключаем события хедера
    setupSyncButton(document.getElementById('lf-sync-btn'), performIncrementalSync, performFullSync);
    
    const settingsBtn = document.getElementById('lf-settings-btn');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', () => {
        if (state.ui.activeTab === 'settings') {
          // Выход из настроек — возвращаем туда, откуда пришли: либо открытую
          // карточку тайтла, либо предыдущую вкладку.
          state.ui.activeTab = state.ui.previousTab || 'favorite';
          state.ui.activeTitle = state.ui.previousTitle || null;
        } else {
          // Вход в настройки — запоминаем и вкладку, и открытую карточку.
          state.ui.previousTab = state.ui.activeTab;
          state.ui.previousTitle = state.ui.activeTitle;
          state.ui.activeTitle = null;
          state.ui.activeTab = 'settings';
        }
        render();
      });
    }

    const closeBtn = document.getElementById('lf-close-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        state.settings.sidebarOpen = false;
        const sidebar = document.getElementById('lf-sidebar');
        if (sidebar) {
          sidebar.classList.remove('lf-open');
        }
        saveStateToStorage();
      });
    }
    
    if (!state.ui.activeTitle) {
      const searchInput = document.getElementById('lf-search');
      const searchClear = document.getElementById('lf-search-clear');
      if (searchInput) {
        searchInput.addEventListener('input', (e) => {
          state.ui.searchQuery = e.target.value;
          if (searchClear) {
            searchClear.style.display = e.target.value ? 'flex' : 'none';
          }
          renderListContent();
        });
      }
      
      if (searchClear && searchInput) {
        searchClear.addEventListener('click', () => {
          state.ui.searchQuery = '';
          searchInput.value = '';
          searchClear.style.display = 'none';
          searchInput.focus();
          renderListContent();
        });
      }
      
      // Вкладки (только обычные)
      const tabButtons = sidebar.querySelectorAll('.lf-tab-btn:not(.lf-dropdown-trigger)');
      tabButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
          state.ui.activeTab = e.target.dataset.tab;
          render();
        });
      });

      // Дропдаун архива
      const archiveBtn = document.getElementById('lf-archive-btn');
      const archiveDropdown = document.getElementById('lf-archive-dropdown');
      
      // Дропдаун сортировки
      const sortBtn = document.getElementById('lf-sort-btn');
      const sortDropdown = document.getElementById('lf-sort-dropdown');

      if (archiveBtn && archiveDropdown) {
        archiveBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          archiveDropdown.classList.toggle('lf-show');
          if (sortDropdown) {
            sortDropdown.classList.remove('lf-show');
          }
        });
      }

      if (sortBtn && sortDropdown) {
        sortBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          sortDropdown.classList.toggle('lf-show');
          if (archiveDropdown) {
            archiveDropdown.classList.remove('lf-show');
          }
        });

        // Клик по элементам сортировки
        const sortItems = sortDropdown.querySelectorAll('.lf-dropdown-item');
        sortItems.forEach(item => {
          item.addEventListener('click', (e) => {
            e.stopPropagation();
            state.settings.titleSort = e.currentTarget.dataset.sort;
            saveStateToStorage();
            sortDropdown.classList.remove('lf-show');
            
            // Обновляем активный класс
            sortItems.forEach(si => si.classList.remove('lf-active'));
            e.currentTarget.classList.add('lf-active');
            
            renderListContent();
          });
        });
      }

      // Элементы дропдауна архива
      const archiveItems = archiveDropdown ? archiveDropdown.querySelectorAll('.lf-dropdown-item') : [];
      archiveItems.forEach(item => {
        item.addEventListener('click', (e) => {
          e.stopPropagation();
          state.ui.activeTab = e.currentTarget.dataset.tab;
          if (archiveDropdown) {
            archiveDropdown.classList.remove('lf-show');
          }
          render();
        });
      });
      
      renderListContent();
    } else {
      renderDetailContent();
    }

    // Восстанавливаем позицию прокрутки, если вкладка и тайтл не изменились
    if (state.ui.activeTab === savedTab && state.ui.activeTitle === savedTitle) {
      const newBodyContent = document.getElementById('lf-body-content');
      if (newBodyContent && savedScrollTop > 0) {
        newBodyContent.scrollTop = savedScrollTop;
      }
    }
  }

  // Отрисовка вкладки настроек
  function renderSettingsContent() {
    const container = document.getElementById('lf-body-content');
    if (!container) return;
    
    container.replaceChildren(createSettingsDom({ state, webdavConfig, t, formatSyncDate, TAB_NAMES }));

    // Подключение событий кнопок экспорта/импорта
    document.getElementById('lf-export-btn').addEventListener('click', exportUserData);
    
    const importBtn = document.getElementById('lf-import-btn');
    const importInput = document.getElementById('lf-import-input');
    importBtn.addEventListener('click', () => importInput.click());
    importInput.addEventListener('change', async (event) => {
      const file = event.target.files[0];
      event.target.value = ''; // сбрасываем сразу, чтобы повторный выбор того же файла сработал
      if (!file) return;
      const mode = await showImportChoiceDialog();
      if (!mode) return; // отмена
      await importBackupFile(file, mode);
    });

    const webdavEnabled = document.getElementById('lf-webdav-enabled');
    const webdavBaseUrl = document.getElementById('lf-webdav-base-url');
    const webdavUsername = document.getElementById('lf-webdav-username');
    const webdavAccessCode = document.getElementById('lf-webdav-access-code');
    const webdavToggleCodeBtn = document.getElementById('lf-webdav-toggle-code-btn');
    const webdavSyncBtn = document.getElementById('lf-webdav-sync-btn');

    if (webdavEnabled) {
      webdavEnabled.addEventListener('change', async (e) => {
        if (e.target.checked) {
          const origin = getWebDavOrigin();
          if (origin) {
            const { granted, pageOpened } = await requestWebDavPermission(origin);
            if (!granted) {
              e.target.checked = false;
              webdavConfig.enabled = false;
              await saveWebDavConfig();
              showNotification(pageOpened ? t('notify_webdav_permission_page_opened') : t('error_webdav_no_permission'));
              return;
            }
          }
        }
        webdavConfig.enabled = e.target.checked;
        await saveWebDavConfig();
        showNotification(e.target.checked ? t('notify_auto_sync_on') : t('notify_auto_sync_off'));
      });
    }

    // Обработчик выбора провайдера в выпадающем списке
    const providerSelect = document.getElementById('lf-provider-select');
    if (providerSelect) {
      providerSelect.addEventListener('change', async (e) => {
        const val = e.target.value;
        if (webdavConfig.provider === val) return;
        webdavConfig.provider = val;
        await saveWebDavConfig();
        renderSettingsContent();
      });
    }

    if (webdavBaseUrl) {
      webdavBaseUrl.addEventListener('blur', saveWebDavSettingsFromForm);
    }

    if (webdavUsername) {
      webdavUsername.addEventListener('blur', saveWebDavSettingsFromForm);
      webdavUsername.addEventListener('input', (e) => {
        const cleared = e.target.value.replace(/[а-яА-ЯёЁ]/g, '');
        if (cleared !== e.target.value) {
          e.target.value = cleared;
        }
      });
    }

    let codeInputChanged = false;
    if (webdavAccessCode) {
      webdavAccessCode.addEventListener('focus', (e) => {
        if (e.target.value === '••••••••') {
          e.target.value = '';
          codeInputChanged = false;
        }
      });
      webdavAccessCode.addEventListener('input', () => {
        codeInputChanged = true;
      });
      webdavAccessCode.addEventListener('blur', async (e) => {
        if (e.target.value === '' && !codeInputChanged && webdavConfig.accessCode) {
          e.target.value = state.ui.showAccessCode ? webdavConfig.accessCode : '••••••••';
        }
        await saveWebDavSettingsFromForm();
      });
    }

    if (webdavToggleCodeBtn) {
      webdavToggleCodeBtn.addEventListener('click', () => {
        state.ui.showAccessCode = !state.ui.showAccessCode;
        renderSettingsContent();
      });
    }

    if (webdavSyncBtn) {
      webdavSyncBtn.addEventListener('click', () => {
        performWebDavSync({ silent: false });
      });
    }

    const clearButtons = document.querySelectorAll('.lf-input-clear-btn');
    clearButtons.forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const targetId = btn.dataset.clear;
        if (targetId === 'lf-webdav-base-url') {
          webdavConfig.baseUrl = '';
        } else if (targetId === 'lf-webdav-username') {
          webdavConfig.username = '';
        } else if (targetId === 'lf-webdav-access-code') {
          webdavConfig.accessCode = '';
        }
        await saveWebDavConfig();
        renderSettingsContent();
      });
    });

    // Кнопка удаления данных (двухэтапное подтверждение)
    const deleteDataBtn = document.getElementById('lf-delete-data-btn');
    const deleteContainer = document.getElementById('lf-delete-container');
    let deleteTimeout = null;

    if (deleteDataBtn && deleteContainer) {
      deleteDataBtn.addEventListener('click', () => {
        const isConfirming = deleteDataBtn.getAttribute('data-confirming') === 'true';

        if (!isConfirming) {
          // Переводим в состояние подтверждения
          deleteDataBtn.setAttribute('data-confirming', 'true');
          deleteDataBtn.textContent = t('settings_delete_data_confirm_btn');
          deleteDataBtn.style.backgroundColor = '#d32f2f';
          deleteDataBtn.style.color = '#ffffff';
          deleteDataBtn.style.borderColor = '#d32f2f';

          // Создаем кнопку отмены
          const cancelBtn = document.createElement('button');
          cancelBtn.id = 'lf-delete-cancel-btn';
          cancelBtn.className = 'lf-btn-secondary';
          cancelBtn.style.width = '100%';
          cancelBtn.style.fontSize = '11px';
          cancelBtn.style.padding = '6px 10px';
          cancelBtn.textContent = t('settings_cancel');
          
          cancelBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            resetDeleteButton();
          });

          deleteContainer.appendChild(cancelBtn);

          // Таймер автоотмены через 5 секунд
          deleteTimeout = setTimeout(() => {
            resetDeleteButton();
          }, 5000);

        } else {
          // Второе нажатие — выполняем удаление
          if (deleteTimeout) clearTimeout(deleteTimeout);
          
          chrome.storage.local.clear(() => {
            showNotification(t('notify_data_deleted'));
            
            // Сбрасываем DevTools в памяти к заводским настройкам
            if (DEV) {
              devSettings.enabled = false;
              devSettings.cutoffDate = '';
              devSettings.hideAboutAuthor = true;
              devSettings.alwaysShowReactions = true;
              devSettings.showAllNewChapters = false;
              applyDevSettingsEffects();
            }

            // Сбрасываем локальное состояние
            state.posts = [];
            state.user_data = {};
            state.lastVisit = 0;
            state.newTitles = [];
            state.newChapters = [];
            state.collapsedGroups = {};
            state.blogDescriptionLinks = [];
            state.settings = {
              syncLikes: true,
              syncTitleFromUrl: true,
              autoMarkOpen: false,
              tabOrder: ['favorite', 'new', 'watching', 'all', 'completed', 'dropped'],
              zoom: 1.25,
              zoomMigrated: true,
              sidebarOpen: true,
              openTitlesInCurrentTab: true,
              openChaptersInFeed: true,
              groupAllViewed: true,
              forceVideoQuality: false,
              videoQuality: '1080p'
            };
            
            // Сбрасываем временные UI-параметры
            state.ui.activeTitle = null;
            state.ui.activeTab = 'favorite';
            try {
              sessionStorage.removeItem('lf_active_title');
              sessionStorage.removeItem('lf_active_tab');
            } catch(e) {}
            
            // Восстанавливаем дефолтный масштаб в DOM
            const sidebar = document.getElementById('lf-sidebar');
            if (sidebar) {
              sidebar.style.setProperty('--lf-zoom', 1.25);
            }
            
            // Перерисовываем интерфейс (появится экран первой синхронизации)
            render();
          });
        }
      });

      function resetDeleteButton() {
        if (deleteTimeout) clearTimeout(deleteTimeout);
        deleteDataBtn.removeAttribute('data-confirming');
        deleteDataBtn.textContent = t('settings_delete_data_btn');
        deleteDataBtn.style.backgroundColor = '';
        deleteDataBtn.style.color = '';
        deleteDataBtn.style.borderColor = '';
        
        const cancelBtn = document.getElementById('lf-delete-cancel-btn');
        if (cancelBtn) {
          cancelBtn.remove();
        }
      }
    }

    // Подключение полной принудительной синхронизации
    const fullSyncBtn = document.getElementById('lf-full-sync-btn');
    if (fullSyncBtn) {
      fullSyncBtn.addEventListener('click', () => {
        state.ui.activeTab = 'favorite'; // Переключаем на вкладку списков, чтобы пользователь сразу видел прогресс
        performFullSync();
      });
    }

    // Подключение событий чекбоксов
    const syncLikesCheckbox = document.getElementById('lf-setting-sync-likes');
    syncLikesCheckbox.addEventListener('change', (e) => {
      state.settings.syncLikes = e.target.checked;
      saveStateToStorage();
      showNotification(e.target.checked ? t('notify_sync_likes_on') : t('notify_sync_likes_off'));
    });

    const syncTitleFromUrlCheckbox = document.getElementById('lf-setting-sync-title-from-url');
    if (syncTitleFromUrlCheckbox) {
      syncTitleFromUrlCheckbox.addEventListener('change', (e) => {
        state.settings.syncTitleFromUrl = e.target.checked;
        saveStateToStorage();
        showNotification(e.target.checked ? t('notify_sync_title_from_url_on') : t('notify_sync_title_from_url_off'));
      });
    }

    const autoMarkCheckbox = document.getElementById('lf-setting-auto-mark');
    autoMarkCheckbox.addEventListener('change', (e) => {
      state.settings.autoMarkOpen = e.target.checked;
      saveStateToStorage();
      showNotification(e.target.checked ? t('notify_auto_mark_on') : t('notify_auto_mark_off'));
    });

    const savePlayerCheckbox = document.getElementById('lf-setting-save-player');
    if (savePlayerCheckbox) {
      savePlayerCheckbox.addEventListener('change', (e) => {
        state.settings.savePlayerTime = e.target.checked;
        saveStateToStorage();
      });
    }

    const forceVideoQualityCheckbox = document.getElementById('lf-setting-force-video-quality');
    const videoQualitySelect = document.getElementById('lf-setting-video-quality');
    const videoQualityContainer = document.getElementById('lf-setting-video-quality-container');

    if (forceVideoQualityCheckbox) {
      forceVideoQualityCheckbox.addEventListener('change', (e) => {
        const checked = e.target.checked;
        state.settings.forceVideoQuality = checked;
        saveStateToStorage();
        // Передаём настройку в page_script (применится к видео, открытым после изменения)
        window.postMessage({ type: 'LF_SET_QUALITY_PREF', enabled: checked, value: checked ? (state.settings.videoQuality || 'auto') : 'auto' }, '*');
        showNotification(checked ? t('notify_force_video_quality_on') : t('notify_force_video_quality_off'));

        if (videoQualitySelect) {
          videoQualitySelect.disabled = !checked;
        }
        if (videoQualityContainer) {
          videoQualityContainer.style.opacity = checked ? '1' : '0.5';
          videoQualityContainer.style.pointerEvents = checked ? 'auto' : 'none';
        }
      });
    }

    if (videoQualitySelect) {
      videoQualitySelect.addEventListener('change', (e) => {
        const val = e.target.value;
        state.settings.videoQuality = val;
        saveStateToStorage();
        // Передаём обновлённое качество в page_script (применится к следующим открытым видео)
        window.postMessage({ type: 'LF_SET_QUALITY_PREF', enabled: !!state.settings.forceVideoQuality, value: state.settings.forceVideoQuality ? val : 'auto' }, '*');
        showNotification(t('notify_video_quality_changed', val));
      });
    }

    const openTitlesCheckbox = document.getElementById('lf-setting-open-titles');
    if (openTitlesCheckbox) {
      openTitlesCheckbox.addEventListener('change', (e) => {
        state.settings.openTitlesInCurrentTab = e.target.checked;
        saveStateToStorage();
        showNotification(e.target.checked ? t('notify_open_titles_current') : t('notify_open_titles_new'));
      });
    }

    const openChaptersCheckbox = document.getElementById('lf-setting-open-chapters-in-feed');
    if (openChaptersCheckbox) {
      openChaptersCheckbox.addEventListener('change', (e) => {
        state.settings.openChaptersInFeed = e.target.checked;
        saveStateToStorage();
        showNotification(e.target.checked ? t('notify_chapters_feed_on') : t('notify_chapters_feed_off'));
      });
    }

    const groupAllViewedCheckbox = document.getElementById('lf-setting-group-all-viewed');
    if (groupAllViewedCheckbox) {
      groupAllViewedCheckbox.addEventListener('change', (e) => {
        state.settings.groupAllViewed = e.target.checked;
        saveStateToStorage();
        showNotification(e.target.checked ? t('notify_group_all_viewed_on') : t('notify_group_all_viewed_off'));
        render();
      });
    }

    // Подключение событий выбора масштаба
    const zoomSelect = document.getElementById('lf-setting-zoom');
    if (zoomSelect) {
      zoomSelect.addEventListener('change', (e) => {
        const newZoom = parseFloat(e.target.value);
        state.settings.zoom = newZoom;
        saveStateToStorage();
        
        const sidebar = document.getElementById('lf-sidebar');
        if (sidebar) {
          sidebar.style.setProperty('--lf-zoom', newZoom);
        }
        
        showNotification(t('notify_zoom_changed', Math.round(newZoom * 80)));
        render();
      });
    }

    // Подключение событий изменения порядка вкладок
    container.querySelectorAll('.lf-tab-up').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.target.dataset.index);
        moveTab(idx, -1);
      });
    });

    container.querySelectorAll('.lf-tab-down').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const idx = parseInt(e.target.dataset.index);
        moveTab(idx, 1);
      });
    });

    // Подключение Drag and Drop для порядка вкладок
    let draggedIndex = null;
    const dragItems = container.querySelectorAll('.lf-tab-order-item');
    
    dragItems.forEach(item => {
      const handle = item.querySelector('.lf-drag-handle');
      
      // Делаем элемент перетаскиваемым только при зажатии ручки
      handle.addEventListener('mousedown', () => {
        item.draggable = true;
      });
      
      handle.addEventListener('mouseup', () => {
        item.draggable = false;
      });
      
      item.addEventListener('dragstart', (e) => {
        draggedIndex = parseInt(item.dataset.index);
        item.classList.add('lf-dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', draggedIndex);
      });

      item.addEventListener('dragend', () => {
        item.classList.remove('lf-dragging');
        item.draggable = false;
        dragItems.forEach(i => i.classList.remove('lf-drag-over'));
      });

      item.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        return false;
      });

      item.addEventListener('dragenter', () => {
        item.classList.add('lf-drag-over');
      });

      item.addEventListener('dragleave', () => {
        item.classList.remove('lf-drag-over');
      });

      item.addEventListener('drop', (e) => {
        e.stopPropagation();
        const targetIndex = parseInt(item.dataset.index);
        if (draggedIndex !== null && draggedIndex !== targetIndex) {
          dragAndDropReorder(draggedIndex, targetIndex);
        }
        return false;
      });
    });

    // Переключатель сворачивания порядка вкладок
    const toggleHeader = document.getElementById('lf-toggle-tab-order');
    if (toggleHeader) {
      toggleHeader.addEventListener('click', () => {
        state.ui.tabOrderExpanded = !state.ui.tabOrderExpanded;
        render();
      });
    }

    // Переключатель сворачивания блока синхронизации и бэкапа
    const toggleSyncBackup = document.getElementById('lf-toggle-sync-backup');
    if (toggleSyncBackup) {
      toggleSyncBackup.addEventListener('click', () => {
        state.ui.syncBackupExpanded = !state.ui.syncBackupExpanded;
        render();
      });
    }

    // Кнопка перехода в раздел "О расширении и авторе"
    const aboutBtn = document.getElementById('lf-about-btn');
    if (aboutBtn) {
      aboutBtn.addEventListener('click', () => {
        state.ui.activeTab = 'about';
        render();
      });
    }
  }

  // -------------------------------------------------------------
  // ОТРИСОВКА РАЗДЕЛА О РАСШИРЕНИИ И АВТОРЕ
  // -------------------------------------------------------------
  function renderAboutContent() {
    const container = document.getElementById('lf-body-content');
    if (!container) return;
    
    // Сбрасываем скролл наверх
    container.scrollTop = 0;

    let version = '0.9.2.1';
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.getManifest === 'function') {
        const manifest = chrome.runtime.getManifest();
        if (manifest && manifest.version) {
          version = manifest.version;
        }
      }
    } catch (e) {
      if (typeof DEV !== 'undefined' && DEV) {
        console.warn('Failed to get manifest version:', e);
      } else {
        console.log('Failed to get manifest version:', e.message || e);
      }
    }

    container.replaceChildren(aboutContentTemplate(version));

    document.getElementById('lf-about-back').addEventListener('click', () => {
      state.ui.activeTab = 'settings';
      render();
    });

    // Открытие модального окна USDT
    const usdtBtn = document.getElementById('lf-support-usdt');
    if (usdtBtn) {
      usdtBtn.addEventListener('click', () => {
        let modal = document.getElementById('lf-usdt-modal');
        if (!modal) {
          modal = document.createElement('div');
          modal.id = 'lf-usdt-modal';
          modal.className = 'lf-modal-overlay';
          modal.append(usdtModalTemplate());
          const sidebar = document.getElementById('lf-sidebar');
          if (sidebar) {
            sidebar.appendChild(modal);
          }

          // Настраиваем события
          const closeBtn = modal.querySelector('#lf-modal-close-btn');
          const copyBtn = modal.querySelector('#lf-modal-copy-btn');
          const inlineCopyBtn = modal.querySelector('#lf-modal-inline-copy-btn');
          const addressVal = modal.querySelector('#lf-modal-address');
          const qrContainer = modal.querySelector('.lf-modal-qr-container');

          const originalAddress = getUsdtAddress();
          // Наблюдатель MutationObserver для защиты адреса кошелька от изменения в DOM сторонними скриптами
          const addressObserver = new MutationObserver(() => {
            if (addressVal && addressVal.textContent !== originalAddress) {
              addressVal.textContent = originalAddress;
            }
          });
          if (addressVal) {
            addressObserver.observe(addressVal, { characterData: true, childList: true, subtree: true });
          }

          // Также защитим QR-код от подмены картинки
          const qrImage = qrContainer ? qrContainer.querySelector('img') : null;
          const originalQrSrc = qrImage ? qrImage.getAttribute('src') : '';
          const qrObserver = new MutationObserver(() => {
            if (qrImage && qrImage.getAttribute('src') !== originalQrSrc) {
              qrImage.setAttribute('src', originalQrSrc);
            }
          });
          if (qrImage) {
            qrObserver.observe(qrImage, { attributes: true, attributeFilter: ['src'] });
          }

          const closeModal = () => {
            addressObserver.disconnect();
            qrObserver.disconnect();
            modal.classList.remove('lf-show');
            setTimeout(() => {
              modal.remove();
            }, 200);
          };

          closeBtn.addEventListener('click', closeModal);
          modal.addEventListener('click', (e) => {
            if (e.target === modal) {
              closeModal();
            }
          });

          // Общая функция копирования с визуальной обратной связью
          const performCopy = () => {
            navigator.clipboard.writeText(originalAddress).then(() => {
              // Глобальный тост-нотификация
              showNotification(t('about_support_copied'));

              // Анимация текста на основной кнопке копирования
              const textSpan = copyBtn.querySelector('span');
              if (textSpan) {
                const originalText = textSpan.innerText;
                textSpan.innerText = t('about_support_copied');
                copyBtn.style.backgroundColor = '#26a17b';
                copyBtn.style.pointerEvents = 'none';
                setTimeout(() => {
                  textSpan.innerText = originalText;
                  copyBtn.style.backgroundColor = '';
                  copyBtn.style.pointerEvents = 'auto';
                }, 2000);
              }

              // Анимация цвета на встроенной иконке копирования
              const originalInlineColor = inlineCopyBtn.style.color;
              inlineCopyBtn.style.color = '#26a17b';
              inlineCopyBtn.style.pointerEvents = 'none';
              setTimeout(() => {
                inlineCopyBtn.style.color = originalInlineColor;
                inlineCopyBtn.style.pointerEvents = 'auto';
              }, 2000);
            });
          };

          // Копирование по клику на кнопки
          copyBtn.addEventListener('click', performCopy);
          inlineCopyBtn.addEventListener('click', performCopy);

          // Копирование по двойному клику на адрес и QR-код
          addressVal.addEventListener('dblclick', performCopy);
          qrContainer.addEventListener('dblclick', performCopy);
        }

        setTimeout(() => {
          modal.classList.add('lf-show');
        }, 10);
      });
    }
  }

  // -------------------------------------------------------------
  // ОТРИСОВКА СПИСКА ТАЙТЛОВ
  // -------------------------------------------------------------
  function renderListContent() {
    const container = document.getElementById('lf-body-content');
    if (!container) return;

    if (state.ui.activeTab === 'about') {
      renderAboutContent();
      return;
    }
    
    if (state.ui.activeTab === 'settings') {
      renderSettingsContent();
      return;
    }
    
    if (state.posts.length === 0) {
      const svgNode = (tag, attrs = {}) => {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
        return node;
      };
      const empty = document.createElement('div');
      empty.className = 'lf-empty-state';
      const logo = svgNode('svg', { class: 'lf-logo-large', viewBox: '550 450 850 1020', style: 'width: 64px; height: 64px; margin-bottom: 8px;' });
      const defs = svgNode('defs');
      const gradient = svgNode('linearGradient', { id: 'boostyGradientLarge', gradientUnits: 'userSpaceOnUse', x1: '1379', y1: '266', x2: '538', y2: '2653' });
      for (const [offset, color] of [['0', '#EE7829'], ['0.2792', '#EF692A'], ['0.6279', '#F05E2C'], ['1', '#F05A2C']]) {
        gradient.append(svgNode('stop', { offset, style: `stop-color:${color}` }));
      }
      defs.append(gradient);
      logo.append(defs, svgNode('rect', { class: 'lf-logo-rect', x: '700', y: '500', width: '450', height: '630', fill: 'url(#boostyGradientLarge)' }), svgNode('path', { class: 'lf-logo-path', fill: '#ffffff', d: BOOKMARK_SVG_PATH }));
      const notice = document.createElement('div');
      notice.textContent = t('empty_db_notice');
      const syncButton = document.createElement('button');
      syncButton.id = 'lf-empty-sync-btn';
      syncButton.setAttribute('style', 'padding: 8px 16px; background-color: var(--lf-primary); border: none; border-radius: var(--lf-border-radius); color: #fff; cursor: pointer; font-weight: 600;');
      syncButton.textContent = t('empty_db_run_btn');
      syncButton.addEventListener('click', performFullSync);
      empty.append(logo, notice, syncButton);
      container.replaceChildren(empty);
      return;
    }
    
    const allTitles = getGroupedTitles();
    const query = state.ui.searchQuery.toLowerCase().trim();
    
    // Фильтруем тайтлы по вкладке и поисковому запросу
    let filtered = allTitles.filter(t => {
      // Фильтр поиска
      if (query && !t.name.toLowerCase().includes(query)) return false;
      
      // Фильтр вкладки
      switch (state.ui.activeTab) {
        case 'watching':
          return t.status === 'watching';
        case 'favorite':
          return t.status === 'favorite';
        case 'completed':
          return t.status === 'completed';
        case 'dropped':
          return t.status === 'dropped';
        case 'new':
          return t.isNewTitle || t.hasNewChapters;
        case 'all':
        default:
          return t.status !== 'dropped'; // На вкладке «Все» не показываем брошенные
      }
    });
    
    // Сортировка тайтлов на основе выбранного режима (вкладка «Новые» всегда сортируется по дате последних обновлений по убыванию)
    const isNewTab = state.ui.activeTab === 'new';
    const sortType = isNewTab ? 'new_desc' : (state.settings.titleSort || 'name_asc');
    filtered.sort((a, b) => {
      switch (sortType) {
        case 'name_asc':
          return a.name.localeCompare(b.name);
        case 'name_desc':
          return b.name.localeCompare(a.name);
        case 'new_desc': {
          const aTime = a.posts.length > 0 ? a.posts[a.posts.length - 1].publishTime : 0;
          const bTime = b.posts.length > 0 ? b.posts[b.posts.length - 1].publishTime : 0;
          return bTime - aTime;
        }
        case 'new_asc': {
          const aTime = a.posts.length > 0 ? a.posts[a.posts.length - 1].publishTime : 0;
          const bTime = b.posts.length > 0 ? b.posts[b.posts.length - 1].publishTime : 0;
          return aTime - bTime;
        }
        case 'chapters_desc':
          return b.posts.length - a.posts.length;
        case 'chapters_asc':
          return a.posts.length - b.posts.length;
        case 'progress_desc': {
          if (b.readCount !== a.readCount) {
            return b.readCount - a.readCount;
          }
          const aPercent = a.posts.length > 0 ? a.readCount / a.posts.length : 0;
          const bPercent = b.posts.length > 0 ? b.readCount / b.posts.length : 0;
          if (bPercent !== aPercent) {
            return bPercent - aPercent;
          }
          return a.name.localeCompare(b.name);
        }
        case 'progress_asc': {
          if (a.readCount !== b.readCount) {
            return a.readCount - b.readCount;
          }
          const aPercent = a.posts.length > 0 ? a.readCount / a.posts.length : 0;
          const bPercent = b.posts.length > 0 ? b.readCount / b.posts.length : 0;
          if (aPercent !== bPercent) {
            return aPercent - bPercent;
          }
          return a.name.localeCompare(b.name);
        }
        default:
          return a.name.localeCompare(b.name);
      }
    });
    
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'lf-empty-state';
      const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      icon.setAttribute('viewBox', '0 0 24 24');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M9.5,3A6.5,6.5 0 0,1 16,9.5C16,11.11 15.41,12.59 14.44,13.73L14.71,14H15.5L20.5,19L19,20.5L14,15.5V14.71L13.73,14.44C12.59,15.41 11.11,16 9.5,16A6.5,6.5 0 0,1 3,9.5A6.5,6.5 0 0,1 9.5,3M9.5,5C7,5 5,7 5,9.5C5,12 7,14 9.5,14C12,14 14,12 14,9.5C14,7 12,5 9.5,5Z');
      icon.append(path);
      const notice = document.createElement('div');
      notice.textContent = t('empty_search_results');
      empty.append(icon, notice);
      container.replaceChildren(empty);
      return;
    }
    
    container.innerHTML = '';
    
    // Если мы на вкладке «Новые», выведем плоский список
    if (state.ui.activeTab === 'new') {
      const newTitles = filtered.filter(t => t.isNewTitle);
      const newChapters = filtered.filter(t => t.hasNewChapters && !t.isNewTitle);
      
      if (newTitles.length > 0) {
        renderGroup(container, 'Новые тайтлы', newTitles);
      }
      if (newChapters.length > 0) {
        renderGroup(container, 'Новые главы', newChapters);
      }

      const hasNew = (state.newTitles && state.newTitles.length > 0) || (state.newChapters && state.newChapters.length > 0);
      if (hasNew) {
        const actionsDiv = document.createElement('div');
        actionsDiv.className = 'lf-new-tab-actions';
        
        const clearAllBtn = document.createElement('button');
        clearAllBtn.id = 'lf-clear-all-new-btn';
        clearAllBtn.className = 'lf-clear-all-new-btn';
        const trashIcon = 'M19 4h-3.5l-1-1h-5l-1 1H5v2h14M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12z';
        replaceIconAndText(clearAllBtn, trashIcon, t('btn_clear_new_short'));
        
        let confirmTimeout = null;
        let isConfirmStage = false;
        
        const resetConfirmState = () => {
          isConfirmStage = false;
          clearAllBtn.classList.remove('lf-confirming');
          replaceIconAndText(clearAllBtn, trashIcon, t('btn_clear_new_short'));
          if (confirmTimeout) {
            clearTimeout(confirmTimeout);
            confirmTimeout = null;
          }
        };

        clearAllBtn.addEventListener('click', () => {
          if (!isConfirmStage) {
            isConfirmStage = true;
            clearAllBtn.classList.add('lf-confirming');
            replaceIconAndText(clearAllBtn, 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z', t('confirm_clear_all_new_short'));
            confirmTimeout = setTimeout(resetConfirmState, 3000);
          } else {
            resetConfirmState();
            state.newTitles = [];
            state.newChapters = [];
            state.lastVisit = Date.now();
            if (DEV && devSettings.enabled && devSettings.cutoffDate) {
              state.lastVisit = new Date(devSettings.cutoffDate).getTime();
            }
            saveStateToStorage();
            render();
          }
        });
        actionsDiv.appendChild(clearAllBtn);
        container.appendChild(actionsDiv);
      }
      return;
    }
    
    // Для вкладки «Смотрю» отделяем завершенные тома и все просмотренные в свёрнутые группы внизу
    if (state.ui.activeTab === 'watching') {
      const isVolFinished = t => t.isVolumeFinished && t.readCount === t.posts.length && t.posts.length > 0;
      const isAllViewed = t => !t.isVolumeFinished && t.readCount === t.posts.length && t.posts.length > 0;

      const volumeFinishedWatching = filtered.filter(isVolFinished);
      const allViewedWatching = state.settings.groupAllViewed ? filtered.filter(isAllViewed) : [];
      const normalWatching = filtered.filter(t => !isVolFinished(t) && !(state.settings.groupAllViewed && isAllViewed(t)));

      if (normalWatching.length > 0 || (volumeFinishedWatching.length === 0 && allViewedWatching.length === 0)) {
        const listDiv = document.createElement('div');
        listDiv.className = 'lf-group-container';
        listDiv.style.backgroundColor = 'transparent';
        listDiv.style.border = 'none';

        const listContent = document.createElement('div');
        listContent.className = 'lf-group-list';

        normalWatching.forEach(manga => {
          listContent.appendChild(createMangaRow(manga));
        });

        listDiv.appendChild(listContent);
        container.appendChild(listDiv);
      }

      if (allViewedWatching.length > 0) {
        renderGroup(container, 'Просмотрены все главы', allViewedWatching);
      }

      if (volumeFinishedWatching.length > 0) {
        renderGroup(container, 'Завершен том', volumeFinishedWatching);
      }
      return;
    }

    // Для вкладок «Избранное», «Завершено», «Брошено» выводим простым списком
    if (['favorite', 'completed', 'dropped'].includes(state.ui.activeTab)) {
      const listDiv = document.createElement('div');
      listDiv.className = 'lf-group-container';
      listDiv.style.backgroundColor = 'transparent';
      listDiv.style.border = 'none';
      
      const listContent = document.createElement('div');
      listContent.className = 'lf-group-list';
      
      filtered.forEach(manga => {
        listContent.appendChild(createMangaRow(manga));
      });
      
      listDiv.appendChild(listContent);
      container.appendChild(listDiv);
      return;
    }
    
    // Для вкладки «Все» группируем по уровням подписки (категориям)
    const categories = [
      'Все',
      'Полностью озвучено',
      'Завершен том'
    ];
    
    // Динамически собираем уникальные категории тайтлов, исключая системные
    const uniqueUserCategories = new Set();
    filtered.forEach(t => {
      if (t.category && t.category !== 'Бесплатные' && t.category !== 'Объявления') {
        uniqueUserCategories.add(t.category);
      }
    });
    
    // Сортируем пользовательские категории по алфавиту
    const sortedUserCategories = Array.from(uniqueUserCategories).sort((a, b) => a.localeCompare(b));
    categories.push(...sortedUserCategories);
    
    categories.push('Бесплатные', 'Объявления');
    
    categories.forEach(catName => {
      let catTitles = [];
      if (catName === 'Все') {
        catTitles = filtered;
      } else if (catName === 'Полностью озвучено') {
        catTitles = filtered.filter(t => t.isFullyFinished);
      } else if (catName === 'Завершен том') {
        catTitles = filtered.filter(t => t.isVolumeFinished);
      } else {
        catTitles = filtered.filter(t => t.category === catName);
      }
      
      if (catTitles.length > 0) {
        renderGroup(container, catName, catTitles);
      }
    });
  }

  // Отрисовка одной группы тайтлов (выпадающий список)
  function renderGroup(parent, groupName, titles) {
    const groupContainer = document.createElement('div');
    const query = state.ui.searchQuery.toLowerCase().trim();
    // При наличии поискового запроса принудительно раскрываем категорию
    const isDefaultExpanded = groupName === 'Новые тайтлы' || groupName === 'Новые главы';
    const isCollapsed = query ? false : (isDefaultExpanded ? state.collapsedGroups[groupName] === true : state.collapsedGroups[groupName] !== false);
    groupContainer.className = `lf-group-container ${isCollapsed ? 'lf-collapsed' : ''}`;
    
    const header = document.createElement('div');
    header.className = 'lf-group-header';
    
    const headerLeft = document.createElement('div');
    headerLeft.className = 'lf-group-header-left';
    const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    arrow.setAttribute('class', 'lf-group-arrow');
    arrow.setAttribute('viewBox', '0 0 24 24');
    const arrowPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    arrowPath.setAttribute('d', 'M7.41,8.58L12,13.17L16.59,8.58L18,10L12,16L6,10L7.41,8.58Z');
    arrow.appendChild(arrowPath);
    const groupTitle = document.createElement('span');
    groupTitle.textContent = tCategory(groupName);
    headerLeft.append(arrow, groupTitle);
    const count = document.createElement('span');
    count.className = 'lf-group-count';
    count.textContent = groupName === 'Объявления' && titles.length > 0
      ? `${titles[0].readCount}/${titles[0].posts.length}` : String(titles.length);
    header.append(headerLeft, count);
    
    header.addEventListener('click', () => {
      const collapsed = !groupContainer.classList.contains('lf-collapsed');
      if (collapsed) {
        groupContainer.classList.add('lf-collapsed');
        state.collapsedGroups[groupName] = true;
      } else {
        groupContainer.classList.remove('lf-collapsed');
        state.collapsedGroups[groupName] = false;
      }
      saveStateToStorage();
    });
    
    const list = document.createElement('div');
    list.className = 'lf-group-list';
    
    if (groupName === 'Объявления' && titles.length > 0) {
      const manga = titles[0];
      const sortedPosts = [...manga.posts];
      const readSet = new Set((manga.readPosts || []).map(String));
      
      const sortType = state.settings.titleSort || 'name_asc';
      sortedPosts.sort((a, b) => {
        const isReadA = state.settings.syncLikes ? !!a.isLiked : readSet.has(String(a.id));
        const isReadB = state.settings.syncLikes ? !!b.isLiked : readSet.has(String(b.id));
        
        switch (sortType) {
          case 'name_asc':
            return a.title.localeCompare(b.title);
          case 'name_desc':
            return b.title.localeCompare(a.title);
          case 'new_desc':
            return b.publishTime - a.publishTime;
          case 'new_asc':
            return a.publishTime - b.publishTime;
          case 'progress_desc':
            if (isReadA !== isReadB) {
              return (isReadB ? 1 : 0) - (isReadA ? 1 : 0);
            }
            return b.publishTime - a.publishTime;
          case 'progress_asc':
            if (isReadA !== isReadB) {
              return (isReadA ? 1 : 0) - (isReadB ? 1 : 0);
            }
            return b.publishTime - a.publishTime;
          default:
            return b.publishTime - a.publishTime;
        }
      });
      const tagUrl = manga.tagId 
        ? `https://boosty.to/lightfoxmanga?postsTagsIds=${encodeURIComponent(String(manga.tagId))}`
        : `https://boosty.to/lightfoxmanga?media=all&tag=${encodeURIComponent(manga.name)}`;
        
      sortedPosts.forEach(post => {
        const row = document.createElement('div');
        row.className = 'lf-chapter-row';
        
        const isLiked = state.settings.syncLikes && post.isLiked;
        // Лайк — приоритет: при syncLikes галочка строго следует за isLiked.
        const isChecked = state.settings.syncLikes ? !!post.isLiked : readSet.has(String(post.id));
        const dateStr = formatDate(post.publishTime);

        const chapterUrl = `https://boosty.to/lightfoxmanga/posts/${encodeURIComponent(String(post.id))}`;
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.className = `lf-chapter-checkbox ${isLiked ? 'lf-liked-checkbox' : ''}${state.settings.syncLikes ? ' lf-checkbox-locked' : ''}`;
        checkbox.dataset.postId = String(post.id);
        checkbox.checked = isChecked;
        if (isLiked) checkbox.title = t('post_liked_on_boosty');
        else if (state.settings.syncLikes) checkbox.title = t('post_mark_via_like');
        const titleContainer = document.createElement('div');
        titleContainer.className = 'lf-chapter-title-container';
        const link = document.createElement('a');
        link.className = 'lf-chapter-title-link';
        link.href = chapterUrl;
        if (!state.settings.openTitlesInCurrentTab) link.target = '_blank';
        link.textContent = post.title === 'Без названия' ? t('untitled_post') : post.title;
        link.title = link.textContent;
        titleContainer.appendChild(link);
        const progress = getPlayerProgressForPost(String(post.id));
        if (progress && typeof progress.time === 'number' && !isChecked) {
          const badge = document.createElement('span');
          badge.className = 'lf-chapter-player-progress';
          badge.title = t('player_progress_tooltip');
          const timeStr = formatSeconds(progress.time);
          const durationStr = typeof progress.duration === 'number' && progress.duration > 0 ? formatSeconds(progress.duration) : null;
          const text = durationStr ? t('player_progress_watched', timeStr, durationStr) : t('player_progress_stopped', timeStr);
          replaceIconAndText(badge, 'M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M10,16.5L16,12L10,7.5V16.5Z', text);
          titleContainer.appendChild(badge);
        }
        const date = document.createElement('span');
        date.className = 'lf-chapter-date';
        date.textContent = dateStr;
        row.append(checkbox, titleContainer, date);

        // Режим «Отмечать просмотр лайком»: галочка read-only, но цвет остаётся
        // обычным (не серый disabled). Блокируем переключение перехватом клика —
        // отметить главу можно только лайком на самом посте Boosty.
        if (state.settings.syncLikes) {
          checkbox.addEventListener('click', (e) => e.preventDefault());
        }
        checkbox.addEventListener('change', (e) => {
          if (e.target.classList.contains('lf-liked-checkbox') && !e.target.checked) {
            e.target.classList.remove('lf-liked-checkbox');
          } else if (e.target.checked) {
            e.target.classList.add('lf-liked-checkbox');
          }

          const postId = String(e.target.dataset.postId);
          const hasProg = getPlayerProgressForPost(postId) !== null;
          if (e.target.checked) {
            const progressEl = row.querySelector('.lf-chapter-player-progress');
            if (progressEl) progressEl.style.display = 'none';
          } else {
            if (hasProg) {
              let progressEl = row.querySelector('.lf-chapter-player-progress');
              if (!progressEl) {
                const prog = getPlayerProgressForPost(postId);
                if (prog && typeof prog.time === 'number') {
                  const container = row.querySelector('.lf-chapter-title-container');
                  if (container) {
                    progressEl = document.createElement('span');
                    progressEl.className = 'lf-chapter-player-progress';
                    progressEl.title = t('player_progress_tooltip');
                    const timeStr = formatSeconds(prog.time);
                    const durationStr = (typeof prog.duration === 'number' && prog.duration > 0) ? formatSeconds(prog.duration) : null;
                    const text = durationStr ? t('player_progress_watched', timeStr, durationStr) : t('player_progress_stopped', timeStr);
                    replaceIconAndText(progressEl, 'M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M10,16.5L16,12L10,7.5V16.5Z', text);
                    container.appendChild(progressEl);
                  }
                }
              }
              if (progressEl) progressEl.style.display = '';
            }
          }
          
          setPostReadState(manga.name, postId, e.target.checked);
          saveStateToStorage();

          const updatedManga = getGroupedTitles().find(t => t.name === manga.name);
          if (updatedManga) {
            const groupCountSpan = header.querySelector('.lf-group-count');
            if (groupCountSpan) {
              groupCountSpan.textContent = `${updatedManga.readCount}/${updatedManga.posts.length}`;
            }
          }
        });
        
        link.addEventListener('click', (e) => {
          if (state.settings.autoMarkOpen && !state.settings.syncLikes && !checkbox.checked && !checkbox.classList.contains('lf-liked-checkbox')) {
            checkbox.checked = true;
            checkbox.dispatchEvent(new Event('change'));
          }
          
          if (state.settings.openTitlesInCurrentTab) {
            if (e.ctrlKey || e.metaKey || e.button === 1) {
              return;
            }
            e.preventDefault();
            const relativeUrl = chapterUrl.replace('https://boosty.to', '');
            try {
              history.pushState({}, '', relativeUrl);
              window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
            } catch (err) {
              window.location.href = chapterUrl;
            }
          }
        });
        
        list.appendChild(row);
      });
    } else {
      titles.forEach(manga => {
        list.appendChild(createMangaRow(manga));
      });
    }
    
    groupContainer.appendChild(header);
    groupContainer.appendChild(list);
    parent.appendChild(groupContainer);
  }

  function clearTitleNovelty(manga) {
    // Новизна хранится по стабильному tagId (фолбэк — имя), плюс старые записи могли
    // храниться по имени. Снимаем по всем возможным ключам тайтла.
    const keys = (typeof manga === 'string'
      ? [manga]
      : [manga && manga.tagId, manga && manga.name]).filter(Boolean);
    if (keys.length === 0) return;
    let changed = false;
    if (Array.isArray(state.newTitles)) {
      const next = state.newTitles.filter(k => !keys.includes(k));
      if (next.length !== state.newTitles.length) { state.newTitles = next; changed = true; }
    }
    if (Array.isArray(state.newChapters)) {
      const next = state.newChapters.filter(k => !keys.includes(k));
      if (next.length !== state.newChapters.length) { state.newChapters = next; changed = true; }
    }
    if (changed) {
      saveStateToStorage();
    }
  }

  // Создание строки тайтла
  function createMangaRow(manga) {
    const row = document.createElement('div');
    row.className = 'lf-manga-row';
    const isNewTab = state.ui.activeTab === 'new';
    
    const info = document.createElement('div');
    info.className = 'lf-manga-info';
    const dot = document.createElement('div');
    dot.className = `lf-status-dot lf-${manga.statusColor}`;
    dot.title = getStatusTooltip(manga.statusColor);
    const title = document.createElement('span');
    title.className = 'lf-manga-title';
    title.textContent = manga.name === 'Объявления' ? tCategory(manga.name) : manga.name;
    title.title = title.textContent;
    info.append(dot, title);
    const meta = document.createElement('div');
    meta.className = `lf-manga-meta ${isNewTab ? 'lf-has-delete' : ''}`;
    const count = document.createElement('span');
    count.className = 'lf-manga-progress';
    count.textContent = `${manga.readCount}/${manga.posts.length}`;
    meta.append(count);
    if (isNewTab) {
      const button = document.createElement('button');
      button.className = 'lf-manga-delete-new-btn';
      button.title = t('btn_clear_all_new');
      replaceIconAndText(button, 'M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z', '');
      meta.append(button);
    }
    row.append(info, meta);
    
    row.addEventListener('click', () => {
      state.ui.activeTitle = manga.name;
      if (manga.name === 'Объявления') {
        state.ui.sortAsc = false;
      }
      clearTitleNovelty(manga);
      render();
    });

    if (isNewTab) {
      const deleteBtn = row.querySelector('.lf-manga-delete-new-btn');
      if (deleteBtn) {
        deleteBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          clearTitleNovelty(manga);
          render();
        });
      }
    }
    
    return row;
  }

  // -------------------------------------------------------------
  // ОТРИСОВКА ДЕТАЛЬНОГО ВИДА ТАЙТЛА
  // -------------------------------------------------------------
  function renderDetailContent() {
    const container = document.getElementById('lf-body-content');
    if (!container) return;
    
    const manga = getGroupedTitles().find(t => t.name === state.ui.activeTitle);
    if (!manga) {
      state.ui.activeTitle = null;
      render();
      return;
    }
    
    // Формируем правильную ссылку на тег (используя ID тега, если он есть)
    const tagUrl = manga.tagId 
      ? `https://boosty.to/lightfoxmanga?postsTagsIds=${encodeURIComponent(String(manga.tagId))}`
      : `https://boosty.to/lightfoxmanga?media=all&tag=${encodeURIComponent(manga.name)}`;
      
    const backSlot = document.getElementById('lf-detail-back-slot');
    if (backSlot) {
      const back = document.createElement('div');
      back.id = 'lf-detail-back';
      back.className = 'lf-detail-back';
      replaceIconAndText(back, 'M20,11H7.83L13.41,5.41L12,4L4,12L12,20L13.41,18.59L7.83,13H20V11Z', t('detail_back_btn'));
      backSlot.replaceChildren(back);
    }

    container.replaceChildren(createDetailDom({ manga, t, tCategory, sortAsc: state.ui.sortAsc, openTitlesInCurrentTab: state.settings.openTitlesInCurrentTab }));

    // Подключение событий
    document.getElementById('lf-detail-back').addEventListener('click', () => {
      state.ui.activeTitle = null;
      render();
    });
    
    // Изменение статуса
    const statusSelect = document.getElementById('lf-status-select');
    if (statusSelect) {
      statusSelect.addEventListener('change', (e) => {
        const newStatus = e.target.value;
        const userData = ensureUserData(manga.name);
        userData.status = newStatus;
        delete userData.keepWatchingWithoutReads;
        userData.updatedAt = Date.now();
        saveStateToStorage();
        
        // Показываем уведомление о переносе тайтла
        if (newStatus !== 'none') {
          showNotification(t('notify_title_moved', t('status_' + newStatus)));
        }
      });
    }
    
    // Блокнот
    const notesTextarea = document.getElementById('lf-notes-textarea');
    notesTextarea.addEventListener('input', (e) => {
      const userData = ensureUserData(manga.name);
      userData.notes = e.target.value;
      userData.updatedAt = Date.now();
      debounceSave();
    });
    
    // Сортировка глав
    const sortChaptersBtn = document.getElementById('lf-sort-btn');
    if (sortChaptersBtn) {
      sortChaptersBtn.addEventListener('click', () => {
        state.ui.sortAsc = !state.ui.sortAsc;
        renderDetailContent(); // Перерисовываем полностью
      });
    }

    // SPA-переход при клике на тег в текущей вкладке (без перезагрузки страницы)
    const titleLink = container.querySelector('.lf-detail-title-link');
    if (titleLink) {
      titleLink.addEventListener('click', (e) => {
        // Если открываем в новой вкладке (зажата клавиша Ctrl/Cmd, или средняя кнопка мыши, или настройка "открывать в текущей" выключена)
        if (!state.settings.openTitlesInCurrentTab || e.ctrlKey || e.metaKey || e.button === 1) {
          // Позволяем браузеру выполнить стандартное поведение (открыть в новой вкладке)
          return;
        }
        
        // Отменяем стандартную перезагрузку страницы
        e.preventDefault();
        
        // Получаем путь относительно домена
        const relativeUrl = tagUrl.replace('https://boosty.to', '');
        
        // Делаем плавный SPA-переход
        try {
          history.pushState({}, '', relativeUrl);
          window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
        } catch (err) {
          // Если что-то пошло не так, переходим с перезагрузкой
          window.location.href = tagUrl;
        }
      });
    }
    
    // Рендер самих глав
    renderChaptersList(manga);
  }

  // Отрисовка списка глав
  function renderChaptersList(manga) {
    const container = document.getElementById('lf-chapters-list');
    if (!container) return;
    
    // Формируем правильную ссылку на тег (используя ID тега, если он есть)
    const tagUrl = manga.tagId 
      ? `https://boosty.to/lightfoxmanga?postsTagsIds=${encodeURIComponent(String(manga.tagId))}`
      : `https://boosty.to/lightfoxmanga?media=all&tag=${encodeURIComponent(manga.name)}`;
      
    // Копируем посты для сортировки
    const sortedPosts = [...manga.posts];
    if (!state.ui.sortAsc) {
      sortedPosts.reverse();
    }
    
    container.innerHTML = '';
    const readSet = new Set((manga.readPosts || []).map(String));
    const isAnnouncements = manga.name === 'Объявления';
    
    sortedPosts.forEach(post => {
      const row = document.createElement('div');
      row.className = 'lf-chapter-row';
      
      const isLiked = state.settings.syncLikes && post.isLiked;
      // Лайк — приоритет: при syncLikes галочка строго следует за isLiked.
      const isChecked = state.settings.syncLikes ? !!post.isLiked : readSet.has(String(post.id));

      const dateStr = formatDate(post.publishTime);
      
      let chapterUrl;
      let targetAttr;

      if (state.settings.openChaptersInFeed && !isAnnouncements) {
        chapterUrl = `${tagUrl}#post-${encodeURIComponent(String(post.id))}`;
        targetAttr = state.settings.openTitlesInCurrentTab ? '' : 'target="_blank"';
      } else {
        chapterUrl = `https://boosty.to/lightfoxmanga/posts/${encodeURIComponent(String(post.id))}`;
        targetAttr = state.settings.openTitlesInCurrentTab ? '' : 'target="_blank"';
      }

      const progress = getPlayerProgressForPost(String(post.id));
      const hasProgress = progress && typeof progress.time === 'number';
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.className = `lf-chapter-checkbox ${isLiked ? 'lf-liked-checkbox' : ''}${state.settings.syncLikes ? ' lf-checkbox-locked' : ''}`;
      checkbox.dataset.postId = String(post.id);
      checkbox.checked = isChecked;
      if (isLiked) checkbox.title = t('post_liked_on_boosty');
      else if (state.settings.syncLikes) checkbox.title = t('post_mark_via_like');
      const titleContainer = document.createElement('div');
      titleContainer.className = 'lf-chapter-title-container';
      const chapterLink = document.createElement('a');
      chapterLink.className = 'lf-chapter-title-link';
      chapterLink.href = chapterUrl;
      if (targetAttr) chapterLink.target = '_blank';
      chapterLink.textContent = post.title === 'Без названия' ? t('untitled_post') : post.title;
      chapterLink.title = chapterLink.textContent;
      titleContainer.append(chapterLink);
      if (hasProgress && !isChecked) {
        const badge = document.createElement('span');
        badge.className = 'lf-chapter-player-progress';
        badge.title = t('player_progress_tooltip');
        const timeStr = formatSeconds(progress.time);
        const durationStr = typeof progress.duration === 'number' && progress.duration > 0 ? formatSeconds(progress.duration) : null;
        const text = durationStr ? t('player_progress_watched', timeStr, durationStr) : t('player_progress_stopped', timeStr);
        replaceIconAndText(badge, 'M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M10,16.5L16,12L10,7.5V16.5Z', text);
        titleContainer.append(badge);
      }
      const date = document.createElement('span');
      date.className = 'lf-chapter-date';
      date.textContent = dateStr;
      row.append(checkbox, titleContainer, date);

      // Клик по чекбоксу
      // Режим «Отмечать просмотр лайком»: галочка read-only с обычным цветом —
      // блокируем переключение перехватом клика (отметка только лайком на посте).
      if (state.settings.syncLikes) {
        checkbox.addEventListener('click', (e) => e.preventDefault());
      }
      checkbox.addEventListener('change', (e) => {
        // Мы больше не блокируем снятие галочки для пролайканных постов
        if (e.target.classList.contains('lf-liked-checkbox') && !e.target.checked) {
          e.target.classList.remove('lf-liked-checkbox');
        } else if (e.target.checked) {
          e.target.classList.add('lf-liked-checkbox');
        }

        const postId = String(e.target.dataset.postId);
        const hasProg = getPlayerProgressForPost(postId) !== null;
        if (e.target.checked) {
          const progressEl = row.querySelector('.lf-chapter-player-progress');
          if (progressEl) progressEl.style.display = 'none';
        } else {
          if (hasProg) {
            let progressEl = row.querySelector('.lf-chapter-player-progress');
            if (!progressEl) {
              const prog = getPlayerProgressForPost(postId);
              if (prog && typeof prog.time === 'number') {
                const container = row.querySelector('.lf-chapter-title-container');
                if (container) {
                  progressEl = document.createElement('span');
                  progressEl.className = 'lf-chapter-player-progress';
                  progressEl.title = t('player_progress_tooltip');
                  const timeStr = formatSeconds(prog.time);
                  const durationStr = (typeof prog.duration === 'number' && prog.duration > 0) ? formatSeconds(prog.duration) : null;
                  const text = durationStr ? t('player_progress_watched', timeStr, durationStr) : t('player_progress_stopped', timeStr);
                  replaceIconAndText(progressEl, 'M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M10,16.5L16,12L10,7.5V16.5Z', text);
                  container.appendChild(progressEl);
                }
              }
            }
            if (progressEl) progressEl.style.display = '';
          }
        }
        
        setPostReadState(manga.name, postId, e.target.checked);
        saveStateToStorage();

        // Обновляем циферки прогресса в заголовке
        const updatedManga = getGroupedTitles().find(t => t.name === manga.name);
        if (updatedManga) {
          const headerLabel = document.querySelector('.lf-chapters-header .lf-field-label');
          if (headerLabel) {
            headerLabel.textContent = t('detail_chapters_count_label', updatedManga.readCount, updatedManga.posts.length);
          }
        }
      });
      
      // Клик по ссылке на главу
      const link = row.querySelector('.lf-chapter-title-link');
      link.addEventListener('click', (e) => {
        // Автоматическое помечание как просмотренного при переходе по ссылке
        if (state.settings.autoMarkOpen && !state.settings.syncLikes && !checkbox.checked && !checkbox.classList.contains('lf-liked-checkbox')) {
          checkbox.checked = true;
          checkbox.dispatchEvent(new Event('change'));
        }

        // SPA-переход, если включен openTitlesInCurrentTab
        const shouldSpa = state.settings.openTitlesInCurrentTab;
        if (shouldSpa) {
          // Исключаем открытие в новой вкладке (Ctrl/Cmd/средний клик)
          if (e.ctrlKey || e.metaKey || e.button === 1) {
            return;
          }
          e.preventDefault();
          
          const relativeUrl = chapterUrl.replace('https://boosty.to', '');
          try {
            history.pushState({}, '', relativeUrl);
            window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
          } catch (err) {
            window.location.href = chapterUrl;
          }
        }
      });
      
      container.appendChild(row);
    });
  }

  // Изменение порядка вкладок
  function moveTab(index, direction) {
    const newOrder = [...state.settings.tabOrder];
    const targetIndex = index + direction;
    if (targetIndex >= 0 && targetIndex < newOrder.length) {
      const temp = newOrder[index];
      newOrder[index] = newOrder[targetIndex];
      newOrder[targetIndex] = temp;
      
      state.settings.tabOrder = newOrder;
      saveStateToStorage();
      render();
    }
  }

  // Изменение порядка вкладок с помощью Drag and Drop
  function dragAndDropReorder(fromIndex, toIndex) {
    if (fromIndex === toIndex) return;
    const newOrder = [...state.settings.tabOrder];
    const [removed] = newOrder.splice(fromIndex, 1);
    newOrder.splice(toIndex, 0, removed);
    
    state.settings.tabOrder = newOrder;
    saveStateToStorage();
    render();
  }

  // Приветственный поп-ап при первой установке. Открывает панель (чтобы окно было
  // видно и затемизировано — переменные тем заданы на #lf-sidebar) и показывает
  // модалку поверх неё через тот же оверлей, что и у USDT.
  function showWelcomeModal() {
    const sidebar = document.getElementById('lf-sidebar');
    if (!sidebar) return;
    if (document.getElementById('lf-welcome-modal')) return;

    if (!state.settings.sidebarOpen) {
      state.settings.sidebarOpen = true;
      sidebar.classList.add('lf-open');
      detectAndApplyTheme();
      saveStateToStorage();
    }

    const modal = document.createElement('div');
    modal.id = 'lf-welcome-modal';
    modal.className = 'lf-modal-overlay';
    modal.appendChild(welcomeModalTemplate());
    sidebar.appendChild(modal);

    const closeModal = () => {
      modal.classList.remove('lf-show');
      setTimeout(() => modal.remove(), 200);
    };

    const closeBtn = modal.querySelector('#lf-welcome-close-btn');
    const okBtn = modal.querySelector('#lf-welcome-ok-btn');
    const boostyBtn = modal.querySelector('#lf-welcome-boosty-btn');
    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    if (okBtn) okBtn.addEventListener('click', closeModal);
    // «Мой Boosty» — обычная ссылка (откроется в новой вкладке), окно закроем следом.
    if (boostyBtn) boostyBtn.addEventListener('click', () => setTimeout(closeModal, 100));
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });

    setTimeout(() => modal.classList.add('lf-show'), 10);
  }


export {
  render,
  renderListContent,
  renderDetailContent,
  renderSettingsContent,
  renderAboutContent,
  renderGroup,
  renderChaptersList,
  createMangaRow,
  createSidebar,
  createTriggerButton,
  detectAndApplyTheme,
  showNotification,
  showWelcomeModal,
  debounceSave,
  clearTitleNovelty,
  moveTab,
  dragAndDropReorder,
  setSidebarDeps,
  cleanupHeaderObserver
};
