/* ==========================================================================
   SUNFALL — js/main.js
   Центральная точка запуска, оркестрация модулей и подготовка игрового цикла
   ========================================================================== */

import { audio } from './audio.js';
import { GAME_CONFIG } from './config.js';
import { engine } from './engine/engine.js';
import { EVENT_TYPES, eventBus } from './events.js';
import { input } from './input.js';
import { i18n } from './localization.js';
import { createDefaultSettingsState, gameState } from './state.js';
import { storage } from './storage.js';
import { ui } from './ui.js';
import { checkBrowserCapabilities } from './utils.js';

let isInitialized = false;
let isInitializing = false;
let tickHandler = null;
const lifecycleCleanup = [];

function startGameSession(loadSaved = false) {
  if (loadSaved) {
    const loaded = storage.loadGame();
    if (!loaded.ok) {
      ui.showNotification({
        severity: 'danger',
        titleKey: 'menu.main.continue',
        messageKey: 'errors.storageLoadFailed',
      });
      return false;
    }
    if (loaded.data) {
      gameState.replaceState(loaded.data);
    }
  } else {
    gameState.resetSessionState();
  }

  gameState.setMeta({
    isRunning: true,
    isPaused: false,
  });

  ui.closeMainMenu();
  ui.showScreen('game');
  input.syncControlModeAttributes();

  if (engine.isInitialized()) {
    engine.resize(true);
    engine.setPaused(false);
    engine.start();
  }

  eventBus.emit(EVENT_TYPES.GAME_START, { resumedFromSave: loadSaved });

  if (GAME_CONFIG.autosave.enabled) {
    storage.startAutosave(
      () => gameState.getState(),
      (result) => {
        if (result.ok) {
          eventBus.emit(EVENT_TYPES.STORAGE_SAVED, result);
        } else {
          eventBus.emit(EVENT_TYPES.STORAGE_ERROR, result);
        }
      }
    );
  }

  return true;
}

function pauseGameSession() {
  const meta = gameState.getSection('meta');
  if (!meta?.isRunning || meta.isPaused) return;

  if (engine.isInitialized()) {
    engine.setPaused(true);
  }

  ui.openPauseMenu();
  input.resetAllInput();
  input.syncControlModeAttributes();
  eventBus.emit(EVENT_TYPES.GAME_PAUSE, { reason: 'user' });

  if (GAME_CONFIG.autosave.saveOnPause) {
    storage.saveGame(gameState.getState(), { manual: false });
  }
}

function resumeGameSession() {
  const meta = gameState.getSection('meta');
  if (!meta?.isRunning) return;

  ui.closePauseMenu();
  input.syncControlModeAttributes();

  if (engine.isInitialized()) {
    engine.resize(true);
    engine.setPaused(false);
  }

  eventBus.emit(EVENT_TYPES.GAME_RESUME, {});
}

function returnToMainMenu() {
  storage.stopAutosave();
  input.resetAllInput();
  if (engine.isInitialized()) {
    engine.setPaused(true);
  }
  gameState.setMeta({
    isRunning: false,
    isPaused: false,
  });
  input.syncControlModeAttributes();
  ui.openMainMenu(storage.hasSave());
}

function handleSettingUpdate(key, value) {
  gameState.setSettings({ [key]: value });
  const updatedSettings = gameState.getSection('settings');

  if (key === 'language') {
    const appliedLang = i18n.setLanguage(value, { persist: true, updateDom: true });
    eventBus.emit(EVENT_TYPES.LANGUAGE_CHANGED, { language: appliedLang });
  }

  if (key === 'graphicsQuality' && engine.isInitialized()) {
    engine.setQuality(value);
  }

  audio.applySettings(updatedSettings);
  input.applySettings(updatedSettings);
  storage.saveSettings(updatedSettings);
  eventBus.emit(EVENT_TYPES.SETTINGS_CHANGED, { key, value, settings: updatedSettings });
}

function handleUiAction(action, payload) {
  switch (action) {
    case 'new-game':
      startGameSession(false);
      break;
    case 'continue-game':
    case 'retry-game':
      startGameSession(true);
      break;
    case 'resume-game':
      resumeGameSession();
      break;
    case 'open-settings':
      ui.openSettings();
      break;
    case 'close-settings':
      ui.closeSettings();
      break;
    case 'reset-settings': {
      const defaults = createDefaultSettingsState();
      gameState.setSettings(defaults);
      i18n.setLanguage(defaults.language, { persist: true, updateDom: true });
      if (engine.isInitialized()) {
        engine.setQuality(defaults.graphicsQuality);
      }
      audio.applySettings(defaults);
      input.applySettings(defaults);
      storage.saveSettings(defaults);
      ui.syncSettingsForm(defaults);
      ui.showNotification({
        severity: 'info',
        titleKey: 'notifications.settingsReset.title',
        messageKey: 'notifications.settingsReset.message',
      });
      break;
    }
    case 'open-missions':
      ui.openMissions();
      input.syncControlModeAttributes();
      break;
    case 'open-inventory':
      ui.openInventory();
      input.syncControlModeAttributes();
      break;
    case 'open-upgrades':
      ui.openUpgrades([]);
      input.syncControlModeAttributes();
      break;
    case 'close-missions':
    case 'close-inventory':
    case 'close-upgrades': {
      const meta = gameState.getSection('meta');
      if (meta?.isPaused) {
        ui.openPauseMenu();
      } else if (meta?.isRunning) {
        ui.showScreen('game');
        input.syncControlModeAttributes();
      } else {
        ui.openMainMenu(storage.hasSave());
      }
      break;
    }
    case 'save-game': {
      const result = storage.saveGame(gameState.getState(), { manual: true });
      if (result.ok) {
        eventBus.emit(EVENT_TYPES.GAME_SAVE, result);
        ui.showNotification({
          severity: 'success',
          titleKey: 'notifications.gameSaved.title',
          messageKey: 'notifications.gameSaved.message',
        });
      } else {
        eventBus.emit(EVENT_TYPES.STORAGE_ERROR, result);
        ui.showNotification({
          severity: 'danger',
          titleKey: 'menu.pause.save',
          messageKey: 'errors.storageSaveFailed',
        });
      }
      break;
    }
    case 'return-main-menu':
      returnToMainMenu();
      break;
    case 'setting-change':
      if (payload && typeof payload.key === 'string') {
        handleSettingUpdate(payload.key, payload.value);
      }
      break;
    default:
      eventBus.emit(EVENT_TYPES.INPUT_ACTION, { action, payload });
      break;
  }
}

function handleInputAction(action, payload) {
  const meta = gameState.getSection('meta');
  const currentScreen = meta?.currentScreen;

  if (action === 'pause') {
    if (currentScreen === 'game' && meta?.isRunning) {
      pauseGameSession();
    } else if (currentScreen === 'pause') {
      resumeGameSession();
    } else if (currentScreen === 'settings') {
      ui.closeSettings();
    } else if (currentScreen === 'missions' || currentScreen === 'inventory' || currentScreen === 'upgrades') {
      handleUiAction(`close-${currentScreen}`);
    }
    return;
  }

  if (currentScreen !== 'game' || !meta?.isRunning) {
    return;
  }

  if (action === 'inventory') {
    ui.openInventory();
    input.syncControlModeAttributes();
    return;
  }

  if (action === 'missions') {
    ui.openMissions();
    input.syncControlModeAttributes();
    return;
  }

  eventBus.emit(EVENT_TYPES.INPUT_ACTION, { action, payload });
}

function onEngineFrame(deltaSeconds, engineContext) {
  if (!isInitialized) return;

  const meta = gameState.getSection('meta');
  if (meta?.isRunning && !meta.isPaused && meta.currentScreen === 'game') {
    gameState.addPlayTime(deltaSeconds);
    if (typeof tickHandler === 'function') {
      try {
        tickHandler(deltaSeconds, input.getInputSnapshot(), engineContext);
      } catch (error) {
        console.error('[SUNFALL:loop] Tick error:', error);
      }
    }
  }
}

function registerLifecycleHandlers() {
  const onVisibilityChange = () => {
    const meta = gameState.getSection('meta');
    if (document.hidden) {
      input.resetAllInput();
      if (engine.isInitialized()) {
        engine.setPaused(true);
      }
      if (meta?.isRunning && !meta.isPaused && GAME_CONFIG.loop.pauseOnTabHidden) {
        pauseGameSession();
      } else if (meta?.isRunning && GAME_CONFIG.autosave.saveOnVisibilityHide) {
        storage.saveGame(gameState.getState(), { manual: false });
      }
    } else {
      input.syncControlModeAttributes();
      if (engine.isInitialized() && meta?.isRunning && !meta.isPaused && meta.currentScreen === 'game') {
        engine.setPaused(false);
      }
    }
  };

  const onWindowBlur = () => {
    input.resetAllInput();
    const meta = gameState.getSection('meta');
    if (meta?.isRunning && !meta.isPaused && GAME_CONFIG.loop.pauseOnWindowBlur) {
      pauseGameSession();
    }
  };

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('blur', onWindowBlur);

  lifecycleCleanup.push(() => {
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('blur', onWindowBlur);
  });
}

/**
 * Позволяет будущим игровым системам подключить обработчик кадра без изменения main.js.
 * @param {(deltaSeconds: number, inputSnapshot: unknown) => void | null} handler
 */
export function setGameLoopHandler(handler) {
  tickHandler = typeof handler === 'function' ? handler : null;
}

/**
 * Основная функция инициализации приложения SUNFALL (защищена от повторного запуска).
 */
export async function bootstrap() {
  if (isInitialized || isInitializing) {
    return { ok: true, alreadyInitialized: true };
  }
  isInitializing = true;

  try {
    // 1. Проверка возможностей браузера
    const capabilities = checkBrowserCapabilities();
    if (GAME_CONFIG.debug.enabled) {
      console.info('[SUNFALL] Capabilities:', capabilities);
    }

    // 2. Инициализация UI-базы для отображения статуса загрузки
    ui.init();
    ui.updateLoadingProgress(15, 'loading.status.init', 'loading');

    // 3. Проверка обязательных HTML-контейнеров
    const domCheck = ui.validateRequiredElements();
    if (!domCheck.valid) {
      const message = `Missing DOM elements: ${domCheck.missing.join(', ')}`;
      if (GAME_CONFIG.debug.strictDomValidation) {
        throw new Error(message);
      }
      console.warn(`[SUNFALL] ${message}`);
    }
    ui.updateLoadingProgress(35, 'loading.status.init', 'loading');

    // 4. Загрузка сохранённых настроек и инициализация локализации
    const storedSettingsResult = storage.loadSettings();
    const mergedSettings = {
      ...createDefaultSettingsState(),
      ...(storedSettingsResult.ok && storedSettingsResult.data ? storedSettingsResult.data : {}),
    };
    const activeLang = i18n.init(mergedSettings.language);
    mergedSettings.language = activeLang;
    gameState.setSettings(mergedSettings);
    ui.syncSettingsForm(mergedSettings);
    ui.updateLoadingProgress(55, 'loading.status.init', 'loading');

    // 5. Инициализация звуковой архитектуры
    audio.init(mergedSettings);
    ui.updateLoadingProgress(75, 'loading.status.init', 'loading');

    // 6. Инициализация 3D-движка Three.js
    if (capabilities.webgl) {
      try {
        engine.init({
          container: '#canvas-container',
          settings: mergedSettings,
          showTestRig: true,
        });
        engine.setFrameCallback(onEngineFrame);
        engine.setPaused(true);
      } catch (engineError) {
        console.error('[SUNFALL] 3D Engine initialization warning:', engineError);
      }
    } else {
      console.warn('[SUNFALL] WebGL is unavailable in this browser.');
    }
    ui.updateLoadingProgress(85, 'loading.status.init', 'loading');

    // 7. Инициализация системы ввода
    input.init({
      settings: mergedSettings,
      isGameplayActive: () => {
        const meta = gameState.getSection('meta');
        return Boolean(meta?.isRunning && !meta.isPaused && meta.currentScreen === 'game');
      },
    });
    ui.updateLoadingProgress(92, 'loading.status.init', 'loading');

    // 8. Связывание обработчиков интерфейса, ввода и жизненного цикла вкладки
    lifecycleCleanup.push(ui.onAction(handleUiAction));
    lifecycleCleanup.push(input.onAction(handleInputAction));
    registerLifecycleHandlers();

    isInitialized = true;
    isInitializing = false;

    // 9. Завершение инициализации и переход в главное меню
    ui.updateLoadingProgress(100, 'loading.status.ready', 'complete');
    ui.openMainMenu(storage.hasSave());

    return { ok: true, capabilities };
  } catch (error) {
    isInitializing = false;
    console.error('[SUNFALL] Initialization error:', error);
    ui.updateLoadingProgress(0, 'loading.status.error', 'error');
    return { ok: false, error };
  }
}

export function shutdown() {
  storage.stopAutosave();
  while (lifecycleCleanup.length > 0) {
    const dispose = lifecycleCleanup.pop();
    dispose();
  }
  if (engine.isInitialized()) {
    engine.dispose();
  }
  input.destroy();
  audio.destroy();
  ui.destroy();
  eventBus.clear();
  gameState.clearSubscribers();
  isInitialized = false;
  isInitializing = false;
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      bootstrap();
    }, { once: true });
  } else {
    bootstrap();
  }
}
