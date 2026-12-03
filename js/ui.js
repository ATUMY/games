/* ==========================================================================
   SUNFALL — js/ui.js
   Единый контроллер интерфейса: экраны, меню, HUD, уведомления и диалоги
   ========================================================================== */

import { GAME_CONFIG } from './config.js';
import { EVENT_TYPES, eventBus } from './events.js';
import { i18n } from './localization.js';
import { gameState } from './state.js';
import { clamp, formatNumber, formatTime, getElement, isElement, isFiniteNumber, isNonEmptyString, isPlainObject } from './utils.js';

const STATUS_CLASSES = ['status-normal', 'status-warning', 'status-danger', 'status-critical'];

const REQUIRED_CORE_IDS = [
  '#app',
  '#loading-screen',
  '#main-menu',
  '#game-container',
  '#canvas-container',
  '#game-ui',
  '#hud',
  '#interaction-hint',
  '#dialogue-container',
  '#notification-container',
  '#pause-menu',
  '#settings-menu',
  '#upgrade-menu',
  '#mission-menu',
  '#inventory-menu',
  '#game-over-screen',
  '#ending-screen',
  '#touch-controls',
  '#desktop-controls',
];

/**
 * Создаёт единый менеджер пользовательского интерфейса.
 */
export function createUIManager() {
  let isInitialized = false;
  let settingsReturnScreen = 'main-menu';
  let activeUpgradeCategory = 'suit';
  let activeMissionFilter = 'active';
  const actionHandlers = new Set();
  const customPanels = new Map();
  const cleanupCallbacks = [];
  const dom = {};

  function addDomListener(element, type, handler) {
    if (!element || typeof element.addEventListener !== 'function') return;
    element.addEventListener(type, handler);
    cleanupCallbacks.push(() => element.removeEventListener(type, handler));
  }

  function emitUIAction(action, payload = {}) {
    for (const handler of Array.from(actionHandlers)) {
      try {
        handler(action, payload);
      } catch (error) {
        console.error(`[SUNFALL:ui] Action handler error (${action}):`, error);
      }
    }
  }

  function cacheDom() {
    dom.app = getElement('#app');
    dom.loadingScreen = getElement('#loading-screen');
    dom.loadingStatusText = getElement('#loading-status-text');
    dom.loadingProgressBar = getElement('#loading-progress-bar');
    dom.loadingProgressFill = getElement('#loading-progress-fill');
    dom.loadingProgressValue = getElement('#loading-progress-value');

    dom.mainMenu = getElement('#main-menu');
    dom.btnContinueGame = getElement('#btn-continue-game');
    dom.btnNewGame = getElement('#btn-new-game');
    dom.btnMainSettings = getElement('#btn-main-settings');
    dom.gameVersion = getElement('#game-version');

    dom.gameContainer = getElement('#game-container');
    dom.canvasContainer = getElement('#canvas-container');
    dom.gameUi = getElement('#game-ui');

    // HUD
    dom.hud = getElement('#hud');
    dom.hudSolarActivity = getElement('#hud-solar-activity');
    dom.hudSolarState = getElement('#hud-solar-state');
    dom.hudSolarTimer = getElement('#hud-solar-timer');
    dom.hudMoneyValue = getElement('#hud-money-value');
    dom.hudBtnMissions = getElement('#hud-btn-missions');
    dom.hudBtnInventory = getElement('#hud-btn-inventory');
    dom.hudBtnUpgrades = getElement('#hud-btn-upgrades');

    dom.hudSuitTemp = getElement('#hud-suit-temp');
    dom.hudSuitTempValue = getElement('#hud-suit-temp-value');
    dom.hudSuitTempBar = getElement('#hud-suit-temp-bar');

    dom.hudLanderTemp = getElement('#hud-lander-temp');
    dom.hudLanderTempValue = getElement('#hud-lander-temp-value');
    dom.hudLanderTempBar = getElement('#hud-lander-temp-bar');

    dom.hudOrbitTemp = getElement('#hud-orbit-temp');
    dom.hudOrbitTempValue = getElement('#hud-orbit-temp-value');
    dom.hudOrbitTempBar = getElement('#hud-orbit-temp-bar');

    dom.hudWater = getElement('#hud-water');
    dom.hudWaterValue = getElement('#hud-water-value');
    dom.hudWaterBar = getElement('#hud-water-bar');

    dom.hudFuel = getElement('#hud-fuel');
    dom.hudFuelValue = getElement('#hud-fuel-value');
    dom.hudFuelBar = getElement('#hud-fuel-bar');

    dom.hudEnergy = getElement('#hud-energy');
    dom.hudEnergyValue = getElement('#hud-energy-value');
    dom.hudEnergyBar = getElement('#hud-energy-bar');

    dom.hudShipHull = getElement('#hud-ship-hull');
    dom.hudShipHullValue = getElement('#hud-ship-hull-value');
    dom.hudShipHullBar = getElement('#hud-ship-hull-bar');

    dom.hudMissionTitle = getElement('#hud-mission-title');
    dom.hudMissionObjective = getElement('#hud-mission-objective');
    dom.hudMissionProgress = getElement('#hud-mission-progress');

    // Вспомогательные слои в игре
    dom.notificationContainer = getElement('#notification-container');
    dom.interactionHint = getElement('#interaction-hint');
    dom.interactionHintKey = getElement('#interaction-hint-key');
    dom.interactionHintText = getElement('#interaction-hint-text');
    dom.interactionHintTarget = getElement('#interaction-hint-target');

    dom.dialogueContainer = getElement('#dialogue-container');
    dom.dialogueSpeaker = getElement('#dialogue-speaker');
    dom.dialogueText = getElement('#dialogue-text');
    dom.dialogueChoices = getElement('#dialogue-choices');
    dom.dialogueBtnSkip = getElement('#dialogue-btn-skip');
    dom.dialogueBtnContinue = getElement('#dialogue-btn-continue');

    // Меню паузы
    dom.pauseMenu = getElement('#pause-menu');
    dom.btnPauseResume = getElement('#btn-pause-resume');
    dom.btnPauseMissions = getElement('#btn-pause-missions');
    dom.btnPauseInventory = getElement('#btn-pause-inventory');
    dom.btnPauseUpgrades = getElement('#btn-pause-upgrades');
    dom.btnPauseSettings = getElement('#btn-pause-settings');
    dom.btnPauseSave = getElement('#btn-pause-save');
    dom.btnPauseMainMenu = getElement('#btn-pause-main-menu');

    // Меню настроек
    dom.settingsMenu = getElement('#settings-menu');
    dom.settingLanguage = getElement('#setting-language');
    dom.settingGraphicsQuality = getElement('#setting-graphics-quality');
    dom.settingSfxVolume = getElement('#setting-sfx-volume');
    dom.settingSfxVolumeValue = getElement('#setting-sfx-volume-value');
    dom.settingMusicVolume = getElement('#setting-music-volume');
    dom.settingMusicVolumeValue = getElement('#setting-music-volume-value');
    dom.settingCameraSensitivity = getElement('#setting-camera-sensitivity');
    dom.settingCameraSensitivityValue = getElement('#setting-camera-sensitivity-value');
    dom.settingCameraInvert = getElement('#setting-camera-invert');
    dom.settingFullscreen = getElement('#setting-fullscreen');
    dom.settingControlScheme = getElement('#setting-control-scheme');
    dom.btnSettingsReset = getElement('#btn-settings-reset');
    dom.btnSettingsBack = getElement('#btn-settings-back');

    // Меню улучшений
    dom.upgradeMenu = getElement('#upgrade-menu');
    dom.upgradeMenuBalance = getElement('#upgrade-menu-balance');
    dom.upgradeCategories = getElement('#upgrade-categories');
    dom.upgradeList = getElement('#upgrade-list');
    dom.upgradeEmptyState = getElement('#upgrade-empty-state');
    dom.btnUpgradesClose = getElement('#btn-upgrades-close');

    // Меню заданий
    dom.missionMenu = getElement('#mission-menu');
    dom.missionTabs = getElement('#mission-tabs');
    dom.missionList = getElement('#mission-list');
    dom.missionEmptyState = getElement('#mission-empty-state');
    dom.btnMissionsClose = getElement('#btn-missions-close');

    // Меню инвентаря
    dom.inventoryMenu = getElement('#inventory-menu');
    dom.inventoryCapacityValue = getElement('#inventory-capacity-value');
    dom.inventoryGrid = getElement('#inventory-grid');
    dom.inventoryEmptyState = getElement('#inventory-empty-state');
    dom.inventoryItemDetails = getElement('#inventory-item-details');
    dom.inventoryDetailName = getElement('#inventory-detail-name');
    dom.inventoryDetailDesc = getElement('#inventory-detail-desc');
    dom.inventoryDetailActions = getElement('#inventory-detail-actions');
    dom.btnInventoryClose = getElement('#btn-inventory-close');

    // Экраны завершения
    dom.gameOverScreen = getElement('#game-over-screen');
    dom.gameOverReason = getElement('#game-over-reason');
    dom.gameOverStats = getElement('#game-over-stats');
    dom.btnGameOverRetry = getElement('#btn-game-over-retry');
    dom.btnGameOverMainMenu = getElement('#btn-game-over-main-menu');

    dom.endingScreen = getElement('#ending-screen');
    dom.endingBranchTitle = getElement('#ending-branch-title');
    dom.endingSummary = getElement('#ending-summary');
    dom.endingStats = getElement('#ending-stats');
    dom.btnEndingNewGame = getElement('#btn-ending-new-game');
    dom.btnEndingMainMenu = getElement('#btn-ending-main-menu');

    // Шаблоны
    dom.tplNotificationItem = getElement('#tpl-notification-item');
    dom.tplDialogueChoice = getElement('#tpl-dialogue-choice');
    dom.tplUpgradeItem = getElement('#tpl-upgrade-item');
    dom.tplMissionItem = getElement('#tpl-mission-item');
    dom.tplInventoryItem = getElement('#tpl-inventory-item');
  }

  function validateRequiredElements() {
    const missing = [];
    for (const selector of REQUIRED_CORE_IDS) {
      if (!getElement(selector)) {
        missing.push(selector);
      }
    }
    return {
      valid: missing.length === 0,
      missing,
    };
  }

  function setScreenVisibility(screenName) {
    const state = gameState.getState();
    const isGameRunning = Boolean(state.meta?.isRunning);

    const screenElements = {
      loading: dom.loadingScreen,
      'main-menu': dom.mainMenu,
      pause: dom.pauseMenu,
      settings: dom.settingsMenu,
      upgrades: dom.upgradeMenu,
      missions: dom.missionMenu,
      inventory: dom.inventoryMenu,
      'game-over': dom.gameOverScreen,
      ending: dom.endingScreen,
    };

    for (const [name, el] of Object.entries(screenElements)) {
      if (el) {
        el.hidden = name !== screenName;
      }
    }

    for (const [name, el] of customPanels.entries()) {
      if (el) {
        el.hidden = name !== screenName;
      }
    }

    if (dom.gameContainer) {
      const showGameContainer = screenName !== 'loading' && screenName !== 'main-menu' && (screenName === 'game' || isGameRunning);
      dom.gameContainer.hidden = !showGameContainer;
    }

    if (dom.app) {
      dom.app.setAttribute('data-screen', screenName);
    }
  }

  function showScreen(screenName) {
    const previousScreen = gameState.getSection('meta')?.currentScreen || 'loading';
    if (screenName === 'settings' && previousScreen !== 'settings') {
      settingsReturnScreen = previousScreen;
    }

    gameState.setScreen(screenName);
    setScreenVisibility(screenName);
    eventBus.emit(EVENT_TYPES.UI_SCREEN_CHANGED, {
      screen: screenName,
      previousScreen,
    });
  }

  function openMainMenu(hasSavedGame = false) {
    if (dom.btnContinueGame) {
      dom.btnContinueGame.hidden = !hasSavedGame;
    }
    showScreen('main-menu');
  }

  function closeMainMenu() {
    if (dom.mainMenu) {
      dom.mainMenu.hidden = true;
    }
  }

  function openPauseMenu() {
    gameState.setMeta({ isPaused: true });
    showScreen('pause');
  }

  function closePauseMenu() {
    gameState.setMeta({ isPaused: false });
    showScreen('game');
  }

  function openSettings(fromScreen = null) {
    if (isNonEmptyString(fromScreen)) {
      settingsReturnScreen = fromScreen;
    }
    syncSettingsForm(gameState.getSection('settings'));
    showScreen('settings');
  }

  function closeSettings() {
    const target = settingsReturnScreen && settingsReturnScreen !== 'settings' ? settingsReturnScreen : 'main-menu';
    showScreen(target);
  }

  function openMissions(missions = null) {
    if (Array.isArray(missions)) {
      renderMissions(missions);
    } else {
      const economy = gameState.getSection('economy');
      const list = activeMissionFilter === 'completed' ? economy?.completedMissions : economy?.activeMissions;
      renderMissions(Array.isArray(list) ? list : []);
    }
    showScreen('missions');
  }

  function openInventory() {
    const economy = gameState.getSection('economy');
    renderInventory(economy?.inventory || [], economy?.inventoryCapacity || 0);
    showScreen('inventory');
  }

  function openUpgrades(upgrades = []) {
    const economy = gameState.getSection('economy');
    if (dom.upgradeMenuBalance) {
      dom.upgradeMenuBalance.textContent = formatNumber(economy?.money || 0, i18n.getLanguage());
    }
    renderUpgrades(upgrades);
    showScreen('upgrades');
  }

  function registerPanel(panelName, selectorOrElement) {
    if (!isNonEmptyString(panelName)) return false;
    const el = isElement(selectorOrElement) ? selectorOrElement : getElement(selectorOrElement);
    if (!el) return false;
    customPanels.set(panelName, el);
    return true;
  }

  function updateLoadingProgress(percent, statusKeyOrText, state = 'loading') {
    const clamped = clamp(Math.round(percent), 0, 100);
    if (dom.loadingProgressBar) {
      dom.loadingProgressBar.setAttribute('aria-valuenow', String(clamped));
    }
    if (dom.loadingProgressFill) {
      dom.loadingProgressFill.style.width = `${clamped}%`;
    }
    if (dom.loadingProgressValue) {
      dom.loadingProgressValue.textContent = `${clamped}%`;
    }
    if (dom.loadingStatusText && isNonEmptyString(statusKeyOrText)) {
      dom.loadingStatusText.textContent = i18n.t(statusKeyOrText);
    }
    if (dom.loadingScreen) {
      dom.loadingScreen.setAttribute('data-state', state);
      dom.loadingScreen.setAttribute('aria-busy', state === 'loading' ? 'true' : 'false');
    }
  }

  function applyStatStatus(container, valueEl, barEl, displayText, ratio, status) {
    if (valueEl) {
      valueEl.textContent = displayText;
    }
    if (barEl && isFiniteNumber(ratio)) {
      barEl.style.width = `${clamp(ratio * 100, 0, 100).toFixed(1)}%`;
    }
    if (container && isNonEmptyString(status)) {
      container.setAttribute('data-status', status);
      container.classList.remove(...STATUS_CLASSES);
      container.classList.add(`status-${status}`);
    }
  }

  function resolveTemperatureStatus(tempCelsius) {
    if (!isFiniteNumber(tempCelsius)) return 'normal';
    if (tempCelsius >= 80) return 'critical';
    if (tempCelsius >= 60) return 'danger';
    if (tempCelsius >= 45) return 'warning';
    return 'normal';
  }

  function resolveResourceStatus(percent) {
    if (!isFiniteNumber(percent)) return 'normal';
    if (percent <= 15) return 'critical';
    if (percent <= 30) return 'danger';
    if (percent <= 50) return 'warning';
    return 'normal';
  }

  function updateHud(snapshot) {
    if (!isPlainObject(snapshot)) return;
    const lang = i18n.getLanguage();
    const locale = lang === 'en' ? 'en-US' : 'ru-RU';

    const suitTemp = snapshot.player?.suitTemperature;
    if (isFiniteNumber(suitTemp)) {
      applyStatStatus(
        dom.hudSuitTemp,
        dom.hudSuitTempValue,
        dom.hudSuitTempBar,
        `${suitTemp.toFixed(1)} °C`,
        suitTemp / 100,
        resolveTemperatureStatus(suitTemp)
      );
    }

    const landerTemp = snapshot.lander?.hullTemperature;
    if (isFiniteNumber(landerTemp)) {
      applyStatStatus(
        dom.hudLanderTemp,
        dom.hudLanderTempValue,
        dom.hudLanderTempBar,
        `${landerTemp.toFixed(1)} °C`,
        landerTemp / 120,
        resolveTemperatureStatus(landerTemp)
      );
    }

    const orbitTemp = snapshot.orbitalBase?.temperature;
    if (isFiniteNumber(orbitTemp)) {
      applyStatStatus(
        dom.hudOrbitTemp,
        dom.hudOrbitTempValue,
        dom.hudOrbitTempBar,
        `${orbitTemp.toFixed(1)} °C`,
        orbitTemp / 100,
        resolveTemperatureStatus(orbitTemp)
      );
    }

    const water = snapshot.lander?.water;
    if (isFiniteNumber(water)) {
      applyStatStatus(
        dom.hudWater,
        dom.hudWaterValue,
        dom.hudWaterBar,
        `${Math.round(water)}%`,
        water / 100,
        resolveResourceStatus(water)
      );
    }

    const fuel = snapshot.lander?.fuel;
    if (isFiniteNumber(fuel)) {
      applyStatStatus(
        dom.hudFuel,
        dom.hudFuelValue,
        dom.hudFuelBar,
        `${Math.round(fuel)}%`,
        fuel / 100,
        resolveResourceStatus(fuel)
      );
    }

    const energy = snapshot.lander?.energy;
    if (isFiniteNumber(energy)) {
      applyStatStatus(
        dom.hudEnergy,
        dom.hudEnergyValue,
        dom.hudEnergyBar,
        `${Math.round(energy)}%`,
        energy / 100,
        resolveResourceStatus(energy)
      );
    }

    const hull = snapshot.lander?.integrity;
    if (isFiniteNumber(hull)) {
      applyStatStatus(
        dom.hudShipHull,
        dom.hudShipHullValue,
        dom.hudShipHullBar,
        `${Math.round(hull)}%`,
        hull / 100,
        resolveResourceStatus(hull)
      );
    }

    if (dom.hudMoneyValue) {
      dom.hudMoneyValue.textContent = formatNumber(snapshot.economy?.money || 0, locale);
    }

    const solarLevel = snapshot.solar?.activityLevel || 'normal';
    if (dom.hudSolarActivity) {
      dom.hudSolarActivity.setAttribute('data-solar-level', solarLevel);
    }
    if (dom.hudSolarState) {
      dom.hudSolarState.textContent = i18n.t(`solar.level.${solarLevel}`);
    }
    if (dom.hudSolarTimer) {
      const timer = snapshot.solar?.nextEventTimer;
      dom.hudSolarTimer.textContent = isFiniteNumber(timer) ? formatTime(timer) : '--:--';
    }

    const currentMissionId = snapshot.economy?.currentMissionId;
    const activeMissions = Array.isArray(snapshot.economy?.activeMissions)
      ? snapshot.economy.activeMissions
      : [];
    const currentMission = activeMissions.find((m) => m && m.id === currentMissionId) || null;

    if (dom.hudMissionTitle) {
      dom.hudMissionTitle.textContent = currentMission
        ? i18n.t(currentMission.titleKey || currentMission.title || 'hud.missionNone')
        : i18n.t('hud.missionNone');
    }
    if (dom.hudMissionObjective) {
      dom.hudMissionObjective.textContent = currentMission?.objectiveKey
        ? i18n.t(currentMission.objectiveKey)
        : currentMission?.objective || '';
    }
    if (dom.hudMissionProgress) {
      dom.hudMissionProgress.textContent = currentMission?.progressText || '';
    }
  }

  function showNotification(options = {}) {
    if (!dom.notificationContainer || !dom.tplNotificationItem) return null;
    const { titleKey, title, messageKey, message, severity = 'info', durationMs = 4000 } = options;

    const fragment = dom.tplNotificationItem.content.cloneNode(true);
    const root = fragment.querySelector('.notification-item');
    if (!root) return null;

    root.setAttribute('data-severity', severity);
    const titleEl = root.querySelector('.notification-item__title');
    const msgEl = root.querySelector('.notification-item__message');

    if (titleEl) {
      titleEl.textContent = titleKey ? i18n.t(titleKey) : title || '';
    }
    if (msgEl) {
      msgEl.textContent = messageKey ? i18n.t(messageKey) : message || '';
    }

    dom.notificationContainer.appendChild(root);

    if (isFiniteNumber(durationMs) && durationMs > 0) {
      window.setTimeout(() => {
        if (root.parentNode) {
          root.parentNode.removeChild(root);
        }
      }, durationMs);
    }

    return root;
  }

  function showInteractionHint(options = {}) {
    if (!dom.interactionHint) return;
    if (dom.interactionHintKey && isNonEmptyString(options.key)) {
      dom.interactionHintKey.textContent = options.key;
    }
    if (dom.interactionHintText) {
      dom.interactionHintText.textContent = options.textKey
        ? i18n.t(options.textKey)
        : options.text || i18n.t('interaction.prompt');
    }
    if (dom.interactionHintTarget) {
      dom.interactionHintTarget.textContent = options.targetKey
        ? i18n.t(options.targetKey)
        : options.target || '';
    }
    dom.interactionHint.hidden = false;
  }

  function hideInteractionHint() {
    if (dom.interactionHint) {
      dom.interactionHint.hidden = true;
    }
  }

  function showDialogue(options = {}) {
    if (!dom.dialogueContainer) return;
    const { speakerKey, speaker, textKey, text, choices = [], canSkip = true } = options;

    if (dom.dialogueSpeaker) {
      dom.dialogueSpeaker.textContent = speakerKey ? i18n.t(speakerKey) : speaker || '';
    }
    if (dom.dialogueText) {
      dom.dialogueText.textContent = textKey ? i18n.t(textKey) : text || '';
    }
    if (dom.dialogueBtnSkip) {
      dom.dialogueBtnSkip.hidden = !canSkip;
    }

    if (dom.dialogueChoices) {
      dom.dialogueChoices.textContent = '';
      if (Array.isArray(choices) && choices.length > 0 && dom.tplDialogueChoice) {
        for (const choice of choices) {
          const frag = dom.tplDialogueChoice.content.cloneNode(true);
          const btn = frag.querySelector('.dialogue-choice-btn');
          if (!btn) continue;
          btn.textContent = choice.labelKey ? i18n.t(choice.labelKey) : choice.label || '';
          btn.addEventListener('click', () => {
            emitUIAction('dialogue-choice', { choiceId: choice.id, choice });
          });
          dom.dialogueChoices.appendChild(btn);
        }
      }
    }

    if (dom.dialogueBtnContinue) {
      dom.dialogueBtnContinue.hidden = Array.isArray(choices) && choices.length > 0;
    }

    dom.dialogueContainer.hidden = false;
  }

  function hideDialogue() {
    if (dom.dialogueContainer) {
      dom.dialogueContainer.hidden = true;
    }
  }

  function renderMissions(missions = []) {
    if (!dom.missionList) return;
    for (const child of Array.from(dom.missionList.children)) {
      if (child !== dom.missionEmptyState) {
        child.remove();
      }
    }

    const filtered = missions.filter((m) =>
      activeMissionFilter === 'completed' ? m?.status === 'completed' : m?.status !== 'completed'
    );

    if (dom.missionEmptyState) {
      dom.missionEmptyState.hidden = filtered.length > 0;
    }

    if (!dom.tplMissionItem) return;
    for (const mission of filtered) {
      const frag = dom.tplMissionItem.content.cloneNode(true);
      const card = frag.querySelector('.mission-card');
      if (!card) continue;
      card.setAttribute('data-status', mission.status || 'active');
      const titleEl = card.querySelector('.mission-card__title');
      const stateEl = card.querySelector('.mission-card__state');
      const descEl = card.querySelector('.mission-card__desc');
      const progressEl = card.querySelector('.mission-card__progress');

      if (titleEl) titleEl.textContent = mission.titleKey ? i18n.t(mission.titleKey) : mission.title || '';
      if (stateEl) stateEl.textContent = mission.stateText || '';
      if (descEl) descEl.textContent = mission.descKey ? i18n.t(mission.descKey) : mission.desc || '';
      if (progressEl) progressEl.textContent = mission.progressText || '';
      dom.missionList.appendChild(card);
    }
  }

  function renderUpgrades(upgrades = []) {
    if (!dom.upgradeList) return;
    for (const child of Array.from(dom.upgradeList.children)) {
      if (child !== dom.upgradeEmptyState) {
        child.remove();
      }
    }

    const filtered = upgrades.filter((u) => !u?.category || u.category === activeUpgradeCategory);
    if (dom.upgradeEmptyState) {
      dom.upgradeEmptyState.hidden = filtered.length > 0;
    }

    if (!dom.tplUpgradeItem) return;
    for (const item of filtered) {
      const frag = dom.tplUpgradeItem.content.cloneNode(true);
      const card = frag.querySelector('.upgrade-card');
      if (!card) continue;

      const titleEl = card.querySelector('.upgrade-card__title');
      const levelEl = card.querySelector('.upgrade-card__level');
      const descEl = card.querySelector('.upgrade-card__desc');
      const costEl = card.querySelector('.upgrade-card__cost');
      const buyBtn = card.querySelector('.upgrade-card__buy-btn');

      if (titleEl) titleEl.textContent = item.titleKey ? i18n.t(item.titleKey) : item.title || '';
      if (levelEl) levelEl.textContent = item.levelText || '';
      if (descEl) descEl.textContent = item.descKey ? i18n.t(item.descKey) : item.desc || '';
      if (costEl) costEl.textContent = item.cost !== undefined ? String(item.cost) : '';
      if (buyBtn) {
        buyBtn.textContent = i18n.t('upgrade.buy');
        buyBtn.disabled = Boolean(item.locked || item.maxed);
        buyBtn.addEventListener('click', () => {
          emitUIAction('buy-upgrade', { upgradeId: item.id, item });
        });
      }

      dom.upgradeList.appendChild(card);
    }
  }

  function renderInventory(items = [], capacity = 0) {
    if (!dom.inventoryGrid) return;
    for (const child of Array.from(dom.inventoryGrid.children)) {
      if (child !== dom.inventoryEmptyState) {
        child.remove();
      }
    }

    const totalCount = Array.isArray(items) ? items.length : 0;
    if (dom.inventoryCapacityValue) {
      dom.inventoryCapacityValue.textContent = `${totalCount} / ${capacity}`;
    }
    if (dom.inventoryEmptyState) {
      dom.inventoryEmptyState.hidden = totalCount > 0;
    }

    if (!dom.tplInventoryItem || !Array.isArray(items)) return;
    for (const item of items) {
      const frag = dom.tplInventoryItem.content.cloneNode(true);
      const slot = frag.querySelector('.inventory-slot');
      if (!slot) continue;

      const nameEl = slot.querySelector('.inventory-slot__name');
      const qtyEl = slot.querySelector('.inventory-slot__qty');
      if (nameEl) nameEl.textContent = item.nameKey ? i18n.t(item.nameKey) : item.name || '';
      if (qtyEl) qtyEl.textContent = item.quantity !== undefined ? `x${item.quantity}` : '';

      slot.addEventListener('click', () => {
        if (dom.inventoryItemDetails) {
          dom.inventoryItemDetails.hidden = false;
        }
        if (dom.inventoryDetailName) {
          dom.inventoryDetailName.textContent = item.nameKey ? i18n.t(item.nameKey) : item.name || '';
        }
        if (dom.inventoryDetailDesc) {
          dom.inventoryDetailDesc.textContent = item.descKey ? i18n.t(item.descKey) : item.desc || '';
        }
        emitUIAction('select-inventory-item', { item });
      });

      dom.inventoryGrid.appendChild(slot);
    }
  }

  function syncSettingsForm(settings) {
    if (!isPlainObject(settings)) return;

    if (dom.settingLanguage && isNonEmptyString(settings.language)) {
      dom.settingLanguage.value = settings.language;
    }
    if (dom.settingGraphicsQuality && isNonEmptyString(settings.graphicsQuality)) {
      dom.settingGraphicsQuality.value = settings.graphicsQuality;
    }
    if (dom.settingSfxVolume && isFiniteNumber(settings.sfxVolume)) {
      const sfxPct = Math.round(settings.sfxVolume * 100);
      dom.settingSfxVolume.value = String(sfxPct);
      if (dom.settingSfxVolumeValue) dom.settingSfxVolumeValue.textContent = `${sfxPct}%`;
    }
    if (dom.settingMusicVolume && isFiniteNumber(settings.musicVolume)) {
      const musicPct = Math.round(settings.musicVolume * 100);
      dom.settingMusicVolume.value = String(musicPct);
      if (dom.settingMusicVolumeValue) dom.settingMusicVolumeValue.textContent = `${musicPct}%`;
    }
    if (dom.settingCameraSensitivity && isFiniteNumber(settings.cameraSensitivity)) {
      const sens = clamp(settings.cameraSensitivity, 0.1, 3.0);
      dom.settingCameraSensitivity.value = sens.toFixed(1);
      if (dom.settingCameraSensitivityValue) dom.settingCameraSensitivityValue.textContent = sens.toFixed(1);
    }
    if (dom.settingCameraInvert) {
      dom.settingCameraInvert.checked = Boolean(settings.cameraInvertY);
    }
    if (dom.settingFullscreen) {
      dom.settingFullscreen.checked = Boolean(document.fullscreenElement || settings.fullscreen);
    }
    if (dom.settingControlScheme && isNonEmptyString(settings.controlScheme)) {
      dom.settingControlScheme.value = settings.controlScheme;
    }
  }

  async function toggleFullscreen(enable) {
    try {
      if (enable && !document.fullscreenElement) {
        if (document.documentElement.requestFullscreen) {
          await document.documentElement.requestFullscreen();
        }
      } else if (!enable && document.fullscreenElement) {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        }
      }
      return true;
    } catch {
      showNotification({
        severity: 'warning',
        titleKey: 'menu.settings.title',
        messageKey: 'errors.fullscreenUnavailable',
      });
      return false;
    }
  }

  function bindUiEvents() {
    const clickMap = [
      [dom.btnContinueGame, 'continue-game'],
      [dom.btnNewGame, 'new-game'],
      [dom.btnMainSettings, 'open-settings'],
      [dom.hudBtnMissions, 'open-missions'],
      [dom.hudBtnInventory, 'open-inventory'],
      [dom.hudBtnUpgrades, 'open-upgrades'],
      [dom.btnPauseResume, 'resume-game'],
      [dom.btnPauseMissions, 'open-missions'],
      [dom.btnPauseInventory, 'open-inventory'],
      [dom.btnPauseUpgrades, 'open-upgrades'],
      [dom.btnPauseSettings, 'open-settings'],
      [dom.btnPauseSave, 'save-game'],
      [dom.btnPauseMainMenu, 'return-main-menu'],
      [dom.btnSettingsReset, 'reset-settings'],
      [dom.btnSettingsBack, 'close-settings'],
      [dom.btnUpgradesClose, 'close-upgrades'],
      [dom.btnMissionsClose, 'close-missions'],
      [dom.btnInventoryClose, 'close-inventory'],
      [dom.dialogueBtnSkip, 'dialogue-skip'],
      [dom.dialogueBtnContinue, 'dialogue-continue'],
      [dom.btnGameOverRetry, 'retry-game'],
      [dom.btnGameOverMainMenu, 'return-main-menu'],
      [dom.btnEndingNewGame, 'new-game'],
      [dom.btnEndingMainMenu, 'return-main-menu'],
    ];

    for (const [el, actionName] of clickMap) {
      addDomListener(el, 'click', () => emitUIAction(actionName));
    }

    if (dom.upgradeCategories) {
      addDomListener(dom.upgradeCategories, 'click', (event) => {
        const tab = event.target instanceof Element ? event.target.closest('[data-category]') : null;
        if (!tab) return;
        activeUpgradeCategory = tab.getAttribute('data-category') || 'suit';
        for (const sibling of dom.upgradeCategories.querySelectorAll('[role="tab"]')) {
          sibling.setAttribute('aria-selected', sibling === tab ? 'true' : 'false');
        }
        emitUIAction('upgrade-category-change', { category: activeUpgradeCategory });
      });
    }

    if (dom.missionTabs) {
      addDomListener(dom.missionTabs, 'click', (event) => {
        const tab = event.target instanceof Element ? event.target.closest('[data-filter]') : null;
        if (!tab) return;
        activeMissionFilter = tab.getAttribute('data-filter') || 'active';
        for (const sibling of dom.missionTabs.querySelectorAll('[role="tab"]')) {
          sibling.setAttribute('aria-selected', sibling === tab ? 'true' : 'false');
        }
        const economy = gameState.getSection('economy');
        const list = activeMissionFilter === 'completed' ? economy?.completedMissions : economy?.activeMissions;
        renderMissions(Array.isArray(list) ? list : []);
      });
    }

    // Привязка элементов формы настроек
    addDomListener(dom.settingLanguage, 'change', (e) => {
      emitUIAction('setting-change', { key: 'language', value: e.target.value });
    });

    addDomListener(dom.settingGraphicsQuality, 'change', (e) => {
      emitUIAction('setting-change', { key: 'graphicsQuality', value: e.target.value });
    });

    addDomListener(dom.settingSfxVolume, 'input', (e) => {
      const pct = clamp(Number(e.target.value), 0, 100);
      if (dom.settingSfxVolumeValue) dom.settingSfxVolumeValue.textContent = `${pct}%`;
      emitUIAction('setting-change', { key: 'sfxVolume', value: pct / 100 });
    });

    addDomListener(dom.settingMusicVolume, 'input', (e) => {
      const pct = clamp(Number(e.target.value), 0, 100);
      if (dom.settingMusicVolumeValue) dom.settingMusicVolumeValue.textContent = `${pct}%`;
      emitUIAction('setting-change', { key: 'musicVolume', value: pct / 100 });
    });

    addDomListener(dom.settingCameraSensitivity, 'input', (e) => {
      const val = clamp(Number(e.target.value), 0.1, 3.0);
      if (dom.settingCameraSensitivityValue) dom.settingCameraSensitivityValue.textContent = val.toFixed(1);
      emitUIAction('setting-change', { key: 'cameraSensitivity', value: val });
    });

    addDomListener(dom.settingCameraInvert, 'change', (e) => {
      emitUIAction('setting-change', { key: 'cameraInvertY', value: Boolean(e.target.checked) });
    });

    addDomListener(dom.settingFullscreen, 'change', async (e) => {
      const requested = Boolean(e.target.checked);
      const ok = await toggleFullscreen(requested);
      if (!ok) {
        e.target.checked = Boolean(document.fullscreenElement);
      }
      emitUIAction('setting-change', { key: 'fullscreen', value: Boolean(document.fullscreenElement) });
    });

    addDomListener(dom.settingControlScheme, 'change', (e) => {
      emitUIAction('setting-change', { key: 'controlScheme', value: e.target.value });
    });

    addDomListener(document, 'fullscreenchange', () => {
      const isFs = Boolean(document.fullscreenElement);
      if (dom.app) dom.app.setAttribute('data-fullscreen', isFs ? 'true' : 'false');
      if (dom.settingFullscreen) dom.settingFullscreen.checked = isFs;
    });
  }

  function init() {
    if (isInitialized) return;
    isInitialized = true;
    cacheDom();

    if (dom.gameVersion) {
      dom.gameVersion.textContent = `v${GAME_CONFIG.meta.version}`;
      dom.gameVersion.setAttribute('data-version', GAME_CONFIG.meta.version);
    }

    bindUiEvents();

    const unsubState = gameState.subscribe((snapshot) => {
      updateHud(snapshot);
    });
    cleanupCallbacks.push(unsubState);

    const unsubLang = i18n.onLanguageChange(() => {
      const snapshot = gameState.getState();
      updateHud(snapshot);
      syncSettingsForm(snapshot.settings);
    });
    cleanupCallbacks.push(unsubLang);
  }

  function destroy() {
    while (cleanupCallbacks.length > 0) {
      const dispose = cleanupCallbacks.pop();
      dispose();
    }
    actionHandlers.clear();
    customPanels.clear();
    isInitialized = false;
  }

  return Object.freeze({
    init,
    destroy,
    validateRequiredElements,
    registerPanel,
    showScreen,
    openMainMenu,
    closeMainMenu,
    openPauseMenu,
    closePauseMenu,
    openSettings,
    closeSettings,
    openMissions,
    openInventory,
    openUpgrades,
    updateLoadingProgress,
    updateHud,
    showNotification,
    showInteractionHint,
    hideInteractionHint,
    showDialogue,
    hideDialogue,
    renderMissions,
    renderUpgrades,
    renderInventory,
    syncSettingsForm,
    onAction(handler) {
      if (typeof handler !== 'function') {
        throw new TypeError('UI action handler must be a function.');
      }
      actionHandlers.add(handler);
      return () => actionHandlers.delete(handler);
    },
  });
}

export const ui = createUIManager();
