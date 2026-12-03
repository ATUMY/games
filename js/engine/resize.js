/* ==========================================================================
   SUNFALL — js/engine/resize.js
   Отслеживание размеров viewport и контейнера (#canvas-container)
   для портретного режима (9:16), горизонтального режима и смены ориентации
   ========================================================================== */

import { isElement, isFiniteNumber } from '../utils.js';

/**
 * Создаёт менеджер адаптации размеров 3D-канваса без принудительной блокировки ориентации.
 */
export function createResizeManager() {
  /** @type {HTMLElement | null} */
  let containerEl = null;
  /** @type {(dims: { width: number, height: number, aspect: number, orientation: 'portrait' | 'landscape' }) => void} */
  let resizeCallback = null;
  /** @type {ResizeObserver | null} */
  let resizeObserver = null;
  let rafPendingId = null;

  let lastWidth = 0;
  let lastHeight = 0;
  let initialized = false;
  const cleanupListeners = [];

  function measureContainer() {
    if (!containerEl) {
      return { width: 0, height: 0 };
    }
    let width = containerEl.clientWidth;
    let height = containerEl.clientHeight;

    if ((!width || !height) && typeof containerEl.getBoundingClientRect === 'function') {
      const rect = containerEl.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
    }

    return {
      width: isFiniteNumber(width) ? Math.floor(width) : 0,
      height: isFiniteNumber(height) ? Math.floor(height) : 0,
    };
  }

  function applyCurrentSize(force = false) {
    if (!initialized || !containerEl) return null;
    const { width, height } = measureContainer();

    // Если контейнер скрыт (например, #game-container[hidden]), не сбрасываем валидные размеры
    if (width <= 0 || height <= 0) {
      return null;
    }

    if (!force && width === lastWidth && height === lastHeight) {
      return {
        width,
        height,
        aspect: width / height,
        orientation: width >= height ? 'landscape' : 'portrait',
      };
    }

    lastWidth = width;
    lastHeight = height;

    const dims = {
      width,
      height,
      aspect: width / height,
      orientation: width >= height ? 'landscape' : 'portrait',
    };

    if (typeof resizeCallback === 'function') {
      resizeCallback(dims);
    }

    return dims;
  }

  function scheduleResize() {
    if (!initialized || rafPendingId !== null || typeof window === 'undefined') return;
    rafPendingId = window.requestAnimationFrame(() => {
      rafPendingId = null;
      applyCurrentSize(false);
    });
  }

  function init({ container, onResize }) {
    if (!isElement(container)) {
      throw new TypeError('[SUNFALL:resize] Container DOM element is required.');
    }
    if (initialized) {
      dispose();
    }

    containerEl = container;
    resizeCallback = typeof onResize === 'function' ? onResize : null;
    initialized = true;

    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(() => {
        scheduleResize();
      });
      resizeObserver.observe(containerEl);
    }

    if (typeof window !== 'undefined') {
      const onWinResize = () => scheduleResize();
      window.addEventListener('resize', onWinResize);
      window.addEventListener('orientationchange', onWinResize);
      cleanupListeners.push(() => {
        window.removeEventListener('resize', onWinResize);
        window.removeEventListener('orientationchange', onWinResize);
      });

      if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
        window.visualViewport.addEventListener('resize', onWinResize);
        cleanupListeners.push(() => {
          window.visualViewport?.removeEventListener('resize', onWinResize);
        });
      }
    }

    return applyCurrentSize(true);
  }

  function triggerResize(force = true) {
    return applyCurrentSize(force);
  }

  function getDimensions() {
    const measured = measureContainer();
    const width = measured.width > 0 ? measured.width : lastWidth || 360;
    const height = measured.height > 0 ? measured.height : lastHeight || 640;
    return {
      width,
      height,
      aspect: width / height,
      orientation: width >= height ? 'landscape' : 'portrait',
    };
  }

  function dispose() {
    if (rafPendingId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafPendingId);
      rafPendingId = null;
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    while (cleanupListeners.length > 0) {
      const cleanup = cleanupListeners.pop();
      cleanup();
    }
    containerEl = null;
    resizeCallback = null;
    lastWidth = 0;
    lastHeight = 0;
    initialized = false;
  }

  return Object.freeze({
    init,
    triggerResize,
    getDimensions,
    dispose,
  });
}
