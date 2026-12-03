/* ==========================================================================
   SUNFALL — js/state.js
   Единое централизованное состояние игры с защищённым изменением и подписками
   ========================================================================== */

import { GAME_CONFIG } from './config.js';
import { EVENT_TYPES, eventBus } from './events.js';
import { deepClone, isFiniteNumber, isNonEmptyString, isPlainObject } from './utils.js';

/**
 * Создаёт чистую структуру начального состояния настроек.
 * @returns {Record<string, unknown>}
 */
export function createDefaultSettingsState() {
  return {
    language: GAME_CONFIG.meta.defaultLanguage,
    graphicsQuality: GAME_CONFIG.graphics.defaultQuality,
    masterVolume: GAME_CONFIG.audio.defaultMasterVolume,
    musicVolume: GAME_CONFIG.audio.defaultMusicVolume,
    sfxVolume: GAME_CONFIG.audio.defaultSfxVolume,
    muted: GAME_CONFIG.audio.defaultMuted,
    cameraSensitivity: GAME_CONFIG.input.defaultCameraSensitivity,
    cameraInvertY: GAME_CONFIG.input.defaultCameraInvertY,
    fullscreen: GAME_CONFIG.input.defaultFullscreen,
    controlScheme: GAME_CONFIG.input.defaultControlScheme,
  };
}

/**
 * Создаёт чистую структуру начального состояния игры без фиктивных расчётов.
 * @returns {Record<string, unknown>}
 */
export function createInitialGameState() {
  return {
    meta: {
      isRunning: false,
      isPaused: false,
      currentScreen: 'loading',
      previousScreen: null,
      currentScene: 'orbit',
      language: GAME_CONFIG.meta.defaultLanguage,
      playTimeSeconds: 0,
    },
    player: {
      suitTemperature: 36.6,
      health: 100,
      stamina: 100,
      status: 'idle',
      activeEquipment: 'water-cannon',
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
    },
    lander: {
      hullTemperature: 22.0,
      cabinTemperature: 21.0,
      integrity: 100,
      fuel: 100,
      water: 100,
      energy: 100,
      systems: {
        cooling: 'nominal',
        thrusters: 'nominal',
        lifeSupport: 'nominal',
        shield: 'nominal',
      },
    },
    orbitalBase: {
      temperature: 20.0,
      energy: 100,
      systems: {
        reactor: 'nominal',
        thermalControl: 'nominal',
        docking: 'nominal',
        comms: 'nominal',
      },
      resources: {
        waterReserve: 0,
        fuelReserve: 0,
        coolant: 0,
        spareParts: 0,
      },
    },
    economy: {
      money: 0,
      resources: {},
      inventory: [],
      inventoryCapacity: 20,
      unlockedUpgrades: [],
      activeMissions: [],
      completedMissions: [],
      currentMissionId: null,
      storyStage: 0,
    },
    solar: {
      activityLevel: 'normal',
      activityValue: 0,
      stability: 100,
      nextEventTimer: null,
      coolingZones: {},
      activeHazards: [],
    },
    consequences: {
      decisions: [],
      mistakes: [],
      actionEffects: {},
      unlockedBranches: [],
      endingFlags: {},
    },
    settings: createDefaultSettingsState(),
  };
}

const VALID_SECTIONS = new Set([
  'meta',
  'player',
  'lander',
  'orbitalBase',
  'economy',
  'solar',
  'consequences',
  'settings',
]);

/**
 * Объединяет плоские и вложенные объекты состояния без добавления мусорных ключей.
 * @param {Record<string, unknown>} target
 * @param {Record<string, unknown>} patch
 * @returns {Record<string, unknown>}
 */
function mergeKnownFields(target, patch) {
  const next = deepClone(target);
  if (!isPlainObject(patch)) {
    return next;
  }

  for (const [key, value] of Object.entries(patch)) {
    if (!Object.prototype.hasOwnProperty.call(target, key)) {
      continue;
    }
    if (isPlainObject(target[key]) && isPlainObject(value)) {
      if (key === 'resources' || key === 'coolingZones' || key === 'actionEffects' || key === 'endingFlags') {
        next[key] = deepClone(value);
      } else {
        next[key] = mergeKnownFields(target[key], value);
      }
    } else if (Array.isArray(target[key]) && Array.isArray(value)) {
      next[key] = deepClone(value);
    } else if (typeof value !== 'function' && typeof value !== 'undefined') {
      next[key] = deepClone(value);
    }
  }

  return next;
}

/**
 * Создаёт управляемое хранилище состояния игры.
 * @param {{ bus?: ReturnType<import('./events.js').createEventBus> }} [options={}]
 */
export function createStateStore(options = {}) {
  const bus = options.bus || eventBus;
  let state = createInitialGameState();
  /** @type {Set<{ listener: Function, section: string|null }>} */
  const subscribers = new Set();

  function notify(changedSections) {
    const snapshot = deepClone(state);
    for (const entry of Array.from(subscribers)) {
      if (entry.section && !changedSections.includes(entry.section)) {
        continue;
      }
      try {
        entry.listener(snapshot, changedSections);
      } catch (error) {
        console.error('[SUNFALL:state] Subscriber error:', error);
      }
    }

    if (bus && typeof bus.emit === 'function') {
      bus.emit(EVENT_TYPES.STATE_CHANGED, {
        sections: changedSections,
        state: snapshot,
      });
    }
  }

  function updateSection(sectionName, patch) {
    if (!VALID_SECTIONS.has(sectionName) || !isPlainObject(patch)) {
      return false;
    }
    state[sectionName] = mergeKnownFields(state[sectionName], patch);
    notify([sectionName]);
    return true;
  }

  return Object.freeze({
    /**
     * Возвращает безопасную копию всего состояния.
     */
    getState() {
      return deepClone(state);
    },

    /**
     * Возвращает безопасную копию отдельной секции состояния.
     * @param {string} sectionName
     */
    getSection(sectionName) {
      if (!VALID_SECTIONS.has(sectionName)) {
        return null;
      }
      return deepClone(state[sectionName]);
    },

    /**
     * Подписывает модуль на изменения всего состояния или конкретной секции.
     * @param {(snapshot: Record<string, unknown>, changedSections: string[]) => void} listener
     * @param {string|null} [sectionName=null]
     * @returns {() => void}
     */
    subscribe(listener, sectionName = null) {
      if (typeof listener !== 'function') {
        throw new TypeError('State subscriber must be a function.');
      }
      const entry = {
        listener,
        section: isNonEmptyString(sectionName) && VALID_SECTIONS.has(sectionName) ? sectionName : null,
      };
      subscribers.add(entry);
      return () => {
        subscribers.delete(entry);
      };
    },

    setMeta(patch) {
      return updateSection('meta', patch);
    },

    setScreen(nextScreen) {
      if (!isNonEmptyString(nextScreen) || nextScreen === state.meta.currentScreen) {
        return false;
      }
      const prev = state.meta.currentScreen;
      state.meta.previousScreen = prev;
      state.meta.currentScreen = nextScreen;
      notify(['meta']);
      return true;
    },

    setPlayer(patch) {
      return updateSection('player', patch);
    },

    setLander(patch) {
      return updateSection('lander', patch);
    },

    setOrbitalBase(patch) {
      return updateSection('orbitalBase', patch);
    },

    setEconomy(patch) {
      return updateSection('economy', patch);
    },

    setSolar(patch) {
      return updateSection('solar', patch);
    },

    setConsequences(patch) {
      return updateSection('consequences', patch);
    },

    setSettings(patch) {
      const updated = updateSection('settings', patch);
      if (updated && isNonEmptyString(patch?.language) && patch.language !== state.meta.language) {
        state.meta.language = patch.language;
        notify(['meta', 'settings']);
      }
      return updated;
    },

    /**
     * Добавляет секунды игрового процесса.
     * @param {number} deltaSeconds
     */
    addPlayTime(deltaSeconds) {
      if (!isFiniteNumber(deltaSeconds) || deltaSeconds <= 0) {
        return false;
      }
      state.meta.playTimeSeconds += deltaSeconds;
      return true;
    },

    /**
     * Полностью восстанавливает состояние из проверенного сохранения.
     * @param {Record<string, unknown>} snapshot
     */
    replaceState(snapshot) {
      if (!isPlainObject(snapshot)) {
        return false;
      }
      const baseline = createInitialGameState();
      const changed = [];
      for (const section of VALID_SECTIONS) {
        if (isPlainObject(snapshot[section])) {
          baseline[section] = mergeKnownFields(baseline[section], snapshot[section]);
          changed.push(section);
        }
      }
      if (isNonEmptyString(baseline.settings?.language)) {
        baseline.meta.language = baseline.settings.language;
      }
      state = baseline;
      notify(changed.length > 0 ? changed : Array.from(VALID_SECTIONS));
      return true;
    },

    /**
     * Сбрасывает игровой прогресс для новой игры, сохраняя пользовательские настройки.
     */
    resetSessionState() {
      const preservedSettings = deepClone(state.settings);
      const preservedScreen = state.meta.currentScreen;
      const fresh = createInitialGameState();
      fresh.settings = preservedSettings;
      fresh.meta.language = preservedSettings.language;
      fresh.meta.currentScreen = preservedScreen;
      state = fresh;
      notify(Array.from(VALID_SECTIONS));
    },

    /**
     * Очищает всех подписчиков состояния.
     */
    clearSubscribers() {
      subscribers.clear();
    },
  });
}

export const gameState = createStateStore({ bus: eventBus });
