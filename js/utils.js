/* ==========================================================================
   SUNFALL — js/utils.js
   Безопасные вспомогательные функции для чисел, DOM, объектов и окружения
   ========================================================================== */

/**
 * Проверяет, является ли значение конечным числом.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Ограничивает числовое значение диапазоном [min, max].
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(value, min, max) {
  if (!isFiniteNumber(value)) return min;
  if (min > max) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * Проверяет, является ли значение непустой строкой.
 * @param {unknown} value
 * @returns {boolean}
 */
export function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Проверяет, является ли значение обычным объектом (не null и не массивом).
 * @param {unknown} value
 * @returns {boolean}
 */
export function isPlainObject(value) {
  return Object.prototype.toString.call(value) === '[object Object]';
}

/**
 * Генерирует уникальный строковый идентификатор.
 * @param {string} [prefix='id']
 * @returns {string}
 */
export function generateId(prefix = 'id') {
  const safePrefix = isNonEmptyString(prefix) ? prefix.trim() : 'id';
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${safePrefix}_${crypto.randomUUID()}`;
  }
  const timePart = Date.now().toString(36);
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `${safePrefix}_${timePart}_${randomPart}`;
}

/**
 * Безопасно форматирует число с учётом локали.
 * @param {number} value
 * @param {string} [locale='ru-RU']
 * @param {Intl.NumberFormatOptions} [options={}]
 * @returns {string}
 */
export function formatNumber(value, locale = 'ru-RU', options = {}) {
  const safeValue = isFiniteNumber(value) ? value : 0;
  try {
    return new Intl.NumberFormat(locale, options).format(safeValue);
  } catch {
    return String(safeValue);
  }
}

/**
 * Форматирует длительность в секундах в строку MM:SS или HH:MM:SS.
 * @param {number} totalSeconds
 * @returns {string}
 */
export function formatTime(totalSeconds) {
  if (!isFiniteNumber(totalSeconds) || totalSeconds < 0) {
    return '00:00';
  }
  const rounded = Math.floor(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;

  const pad = (n) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Проверяет, является ли узел DOM-элементом.
 * @param {unknown} node
 * @returns {boolean}
 */
export function isElement(node) {
  return typeof Element !== 'undefined' && node instanceof Element;
}

/**
 * Безопасно получает DOM-элемент по ID или CSS-селектору.
 * @param {string} selectorOrId
 * @param {Document|Element} [root=document]
 * @returns {Element|null}
 */
export function getElement(selectorOrId, root = document) {
  if (!isNonEmptyString(selectorOrId) || !root) {
    return null;
  }
  try {
    if (
      selectorOrId.startsWith('#') &&
      !/[\s.>~+\[:]/u.test(selectorOrId.slice(1)) &&
      typeof root.getElementById === 'function'
    ) {
      return root.getElementById(selectorOrId.slice(1));
    }
    if (typeof root.querySelector === 'function') {
      return root.querySelector(selectorOrId);
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Безопасно получает массив DOM-элементов по CSS-селектору.
 * @param {string} selector
 * @param {Document|Element} [root=document]
 * @returns {Element[]}
 */
export function getElements(selector, root = document) {
  if (!isNonEmptyString(selector) || !root || typeof root.querySelectorAll !== 'function') {
    return [];
  }
  try {
    return Array.from(root.querySelectorAll(selector));
  } catch {
    return [];
  }
}

/**
 * Проверяет существование DOM-элемента в документе.
 * @param {string|Element|null} target
 * @returns {boolean}
 */
export function elementExists(target) {
  if (isElement(target)) {
    return document.contains(target);
  }
  if (typeof target === 'string') {
    return getElement(target) !== null;
  }
  return false;
}

/**
 * Создаёт глубокую JSON-совместимую копию данных без DOM-ссылок и функций.
 * @template T
 * @param {T} value
 * @returns {T}
 */
export function deepClone(value) {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (isElement(value) || typeof Node !== 'undefined' && value instanceof Node) {
    return null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => deepClone(item));
  }
  if (value instanceof Date) {
    return new Date(value.getTime());
  }
  if (isPlainObject(value)) {
    const copy = {};
    for (const [key, entry] of Object.entries(value)) {
      if (typeof entry === 'function' || typeof entry === 'undefined' || typeof entry === 'symbol') {
        continue;
      }
      copy[key] = deepClone(entry);
    }
    return copy;
  }
  return null;
}

/**
 * Возвращает массив уникальных значений с сохранением порядка.
 * @template T
 * @param {T[]} list
 * @returns {T[]}
 */
export function uniqueArray(list) {
  if (!Array.isArray(list)) return [];
  return Array.from(new Set(list));
}

/**
 * Возвращает новый объект только с указанными ключами.
 * @param {Record<string, unknown>} source
 * @param {string[]} keys
 * @returns {Record<string, unknown>}
 */
export function pickKeys(source, keys) {
  if (!isPlainObject(source) || !Array.isArray(keys)) return {};
  const result = {};
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      result[key] = source[key];
    }
  }
  return result;
}

/**
 * Определяет, является ли текущее устройство мобильным или сенсорным.
 * @returns {boolean}
 */
export function isMobileDevice() {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false;
  }
  const hasCoarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const hasTouchPoints = (navigator.maxTouchPoints || 0) > 0;
  const uaMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent || ''
  );
  return hasCoarsePointer || (hasTouchPoints && uaMobile);
}

/**
 * Проверяет поддержку ключевых возможностей браузера для SUNFALL.
 * @returns {Record<string, boolean>}
 */
export function checkBrowserCapabilities() {
  const hasWindow = typeof window !== 'undefined';
  const hasDocument = typeof document !== 'undefined';

  let localStorageSupported = false;
  if (hasWindow) {
    try {
      const testKey = '__sunfall_cap_test__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      localStorageSupported = true;
    } catch {
      localStorageSupported = false;
    }
  }

  let webglSupported = false;
  if (hasDocument) {
    try {
      const canvas = document.createElement('canvas');
      webglSupported = Boolean(
        window.WebGLRenderingContext &&
          (canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl'))
      );
    } catch {
      webglSupported = false;
    }
  }

  const audioSupported =
    hasWindow && (typeof window.AudioContext === 'function' || typeof window.webkitAudioContext === 'function');

  const pointerEventsSupported = hasWindow && 'PointerEvent' in window;
  const fullscreenSupported =
    hasDocument &&
    Boolean(
      document.documentElement.requestFullscreen ||
        document.documentElement.webkitRequestFullscreen
    );

  return {
    localStorage: localStorageSupported,
    webgl: webglSupported,
    webAudio: audioSupported,
    pointerEvents: pointerEventsSupported,
    fullscreen: fullscreenSupported,
    touch: hasWindow && ('ontouchstart' in window || (navigator.maxTouchPoints || 0) > 0),
  };
}
