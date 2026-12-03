/* ==========================================================================
   SUNFALL — js/storage.js
   Локальное сохранение прогресса и настроек в localStorage с миграциями
   ========================================================================== */

import { GAME_CONFIG } from './config.js';
import { deepClone, isFiniteNumber, isNonEmptyString, isPlainObject } from './utils.js';

const REQUIRED_SAVE_SECTIONS = Object.freeze([
  'meta',
  'player',
  'lander',
  'orbitalBase',
  'economy',
  'solar',
  'consequences',
]);

/**
 * Создаёт менеджер локального хранилища.
 */
export function createStorageManager() {
  /** @type {Map<number, (data: Record<string, unknown>) => Record<string, unknown>>} */
  const migrations = new Map();
  let autosaveTimerId = null;

  function isStorageAvailable() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return false;
      }
      const probe = '__sunfall_storage_probe__';
      window.localStorage.setItem(probe, '1');
      window.localStorage.removeItem(probe);
      return true;
    } catch {
      return false;
    }
  }

  function safeReadJson(key) {
    if (!isStorageAvailable()) {
      return { ok: false, error: 'Storage unavailable', data: null };
    }
    try {
      const raw = window.localStorage.getItem(key);
      if (raw === null) {
        return { ok: true, data: null };
      }
      const parsed = JSON.parse(raw);
      return { ok: true, data: parsed };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Failed to parse JSON',
        data: null,
      };
    }
  }

  function safeWriteJson(key, value) {
    if (!isStorageAvailable()) {
      return { ok: false, error: 'Storage unavailable' };
    }
    try {
      const serialized = JSON.stringify(value);
      window.localStorage.setItem(key, serialized);
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Failed to write storage',
      };
    }
  }

  function registerMigration(fromVersion, migrator) {
    if (!isFiniteNumber(fromVersion) || typeof migrator !== 'function') {
      return false;
    }
    migrations.set(fromVersion, migrator);
    return true;
  }

  function migrateSaveEnvelope(envelope) {
    let current = deepClone(envelope);
    if (!isPlainObject(current)) {
      return null;
    }

    let version = isFiniteNumber(current.version) ? current.version : 0;
    const targetVersion = GAME_CONFIG.storage.saveFormatVersion;

    let guard = 0;
    while (version < targetVersion && guard < 20) {
      const migrator = migrations.get(version);
      if (!migrator) {
        break;
      }
      current = migrator(current);
      if (!isPlainObject(current)) {
        return null;
      }
      version = isFiniteNumber(current.version) ? current.version : version + 1;
      guard += 1;
    }

    return current;
  }

  function validateSaveData(payload) {
    if (!isPlainObject(payload)) {
      return false;
    }
    for (const section of REQUIRED_SAVE_SECTIONS) {
      if (!isPlainObject(payload[section])) {
        return false;
      }
    }
    return true;
  }

  function buildSerializableSnapshot(stateSnapshot, options = {}) {
    const clean = deepClone(stateSnapshot);
    if (!isPlainObject(clean)) {
      return null;
    }

    const sanitizedMeta = isPlainObject(clean.meta) ? { ...clean.meta } : {};
    // Временные состояния экрана и паузы не переносятся как активные при загрузке
    sanitizedMeta.isPaused = false;

    const payload = {
      meta: sanitizedMeta,
      player: clean.player,
      lander: clean.lander,
      orbitalBase: clean.orbitalBase,
      economy: clean.economy,
      solar: clean.solar,
      consequences: clean.consequences,
      settings: clean.settings,
    };

    return {
      version: GAME_CONFIG.storage.saveFormatVersion,
      appVersion: GAME_CONFIG.meta.version,
      savedAt: Date.now(),
      saveType: options.manual ? 'manual' : 'auto',
      data: payload,
    };
  }

  function hasSave() {
    const read = safeReadJson(GAME_CONFIG.storage.saveKey);
    if (!read.ok || !isPlainObject(read.data)) {
      return false;
    }
    const envelope = migrateSaveEnvelope(read.data);
    return Boolean(envelope && validateSaveData(envelope.data));
  }

  function saveGame(stateSnapshot, options = {}) {
    const envelope = buildSerializableSnapshot(stateSnapshot, options);
    if (!envelope || !validateSaveData(envelope.data)) {
      return { ok: false, error: 'Invalid state snapshot' };
    }
    const writeResult = safeWriteJson(GAME_CONFIG.storage.saveKey, envelope);
    if (!writeResult.ok) {
      if (GAME_CONFIG.debug.logStorageWarnings) {
        console.warn('[SUNFALL:storage] Save failed:', writeResult.error);
      }
      return writeResult;
    }
    return {
      ok: true,
      savedAt: envelope.savedAt,
      saveType: envelope.saveType,
    };
  }

  function createNewSave(initialState) {
    return saveGame(initialState, { manual: true });
  }

  function loadGame() {
    const read = safeReadJson(GAME_CONFIG.storage.saveKey);
    if (!read.ok) {
      return { ok: false, error: read.error, data: null };
    }
    if (read.data === null) {
      return { ok: true, data: null };
    }

    const migrated = migrateSaveEnvelope(read.data);
    if (!migrated || !validateSaveData(migrated.data)) {
      if (GAME_CONFIG.debug.logStorageWarnings) {
        console.warn('[SUNFALL:storage] Corrupted or incompatible save data.');
      }
      return { ok: false, error: 'Corrupted save data', data: null };
    }

    return {
      ok: true,
      data: deepClone(migrated.data),
      meta: {
        version: migrated.version,
        savedAt: migrated.savedAt,
        saveType: migrated.saveType,
      },
    };
  }

  function deleteSave() {
    if (!isStorageAvailable()) {
      return { ok: false, error: 'Storage unavailable' };
    }
    try {
      window.localStorage.removeItem(GAME_CONFIG.storage.saveKey);
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Failed to remove save',
      };
    }
  }

  function saveSettings(settingsSnapshot) {
    if (!isPlainObject(settingsSnapshot)) {
      return { ok: false, error: 'Invalid settings object' };
    }
    const clean = deepClone(settingsSnapshot);
    if (isNonEmptyString(clean.language)) {
      try {
        if (isStorageAvailable()) {
          window.localStorage.setItem(GAME_CONFIG.storage.languageKey, clean.language);
        }
      } catch {
        // Ошибка записи языка не должна ломать сохранение остальных настроек
      }
    }
    return safeWriteJson(GAME_CONFIG.storage.settingsKey, {
      version: GAME_CONFIG.storage.saveFormatVersion,
      settings: clean,
    });
  }

  function loadSettings() {
    const read = safeReadJson(GAME_CONFIG.storage.settingsKey);
    if (!read.ok) {
      return { ok: false, error: read.error, data: null };
    }
    if (!isPlainObject(read.data) || !isPlainObject(read.data.settings)) {
      return { ok: true, data: null };
    }
    return {
      ok: true,
      data: deepClone(read.data.settings),
    };
  }

  function startAutosave(getStateFn, onSaved) {
    stopAutosave();
    if (!GAME_CONFIG.autosave.enabled || typeof getStateFn !== 'function') {
      return false;
    }

    autosaveTimerId = window.setInterval(() => {
      const snapshot = getStateFn();
      if (!snapshot || !snapshot.meta?.isRunning) {
        return;
      }
      const result = saveGame(snapshot, { manual: false });
      if (typeof onSaved === 'function') {
        onSaved(result);
      }
    }, GAME_CONFIG.autosave.intervalMs);

    return true;
  }

  function stopAutosave() {
    if (autosaveTimerId !== null) {
      window.clearInterval(autosaveTimerId);
      autosaveTimerId = null;
    }
  }

  return Object.freeze({
    isStorageAvailable,
    hasSave,
    createNewSave,
    saveGame,
    loadGame,
    deleteSave,
    saveSettings,
    loadSettings,
    registerMigration,
    validateSaveData,
    startAutosave,
    stopAutosave,
  });
}

export const storage = createStorageManager();
