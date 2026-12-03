/* ==========================================================================
   SUNFALL — js/engine/performance.js
   Мониторинг FPS, frame time, счётчиков рендера и адаптивное разрешение
   ========================================================================== */

import { ENGINE_CONFIG } from '../config.js';
import { clamp, isFiniteNumber, isPlainObject } from '../utils.js';

const PRESET_ORDER = ['low', 'medium', 'high', 'ultra'];

/**
 * Создаёт монитор производительности без лишних переключений пресетов каждую секунду.
 */
export function createPerformanceMonitor() {
  const perfCfg = ENGINE_CONFIG.performance;

  let dynamicResolutionEnabled = perfCfg.dynamicResolutionDefault;
  let pixelRatioScale = perfCfg.maxPixelRatioScale;

  let frameCount = 0;
  let warmupCounter = 0;
  let lastAdjustTimeMs = 0;
  let lastSampleEmitMs = 0;

  let fps = 60;
  let avgFps = 60;
  let minFps = 60;
  let maxFps = 60;
  let frameTimeMs = 16.67;
  let avgFrameTimeMs = 16.67;

  let lastRendererInfo = {
    drawCalls: 0,
    triangles: 0,
    lines: 0,
    points: 0,
    geometries: 0,
    textures: 0,
    programs: 0,
  };

  let customCounters = {
    activeLights: 0,
    activeParticles: 0,
    sceneObjects: 0,
  };

  function reset() {
    frameCount = 0;
    warmupCounter = 0;
    lastAdjustTimeMs = 0;
    lastSampleEmitMs = 0;
    fps = 60;
    avgFps = 60;
    minFps = 60;
    maxFps = 60;
    frameTimeMs = 16.67;
    avgFrameTimeMs = 16.67;
    pixelRatioScale = perfCfg.maxPixelRatioScale;
  }

  function init(options = {}) {
    reset();
    if (typeof options.dynamicResolutionEnabled === 'boolean') {
      dynamicResolutionEnabled = options.dynamicResolutionEnabled;
    }
  }

  function setDynamicResolutionEnabled(enabled) {
    dynamicResolutionEnabled = Boolean(enabled);
    if (!dynamicResolutionEnabled) {
      pixelRatioScale = perfCfg.maxPixelRatioScale;
    }
    return pixelRatioScale;
  }

  function setCustomCounters(counters = {}) {
    if (!isPlainObject(counters)) return;
    if (isFiniteNumber(counters.activeLights)) {
      customCounters.activeLights = Math.max(0, Math.round(counters.activeLights));
    }
    if (isFiniteNumber(counters.activeParticles)) {
      customCounters.activeParticles = Math.max(0, Math.round(counters.activeParticles));
    }
    if (isFiniteNumber(counters.sceneObjects)) {
      customCounters.sceneObjects = Math.max(0, Math.round(counters.sceneObjects));
    }
  }

  /**
   * Записывает метрики завершённого кадра и при необходимости вычисляет шаг DPR.
   * @param {number} deltaSeconds
   * @param {Record<string, number>} [rendererInfo]
   * @param {Record<string, number>} [sceneCounts]
   * @returns {{ scaleChanged: boolean, nextScale: number, shouldEmitSample: boolean }}
   */
  function recordFrame(deltaSeconds, rendererInfo = null, sceneCounts = null) {
    if (!isFiniteNumber(deltaSeconds) || deltaSeconds <= 0) {
      return { scaleChanged: false, nextScale: pixelRatioScale, shouldEmitSample: false };
    }

    const clampedDt = clamp(deltaSeconds, 0.0005, 0.25);
    frameTimeMs = clampedDt * 1000;
    fps = 1 / clampedDt;

    frameCount += 1;
    warmupCounter += 1;

    // Экспоненциальное скользящее среднее для плавных показаний
    const smoothing = frameCount < 15 ? 0.2 : 0.08;
    avgFrameTimeMs = avgFrameTimeMs + (frameTimeMs - avgFrameTimeMs) * smoothing;
    avgFps = avgFrameTimeMs > 0 ? 1000 / avgFrameTimeMs : 60;

    if (frameCount === 1) {
      minFps = fps;
      maxFps = fps;
    } else {
      minFps = Math.min(minFps, fps);
      maxFps = Math.max(maxFps, fps);
    }

    if (isPlainObject(rendererInfo)) {
      lastRendererInfo = { ...lastRendererInfo, ...rendererInfo };
    }
    if (isPlainObject(sceneCounts)) {
      setCustomCounters(sceneCounts);
    }

    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let scaleChanged = false;

    if (
      dynamicResolutionEnabled &&
      warmupCounter >= perfCfg.warmupFrames &&
      nowMs - lastAdjustTimeMs >= perfCfg.adjustCooldownMs
    ) {
      let candidate = pixelRatioScale;
      if (avgFps < perfCfg.lowFpsThreshold && pixelRatioScale > perfCfg.minPixelRatioScale) {
        candidate = clamp(
          Number((pixelRatioScale - perfCfg.scaleStepDown).toFixed(2)),
          perfCfg.minPixelRatioScale,
          perfCfg.maxPixelRatioScale
        );
      } else if (avgFps > perfCfg.highFpsThreshold && pixelRatioScale < perfCfg.maxPixelRatioScale) {
        candidate = clamp(
          Number((pixelRatioScale + perfCfg.scaleStepUp).toFixed(2)),
          perfCfg.minPixelRatioScale,
          perfCfg.maxPixelRatioScale
        );
      }

      if (candidate !== pixelRatioScale) {
        pixelRatioScale = candidate;
        lastAdjustTimeMs = nowMs;
        scaleChanged = true;
      }
    }

    let shouldEmitSample = false;
    if (nowMs - lastSampleEmitMs >= perfCfg.sampleIntervalMs) {
      lastSampleEmitMs = nowMs;
      shouldEmitSample = true;
    }

    return {
      scaleChanged,
      nextScale: pixelRatioScale,
      shouldEmitSample,
    };
  }

  function getSuggestedQualityPreset(currentPreset) {
    const idx = PRESET_ORDER.indexOf(currentPreset);
    if (idx === -1 || warmupCounter < perfCfg.warmupFrames) {
      return currentPreset;
    }
    if (avgFps < 32 && idx > 0) {
      return PRESET_ORDER[idx - 1];
    }
    return currentPreset;
  }

  function getMetrics() {
    return {
      fps: Number(fps.toFixed(1)),
      avgFps: Number(avgFps.toFixed(1)),
      minFps: Number(minFps.toFixed(1)),
      maxFps: Number(maxFps.toFixed(1)),
      frameTimeMs: Number(frameTimeMs.toFixed(2)),
      avgFrameTimeMs: Number(avgFrameTimeMs.toFixed(2)),
      frameCount,
      dynamicResolutionEnabled,
      pixelRatioScale,
      renderer: { ...lastRendererInfo },
      scene: { ...customCounters },
    };
  }

  function dispose() {
    reset();
  }

  return Object.freeze({
    init,
    recordFrame,
    setCustomCounters,
    setDynamicResolutionEnabled,
    isDynamicResolutionEnabled: () => dynamicResolutionEnabled,
    getPixelRatioScale: () => pixelRatioScale,
    getSuggestedQualityPreset,
    getMetrics,
    reset,
    dispose,
  });
}
