/* ==========================================================================
   SUNFALL — js/engine/environment.js
   Космический фон, атмосферный туман и лёгкое процедурное звёздное поле
   ========================================================================== */

import * as THREE from 'three';
import { ENGINE_CONFIG } from '../config.js';
import { clamp, isFiniteNumber, isPlainObject } from '../utils.js';

/**
 * Создаёт менеджер космического окружения и базовой атмосферы SUNFALL.
 */
export function createEnvironmentManager() {
  /** @type {ReturnType<import('./scene.js').createSceneManager> | null} */
  let sceneRef = null;
  /** @type {THREE.Group | null} */
  let envGroup = null;
  /** @type {THREE.Points | null} */
  let starField = null;
  /** @type {THREE.BufferGeometry | null} */
  let starGeometry = null;
  /** @type {THREE.PointsMaterial | null} */
  let starMaterial = null;
  /** @type {THREE.FogExp2 | null} */
  let fogInstance = null;

  let currentStarCount = 0;
  let fogEnabled = true;

  function disposeStarField() {
    if (starField && envGroup) {
      envGroup.remove(starField);
    }
    if (starGeometry) {
      starGeometry.dispose();
      starGeometry = null;
    }
    if (starMaterial) {
      starMaterial.dispose();
      starMaterial = null;
    }
    starField = null;
    currentStarCount = 0;
  }

  function buildStarField(starCount) {
    if (!envGroup) return;
    const targetCount = clamp(Math.round(starCount), 100, 4000);
    if (starField && targetCount === currentStarCount) {
      return;
    }

    disposeStarField();

    const radius = ENGINE_CONFIG.environment.starFieldRadius;
    const positions = new Float32Array(targetCount * 3);
    const colors = new Float32Array(targetCount * 3);

    // Детерминированный генератор (LCG) для стабильного звёздного неба
    let seed = 133742;
    const nextRandom = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let i = 0; i < targetCount; i += 1) {
      const u = nextRandom();
      const v = nextRandom();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const r = radius * (0.85 + nextRandom() * 0.3);

      const sinPhi = Math.sin(phi);
      const idx = i * 3;
      positions[idx] = r * sinPhi * Math.cos(theta);
      positions[idx + 1] = r * Math.cos(phi);
      positions[idx + 2] = r * sinPhi * Math.sin(theta);

      // Лёгкая цветовая температура звёзд (холодные голубые и тёплые белые)
      const tint = nextRandom();
      if (tint < 0.25) {
        colors[idx] = 0.72;
        colors[idx + 1] = 0.84;
        colors[idx + 2] = 1.0;
      } else if (tint > 0.8) {
        colors[idx] = 1.0;
        colors[idx + 1] = 0.88;
        colors[idx + 2] = 0.72;
      } else {
        colors[idx] = 0.92;
        colors[idx + 1] = 0.94;
        colors[idx + 2] = 0.98;
      }
    }

    starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    starGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    starMaterial = new THREE.PointsMaterial({
      size: 2.1,
      sizeAttenuation: true,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      fog: false,
    });

    starField = new THREE.Points(starGeometry, starMaterial);
    starField.name = 'SUNFALL_StarField';
    starField.frustumCulled = false;
    envGroup.add(starField);
    currentStarCount = targetCount;
  }

  /**
   * Инициализирует космический фон, туман и базовое звёздное поле.
   * @param {ReturnType<import('./scene.js').createSceneManager>} sceneManager
   * @param {Record<string, unknown>} [qualitySettings]
   */
  function init(sceneManager, qualitySettings = {}) {
    if (!sceneManager || typeof sceneManager.ensureGroup !== 'function') {
      throw new TypeError('[SUNFALL:environment] Valid sceneManager is required.');
    }

    if (envGroup) {
      dispose();
    }

    sceneRef = sceneManager;
    envGroup = sceneManager.ensureGroup('environment');

    setSpaceColor(ENGINE_CONFIG.environment.spaceColor);
    setFog(ENGINE_CONFIG.environment.fogColor, ENGINE_CONFIG.environment.fogDensity);
    applyQualitySettings(qualitySettings);
  }

  function applyQualitySettings(qualitySettings = {}) {
    if (!envGroup) return;
    const opts = isPlainObject(qualitySettings) ? qualitySettings : {};
    const qualityName = typeof opts.qualityName === 'string' ? opts.qualityName : 'medium';
    const starMap = ENGINE_CONFIG.environment.starCountByQuality;
    const baseStars = starMap[qualityName] || starMap.medium;
    const scale = isFiniteNumber(opts.particleScale) ? clamp(opts.particleScale, 0.3, 1.5) : 1.0;
    buildStarField(Math.round(baseStars * scale));
  }

  function setSpaceColor(colorValue) {
    if (!sceneRef) return;
    sceneRef.setBackground(colorValue);
  }

  function setFog(colorValue, density) {
    if (!sceneRef) return;
    if (density === 0 || fogEnabled === false) {
      sceneRef.setFog(null);
      return;
    }
    const safeDensity = isFiniteNumber(density)
      ? clamp(density, 0.0001, 0.25)
      : ENGINE_CONFIG.environment.fogDensity;
    if (!fogInstance) {
      fogInstance = new THREE.FogExp2(colorValue, safeDensity);
    } else {
      fogInstance.color.set(colorValue);
      fogInstance.density = safeDensity;
    }
    sceneRef.setFog(fogInstance);
  }

  function setFogEnabled(enabled) {
    fogEnabled = Boolean(enabled);
    if (!sceneRef) return;
    sceneRef.setFog(fogEnabled ? fogInstance : null);
  }

  function setStarfieldVisible(visible) {
    if (starField) {
      starField.visible = Boolean(visible);
    }
  }

  function update(deltaSeconds) {
    if (starField && starField.visible && isFiniteNumber(deltaSeconds)) {
      starField.rotation.y += deltaSeconds * 0.0025;
    }
  }

  function dispose() {
    disposeStarField();
    if (sceneRef) {
      sceneRef.setFog(null);
    }
    fogInstance = null;
    envGroup = null;
    sceneRef = null;
  }

  return Object.freeze({
    init,
    applyQualitySettings,
    setSpaceColor,
    setFog,
    setFogEnabled,
    setStarfieldVisible,
    getStarCount: () => currentStarCount,
    update,
    dispose,
  });
}
