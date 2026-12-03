/* ==========================================================================
   SUNFALL — js/engine/renderer.js
   Инициализация и управление WebGLRenderer, качеством графики, DPR и тенями
   ========================================================================== */

import * as THREE from 'three';
import { ENGINE_CONFIG, GRAPHICS_CONFIG } from '../config.js';
import {
  clamp,
  isElement,
  isFiniteNumber,
  isMobileDevice,
  isNonEmptyString,
  isPlainObject,
} from '../utils.js';

const VALID_QUALITY_NAMES = new Set(['low', 'medium', 'high', 'ultra', 'custom']);
const SOFTWARE_RENDERER_REGEX = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i;

/**
 * Определяет, использует ли WebGL-контекст программный растеризатор.
 * @param {WebGLRenderingContext | WebGL2RenderingContext | null} gl
 * @returns {boolean}
 */
function detectSoftwareWebGL(gl) {
  if (!gl) return false;
  try {
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (debugInfo) {
      const rendererName = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '';
      if (SOFTWARE_RENDERER_REGEX.test(String(rendererName))) {
        return true;
      }
    }
    const baseRenderer = gl.getParameter(gl.RENDERER) || '';
    return SOFTWARE_RENDERER_REGEX.test(String(baseRenderer));
  } catch {
    return false;
  }
}

/**
 * Проверяет базовую поддержку WebGL без создания постоянного рендерера.
 * @returns {{ supported: boolean, webgl2: boolean, reason: string | null }}
 */
export function checkWebGLSupport() {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { supported: false, webgl2: false, reason: 'no-dom' };
  }
  try {
    const probeCanvas = document.createElement('canvas');
    const gl2 = probeCanvas.getContext('webgl2');
    if (gl2) {
      return { supported: true, webgl2: true, reason: null };
    }
    const gl1 = probeCanvas.getContext('webgl') || probeCanvas.getContext('experimental-webgl');
    if (gl1) {
      return { supported: true, webgl2: false, reason: null };
    }
    return { supported: false, webgl2: false, reason: 'webgl-context-unavailable' };
  } catch (error) {
    return {
      supported: false,
      webgl2: false,
      reason: error instanceof Error ? error.message : 'webgl-probe-failed',
    };
  }
}

/**
 * Нормализует профиль качества графики с поддержкой пользовательских настроек.
 * @param {string | Record<string, unknown>} presetOrConfig
 * @param {Record<string, unknown>} [customOverrides]
 * @param {{ isMobile?: boolean, isSoftwareRenderer?: boolean }} [flags]
 */
export function resolveQualityProfile(presetOrConfig, customOverrides = {}, flags = {}) {
  let qualityName = GRAPHICS_CONFIG.defaultQuality;
  let overrides = isPlainObject(customOverrides) ? { ...customOverrides } : {};

  if (isNonEmptyString(presetOrConfig) && VALID_QUALITY_NAMES.has(presetOrConfig)) {
    qualityName = presetOrConfig;
  } else if (isPlainObject(presetOrConfig)) {
    if (isNonEmptyString(presetOrConfig.qualityName) && VALID_QUALITY_NAMES.has(presetOrConfig.qualityName)) {
      qualityName = presetOrConfig.qualityName;
    } else {
      qualityName = 'custom';
    }
    overrides = { ...presetOrConfig, ...overrides };
  }

  const basePreset =
    GRAPHICS_CONFIG.qualities[qualityName] || GRAPHICS_CONFIG.qualities[GRAPHICS_CONFIG.defaultQuality];
  const defaultShadowSize =
    ENGINE_CONFIG.renderer.shadowMapSizes[qualityName] || ENGINE_CONFIG.renderer.shadowMapSizes.medium;

  const isMobile = Boolean(flags.isMobile);
  const isSoftware = Boolean(flags.isSoftwareRenderer);

  let pixelRatioMax = isFiniteNumber(overrides.pixelRatioMax)
    ? clamp(overrides.pixelRatioMax, 0.5, 3.0)
    : basePreset.pixelRatioMax;

  if (isMobile) {
    pixelRatioMax = Math.min(pixelRatioMax, ENGINE_CONFIG.renderer.mobilePixelRatioCap);
  }
  if (isSoftware) {
    pixelRatioMax = Math.min(pixelRatioMax, ENGINE_CONFIG.renderer.softwarePixelRatioCap);
  }

  let shadows = typeof overrides.shadows === 'boolean' ? overrides.shadows : Boolean(basePreset.shadows);
  if (isSoftware && qualityName !== 'custom') {
    shadows = false;
  }

  const shadowMapSize = isFiniteNumber(overrides.shadowMapSize)
    ? clamp(Math.round(overrides.shadowMapSize), 256, 4096)
    : defaultShadowSize;

  const antialias =
    typeof overrides.antialias === 'boolean'
      ? overrides.antialias
      : isSoftware
        ? false
        : Boolean(basePreset.antialias);

  const toneMappingExposure = isFiniteNumber(overrides.toneMappingExposure)
    ? clamp(overrides.toneMappingExposure, 0.25, 2.5)
    : ENGINE_CONFIG.renderer.toneMappingExposure;

  const particleScale = isFiniteNumber(overrides.particleScale)
    ? clamp(overrides.particleScale, 0.1, 2.0)
    : basePreset.particleScale;

  return {
    qualityName,
    pixelRatioMax,
    shadows,
    shadowMapSize,
    antialias,
    toneMappingExposure,
    particleScale,
    isMobile,
    isSoftware,
  };
}

/**
 * Создаёт менеджер WebGLRenderer для SUNFALL.
 */
export function createRendererManager() {
  /** @type {THREE.WebGLRenderer | null} */
  let renderer = null;
  /** @type {HTMLElement | null} */
  let mountContainer = null;
  let isSoftware = false;
  let isMobile = false;
  let dynamicPixelRatioScale = 1.0;
  let currentWidth = 1;
  let currentHeight = 1;
  let qualityState = resolveQualityProfile(GRAPHICS_CONFIG.defaultQuality);

  function computeEffectivePixelRatio() {
    const deviceDpr = typeof window !== 'undefined' && isFiniteNumber(window.devicePixelRatio)
      ? window.devicePixelRatio
      : 1;
    const cappedDpr = Math.min(deviceDpr, qualityState.pixelRatioMax);
    return clamp(cappedDpr * dynamicPixelRatioScale, 0.5, qualityState.pixelRatioMax);
  }

  function applyRendererSettings() {
    if (!renderer) return;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = qualityState.toneMappingExposure;

    renderer.shadowMap.enabled = Boolean(qualityState.shadows);
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = true;
    renderer.shadowMap.needsUpdate = true;

    renderer.setPixelRatio(computeEffectivePixelRatio());
    if (currentWidth > 0 && currentHeight > 0) {
      renderer.setSize(currentWidth, currentHeight, false);
    }
  }

  function attachCanvasElement(canvas) {
    if (!mountContainer || !canvas) return;
    canvas.className = 'sunfall-webgl-canvas';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    canvas.setAttribute('aria-label', 'SUNFALL 3D Viewport');

    for (const existing of Array.from(mountContainer.querySelectorAll('canvas.sunfall-webgl-canvas'))) {
      existing.remove();
    }
    mountContainer.appendChild(canvas);
  }

  /**
   * Инициализирует WebGLRenderer и монтирует canvas в указанный контейнер.
   * @param {HTMLElement} container
   * @param {{ quality?: string | Record<string, unknown>, customOverrides?: Record<string, unknown> }} [options]
   */
  function init(container, options = {}) {
    if (!isElement(container)) {
      throw new Error('[SUNFALL:renderer] Invalid mount container for WebGLRenderer.');
    }

    const support = checkWebGLSupport();
    if (!support.supported) {
      throw new Error(`[SUNFALL:renderer] WebGL is not supported (${support.reason || 'unknown'}).`);
    }

    if (renderer) {
      dispose();
    }

    mountContainer = container;
    isMobile = isMobileDevice();
    dynamicPixelRatioScale = 1.0;

    const initialQuality = resolveQualityProfile(
      options.quality || GRAPHICS_CONFIG.defaultQuality,
      options.customOverrides,
      { isMobile, isSoftwareRenderer: false }
    );

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: initialQuality.antialias,
        powerPreference: 'high-performance',
        alpha: false,
        stencil: false,
        depth: true,
        preserveDrawingBuffer: false,
      });
    } catch (error) {
      renderer = null;
      throw new Error(
        `[SUNFALL:renderer] Failed to create WebGLRenderer: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }

    const gl = renderer.getContext();
    isSoftware = detectSoftwareWebGL(gl);

    qualityState = resolveQualityProfile(
      options.quality || GRAPHICS_CONFIG.defaultQuality,
      options.customOverrides,
      { isMobile, isSoftwareRenderer: isSoftware }
    );

    currentWidth = Math.max(1, mountContainer.clientWidth || 1);
    currentHeight = Math.max(1, mountContainer.clientHeight || 1);

    attachCanvasElement(renderer.domElement);
    applyRendererSettings();

    return {
      ok: true,
      isMobile,
      isSoftware,
      webgl2: typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext,
      quality: { ...qualityState },
    };
  }

  function setQuality(presetOrConfig, customOverrides = {}) {
    qualityState = resolveQualityProfile(presetOrConfig, customOverrides, {
      isMobile,
      isSoftwareRenderer: isSoftware,
    });
    applyRendererSettings();
    return { ...qualityState };
  }

  function setDynamicPixelRatioScale(scale) {
    if (!isFiniteNumber(scale)) return computeEffectivePixelRatio();
    dynamicPixelRatioScale = clamp(scale, 0.5, 1.0);
    if (renderer) {
      renderer.setPixelRatio(computeEffectivePixelRatio());
    }
    return computeEffectivePixelRatio();
  }

  function setSize(width, height) {
    if (!isFiniteNumber(width) || !isFiniteNumber(height) || width <= 0 || height <= 0) {
      return false;
    }
    currentWidth = Math.round(width);
    currentHeight = Math.round(height);
    if (renderer) {
      renderer.setPixelRatio(computeEffectivePixelRatio());
      renderer.setSize(currentWidth, currentHeight, false);
    }
    return true;
  }

  function render(scene, camera) {
    if (!renderer || !scene || !camera) return;
    renderer.render(scene, camera);
  }

  function getRenderInfo() {
    if (!renderer) {
      return {
        drawCalls: 0,
        triangles: 0,
        lines: 0,
        points: 0,
        geometries: 0,
        textures: 0,
        programs: 0,
      };
    }
    const { render: renderStats, memory, programs } = renderer.info;
    return {
      drawCalls: renderStats.calls || 0,
      triangles: renderStats.triangles || 0,
      lines: renderStats.lines || 0,
      points: renderStats.points || 0,
      geometries: memory.geometries || 0,
      textures: memory.textures || 0,
      programs: Array.isArray(programs) ? programs.length : 0,
    };
  }

  function dispose() {
    if (renderer) {
      const domElement = renderer.domElement;
      if (domElement && domElement.parentNode) {
        domElement.parentNode.removeChild(domElement);
      }
      renderer.dispose();
      renderer = null;
    }
    mountContainer = null;
  }

  return Object.freeze({
    init,
    getRenderer: () => renderer,
    getDomElement: () => (renderer ? renderer.domElement : null),
    getQualityState: () => ({ ...qualityState }),
    setQuality,
    setDynamicPixelRatioScale,
    getDynamicPixelRatioScale: () => dynamicPixelRatioScale,
    getEffectivePixelRatio: computeEffectivePixelRatio,
    isSoftwareRenderer: () => isSoftware,
    isMobileDevice: () => isMobile,
    setSize,
    render,
    getRenderInfo,
    dispose,
  });
}
