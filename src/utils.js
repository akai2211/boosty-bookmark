/* utils.js — Утилиты и константы Boosty Bookmark. */

import { t, getCurrentLang } from './locales.js';

// Внутренний build-маркер. Бампается при КАЖДОМ изменении кода расширения, чтобы
// в DevTools было видно, что загружена свежая версия (отдельно от версии манифеста).
// Должен совпадать со значением в page_script.js (LF_INTERNAL_BUILD).
const LF_INTERNAL_BUILD = '2026-12-12.13';

const BLOG_SLUG = 'lightfoxmanga';
const STORAGE_KEY = `lf_state_${BLOG_SLUG}`;
const WEBDAV_CONFIG_KEY = 'lf_webdav_config';
const WEBDAV_AUTO_SYNC_MIN_INTERVAL_MS = 60 * 1000;

// Черный список служебных тегов (будут отфильтрованы, чтобы оставить только названия произведений)
const TAGS_BLACKLIST = [
  'халява', 'новости', 'хайлайты', 'важное', 'инфо',
  'объявление', 'анонс', 'опрос', 'стрим', 'аудио',
  'важная новость', 'новости канала'
];

// Маппинг ключей вкладок и их человекочитаемых названий
const TAB_NAMES = {
  watching: t('tab_watching'),
  favorite: t('tab_favorite'),
  new: t('tab_new'),
  all: t('tab_all'),
  completed: t('tab_completed'),
  dropped: t('tab_dropped')
};

const BOOKMARK_SVG_PATH = 'M 928.33103,504.97241 c -4.19348,31.14209 -17.15967,62.73059 -25.57562,93 -20.00556,71.95325 -40.05237,143.91418 -59.57563,216 -9.03759,33.36951 -22.81817,67.80933 -27.84875,102 31.64606,3.99976 67.11499,0.92517 99.15509,0.41052 8.62061,-0.13843 17.21741,-0.41052 25.84491,-0.41052 2.8111,0 8.04181,-0.94824 10.35724,1.02771 3.18716,2.71997 -1.16272,13.48547 -1.93286,16.97229 -3.76038,17.0249 -7.94959,33.9554 -11.63428,51 -9.81061,45.38129 -19.96698,90.82299 -30.67438,135.99989 -5.82824,24.5906 -15.02759,51.7207 -16.11572,77 h 1 c 7.42847,-19.6268 22.79169,-39.1743 33.94983,-57 19.49951,-31.1512 38.26907,-62.7593 57.62577,-93.9999 C 1035.0622,962.79591 1082.9873,875.07763 1138.331,792.97241 H 997.33103 c 3.97597,-26.9209 17.05487,-55.16479 25.66657,-81 13.9656,-41.89685 27.0359,-84.10767 41,-126 8.8993,-26.69788 20.0413,-53.55396 26.3334,-81 h 88 c 38.6637,0 74.6827,-0.6571 99.8418,34 17.4697,24.06494 16.1582,50.74219 16.1582,79 v 112 479.99989 140 c 0,18.969 4.0719,43.3505 -9.213,59 -33.6935,39.6906 -74.3377,-10.3145 -98.787,-33.0895 -45.8551,-42.7148 -90.7083,-86.6412 -136,-129.9498 -26.2277,-25.0792 -50.1609,-51.5906 -89.99997,-42.4607 -27.67371,6.3419 -46.36359,31.6841 -66,50.4607 -40.21271,38.4519 -81.17474,76.2042 -121,115.0539 -21.70685,21.1751 -45.81311,55.4526 -79,53.9461 -41.8233,-1.8987 -36,-52.2362 -36,-80.9607 V 1074.9724 676.97241 c 0,-46.49805 -12.92981,-116.45947 27.00385,-150.56104 27.76306,-23.70837 58.68829,-21.43896 92.99615,-21.43896 z';

// Экранирование HTML-спецсимволов для безопасной вставки в шаблоны
function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Обфусцированный адрес USDT (TRC-20) для защиты от автозамен в коде
function getUsdtAddress() {
  const p7 = 'MVki';
  const p2 = 'BbQE';
  const p9 = 'cq';
  const p4 = 'DmhH';
  const p1 = 'TGsw';
  const p6 = 'hWiY';
  const p8 = 'njL6';
  const p3 = 'Fexf';
  const p5 = 'usXM';
  return p1 + p2 + p3 + p4 + p5 + p6 + p7 + p8 + p9;
}

// Проверка, жив ли контекст расширения (не был ли он перезагружен/обновлён)
function isExtensionContextValid() {
  try {
    return !!chrome.runtime && !!chrome.runtime.id;
  } catch (e) {
    return false;
  }
}

// Форматирование Unix-таймстампа (в секундах) в дату вида «5 мая 2024»
function formatDate(timestamp) {
  const date = new Date(timestamp * 1000);
  const monthStr = t('month_' + date.getMonth());
  return `${date.getDate()} ${monthStr} ${date.getFullYear()}`;
}

// Сравнение двух постов на эквивалентность (тайтл, лайк, уровень подписки, теги)
function arePostsEqual(p1, p2) {
  if (p1.title !== p2.title) return false;
  if (p1.isLiked !== p2.isLiked) return false;

  const sub1 = p1.subscriptionLevel;
  const sub2 = p2.subscriptionLevel;
  if ((sub1 && !sub2) || (!sub1 && sub2)) return false;
  if (sub1 && sub2 && sub1.id !== sub2.id) return false;

  if (p1.tags.length !== p2.tags.length) return false;
  const tags1 = p1.tags.map(t => t.id).sort();
  const tags2 = p2.tags.map(t => t.id).sort();
  for (let i = 0; i < tags1.length; i++) {
    if (tags1[i] !== tags2[i]) return false;
  }

  return true;
}

// Красивое форматирование секунд в ММ:СС или ЧЧ:ММ:СС
function formatSeconds(seconds) {
  if (isNaN(seconds) || seconds === null || seconds === undefined) return '0:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const formattedSecs = secs < 10 ? '0' + secs : secs;
  if (hrs > 0) {
    const formattedMins = mins < 10 ? '0' + mins : mins;
    return `${hrs}:${formattedMins}:${formattedSecs}`;
  }
  return `${mins}:${formattedSecs}`;
}

// Форматирование даты последней WebDAV-синхронизации с учётом языка интерфейса
function formatSyncDate(timestamp) {
  if (!timestamp) return t('settings_webdav_never_sync');
  const date = new Date(timestamp);
  const isEn = (typeof getCurrentLang === 'function' ? getCurrentLang() : 'ru') === 'en';
  const dateLocale = isEn ? 'en-US' : 'ru-RU';
  return date.toLocaleString(dateLocale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

// Бинарные данные <-> base64 для передачи тела WebDAV через chrome.runtime.sendMessage
// (сообщения сериализуются как JSON, ArrayBuffer не переживает пересылку). Base64-строка
// в разы компактнее массива байт-чисел по памяти и скорости сериализации. Кодируем
// чанками, чтобы не переполнить стек на String.fromCharCode при больших архивах.
function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

export {
  LF_INTERNAL_BUILD,
  BLOG_SLUG,
  STORAGE_KEY,
  WEBDAV_CONFIG_KEY,
  WEBDAV_AUTO_SYNC_MIN_INTERVAL_MS,
  TAGS_BLACKLIST,
  TAB_NAMES,
  BOOKMARK_SVG_PATH,
  escapeHtml,
  getUsdtAddress,
  isExtensionContextValid,
  formatDate,
  arePostsEqual,
  formatSeconds,
  formatSyncDate,
  arrayBufferToBase64,
  base64ToArrayBuffer
};
