/**
 * Страница выдачи host-permission для произвольного WebDAV-сервера.
 * Открывается из background компактным popup-окном (chrome.windows.create,
 * фолбэк — вкладка) при ручном синке, если права на origin ещё нет.
 * chrome.permissions.request доступен здесь (контекст страницы расширения) и
 * срабатывает по клику (user gesture) — из content-скрипта это сделать нельзя.
 * После выдачи окно само закрывается. См. background.js
 * (OPEN_WEBDAV_PERMISSION_PAGE) и src/sync.js.
 */
(() => {
  const params = new URLSearchParams(location.search);
  const origin = params.get('origin') || '';
  const lang = (params.get('lang') || 'ru').toLowerCase().startsWith('en') ? 'en' : 'ru';

  const STRINGS = {
    ru: {
      pageTitle: 'Доступ к WebDAV-серверу',
      desc: 'На выбранный сервер будут передаваться посты, прогресс, заметки и настройки, а для входа — логин и код доступа. Архив не шифруется расширением. После синхронизации может включиться автоматическое обновление копии:',
      grant: 'Выдать доступ',
      noOrigin: 'Адрес сервера не указан. Откройте настройки расширения и попробуйте снова.',
      granted: 'Доступ выдан. Окно закроется само — вернитесь на Boosty и снова нажмите «Обновить».',
      denied: 'Доступ не выдан. Нажмите «Выдать доступ» и подтвердите запрос в браузере.',
      hostNext: 'Согласие получено. Нажмите «Выдать доступ» ещё раз, чтобы разрешить доступ к серверу.',
      error: 'Не удалось запросить доступ: '
    },
    en: {
      pageTitle: 'WebDAV server access',
      desc: 'Posts, progress, notes and settings will be sent to your chosen server, along with your username and access code for authentication. The backup is not encrypted by the extension. Automatic synchronization may be enabled after syncing:',
      grant: 'Grant access',
      noOrigin: 'The server address is missing. Open the extension settings and try again.',
      granted: 'Access granted. This window will close automatically — return to Boosty and click “Update” again.',
      denied: 'Access was not granted. Click “Grant access” and confirm the browser prompt.',
      hostNext: 'Consent granted. Click “Grant access” again to allow access to the server.',
      error: 'Failed to request access: '
    }
  };

  const s = STRINGS[lang];
  document.documentElement.lang = lang;
  document.title = 'Boosty Bookmark — ' + s.pageTitle;

  const titleEl = document.getElementById('title');
  const descEl = document.getElementById('desc');
  const hostEl = document.getElementById('host');
  const btn = document.getElementById('grant-btn');
  const statusEl = document.getElementById('status');

  titleEl.textContent = s.pageTitle;
  descEl.textContent = s.desc;
  btn.textContent = s.grant;
  hostEl.textContent = origin.replace(/\/\*$/, '') || '—';

  function setStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.className = 'status' + (kind ? ' ' + kind : '');
  }

  if (!origin) {
    btn.disabled = true;
    setStatus(s.noOrigin, 'err');
    return;
  }

  const gecko = chrome.runtime.getManifest().browser_specific_settings?.gecko;
  const categories = gecko?.data_collection_permissions?.optional || [];
  let needData = !!gecko;
  let needHost = true;

  async function refreshPermissions() {
    btn.disabled = true;
    try {
      if (gecko) {
        const all = await browser.permissions.getAll();
        if (!Array.isArray(all.data_collection)) throw new Error('Firefox data consent is unavailable');
        needData = !categories.every(x => all.data_collection.includes(x));
      }
      needHost = !(await new Promise(resolve => chrome.permissions.contains({ origins: [origin] }, resolve)));
      if (!needData && !needHost) {
        setStatus(s.granted, 'ok');
        setTimeout(() => window.close(), 1500);
      } else {
        if (!needData && needHost && gecko) setStatus(s.hostNext, '');
        btn.disabled = false;
      }
    } catch (error) {
      setStatus(s.error + error.message, 'err');
    }
  }

  btn.addEventListener('click', () => {
    // Вызов request должен происходить непосредственно в обработчике клика.
    if (needData) {
      browser.permissions.request({ data_collection: categories }).then(granted => {
        if (granted) refreshPermissions();
        else setStatus(s.denied, 'err');
      }).catch(error => setStatus(s.error + error.message, 'err'));
    } else if (needHost) {
      chrome.permissions.request({ origins: [origin] }, granted => {
        if (chrome.runtime.lastError) setStatus(s.error + chrome.runtime.lastError.message, 'err');
        else if (granted) refreshPermissions();
        else setStatus(s.denied, 'err');
      });
    }
  });
  refreshPermissions();
})();
