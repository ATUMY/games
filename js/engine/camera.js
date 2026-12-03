/* ==========================================================================
   SUNFALL — js/engine/camera.js
   Менеджер PerspectiveCamera для вида от первого лица (ПК, планшеты, смартфоны)
   ========================================================================== */

import * as THREE from 'three';
import { ENGINE_CONFIG } from '../config.js';
import { clamp, isFiniteNumber, isMobileDevice } from '../utils.js';

const VALID_PROFILES = new Set(['desktop', 'tablet', 'mobile']);

/**
 * Создаёт менеджер основной камеры SUNFALL с нулевыми аллокациями в игровом цикле.
 */
export function createCameraManager() {
  /** @type {THREE.PerspectiveCamera | null} */
  let camera = null;
  let profile = 'desktop';
  let aspect = 9 / 16;

  // Переиспользуемые объекты без создания мусора на каждый кадр
  const lookTarget = new THREE.Vector3();
  const tempForward = new THREE.Vector3();
  const tempRight = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);

  let yaw = 0;
  let pitch = 0;
  let roll = 0;

  function detectProfileFromViewport(width, height) {
    const mobile = isMobileDevice();
    if (!mobile) {
      return 'desktop';
    }
    const minDimension = Math.min(width || 390, height || 844);
    return minDimension >= 600 ? 'tablet' : 'mobile';
  }

  function resolveFovForProfile(targetProfile) {
    return (
      ENGINE_CONFIG.camera.fovByProfile[targetProfile] ||
      ENGINE_CONFIG.camera.fovByProfile.desktop
    );
  }

  function syncRotationFromAngles() {
    if (!camera) return;
    camera.rotation.order = 'YXZ';
    camera.rotation.set(pitch, yaw, roll, 'YXZ');
  }

  function init(options = {}) {
    const width = isFiniteNumber(options.width) && options.width > 0 ? options.width : 360;
    const height = isFiniteNumber(options.height) && options.height > 0 ? options.height : 640;
    aspect = width / height;

    profile = VALID_PROFILES.has(options.profile)
      ? options.profile
      : detectProfileFromViewport(width, height);

    const fov = isFiniteNumber(options.fov)
      ? clamp(options.fov, 35, 110)
      : resolveFovForProfile(profile);
    const near = isFiniteNumber(options.near) ? options.near : ENGINE_CONFIG.camera.near;
    const far = isFiniteNumber(options.far) ? options.far : ENGINE_CONFIG.camera.far;

    camera = new THREE.PerspectiveCamera(fov, aspect, near, far);
    camera.rotation.order = 'YXZ';

    const initPos = options.position || ENGINE_CONFIG.camera.initialPosition;
    setPosition(initPos.x, initPos.y, initPos.z);

    if (options.lookAt) {
      setLookAt(options.lookAt.x, options.lookAt.y, options.lookAt.z);
    } else {
      setRotation(0, 0, 0);
    }

    return camera;
  }

  function setDeviceProfile(nextProfile, updateFov = true) {
    if (!VALID_PROFILES.has(nextProfile)) return profile;
    profile = nextProfile;
    if (camera && updateFov) {
      camera.fov = resolveFovForProfile(profile);
      camera.updateProjectionMatrix();
    }
    return profile;
  }

  function setAspect(width, height) {
    if (!camera || !isFiniteNumber(width) || !isFiniteNumber(height) || width <= 0 || height <= 0) {
      return false;
    }
    aspect = width / height;
    const autoProfile = detectProfileFromViewport(width, height);
    if (autoProfile !== profile) {
      profile = autoProfile;
      camera.fov = resolveFovForProfile(profile);
    }
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    return true;
  }

  function setFov(fovDegrees) {
    if (!camera || !isFiniteNumber(fovDegrees)) return;
    camera.fov = clamp(fovDegrees, 35, 110);
    camera.updateProjectionMatrix();
  }

  function setPosition(x, y, z) {
    if (!camera) return;
    camera.position.set(
      isFiniteNumber(x) ? x : 0,
      isFiniteNumber(y) ? y : 0,
      isFiniteNumber(z) ? z : 0
    );
  }

  function setRotation(nextPitch, nextYaw, nextRoll = 0) {
    pitch = clamp(
      isFiniteNumber(nextPitch) ? nextPitch : 0,
      ENGINE_CONFIG.camera.minPitchRad,
      ENGINE_CONFIG.camera.maxPitchRad
    );
    yaw = isFiniteNumber(nextYaw) ? nextYaw : 0;
    roll = isFiniteNumber(nextRoll) ? nextRoll : 0;
    syncRotationFromAngles();
  }

  function setLookAt(x, y, z) {
    if (!camera) return;
    lookTarget.set(
      isFiniteNumber(x) ? x : 0,
      isFiniteNumber(y) ? y : 0,
      isFiniteNumber(z) ? z : 0
    );
    camera.lookAt(lookTarget);
    camera.rotation.order = 'YXZ';
    pitch = clamp(camera.rotation.x, ENGINE_CONFIG.camera.minPitchRad, ENGINE_CONFIG.camera.maxPitchRad);
    yaw = camera.rotation.y;
    roll = camera.rotation.z;
  }

  function applyLookDelta(deltaYaw, deltaPitch) {
    if (!camera) return;
    if (isFiniteNumber(deltaYaw)) {
      yaw -= deltaYaw;
    }
    if (isFiniteNumber(deltaPitch)) {
      pitch = clamp(
        pitch - deltaPitch,
        ENGINE_CONFIG.camera.minPitchRad,
        ENGINE_CONFIG.camera.maxPitchRad
      );
    }
    syncRotationFromAngles();
  }

  function getForwardVector(target = new THREE.Vector3()) {
    if (!camera) return target.set(0, 0, -1);
    camera.getWorldDirection(tempForward);
    return target.copy(tempForward);
  }

  function getRightVector(target = new THREE.Vector3()) {
    if (!camera) return target.set(1, 0, 0);
    camera.getWorldDirection(tempForward);
    tempRight.crossVectors(tempForward, worldUp).normalize();
    return target.copy(tempRight);
  }

  function reset() {
    const pos = ENGINE_CONFIG.camera.initialPosition;
    setPosition(pos.x, pos.y, pos.z);
    setLookAt(0, 1.0, 0);
  }

  function dispose() {
    camera = null;
  }

  return Object.freeze({
    init,
    getCamera: () => camera,
    getProfile: () => profile,
    getAspect: () => aspect,
    getAngles: () => ({ pitch, yaw, roll }),
    setDeviceProfile,
    setAspect,
    setFov,
    setPosition,
    setRotation,
    setLookAt,
    applyLookDelta,
    getForwardVector,
    getRightVector,
    reset,
    dispose,
  });
}
