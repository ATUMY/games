/* ==========================================================================
   SUNFALL — js/input.js
   Единая система ввода (ПК + Android) на Pointer Events и клавиатуре
   ========================================================================== */

import { GAME_CONFIG } from './config.js';
import { clamp, deepClone, getElement, isFiniteNumber, isMobileDevice, isPlainObject } from './utils.js';

const INPUT_FORM_TAGS = new Set(['INPUT', 'SELECT', 'TEXTAREA', 'OPTION']);

/**
 * Создаёт менеджер ввода без прямой привязки к 3D-камере или персонажу.
 */
export function createInputManager() {
  let isInitialized = false;
  let isGameplayActiveFn = () => false;

  let keyBindings = deepClone(GAME_CONFIG.input.defaultKeyBindings);
  let controlScheme = GAME_CONFIG.input.defaultControlScheme;
  let cameraSensitivity = GAME_CONFIG.input.defaultCameraSensitivity;
  let cameraInvertY = GAME_CONFIG.input.defaultCameraInvertY;

  const pressedCodes = new Set();
  const actionListeners = new Set();

  const moveVector = { x: 0, y: 0 };
  const joystickVector = { x: 0, y: 0 };
  const lookDelta = { x: 0, y: 0 };
  let wheelDelta = 0;

  const heldActions = {
    sprint: false,
    jump: false,
    waterCannon: false,
    interact: false,
    objectInteract: false,
  };

  let activeJoystickPointerId = null;
  let joystickOrigin = { x: 0, y: 0 };
  let activeCameraPointerId = null;
  let lastCameraPointer = { x: 0, y: 0 };
  let activeMouseLook = false;

  const elements = {
    app: null,
    canvasContainer: null,
    touchControls: null,
    desktopControls: null,
    joystickZone: null,
    joystickBase: null,
    joystickStick: null,
    cameraZone: null,
    btnInteract: null,
    btnWaterCannon: null,
    btnObjectInteract: null,
    btnSwitchEquipment: null,
    btnPause: null,
    pointerLockHint: null,
  };

  const cleanupCallbacks = [];

  function registerListener(target, type, handler, options) {
    if (!target || typeof target.addEventListener !== 'function') return;
    target.addEventListener(type, handler, options);
    cleanupCallbacks.push(() => target.removeEventListener(type, handler, options));
  }

  function resolveEffectiveDeviceType() {
    if (controlScheme === 'touch') return 'touch';
    if (controlScheme === 'desktop') return 'desktop';
    return isMobileDevice() ? 'touch' : 'desktop';
  }

  function syncControlModeAttributes() {
    const mode = controlScheme;
    if (elements.app) {
      elements.app.setAttribute('data-control-mode', mode);
    }
    const effective = resolveEffectiveDeviceType();
    if (elements.touchControls && elements.desktopControls) {
      const gameplayVisible = isGameplayActiveFn();
      if (!gameplayVisible) {
        elements.touchControls.hidden = true;
        elements.desktopControls.hidden = true;
      } else {
        elements.touchControls.hidden = effective !== 'touch';
        elements.desktopControls.hidden = effective !== 'desktop';
      }
    }
  }

  function isTargetInteractiveInput(target) {
    if (!target || !(target instanceof Element)) return false;
    if (INPUT_FORM_TAGS.has(target.tagName)) return true;
    return Boolean(target.closest('input, select, textarea, [contenteditable="true"]'));
  }

  function emitAction(actionName, payload = {}) {
    for (const listener of Array.from(actionListeners)) {
      try {
        listener(actionName, payload);
      } catch (error) {
        console.error('[SUNFALL:input] Action listener error:', error);
      }
    }
  }

  function findActionsByCode(code) {
    const matched = [];
    for (const [actionName, codes] of Object.entries(keyBindings)) {
      if (Array.isArray(codes) && codes.includes(code)) {
        matched.push(actionName);
      }
    }
    return matched;
  }

  function recomputeKeyboardMoveVector() {
    const forward = keyBindings.moveForward.some((code) => pressedCodes.has(code)) ? 1 : 0;
    const backward = keyBindings.moveBackward.some((code) => pressedCodes.has(code)) ? 1 : 0;
    const right = keyBindings.moveRight.some((code) => pressedCodes.has(code)) ? 1 : 0;
    const left = keyBindings.moveLeft.some((code) => pressedCodes.has(code)) ? 1 : 0;

    const kbX = right - left;
    const kbY = forward - backward;

    let x = kbX !== 0 ? kbX : joystickVector.x;
    let y = kbY !== 0 ? kbY : joystickVector.y;

    const length = Math.hypot(x, y);
    if (length > 1) {
      x /= length;
      y /= length;
    }

    moveVector.x = x;
    moveVector.y = y;
  }

  function updateJoystickVisual(offsetX, offsetY) {
    if (!elements.joystickStick) return;
    elements.joystickStick.style.transform = `translate3d(${offsetX.toFixed(1)}px, ${offsetY.toFixed(1)}px, 0)`;
  }

  function resetJoystick() {
    activeJoystickPointerId = null;
    joystickVector.x = 0;
    joystickVector.y = 0;
    if (elements.joystickZone) {
      elements.joystickZone.classList.remove('is-active');
    }
    updateJoystickVisual(0, 0);
    recomputeKeyboardMoveVector();
  }

  function resetAllInput() {
    pressedCodes.clear();
    heldActions.sprint = false;
    heldActions.jump = false;
    heldActions.waterCannon = false;
    heldActions.interact = false;
    heldActions.objectInteract = false;
    activeCameraPointerId = null;
    activeMouseLook = false;
    lookDelta.x = 0;
    lookDelta.y = 0;
    wheelDelta = 0;
    resetJoystick();

    const touchBtns = [
      elements.btnInteract,
      elements.btnWaterCannon,
      elements.btnObjectInteract,
      elements.btnSwitchEquipment,
      elements.btnPause,
    ];
    for (const btn of touchBtns) {
      if (btn) {
        btn.classList.remove('is-pressed');
      }
    }
  }

  function handleKeyDown(event) {
    if (isTargetInteractiveInput(event.target)) {
      return;
    }

    const actions = findActionsByCode(event.code);

    if (actions.includes('pause')) {
      if (!event.repeat) {
        emitAction('pause', { source: 'keyboard', code: event.code });
      }
      return;
    }

    if (!isGameplayActiveFn()) {
      return;
    }

    if (actions.length > 0 && event.code === 'Space') {
      event.preventDefault();
    }

    const wasPressed = pressedCodes.has(event.code);
    pressedCodes.add(event.code);

    if (actions.includes('sprint')) heldActions.sprint = true;
    if (actions.includes('jump')) heldActions.jump = true;
    if (actions.includes('interact')) heldActions.interact = true;
    if (actions.includes('objectInteract')) heldActions.objectInteract = true;

    recomputeKeyboardMoveVector();

    if (!wasPressed) {
      for (const action of actions) {
        if (['interact', 'objectInteract', 'switchEquipment', 'inventory', 'missions'].includes(action)) {
          emitAction(action, { source: 'keyboard', code: event.code });
        }
      }
    }
  }

  function handleKeyUp(event) {
    pressedCodes.delete(event.code);
    const actions = findActionsByCode(event.code);

    if (actions.includes('sprint')) {
      heldActions.sprint = keyBindings.sprint.some((code) => pressedCodes.has(code));
    }
    if (actions.includes('jump')) {
      heldActions.jump = keyBindings.jump.some((code) => pressedCodes.has(code));
    }
    if (actions.includes('interact')) {
      heldActions.interact = keyBindings.interact.some((code) => pressedCodes.has(code));
    }
    if (actions.includes('objectInteract')) {
      heldActions.objectInteract = keyBindings.objectInteract.some((code) => pressedCodes.has(code));
    }

    recomputeKeyboardMoveVector();
  }

  function applyLookDelta(rawDx, rawDy, sensitivityFactor) {
    const invertMultiplier = cameraInvertY ? -1 : 1;
    lookDelta.x += rawDx * sensitivityFactor * cameraSensitivity;
    lookDelta.y += rawDy * sensitivityFactor * cameraSensitivity * invertMultiplier;
  }

  function bindTouchJoystick() {
    if (!elements.joystickZone) return;

    registerListener(elements.joystickZone, 'pointerdown', (event) => {
      if (!isGameplayActiveFn() || activeJoystickPointerId !== null) return;
      event.preventDefault();
      activeJoystickPointerId = event.pointerId;

      if (typeof elements.joystickZone.setPointerCapture === 'function') {
        try {
          elements.joystickZone.setPointerCapture(event.pointerId);
        } catch {
          // Игнорируем отказ захвата на некоторых браузерах
        }
      }

      const rect = (elements.joystickBase || elements.joystickZone).getBoundingClientRect();
      joystickOrigin = {
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      };
      elements.joystickZone.classList.add('is-active');
      updateJoystickFromPointer(event.clientX, event.clientY);
    });

    registerListener(elements.joystickZone, 'pointermove', (event) => {
      if (event.pointerId !== activeJoystickPointerId) return;
      event.preventDefault();
      updateJoystickFromPointer(event.clientX, event.clientY);
    });

    const releaseJoystick = (event) => {
      if (event.pointerId !== activeJoystickPointerId) return;
      resetJoystick();
    };

    registerListener(elements.joystickZone, 'pointerup', releaseJoystick);
    registerListener(elements.joystickZone, 'pointercancel', releaseJoystick);
  }

  function updateJoystickFromPointer(clientX, clientY) {
    const maxRadius = GAME_CONFIG.input.joystickMaxRadius;
    const dx = clientX - joystickOrigin.x;
    const dy = clientY - joystickOrigin.y;
    const dist = Math.hypot(dx, dy);
    const clampedDist = Math.min(dist, maxRadius);
    const angle = Math.atan2(dy, dx);

    const offsetX = Math.cos(angle) * clampedDist;
    const offsetY = Math.sin(angle) * clampedDist;
    updateJoystickVisual(offsetX, offsetY);

    const normalizedMag = clampedDist / maxRadius;
    if (normalizedMag < GAME_CONFIG.input.joystickDeadzone) {
      joystickVector.x = 0;
      joystickVector.y = 0;
    } else {
      joystickVector.x = clamp(offsetX / maxRadius, -1, 1);
      // Экранный Y направлен вниз, поэтому инвертируем для оси вперёд/назад
      joystickVector.y = clamp(-offsetY / maxRadius, -1, 1);
    }

    recomputeKeyboardMoveVector();
  }

  function bindTouchCameraZone() {
    if (!elements.cameraZone) return;

    registerListener(elements.cameraZone, 'pointerdown', (event) => {
      if (!isGameplayActiveFn() || activeCameraPointerId !== null) return;
      activeCameraPointerId = event.pointerId;
      lastCameraPointer = { x: event.clientX, y: event.clientY };

      if (typeof elements.cameraZone.setPointerCapture === 'function') {
        try {
          elements.cameraZone.setPointerCapture(event.pointerId);
        } catch {
          // Игнорируем отказ захвата
        }
      }
    });

    registerListener(elements.cameraZone, 'pointermove', (event) => {
      if (event.pointerId !== activeCameraPointerId || !isGameplayActiveFn()) return;
      const dx = event.clientX - lastCameraPointer.x;
      const dy = event.clientY - lastCameraPointer.y;
      lastCameraPointer = { x: event.clientX, y: event.clientY };
      applyLookDelta(dx, dy, GAME_CONFIG.input.touchLookSensitivity);
    });

    const releaseCamera = (event) => {
      if (event.pointerId !== activeCameraPointerId) return;
      activeCameraPointerId = null;
    };

    registerListener(elements.cameraZone, 'pointerup', releaseCamera);
    registerListener(elements.cameraZone, 'pointercancel', releaseCamera);
  }

  function bindTouchButton(button, actionName, holdKey = null) {
    if (!button) return;

    registerListener(button, 'pointerdown', (event) => {
      if (actionName !== 'pause' && !isGameplayActiveFn()) return;
      event.preventDefault();
      button.classList.add('is-pressed');
      if (holdKey) {
        heldActions[holdKey] = true;
      }
      emitAction(actionName, { source: 'touch', phase: 'start' });
    });

    const endPress = () => {
      button.classList.remove('is-pressed');
      if (holdKey) {
        heldActions[holdKey] = false;
      }
      emitAction(actionName, { source: 'touch', phase: 'end' });
    };

    registerListener(button, 'pointerup', endPress);
    registerListener(button, 'pointercancel', endPress);
  }

  function bindDesktopPointerInput() {
    if (!elements.canvasContainer) return;

    registerListener(elements.canvasContainer, 'pointerdown', (event) => {
      if (!isGameplayActiveFn() || resolveEffectiveDeviceType() !== 'desktop') return;
      if (event.pointerType !== 'mouse') return;

      if (event.button === 0) {
        heldActions.waterCannon = true;
        emitAction('waterCannon', { source: 'mouse', phase: 'start' });
      }

      if (event.button === 2 || event.button === 0) {
        activeMouseLook = true;
        lastCameraPointer = { x: event.clientX, y: event.clientY };
      }
    });

    registerListener(window, 'pointermove', (event) => {
      if (!isGameplayActiveFn() || resolveEffectiveDeviceType() !== 'desktop') return;
      if (event.pointerType !== 'mouse') return;

      const isPointerLocked = document.pointerLockElement === elements.canvasContainer;
      if (isPointerLocked) {
        applyLookDelta(event.movementX || 0, event.movementY || 0, GAME_CONFIG.input.mouseLookSensitivity);
        return;
      }

      if (activeMouseLook) {
        const dx = event.clientX - lastCameraPointer.x;
        const dy = event.clientY - lastCameraPointer.y;
        lastCameraPointer = { x: event.clientX, y: event.clientY };
        applyLookDelta(dx, dy, GAME_CONFIG.input.mouseLookSensitivity);
      }
    });

    registerListener(window, 'pointerup', (event) => {
      if (event.pointerType !== 'mouse') return;
      if (event.button === 0 && heldActions.waterCannon) {
        heldActions.waterCannon = false;
        emitAction('waterCannon', { source: 'mouse', phase: 'end' });
      }
      activeMouseLook = false;
    });

    registerListener(elements.canvasContainer, 'wheel', (event) => {
      if (!isGameplayActiveFn()) return;
      wheelDelta += clamp(event.deltaY, -250, 250);
    }, { passive: true });
  }

  function cacheElements() {
    elements.app = getElement('#app');
    elements.canvasContainer = getElement('#canvas-container');
    elements.touchControls = getElement('#touch-controls');
    elements.desktopControls = getElement('#desktop-controls');
    elements.joystickZone = getElement('#touch-joystick-zone');
    elements.joystickBase = getElement('#touch-joystick-base');
    elements.joystickStick = getElement('#touch-joystick-stick');
    elements.cameraZone = getElement('#touch-camera-zone');
    elements.btnInteract = getElement('#touch-btn-interact');
    elements.btnWaterCannon = getElement('#touch-btn-water-cannon');
    elements.btnObjectInteract = getElement('#touch-btn-object-interact');
    elements.btnSwitchEquipment = getElement('#touch-btn-switch-equipment');
    elements.btnPause = getElement('#touch-btn-pause');
    elements.pointerLockHint = getElement('#desktop-pointer-lock-hint');
  }

  function applySettings(settings) {
    if (!isPlainObject(settings)) return;
    if (GAME_CONFIG.input.supportedSchemes.includes(settings.controlScheme)) {
      controlScheme = settings.controlScheme;
    }
    if (isFiniteNumber(settings.cameraSensitivity)) {
      cameraSensitivity = clamp(
        settings.cameraSensitivity,
        GAME_CONFIG.input.minCameraSensitivity,
        GAME_CONFIG.input.maxCameraSensitivity
      );
    }
    if (typeof settings.cameraInvertY === 'boolean') {
      cameraInvertY = settings.cameraInvertY;
    }
    syncControlModeAttributes();
  }

  function setKeyBindings(customBindings) {
    if (!isPlainObject(customBindings)) return false;
    const merged = { ...keyBindings };
    for (const [action, codes] of Object.entries(customBindings)) {
      if (Object.prototype.hasOwnProperty.call(merged, action) && Array.isArray(codes)) {
        merged[action] = codes.filter((c) => typeof c === 'string');
      }
    }
    keyBindings = merged;
    return true;
  }

  function init(options = {}) {
    if (isInitialized) return;
    isInitialized = true;

    if (typeof options.isGameplayActive === 'function') {
      isGameplayActiveFn = options.isGameplayActive;
    }

    cacheElements();
    applySettings(options.settings || {});

    registerListener(window, 'keydown', handleKeyDown);
    registerListener(window, 'keyup', handleKeyUp);
    registerListener(window, 'blur', resetAllInput);
    registerListener(document, 'visibilitychange', () => {
      if (document.hidden) {
        resetAllInput();
      }
    });

    bindTouchJoystick();
    bindTouchCameraZone();
    bindTouchButton(elements.btnWaterCannon, 'waterCannon', 'waterCannon');
    bindTouchButton(elements.btnInteract, 'interact', 'interact');
    bindTouchButton(elements.btnObjectInteract, 'objectInteract', 'objectInteract');
    bindTouchButton(elements.btnSwitchEquipment, 'switchEquipment');
    bindTouchButton(elements.btnPause, 'pause');
    bindDesktopPointerInput();

    syncControlModeAttributes();
  }

  function destroy() {
    resetAllInput();
    while (cleanupCallbacks.length > 0) {
      const dispose = cleanupCallbacks.pop();
      dispose();
    }
    actionListeners.clear();
    isInitialized = false;
  }

  return Object.freeze({
    init,
    destroy,
    resetAllInput,
    applySettings,
    syncControlModeAttributes,
    setKeyBindings,
    getKeyBindings: () => deepClone(keyBindings),
    getDeviceType: resolveEffectiveDeviceType,
    onAction(listener) {
      if (typeof listener !== 'function') {
        throw new TypeError('Input action listener must be a function.');
      }
      actionListeners.add(listener);
      return () => actionListeners.delete(listener);
    },
    getInputSnapshot() {
      return {
        deviceType: resolveEffectiveDeviceType(),
        move: { ...moveVector },
        lookDelta: { ...lookDelta },
        wheelDelta,
        actions: { ...heldActions },
      };
    },
    consumeLookDelta() {
      const delta = { x: lookDelta.x, y: lookDelta.y };
      lookDelta.x = 0;
      lookDelta.y = 0;
      return delta;
    },
    consumeWheelDelta() {
      const delta = wheelDelta;
      wheelDelta = 0;
      return delta;
    },
  });
}

export const input = createInputManager();
