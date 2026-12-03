/* ==========================================================================
   SUNFALL — js/engine/lighting.js
   Сбалансированная система освещения SUNFALL: солнечный свет, орбитальный fill и тени
   ========================================================================== */

import * as THREE from 'three';
import { ENGINE_CONFIG } from '../config.js';
import { clamp, isFiniteNumber, isPlainObject } from '../utils.js';

/**
 * Создаёт менеджер освещения, адаптированный под мобильные и десктопные GPU.
 */
export function createLightingManager() {
  /** @type {THREE.Group | null} */
  let lightGroup = null;
  /** @type {THREE.HemisphereLight | null} */
  let hemisphereLight = null;
  /** @type {THREE.DirectionalLight | null} */
  let sunLight = null;
  /** @type {THREE.DirectionalLight | null} */
  let rimLight = null;

  let currentShadowMapSize = ENGINE_CONFIG.renderer.shadowMapSizes.medium;
  const tempColor = new THREE.Color();

  function configureSunShadowFrustum(light, mapSize) {
    if (!light) return;
    light.shadow.mapSize.set(mapSize, mapSize);
    light.shadow.camera.near = 1;
    light.shadow.camera.far = 65;
    const extent = 14;
    light.shadow.camera.left = -extent;
    light.shadow.camera.right = extent;
    light.shadow.camera.top = extent;
    light.shadow.camera.bottom = -extent;
    light.shadow.bias = -0.0005;
    light.shadow.normalBias = 0.02;
    light.shadow.camera.updateProjectionMatrix();
  }

  /**
   * Инициализирует световую сцену внутри группы lighting менеджера сцены.
   * @param {ReturnType<import('./scene.js').createSceneManager>} sceneManager
   * @param {Record<string, unknown>} [qualitySettings]
   */
  function init(sceneManager, qualitySettings = {}) {
    if (!sceneManager || typeof sceneManager.ensureGroup !== 'function') {
      throw new TypeError('[SUNFALL:lighting] Valid sceneManager is required.');
    }

    if (lightGroup) {
      dispose();
    }

    const cfg = ENGINE_CONFIG.lighting;
    lightGroup = sceneManager.ensureGroup('lighting');

    hemisphereLight = new THREE.HemisphereLight(
      cfg.hemisphereSkyColor,
      cfg.hemisphereGroundColor,
      cfg.hemisphereIntensity
    );
    hemisphereLight.name = 'SUNFALL_HemisphereLight';

    sunLight = new THREE.DirectionalLight(cfg.sunColor, cfg.sunIntensity);
    sunLight.name = 'SUNFALL_SolarKeyLight';
    sunLight.position.set(cfg.sunPosition.x, cfg.sunPosition.y, cfg.sunPosition.z);

    rimLight = new THREE.DirectionalLight(cfg.rimColor, cfg.rimIntensity);
    rimLight.name = 'SUNFALL_OrbitalRimLight';
    rimLight.position.set(cfg.rimPosition.x, cfg.rimPosition.y, cfg.rimPosition.z);
    rimLight.castShadow = false;

    lightGroup.add(hemisphereLight);
    lightGroup.add(sunLight);
    lightGroup.add(sunLight.target);
    lightGroup.add(rimLight);

    applyQualitySettings(qualitySettings);

    return {
      hemisphereLight,
      sunLight,
      rimLight,
    };
  }

  function applyQualitySettings(qualitySettings = {}) {
    if (!sunLight) return;
    const opts = isPlainObject(qualitySettings) ? qualitySettings : {};
    const shadowsEnabled = Boolean(opts.shadows);
    const nextMapSize = isFiniteNumber(opts.shadowMapSize)
      ? clamp(Math.round(opts.shadowMapSize), 256, 4096)
      : ENGINE_CONFIG.renderer.shadowMapSizes.medium;

    sunLight.castShadow = shadowsEnabled;
    if (shadowsEnabled) {
      if (nextMapSize !== currentShadowMapSize && sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
      currentShadowMapSize = nextMapSize;
      configureSunShadowFrustum(sunLight, currentShadowMapSize);
    }
  }

  function setSunDirection(x, y, z) {
    if (!sunLight) return;
    sunLight.position.set(
      isFiniteNumber(x) ? x : ENGINE_CONFIG.lighting.sunPosition.x,
      isFiniteNumber(y) ? y : ENGINE_CONFIG.lighting.sunPosition.y,
      isFiniteNumber(z) ? z : ENGINE_CONFIG.lighting.sunPosition.z
    );
  }

  function setSunIntensity(intensity) {
    if (!sunLight || !isFiniteNumber(intensity)) return;
    sunLight.intensity = clamp(intensity, 0, 12);
  }

  function setSunColor(colorValue) {
    if (!sunLight) return;
    tempColor.set(colorValue);
    sunLight.color.copy(tempColor);
  }

  function setHemisphereIntensity(intensity) {
    if (!hemisphereLight || !isFiniteNumber(intensity)) return;
    hemisphereLight.intensity = clamp(intensity, 0, 4);
  }

  function setRimIntensity(intensity) {
    if (!rimLight || !isFiniteNumber(intensity)) return;
    rimLight.intensity = clamp(intensity, 0, 4);
  }

  function getActiveLightCount() {
    let count = 0;
    if (hemisphereLight && hemisphereLight.visible) count += 1;
    if (sunLight && sunLight.visible) count += 1;
    if (rimLight && rimLight.visible) count += 1;
    return count;
  }

  function update(_deltaSeconds) {
    // Хук для будущих солнечных вспышек и динамики освещения
  }

  function dispose() {
    if (sunLight?.shadow?.map) {
      sunLight.shadow.map.dispose();
      sunLight.shadow.map = null;
    }
    if (lightGroup) {
      if (hemisphereLight) lightGroup.remove(hemisphereLight);
      if (sunLight) {
        lightGroup.remove(sunLight.target);
        lightGroup.remove(sunLight);
      }
      if (rimLight) lightGroup.remove(rimLight);
    }
    if (hemisphereLight && typeof hemisphereLight.dispose === 'function') {
      hemisphereLight.dispose();
    }
    if (sunLight && typeof sunLight.dispose === 'function') {
      sunLight.dispose();
    }
    if (rimLight && typeof rimLight.dispose === 'function') {
      rimLight.dispose();
    }
    hemisphereLight = null;
    sunLight = null;
    rimLight = null;
    lightGroup = null;
  }

  return Object.freeze({
    init,
    getLightGroup: () => lightGroup,
    getLights: () => ({
      hemisphereLight,
      sunLight,
      rimLight,
    }),
    getActiveLightCount,
    applyQualitySettings,
    setSunDirection,
    setSunIntensity,
    setSunColor,
    setHemisphereIntensity,
    setRimIntensity,
    update,
    dispose,
  });
}
