/* ==========================================================================
   SUNFALL — js/engine/engine.js
   Главный оркестратор 3D-движка: жизненный цикл, единый цикл rAF,
   управление подсистемами, восстановление WebGL-контекста и тестовый стенд
   ========================================================================== */

import * as THREE from 'three';
import { GAME_CONFIG } from '../config.js';
import { EVENT_TYPES, eventBus } from '../events.js';
import { clamp, getElement, isElement, isFiniteNumber, isNonEmptyString } from '../utils.js';
import { createCameraManager } from './camera.js';
import { createEnvironmentManager } from './environment.js';
import { createLightingManager } from './lighting.js';
import { createPerformanceMonitor } from './performance.js';
import { createRendererManager } from './renderer.js';
import { createResizeManager } from './resize.js';
import { createSceneManager } from './scene.js';

/**
 * Создаёт центральный 3D-движок SUNFALL на базе Three.js.
 */
export function createEngine() {
  const rendererManager = createRendererManager();
  const sceneManager = createSceneManager();
  const cameraManager = createCameraManager();
  const lightingManager = createLightingManager();
  const environmentManager = createEnvironmentManager();
  const performanceMonitor = createPerformanceMonitor();
  const resizeManager = createResizeManager();

  /** @type {Map<string, { init?: Function, update?: Function, resize?: Function, dispose?: Function }>} */
  const systems = new Map();
  /** @type {((deltaSeconds: number, engineContext: Record<string, unknown>) => void) | null} */
  let frameCallback = null;

  let initialized = false;
  let running = false;
  let paused = false;
  let contextLost = false;
  let rafId = null;
  let lastFrameMs = 0;

  let testRigActive = false;
  /** @type {THREE.Mesh | null} */
  let testBeaconMesh = null;
  /** @type {THREE.Mesh | null} */
  let testRingMesh = null;

  const domCleanup = [];

  function handleWebGLContextLost(event) {
    event.preventDefault();
    contextLost = true;
    stop();
    eventBus.emit(EVENT_TYPES.ENGINE_CONTEXT_LOST, { timestamp: Date.now() });
  }

  function handleWebGLContextRestored() {
    contextLost = false;
    const quality = rendererManager.getQualityState();
    lightingManager.applyQualitySettings(quality);
    environmentManager.applyQualitySettings(quality);
    resize();
    eventBus.emit(EVENT_TYPES.ENGINE_CONTEXT_RESTORED, { timestamp: Date.now() });
    if (!paused) {
      start();
    }
  }

  function bindCanvasContextEvents() {
    const canvas = rendererManager.getDomElement();
    if (!canvas) return;
    canvas.addEventListener('webglcontextlost', handleWebGLContextLost, false);
    canvas.addEventListener('webglcontextrestored', handleWebGLContextRestored, false);
    domCleanup.push(() => {
      canvas.removeEventListener('webglcontextlost', handleWebGLContextLost, false);
      canvas.removeEventListener('webglcontextrestored', handleWebGLContextRestored, false);
    });
  }

  function handleResize(dims) {
    if (!initialized || !dims) return;
    rendererManager.setSize(dims.width, dims.height);
    cameraManager.setAspect(dims.width, dims.height);

    for (const system of systems.values()) {
      if (typeof system.resize === 'function') {
        try {
          system.resize(dims);
        } catch (error) {
          console.error('[SUNFALL:engine] System resize error:', error);
        }
      }
    }

    eventBus.emit(EVENT_TYPES.ENGINE_RESIZED, dims);
  }

  /**
   * Минимальная техническая тестовая геометрия для проверки WebGL, теней и освещения.
   * Не содержит финальных игровых моделей и легко отключается через disableTestRig().
   */
  function enableTestRig() {
    if (!initialized || testRigActive) return;

    const rigGroup = new THREE.Group();
    rigGroup.name = 'SUNFALL_TechnicalTestRig';

    const pedestalGeo = new THREE.CylinderGeometry(2.2, 2.5, 0.25, 32);
    const pedestalMat = new THREE.MeshStandardMaterial({
      color: 0x1e2636,
      metalness: 0.65,
      roughness: 0.45,
    });
    const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
    pedestal.position.set(0, -0.125, 0);
    pedestal.receiveShadow = true;

    const beaconGeo = new THREE.OctahedronGeometry(0.75, 1);
    const beaconMat = new THREE.MeshStandardMaterial({
      color: 0xe68a3e,
      metalness: 0.45,
      roughness: 0.28,
      emissive: 0x3b1804,
      emissiveIntensity: 0.6,
    });
    testBeaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
    testBeaconMesh.position.set(0, 1.35, 0);
    testBeaconMesh.castShadow = true;
    testBeaconMesh.receiveShadow = true;

    const ringGeo = new THREE.TorusGeometry(1.35, 0.035, 12, 48);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x67b7ff,
      metalness: 0.75,
      roughness: 0.25,
      emissive: 0x103558,
      emissiveIntensity: 0.75,
    });
    testRingMesh = new THREE.Mesh(ringGeo, ringMat);
    testRingMesh.position.set(0, 1.35, 0);
    testRingMesh.rotation.x = Math.PI * 0.35;
    testRingMesh.castShadow = true;

    rigGroup.add(pedestal, testBeaconMesh, testRingMesh);
    sceneManager.addObject(rigGroup, { id: 'technical-test-rig', group: 'debug' });
    testRigActive = true;
  }

  function disableTestRig() {
    if (!testRigActive) return;
    sceneManager.removeObject('technical-test-rig', { dispose: true });
    testBeaconMesh = null;
    testRingMesh = null;
    testRigActive = false;
  }

  /**
   * Инициализирует 3D-движок и все его подсистемы.
   * @param {{
   *   container?: HTMLElement | string,
   *   settings?: Record<string, unknown>,
   *   dynamicResolution?: boolean,
   *   showTestRig?: boolean
   * }} [options]
   */
  function init(options = {}) {
    if (initialized) {
      return { ok: true, alreadyInitialized: true };
    }

    const container = isElement(options.container)
      ? options.container
      : getElement(isNonEmptyString(options.container) ? options.container : '#canvas-container');

    if (!isElement(container)) {
      throw new Error('[SUNFALL:engine] Target container (#canvas-container) not found.');
    }

    const settings = options.settings || {};
    const qualityPreset = settings.graphicsQuality || GAME_CONFIG.graphics.defaultQuality;

    const rendererResult = rendererManager.init(container, { quality: qualityPreset });
    sceneManager.init();

    const initialDims = {
      width: Math.max(1, container.clientWidth || 360),
      height: Math.max(1, container.clientHeight || 640),
    };
    cameraManager.init({
      width: initialDims.width,
      height: initialDims.height,
      lookAt: { x: 0, y: 1.2, z: 0 },
    });

    lightingManager.init(sceneManager, rendererResult.quality);
    environmentManager.init(sceneManager, rendererResult.quality);
    performanceMonitor.init({
      dynamicResolutionEnabled:
        typeof options.dynamicResolution === 'boolean'
          ? options.dynamicResolution
          : GAME_CONFIG.engine.performance.dynamicResolutionDefault,
    });

    resizeManager.init({
      container,
      onResize: handleResize,
    });

    bindCanvasContextEvents();
    initialized = true;

    if (options.showTestRig !== false) {
      enableTestRig();
    }

    // Принудительно применяем актуальные размеры если контейнер уже видим
    resize();

    eventBus.emit(EVENT_TYPES.ENGINE_READY, {
      quality: rendererResult.quality,
      isMobile: rendererResult.isMobile,
      isSoftware: rendererResult.isSoftware,
      webgl2: rendererResult.webgl2,
    });

    return {
      ok: true,
      ...rendererResult,
    };
  }

  function update(deltaSeconds) {
    if (!initialized) return;

    environmentManager.update(deltaSeconds);
    lightingManager.update(deltaSeconds);

    if (testRigActive && testBeaconMesh && testRingMesh) {
      testBeaconMesh.rotation.y += deltaSeconds * 0.75;
      testRingMesh.rotation.z += deltaSeconds * 0.45;
    }

    const frameContext = {
      sceneManager,
      cameraManager,
      lightingManager,
      environmentManager,
      rendererManager,
    };

    for (const system of systems.values()) {
      if (typeof system.update === 'function') {
        try {
          system.update(deltaSeconds, frameContext);
        } catch (error) {
          console.error('[SUNFALL:engine] System update error:', error);
        }
      }
    }

    if (typeof frameCallback === 'function') {
      try {
        frameCallback(deltaSeconds, frameContext);
      } catch (error) {
        console.error('[SUNFALL:engine] Frame callback error:', error);
      }
    }
  }

  function render() {
    if (!initialized || contextLost) return;
    const scene = sceneManager.getScene();
    const camera = cameraManager.getCamera();
    if (scene && camera) {
      rendererManager.render(scene, camera);
    }
  }

  function frameLoop(timestamp) {
    if (!running || !initialized) return;

    if (lastFrameMs === 0) {
      lastFrameMs = timestamp;
    }

    const rawDelta = (timestamp - lastFrameMs) / 1000;
    lastFrameMs = timestamp;

    const maxDelta = GAME_CONFIG.loop.maxDeltaSeconds || 0.1;
    const deltaSeconds = clamp(rawDelta, 0, maxDelta);

    if (!paused && !contextLost) {
      update(deltaSeconds);
      render();

      const sceneStats = sceneManager.getStats();
      const perfStep = performanceMonitor.recordFrame(deltaSeconds, rendererManager.getRenderInfo(), {
        activeLights: lightingManager.getActiveLightCount(),
        sceneObjects: sceneStats.renderables,
      });

      if (perfStep.scaleChanged) {
        rendererManager.setDynamicPixelRatioScale(perfStep.nextScale);
      }
      if (perfStep.shouldEmitSample) {
        eventBus.emit(EVENT_TYPES.PERFORMANCE_SAMPLE, performanceMonitor.getMetrics());
      }
    }

    rafId = window.requestAnimationFrame(frameLoop);
  }

  function start() {
    if (!initialized || running) return false;
    running = true;
    lastFrameMs = 0;
    rafId = window.requestAnimationFrame(frameLoop);
    return true;
  }

  function stop() {
    running = false;
    if (rafId !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastFrameMs = 0;
  }

  function setPaused(nextPaused) {
    paused = Boolean(nextPaused);
    if (!paused) {
      lastFrameMs = 0;
      resize();
    }
  }

  function resize(force = true) {
    if (!initialized) return null;
    return resizeManager.triggerResize(force);
  }

  function setQuality(presetOrConfig, customOverrides = {}) {
    if (!initialized) return null;
    const nextQuality = rendererManager.setQuality(presetOrConfig, customOverrides);
    lightingManager.applyQualitySettings(nextQuality);
    environmentManager.applyQualitySettings(nextQuality);
    resize(true);
    eventBus.emit(EVENT_TYPES.ENGINE_QUALITY_CHANGED, nextQuality);
    return nextQuality;
  }

  function setDynamicResolutionEnabled(enabled) {
    const nextScale = performanceMonitor.setDynamicResolutionEnabled(enabled);
    rendererManager.setDynamicPixelRatioScale(nextScale);
    return performanceMonitor.isDynamicResolutionEnabled();
  }

  function registerSystem(id, systemInstance) {
    if (!isNonEmptyString(id) || !systemInstance) {
      throw new TypeError('[SUNFALL:engine] Valid system id and object are required.');
    }
    const key = id.trim();
    if (systems.has(key)) {
      unregisterSystem(key);
    }
    systems.set(key, systemInstance);
    if (initialized && typeof systemInstance.init === 'function') {
      systemInstance.init({
        sceneManager,
        cameraManager,
        lightingManager,
        environmentManager,
        rendererManager,
      });
    }
    return () => unregisterSystem(key);
  }

  function unregisterSystem(id) {
    if (!isNonEmptyString(id)) return false;
    const key = id.trim();
    const system = systems.get(key);
    if (!system) return false;
    if (typeof system.dispose === 'function') {
      try {
        system.dispose();
      } catch (error) {
        console.error(`[SUNFALL:engine] Failed to dispose system "${key}":`, error);
      }
    }
    systems.delete(key);
    return true;
  }

  function setFrameCallback(fn) {
    frameCallback = typeof fn === 'function' ? fn : null;
  }

  function getStats() {
    return {
      initialized,
      running,
      paused,
      contextLost,
      quality: rendererManager.getQualityState(),
      effectivePixelRatio: rendererManager.getEffectivePixelRatio(),
      dimensions: resizeManager.getDimensions(),
      scene: sceneManager.getStats(),
      performance: performanceMonitor.getMetrics(),
      cameraProfile: cameraManager.getProfile(),
    };
  }

  function dispose() {
    stop();
    disableTestRig();

    for (const key of Array.from(systems.keys())) {
      unregisterSystem(key);
    }
    frameCallback = null;

    while (domCleanup.length > 0) {
      const cleanup = domCleanup.pop();
      cleanup();
    }

    resizeManager.dispose();
    performanceMonitor.dispose();
    environmentManager.dispose();
    lightingManager.dispose();
    cameraManager.dispose();
    sceneManager.dispose();
    rendererManager.dispose();

    initialized = false;
    paused = false;
    contextLost = false;
  }

  return Object.freeze({
    init,
    start,
    stop,
    setPaused,
    update,
    render,
    resize,
    setQuality,
    setDynamicResolutionEnabled,
    registerSystem,
    unregisterSystem,
    setFrameCallback,
    enableTestRig,
    disableTestRig,
    getScene: () => sceneManager,
    getCamera: () => cameraManager,
    getRenderer: () => rendererManager,
    getLighting: () => lightingManager,
    getEnvironment: () => environmentManager,
    getPerformance: () => performanceMonitor,
    getStats,
    isInitialized: () => initialized,
    isRunning: () => running,
    isPaused: () => paused,
    dispose,
  });
}

export const engine = createEngine();
