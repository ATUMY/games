/* ==========================================================================
   SUNFALL — js/localization.js
   Двуязычная система локализации (ru / en) с безопасным обновлением DOM
   ========================================================================== */

import { GAME_CONFIG } from './config.js';
import { getElements, isNonEmptyString, isPlainObject } from './utils.js';

const TRANSLATIONS = {
  ru: {
    // Метаданные и брендинг
    'meta.title': 'SUNFALL',
    'meta.description':
      'Браузерная 3D-игра SUNFALL о выживании, охлаждении систем и исследовании в условиях экстремальной солнечной активности.',
    'app.title': 'SUNFALL',
    'app.subtitle': 'Орбитальная миссия выживания',
    'a11y.canvas': 'Трёхмерная игровая сцена SUNFALL',

    // Загрузка
    'loading.status.init': 'Инициализация систем...',
    'loading.status.ready': 'Системы готовы к запуску',
    'loading.status.error': 'Ошибка инициализации систем',

    // Главные меню
    'menu.main.aria': 'Главное меню',
    'menu.main.continue': 'Продолжить',
    'menu.main.newGame': 'Новая игра',
    'menu.main.settings': 'Настройки',

    // Пауза
    'menu.pause.title': 'Пауза',
    'menu.pause.aria': 'Меню паузы',
    'menu.pause.resume': 'Продолжить',
    'menu.pause.missions': 'Задания',
    'menu.pause.inventory': 'Инвентарь',
    'menu.pause.upgrades': 'Улучшения',
    'menu.pause.settings': 'Настройки',
    'menu.pause.save': 'Сохранить игру',
    'menu.pause.mainMenu': 'Главное меню',

    // Настройки
    'menu.settings.title': 'Настройки',
    'menu.settings.language': 'Язык',
    'menu.settings.graphics': 'Качество графики',
    'menu.settings.graphics.low': 'Низкое',
    'menu.settings.graphics.medium': 'Среднее',
    'menu.settings.graphics.high': 'Высокое',
    'menu.settings.graphics.ultra': 'Ультра',
    'menu.settings.sfxVolume': 'Громкость звука',
    'menu.settings.musicVolume': 'Громкость музыки',
    'menu.settings.cameraSensitivity': 'Чувствительность камеры',
    'menu.settings.cameraInvert': 'Инверсия камеры',
    'menu.settings.fullscreen': 'Полноэкранный режим',
    'menu.settings.controlScheme': 'Управление',
    'menu.settings.controlScheme.auto': 'Авто',
    'menu.settings.controlScheme.touch': 'Сенсорное',
    'menu.settings.controlScheme.desktop': 'Клавиатура и мышь',
    'menu.settings.reset': 'Сбросить',
    'menu.settings.back': 'Назад',

    // HUD, температуры и ресурсы
    'hud.aria': 'Игровые показатели',
    'hud.solarActivity': 'Солнечная активность',
    'hud.solarCalm': 'Стабильно',
    'hud.money': 'Баланс',
    'hud.btn.missions': 'Задания',
    'hud.btn.missionsAria': 'Открыть список заданий',
    'hud.btn.inventory': 'Инвентарь',
    'hud.btn.inventoryAria': 'Открыть инвентарь',
    'hud.btn.upgrades': 'Улучшения',
    'hud.btn.upgradesAria': 'Открыть улучшения',
    'hud.suitTemp': 'Скафандр',
    'hud.landerTemp': 'Модуль',
    'hud.orbitTemp': 'База',
    'hud.water': 'Вода',
    'hud.fuel': 'Топливо',
    'hud.energy': 'Энергия',
    'hud.shipHull': 'Корабль',
    'hud.currentMission': 'Текущее задание',
    'hud.missionNone': 'Нет активных заданий',

    // Подсказки взаимодействия
    'interaction.prompt': 'Взаимодействовать',

    // Диалоги
    'dialogue.skip': 'Пропустить',
    'dialogue.continue': 'Далее',

    // Игровые кнопки и управление
    'controls.touch.aria': 'Мобильное управление',
    'controls.touch.pause': 'Пауза',
    'controls.touch.pauseAria': 'Поставить игру на паузу',
    'controls.touch.joystickAria': 'Виртуальный джойстик движения',
    'controls.touch.cameraAria': 'Область управления камерой',
    'controls.touch.waterCannon': 'Водяная пушка',
    'controls.touch.interact': 'Взаимодействие',
    'controls.touch.objectInteract': 'Объект',
    'controls.touch.switchEquipment': 'Снаряжение',
    'controls.desktop.aria': 'Управление на ПК',
    'controls.desktop.lockPointer': 'Нажмите на экран для управления камерой',
    'controls.desktop.move': 'Движение',
    'controls.desktop.waterCannon': 'Водяная пушка',
    'controls.desktop.interact': 'Взаимодействие',
    'controls.desktop.objectInteract': 'Объект',
    'controls.desktop.switchEquipment': 'Снаряжение',
    'controls.desktop.inventory': 'Инвентарь',
    'controls.desktop.missions': 'Задания',
    'controls.desktop.pause': 'Пауза',

    // Меню улучшений
    'menu.upgrades.title': 'Улучшения',
    'menu.upgrades.categoriesAria': 'Категории улучшений',
    'menu.upgrades.category.suit': 'Скафандр',
    'menu.upgrades.category.cannon': 'Водяная пушка',
    'menu.upgrades.category.lander': 'Посадочный модуль',
    'menu.upgrades.category.ship': 'Корабль',
    'menu.upgrades.empty': 'Улучшения пока недоступны',
    'menu.upgrades.close': 'Закрыть',
    'upgrade.buy': 'Улучшить',

    // Меню заданий
    'menu.missions.title': 'Задания',
    'menu.missions.tabsAria': 'Фильтр заданий',
    'menu.missions.active': 'Активные',
    'menu.missions.completed': 'Завершённые',
    'menu.missions.empty': 'Список заданий пуст',
    'menu.missions.close': 'Закрыть',

    // Меню инвентаря
    'menu.inventory.title': 'Инвентарь',
    'menu.inventory.capacity': 'Вместимость',
    'menu.inventory.empty': 'Инвентарь пуст',
    'menu.inventory.close': 'Закрыть',

    // Уведомления
    'notifications.aria': 'Уведомления',
    'notifications.gameSaved.title': 'Сохранение',
    'notifications.gameSaved.message': 'Прогресс сохранён локально.',
    'notifications.settingsReset.title': 'Настройки',
    'notifications.settingsReset.message': 'Восстановлены стандартные параметры.',

    // Ошибки
    'errors.storageSaveFailed': 'Не удалось сохранить данные в локальное хранилище.',
    'errors.storageLoadFailed': 'Не удалось загрузить сохранение. Данные повреждены.',
    'errors.fullscreenUnavailable': 'Полноэкранный режим недоступен в текущем браузере.',
    'errors.initFailed': 'Сбой при инициализации игровых модулей.',

    // Солнечные события
    'solar.level.normal': 'Стабильно',
    'solar.level.elevated': 'Повышена',
    'solar.level.flare': 'Вспышка',
    'solar.level.storm': 'Солнечный шторм',

    // Предметы, улучшения, сюжетные сообщения (базовые заготовки категорий)
    'items.category.coolant': 'Хладагент',
    'items.category.fuel': 'Топливная ячейка',
    'items.category.repair': 'Ремкомплект',
    'upgrades.status.unlocked': 'Установлено',
    'upgrades.status.locked': 'Недоступно',
    'story.missionBriefing': 'Ожидайте инструкций с орбитальной станции.',

    // Экраны завершения и концовки
    'screen.gameOver.title': 'Миссия провалена',
    'screen.gameOver.reasonDefault': 'Критическое повреждение систем жизнеобеспечения.',
    'screen.gameOver.retry': 'Попробовать снова',
    'screen.gameOver.mainMenu': 'Главное меню',
    'screen.ending.title': 'Миссия завершена',
    'screen.ending.summaryDefault': 'Итоги экспедиции сформированы.',
    'screen.ending.newGame': 'Начать заново',
    'screen.ending.mainMenu': 'Главное меню',
  },

  en: {
    // Metadata & branding
    'meta.title': 'SUNFALL',
    'meta.description':
      'SUNFALL is a browser 3D survival game about cooling critical systems and exploring under extreme solar activity.',
    'app.title': 'SUNFALL',
    'app.subtitle': 'Orbital Survival Mission',
    'a11y.canvas': 'SUNFALL 3D game viewport',

    // Loading
    'loading.status.init': 'Initializing systems...',
    'loading.status.ready': 'Systems ready for launch',
    'loading.status.error': 'System initialization failed',

    // Main menu
    'menu.main.aria': 'Main menu',
    'menu.main.continue': 'Continue',
    'menu.main.newGame': 'New Game',
    'menu.main.settings': 'Settings',

    // Pause menu
    'menu.pause.title': 'Paused',
    'menu.pause.aria': 'Pause menu',
    'menu.pause.resume': 'Resume',
    'menu.pause.missions': 'Missions',
    'menu.pause.inventory': 'Inventory',
    'menu.pause.upgrades': 'Upgrades',
    'menu.pause.settings': 'Settings',
    'menu.pause.save': 'Save Game',
    'menu.pause.mainMenu': 'Main Menu',

    // Settings
    'menu.settings.title': 'Settings',
    'menu.settings.language': 'Language',
    'menu.settings.graphics': 'Graphics Quality',
    'menu.settings.graphics.low': 'Low',
    'menu.settings.graphics.medium': 'Medium',
    'menu.settings.graphics.high': 'High',
    'menu.settings.graphics.ultra': 'Ultra',
    'menu.settings.sfxVolume': 'SFX Volume',
    'menu.settings.musicVolume': 'Music Volume',
    'menu.settings.cameraSensitivity': 'Camera Sensitivity',
    'menu.settings.cameraInvert': 'Invert Camera',
    'menu.settings.fullscreen': 'Fullscreen Mode',
    'menu.settings.controlScheme': 'Controls',
    'menu.settings.controlScheme.auto': 'Auto',
    'menu.settings.controlScheme.touch': 'Touch',
    'menu.settings.controlScheme.desktop': 'Keyboard & Mouse',
    'menu.settings.reset': 'Reset',
    'menu.settings.back': 'Back',

    // HUD, temperatures & resources
    'hud.aria': 'Game status HUD',
    'hud.solarActivity': 'Solar Activity',
    'hud.solarCalm': 'Stable',
    'hud.money': 'Credits',
    'hud.btn.missions': 'Missions',
    'hud.btn.missionsAria': 'Open missions',
    'hud.btn.inventory': 'Inventory',
    'hud.btn.inventoryAria': 'Open inventory',
    'hud.btn.upgrades': 'Upgrades',
    'hud.btn.upgradesAria': 'Open upgrades',
    'hud.suitTemp': 'Suit',
    'hud.landerTemp': 'Lander',
    'hud.orbitTemp': 'Station',
    'hud.water': 'Water',
    'hud.fuel': 'Fuel',
    'hud.energy': 'Energy',
    'hud.shipHull': 'Hull',
    'hud.currentMission': 'Current Mission',
    'hud.missionNone': 'No active missions',

    // Interaction hint
    'interaction.prompt': 'Interact',

    // Dialogues
    'dialogue.skip': 'Skip',
    'dialogue.continue': 'Continue',

    // Controls
    'controls.touch.aria': 'Touch controls',
    'controls.touch.pause': 'Pause',
    'controls.touch.pauseAria': 'Pause game',
    'controls.touch.joystickAria': 'Virtual movement joystick',
    'controls.touch.cameraAria': 'Camera touch area',
    'controls.touch.waterCannon': 'Water Cannon',
    'controls.touch.interact': 'Interact',
    'controls.touch.objectInteract': 'Object',
    'controls.touch.switchEquipment': 'Gear',
    'controls.desktop.aria': 'Desktop controls',
    'controls.desktop.lockPointer': 'Click viewport to control camera',
    'controls.desktop.move': 'Move',
    'controls.desktop.waterCannon': 'Water Cannon',
    'controls.desktop.interact': 'Interact',
    'controls.desktop.objectInteract': 'Object',
    'controls.desktop.switchEquipment': 'Switch Gear',
    'controls.desktop.inventory': 'Inventory',
    'controls.desktop.missions': 'Missions',
    'controls.desktop.pause': 'Pause',

    // Upgrades
    'menu.upgrades.title': 'Upgrades',
    'menu.upgrades.categoriesAria': 'Upgrade categories',
    'menu.upgrades.category.suit': 'Suit',
    'menu.upgrades.category.cannon': 'Water Cannon',
    'menu.upgrades.category.lander': 'Lander',
    'menu.upgrades.category.ship': 'Ship',
    'menu.upgrades.empty': 'No upgrades available yet',
    'menu.upgrades.close': 'Close',
    'upgrade.buy': 'Upgrade',

    // Missions
    'menu.missions.title': 'Missions',
    'menu.missions.tabsAria': 'Mission filter',
    'menu.missions.active': 'Active',
    'menu.missions.completed': 'Completed',
    'menu.missions.empty': 'Mission log is empty',
    'menu.missions.close': 'Close',

    // Inventory
    'menu.inventory.title': 'Inventory',
    'menu.inventory.capacity': 'Capacity',
    'menu.inventory.empty': 'Inventory is empty',
    'menu.inventory.close': 'Close',

    // Notifications
    'notifications.aria': 'Notifications',
    'notifications.gameSaved.title': 'Saved',
    'notifications.gameSaved.message': 'Progress saved locally.',
    'notifications.settingsReset.title': 'Settings',
    'notifications.settingsReset.message': 'Default settings restored.',

    // Errors
    'errors.storageSaveFailed': 'Failed to save data to local storage.',
    'errors.storageLoadFailed': 'Failed to load save file. Data may be corrupted.',
    'errors.fullscreenUnavailable': 'Fullscreen mode is not supported in this browser.',
    'errors.initFailed': 'Failed to initialize game systems.',

    // Solar events
    'solar.level.normal': 'Stable',
    'solar.level.elevated': 'Elevated',
    'solar.level.flare': 'Solar Flare',
    'solar.level.storm': 'Solar Storm',

    // Items, upgrades & story
    'items.category.coolant': 'Coolant',
    'items.category.fuel': 'Fuel Cell',
    'items.category.repair': 'Repair Kit',
    'upgrades.status.unlocked': 'Installed',
    'upgrades.status.locked': 'Locked',
    'story.missionBriefing': 'Awaiting directives from the orbital station.',

    // Game over & endings
    'screen.gameOver.title': 'Mission Failed',
    'screen.gameOver.reasonDefault': 'Critical failure of life support systems.',
    'screen.gameOver.retry': 'Try Again',
    'screen.gameOver.mainMenu': 'Main Menu',
    'screen.ending.title': 'Mission Complete',
    'screen.ending.summaryDefault': 'Expedition summary compiled.',
    'screen.ending.newGame': 'New Game',
    'screen.ending.mainMenu': 'Main Menu',
  },
};

function interpolate(template, params) {
  if (!isPlainObject(params)) return template;
  return template.replace(/\{([a-zA-Z0-9_.-]+)\}/g, (_match, token) => {
    if (Object.prototype.hasOwnProperty.call(params, token)) {
      const value = params[token];
      return value === null || typeof value === 'undefined' ? '' : String(value);
    }
    return `{${token}}`;
  });
}

function readStoredLanguage() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(GAME_CONFIG.storage.languageKey);
  } catch {
    return null;
  }
}

function persistLanguage(lang) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(GAME_CONFIG.storage.languageKey, lang);
    return true;
  } catch {
    return false;
  }
}

/**
 * Создаёт менеджер локализации.
 */
export function createLocalizationManager() {
  const dictionaries = new Map(Object.entries(TRANSLATIONS));
  const listeners = new Set();
  let currentLanguage = GAME_CONFIG.meta.defaultLanguage;

  function isSupported(lang) {
    return isNonEmptyString(lang) && dictionaries.has(lang);
  }

  function normalizeLanguageTag(rawTag) {
    if (!isNonEmptyString(rawTag)) return null;
    const base = rawTag.trim().toLowerCase().split('-')[0];
    return isSupported(base) ? base : null;
  }

  function detectInitialLanguage() {
    const stored = normalizeLanguageTag(readStoredLanguage());
    if (stored) return stored;

    if (typeof navigator !== 'undefined') {
      const candidates = Array.isArray(navigator.languages) && navigator.languages.length > 0
        ? navigator.languages
        : [navigator.language];

      for (const candidate of candidates) {
        const matched = normalizeLanguageTag(candidate);
        if (matched) return matched;
      }
    }

    return GAME_CONFIG.meta.defaultLanguage;
  }

  function translate(key, params = {}, lang = currentLanguage) {
    if (!isNonEmptyString(key)) {
      return '';
    }

    const activeDict = dictionaries.get(lang);
    const defaultDict = dictionaries.get(GAME_CONFIG.meta.defaultLanguage);
    const fallbackDict = dictionaries.get('en');

    let raw = null;
    if (activeDict && typeof activeDict[key] === 'string') {
      raw = activeDict[key];
    } else if (defaultDict && typeof defaultDict[key] === 'string') {
      raw = defaultDict[key];
    } else if (fallbackDict && typeof fallbackDict[key] === 'string') {
      raw = fallbackDict[key];
    }

    if (raw === null) {
      if (GAME_CONFIG.debug.enabled) {
        console.warn(`[SUNFALL:i18n] Missing translation key: "${key}"`);
      }
      return key;
    }

    return interpolate(raw, params);
  }

  function applyTranslations(root = document) {
    if (!root) return;

    for (const el of getElements('[data-i18n]', root)) {
      const key = el.getAttribute('data-i18n');
      if (isNonEmptyString(key)) {
        el.textContent = translate(key);
      }
    }

    for (const el of getElements('[data-i18n-placeholder]', root)) {
      const key = el.getAttribute('data-i18n-placeholder');
      if (isNonEmptyString(key)) {
        el.setAttribute('placeholder', translate(key));
      }
    }

    for (const el of getElements('[data-i18n-title]', root)) {
      const key = el.getAttribute('data-i18n-title');
      if (isNonEmptyString(key)) {
        el.setAttribute('title', translate(key));
      }
    }

    for (const el of getElements('[data-i18n-aria-label]', root)) {
      const key = el.getAttribute('data-i18n-aria-label');
      if (isNonEmptyString(key)) {
        el.setAttribute('aria-label', translate(key));
      }
    }

    for (const el of getElements('[data-i18n-content]', root)) {
      const key = el.getAttribute('data-i18n-content');
      if (isNonEmptyString(key)) {
        el.setAttribute('content', translate(key));
      }
    }
  }

  function setLanguage(lang, options = {}) {
    const { persist = true, updateDom = true } = options;
    const resolved = normalizeLanguageTag(lang) || GAME_CONFIG.meta.defaultLanguage;
    const changed = resolved !== currentLanguage;
    currentLanguage = resolved;

    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.lang = resolved;
      document.documentElement.setAttribute('data-lang', resolved);
    }

    if (persist) {
      persistLanguage(resolved);
    }

    if (updateDom && typeof document !== 'undefined') {
      applyTranslations(document);
    }

    if (changed) {
      for (const listener of Array.from(listeners)) {
        try {
          listener(resolved);
        } catch (error) {
          console.error('[SUNFALL:i18n] Language listener error:', error);
        }
      }
    }

    return resolved;
  }

  function registerLanguage(langCode, entries) {
    if (!isNonEmptyString(langCode) || !isPlainObject(entries)) {
      return false;
    }
    const normalized = langCode.trim().toLowerCase();
    const existing = dictionaries.get(normalized) || {};
    dictionaries.set(normalized, { ...existing, ...entries });
    return true;
  }

  function init(preferredLanguage) {
    const initial = normalizeLanguageTag(preferredLanguage) || detectInitialLanguage();
    return setLanguage(initial, { persist: true, updateDom: true });
  }

  return Object.freeze({
    init,
    t: translate,
    setLanguage,
    getLanguage: () => currentLanguage,
    getSupportedLanguages: () => Array.from(dictionaries.keys()),
    isSupported,
    applyTranslations,
    registerLanguage,
    onLanguageChange(listener) {
      if (typeof listener !== 'function') {
        throw new TypeError('Language change listener must be a function.');
      }
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
}

export const i18n = createLocalizationManager();
