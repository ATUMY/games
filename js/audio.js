/* ==========================================================================
   SUNFALL — js/audio.js
   Архитектура звуковой системы: каналы громкости, разблокировка и реестр звуков
   ========================================================================== */

import { GAME_CONFIG } from './config.js';
import { clamp, isFiniteNumber, isNonEmptyString, isPlainObject } from './utils.js';

/**
 * Создаёт менеджер звуковой архитектуры без привязки к внешним аудиофайлам.
 */
export function createAudioManager() {
  let audioContext = null;
  let masterGainNode = null;
  let musicGainNode = null;
  let sfxGainNode = null;
  let isAudioUnlocked = false;
  let isInitialized = false;

  const sfxRegistry = new Map();
  const musicRegistry = new Map();
  const activeSfxSources = new Map();
  let activeMusic = null;

  const settings = {
    masterVolume: GAME_CONFIG.audio.defaultMasterVolume,
    musicVolume: GAME_CONFIG.audio.defaultMusicVolume,
    sfxVolume: GAME_CONFIG.audio.defaultSfxVolume,
    muted: GAME_CONFIG.audio.defaultMuted,
  };

  function getAudioContextConstructor() {
    if (typeof window === 'undefined') return null;
    return window.AudioContext || window.webkitAudioContext || null;
  }

  function ensureAudioContext() {
    if (audioContext) return audioContext;
    const AudioCtx = getAudioContextConstructor();
    if (!AudioCtx) return null;

    try {
      audioContext = new AudioCtx();
      masterGainNode = audioContext.createGain();
      musicGainNode = audioContext.createGain();
      sfxGainNode = audioContext.createGain();

      musicGainNode.connect(masterGainNode);
      sfxGainNode.connect(masterGainNode);
      masterGainNode.connect(audioContext.destination);

      syncGainNodes();
      return audioContext;
    } catch {
      audioContext = null;
      return null;
    }
  }

  function syncGainNodes() {
    if (!audioContext || !masterGainNode || !musicGainNode || !sfxGainNode) {
      return;
    }
    const now = audioContext.currentTime;
    const effectiveMaster = settings.muted ? 0 : settings.masterVolume;

    masterGainNode.gain.setValueAtTime(effectiveMaster, now);
    musicGainNode.gain.setValueAtTime(settings.musicVolume, now);
    sfxGainNode.gain.setValueAtTime(settings.sfxVolume, now);
  }

  async function unlockAudio() {
    const ctx = ensureAudioContext();
    if (!ctx) {
      isAudioUnlocked = false;
      return false;
    }
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    isAudioUnlocked = ctx.state === 'running';
    return isAudioUnlocked;
  }

  function handleFirstGesture() {
    unlockAudio().then((unlocked) => {
      if (unlocked) {
        detachUnlockListeners();
      }
    });
  }

  function attachUnlockListeners() {
    if (typeof window === 'undefined') return;
    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });
  }

  function detachUnlockListeners() {
    if (typeof window === 'undefined') return;
    window.removeEventListener('pointerdown', handleFirstGesture);
    window.removeEventListener('keydown', handleFirstGesture);
  }

  function setMasterVolume(value) {
    if (!isFiniteNumber(value)) return settings.masterVolume;
    settings.masterVolume = clamp(value, GAME_CONFIG.audio.minVolume, GAME_CONFIG.audio.maxVolume);
    syncGainNodes();
    return settings.masterVolume;
  }

  function setMusicVolume(value) {
    if (!isFiniteNumber(value)) return settings.musicVolume;
    settings.musicVolume = clamp(value, GAME_CONFIG.audio.minVolume, GAME_CONFIG.audio.maxVolume);
    syncGainNodes();
    return settings.musicVolume;
  }

  function setSfxVolume(value) {
    if (!isFiniteNumber(value)) return settings.sfxVolume;
    settings.sfxVolume = clamp(value, GAME_CONFIG.audio.minVolume, GAME_CONFIG.audio.maxVolume);
    syncGainNodes();
    return settings.sfxVolume;
  }

  function setMuted(muted) {
    settings.muted = Boolean(muted);
    syncGainNodes();
    return settings.muted;
  }

  function toggleMute() {
    return setMuted(!settings.muted);
  }

  function applySettings(nextSettings) {
    if (!isPlainObject(nextSettings)) return;
    if (isFiniteNumber(nextSettings.masterVolume)) {
      setMasterVolume(nextSettings.masterVolume);
    }
    if (isFiniteNumber(nextSettings.musicVolume)) {
      setMusicVolume(nextSettings.musicVolume);
    }
    if (isFiniteNumber(nextSettings.sfxVolume)) {
      setSfxVolume(nextSettings.sfxVolume);
    }
    if (typeof nextSettings.muted === 'boolean') {
      setMuted(nextSettings.muted);
    }
  }

  /**
   * Регистрирует буфер или источник звукового эффекта для будущего воспроизведения.
   * @param {string} id
   * @param {AudioBuffer|{ buffer?: AudioBuffer }} resource
   */
  function registerSfx(id, resource) {
    if (!isNonEmptyString(id) || !resource) return false;
    sfxRegistry.set(id, resource);
    return true;
  }

  /**
   * Регистрирует аудиотрек фоновой музыки для будущих сцен.
   * @param {string} id
   * @param {AudioBuffer|{ buffer?: AudioBuffer }} resource
   */
  function registerMusic(id, resource) {
    if (!isNonEmptyString(id) || !resource) return false;
    musicRegistry.set(id, resource);
    return true;
  }

  function playSfx(id, options = {}) {
    if (!isNonEmptyString(id) || settings.muted) return false;
    const entry = sfxRegistry.get(id);
    if (!entry) return false;

    const ctx = ensureAudioContext();
    if (!ctx || ctx.state !== 'running' || !sfxGainNode) {
      return false;
    }

    const buffer = entry instanceof AudioBuffer ? entry : entry.buffer;
    if (!(buffer instanceof AudioBuffer)) {
      return false;
    }

    try {
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      source.buffer = buffer;
      source.loop = Boolean(options.loop);
      gain.gain.value = isFiniteNumber(options.volume) ? clamp(options.volume, 0, 1) : 1;

      source.connect(gain);
      gain.connect(sfxGainNode);
      source.onended = () => {
        activeSfxSources.delete(id);
      };
      activeSfxSources.set(id, source);
      source.start(0);
      return true;
    } catch {
      return false;
    }
  }

  function stopSfx(id) {
    const source = activeSfxSources.get(id);
    if (!source) return false;
    try {
      source.stop();
    } catch {
      // Источник уже остановлен
    }
    activeSfxSources.delete(id);
    return true;
  }

  function stopMusic() {
    if (!activeMusic) return false;
    try {
      activeMusic.source.stop();
    } catch {
      // Трек уже остановлен
    }
    activeMusic = null;
    return true;
  }

  function playMusic(id, options = {}) {
    if (!isNonEmptyString(id)) return false;
    const entry = musicRegistry.get(id);
    if (!entry) return false;

    const ctx = ensureAudioContext();
    if (!ctx || ctx.state !== 'running' || !musicGainNode) {
      return false;
    }

    const buffer = entry instanceof AudioBuffer ? entry : entry.buffer;
    if (!(buffer instanceof AudioBuffer)) {
      return false;
    }

    stopMusic();

    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = options.loop !== false;
      source.connect(musicGainNode);
      source.onended = () => {
        if (activeMusic && activeMusic.id === id) {
          activeMusic = null;
        }
      };
      activeMusic = { id, source };
      source.start(0);
      return true;
    } catch {
      activeMusic = null;
      return false;
    }
  }

  function stopAll() {
    for (const id of Array.from(activeSfxSources.keys())) {
      stopSfx(id);
    }
    stopMusic();
  }

  function init(initialSettings) {
    if (isInitialized) return;
    isInitialized = true;
    applySettings(initialSettings);
    attachUnlockListeners();
  }

  function destroy() {
    stopAll();
    detachUnlockListeners();
    if (audioContext && typeof audioContext.close === 'function') {
      audioContext.close().catch(() => {});
    }
    audioContext = null;
    masterGainNode = null;
    musicGainNode = null;
    sfxGainNode = null;
    isAudioUnlocked = false;
    isInitialized = false;
  }

  return Object.freeze({
    init,
    destroy,
    unlockAudio,
    isUnlocked: () => isAudioUnlocked,
    applySettings,
    getSettings: () => ({ ...settings }),
    setMasterVolume,
    setMusicVolume,
    setSfxVolume,
    setMuted,
    toggleMute,
    registerSfx,
    registerMusic,
    playSfx,
    stopSfx,
    playMusic,
    stopMusic,
    stopAll,
  });
}

export const audio = createAudioManager();
