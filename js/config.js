/* ==========================================================================
   SUNFALL — js/config.js
   Центральная конфигурация игры: метаданные, графика, звук, управление, цикл
   ========================================================================== */

export const GAME_META = Object.freeze({
  title: 'SUNFALL',
  version: '0.1.0',
  defaultLanguage: 'ru',
  supportedLanguages: Object.freeze(['ru', 'en']),
  initialOrientation: 'portrait',
  targetAspectRatio: '9:16',
});

export const GRAPHICS_CONFIG = Object.freeze({
  defaultQuality: 'medium',
  qualities: Object.freeze({
    low: Object.freeze({
      pixelRatioMax: 1.0,
      shadows: false,
      antialias: false,
      particleScale: 0.4,
    }),
    medium: Object.freeze({
      pixelRatioMax: 1.5,
      shadows: true,
      antialias: true,
      particleScale: 0.7,
    }),
    high: Object.freeze({
      pixelRatioMax: 2.0,
      shadows: true,
      antialias: true,
      particleScale: 1.0,
    }),
    ultra: Object.freeze({
      pixelRatioMax: 2.5,
      shadows: true,
      antialias: true,
      particleScale: 1.3,
    }),
  }),
});

export const AUDIO_CONFIG = Object.freeze({
  defaultMasterVolume: 1.0,
  defaultMusicVolume: 0.6,
  defaultSfxVolume: 0.8,
  defaultMuted: false,
  minVolume: 0.0,
  maxVolume: 1.0,
});

export const INPUT_CONFIG = Object.freeze({
  defaultControlScheme: 'auto',
  supportedSchemes: Object.freeze(['auto', 'touch', 'desktop']),
  defaultCameraSensitivity: 1.0,
  minCameraSensitivity: 0.1,
  maxCameraSensitivity: 3.0,
  defaultCameraInvertY: false,
  defaultFullscreen: false,
  joystickDeadzone: 0.12,
  joystickMaxRadius: 42,
  touchLookSensitivity: 0.0045,
  mouseLookSensitivity: 0.0022,
  defaultKeyBindings: Object.freeze({
    moveForward: Object.freeze(['KeyW', 'ArrowUp']),
    moveBackward: Object.freeze(['KeyS', 'ArrowDown']),
    moveLeft: Object.freeze(['KeyA', 'ArrowLeft']),
    moveRight: Object.freeze(['KeyD', 'ArrowRight']),
    jump: Object.freeze(['Space']),
    sprint: Object.freeze(['ShiftLeft', 'ShiftRight']),
    interact: Object.freeze(['KeyE']),
    objectInteract: Object.freeze(['KeyF']),
    switchEquipment: Object.freeze(['KeyQ']),
    inventory: Object.freeze(['KeyI']),
    missions: Object.freeze(['KeyJ']),
    pause: Object.freeze(['Escape']),
  }),
});

export const STORAGE_CONFIG = Object.freeze({
  saveKey: 'sunfall_save_v1',
  settingsKey: 'sunfall_settings_v1',
  languageKey: 'sunfall_language_v1',
  saveFormatVersion: 1,
});

export const AUTOSAVE_CONFIG = Object.freeze({
  enabled: true,
  intervalMs: 60000,
  saveOnPause: true,
  saveOnVisibilityHide: true,
});

export const LOOP_CONFIG = Object.freeze({
  targetFps: 60,
  fixedTimeStep: 1 / 60,
  maxDeltaSeconds: 0.1,
  pauseOnWindowBlur: true,
  pauseOnTabHidden: true,
});

export const DEBUG_CONFIG = Object.freeze({
  enabled: false,
  logEvents: false,
  logStateUpdates: false,
  logStorageWarnings: true,
  strictDomValidation: false,
});

export const GAME_CONFIG = Object.freeze({
  meta: GAME_META,
  graphics: GRAPHICS_CONFIG,
  audio: AUDIO_CONFIG,
  input: INPUT_CONFIG,
  storage: STORAGE_CONFIG,
  autosave: AUTOSAVE_CONFIG,
  loop: LOOP_CONFIG,
  debug: DEBUG_CONFIG,
});
