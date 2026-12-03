/* ==========================================================================
   SUNFALL — js/events.js
   Универсальная шина событий для слабосвязанного взаимодействия модулей
   ========================================================================== */

export const EVENT_TYPES = Object.freeze({
  // Жизненный цикл игры
  GAME_START: 'game:start',
  GAME_PAUSE: 'game:pause',
  GAME_RESUME: 'game:resume',
  GAME_SAVE: 'game:save',

  // Показатели и события игрового мира (для следующих этапов)
  PLAYER_TEMPERATURE: 'player:temperature',
  PLAYER_DAMAGE: 'player:damage',
  VEHICLE_TEMPERATURE: 'vehicle:temperature',
  VEHICLE_DAMAGE: 'vehicle:damage',
  BASE_TEMPERATURE: 'base:temperature',
  RESOURCE_CHANGED: 'resource:changed',
  MISSION_COMPLETED: 'mission:completed',
  SUN_ACTIVITY: 'sun:activity',
  SUN_STORM: 'sun:storm',
  DECISION_MADE: 'decision:made',
  ENDING_UNLOCKED: 'ending:unlocked',

  // Системные события ядра
  STATE_CHANGED: 'state:changed',
  LANGUAGE_CHANGED: 'language:changed',
  SETTINGS_CHANGED: 'settings:changed',
  STORAGE_LOADED: 'storage:loaded',
  STORAGE_SAVED: 'storage:saved',
  STORAGE_ERROR: 'storage:error',
  INPUT_ACTION: 'input:action',
  UI_SCREEN_CHANGED: 'ui:screenChanged',

  // События 3D-движка
  ENGINE_READY: 'engine:ready',
  ENGINE_QUALITY_CHANGED: 'engine:qualityChanged',
  ENGINE_RESIZED: 'engine:resized',
  ENGINE_CONTEXT_LOST: 'engine:contextLost',
  ENGINE_CONTEXT_RESTORED: 'engine:contextRestored',
  PERFORMANCE_SAMPLE: 'engine:performanceSample',
});

/**
 * Создаёт изолированный экземпляр шины событий.
 * @param {{ onError?: (eventName: string, error: unknown) => void }} [options={}]
 */
export function createEventBus(options = {}) {
  /** @type {Map<string, Set<Function>>} */
  const listeners = new Map();
  const errorHandler = typeof options.onError === 'function' ? options.onError : null;

  /**
   * Отписывает обработчик от указанного события.
   * @param {string} eventName
   * @param {Function} handler
   */
  function off(eventName, handler) {
    if (typeof eventName !== 'string' || typeof handler !== 'function') {
      return;
    }
    const bucket = listeners.get(eventName);
    if (!bucket) return;
    bucket.delete(handler);
    if (bucket.size === 0) {
      listeners.delete(eventName);
    }
  }

  /**
   * Подписывает обработчик на событие и возвращает функцию отписки.
   * @param {string} eventName
   * @param {Function} handler
   * @returns {() => void}
   */
  function on(eventName, handler) {
    if (typeof eventName !== 'string' || eventName.length === 0) {
      throw new TypeError('Event name must be a non-empty string.');
    }
    if (typeof handler !== 'function') {
      throw new TypeError('Event handler must be a function.');
    }

    let bucket = listeners.get(eventName);
    if (!bucket) {
      bucket = new Set();
      listeners.set(eventName, bucket);
    }
    bucket.add(handler);

    return () => off(eventName, handler);
  }

  /**
   * Подписывает обработчик на однократное срабатывание.
   * @param {string} eventName
   * @param {Function} handler
   * @returns {() => void}
   */
  function once(eventName, handler) {
    if (typeof handler !== 'function') {
      throw new TypeError('Event handler must be a function.');
    }

    const wrapper = (payload, meta) => {
      off(eventName, wrapper);
      handler(payload, meta);
    };

    return on(eventName, wrapper);
  }

  /**
   * Отправляет событие всем подписчикам с изолированной обработкой ошибок.
   * @param {string} eventName
   * @param {unknown} [payload]
   */
  function emit(eventName, payload) {
    if (typeof eventName !== 'string' || eventName.length === 0) {
      return;
    }
    const bucket = listeners.get(eventName);
    if (!bucket || bucket.size === 0) {
      return;
    }

    const snapshot = Array.from(bucket);
    const meta = { eventName, timestamp: Date.now() };

    for (const handler of snapshot) {
      try {
        handler(payload, meta);
      } catch (error) {
        if (errorHandler) {
          errorHandler(eventName, error);
        } else {
          console.error(`[SUNFALL:events] Error in handler for "${eventName}":`, error);
        }
      }
    }
  }

  /**
   * Очищает подписки для одного события или для всей шины.
   * @param {string} [eventName]
   */
  function clear(eventName) {
    if (typeof eventName === 'string') {
      listeners.delete(eventName);
      return;
    }
    listeners.clear();
  }

  /**
   * Возвращает количество активных подписчиков для события.
   * @param {string} eventName
   * @returns {number}
   */
  function listenerCount(eventName) {
    const bucket = listeners.get(eventName);
    return bucket ? bucket.size : 0;
  }

  return Object.freeze({
    on,
    once,
    off,
    emit,
    clear,
    listenerCount,
  });
}

export const eventBus = createEventBus();
