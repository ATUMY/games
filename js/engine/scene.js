/* ==========================================================================
   SUNFALL — js/engine/scene.js
   Менеджер Three.js сцены, именованных групп и безопасной очистки ресурсов
   ========================================================================== */

import * as THREE from 'three';
import { isNonEmptyString, isPlainObject } from '../utils.js';

const DEFAULT_GROUP_NAMES = ['environment', 'lighting', 'world', 'actors', 'effects', 'debug'];

const TEXTURE_SLOTS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
  'envMap',
  'lightMap',
  'specularMap',
];

/**
 * Создаёт менеджер сцены с подсчётом ссылок на общие GPU-ресурсы.
 */
export function createSceneManager() {
  /** @type {THREE.Scene | null} */
  let scene = null;
  /** @type {Map<string, THREE.Group>} */
  const groups = new Map();
  /** @type {Map<string, THREE.Object3D>} */
  const objectRegistry = new Map();

  /** @type {Map<object, number>} */
  const geometryRefs = new Map();
  /** @type {Map<object, number>} */
  const materialRefs = new Map();
  /** @type {Map<object, number>} */
  const textureRefs = new Map();

  function incrementRef(map, resource) {
    if (!resource) return;
    map.set(resource, (map.get(resource) || 0) + 1);
  }

  function decrementAndDispose(map, resource, forceDispose = false) {
    if (!resource) return false;
    const count = map.get(resource) || 0;
    if (forceDispose || count <= 1) {
      map.delete(resource);
      if (typeof resource.dispose === 'function') {
        resource.dispose();
      }
      return true;
    }
    map.set(resource, count - 1);
    return false;
  }

  function collectMaterials(materialOrArray) {
    if (!materialOrArray) return [];
    return Array.isArray(materialOrArray) ? materialOrArray : [materialOrArray];
  }

  function trackObjectResources(rootObject) {
    if (!rootObject || typeof rootObject.traverse !== 'function') return;
    rootObject.traverse((node) => {
      if (node.geometry) {
        incrementRef(geometryRefs, node.geometry);
      }
      if (node.material) {
        for (const material of collectMaterials(node.material)) {
          if (!material) continue;
          incrementRef(materialRefs, material);
          for (const slot of TEXTURE_SLOTS) {
            const tex = material[slot];
            if (tex && tex.isTexture) {
              incrementRef(textureRefs, tex);
            }
          }
        }
      }
    });
  }

  function untrackAndDisposeObjectResources(rootObject, forceDisposeShared = false) {
    if (!rootObject || typeof rootObject.traverse !== 'function') return;
    rootObject.traverse((node) => {
      if (node.geometry) {
        decrementAndDispose(geometryRefs, node.geometry, forceDisposeShared);
      }
      if (node.material) {
        for (const material of collectMaterials(node.material)) {
          if (!material) continue;
          for (const slot of TEXTURE_SLOTS) {
            const tex = material[slot];
            if (tex && tex.isTexture) {
              decrementAndDispose(textureRefs, tex, forceDisposeShared);
            }
          }
          decrementAndDispose(materialRefs, material, forceDisposeShared);
        }
      }
    });
  }

  function ensureGroup(groupName) {
    if (!scene) {
      throw new Error('[SUNFALL:scene] Scene must be initialized before creating groups.');
    }
    const safeName = isNonEmptyString(groupName) ? groupName.trim() : 'world';
    let group = groups.get(safeName);
    if (!group) {
      group = new THREE.Group();
      group.name = `sunfall_group_${safeName}`;
      groups.set(safeName, group);
      scene.add(group);
    }
    return group;
  }

  function init() {
    if (scene) {
      return scene;
    }
    scene = new THREE.Scene();
    scene.name = 'SUNFALL_MainScene';

    for (const groupName of DEFAULT_GROUP_NAMES) {
      ensureGroup(groupName);
    }
    return scene;
  }

  /**
   * Добавляет 3D-объект в указанную группу сцены и регистрирует его ресурсы.
   * @param {THREE.Object3D} object
   * @param {{ id?: string, group?: string }} [options]
   */
  function addObject(object, options = {}) {
    if (!scene) {
      init();
    }
    if (!object || !object.isObject3D) {
      throw new TypeError('[SUNFALL:scene] Expected a THREE.Object3D instance.');
    }

    const opts = isPlainObject(options) ? options : {};
    const groupName = isNonEmptyString(opts.group) ? opts.group : 'world';
    const targetGroup = ensureGroup(groupName);

    const objectId = isNonEmptyString(opts.id) ? opts.id.trim() : object.userData?.sunfallId || null;
    if (objectId) {
      if (objectRegistry.has(objectId)) {
        removeObject(objectId, { dispose: true });
      }
      object.userData = { ...(object.userData || {}), sunfallId: objectId, sunfallGroup: groupName };
      objectRegistry.set(objectId, object);
    } else {
      object.userData = { ...(object.userData || {}), sunfallGroup: groupName };
    }

    targetGroup.add(object);
    trackObjectResources(object);
    return object;
  }

  /**
   * Удаляет объект из сцены и освобождает неразделяемые ресурсы.
   * @param {string | THREE.Object3D} idOrObject
   * @param {{ dispose?: boolean, forceDisposeShared?: boolean }} [options]
   */
  function removeObject(idOrObject, options = {}) {
    if (!scene) return false;
    const opts = isPlainObject(options) ? options : {};
    const shouldDispose = opts.dispose !== false;
    const forceDisposeShared = Boolean(opts.forceDisposeShared);

    let target = null;
    let registryId = null;

    if (isNonEmptyString(idOrObject)) {
      registryId = idOrObject.trim();
      target = objectRegistry.get(registryId) || null;
    } else if (idOrObject && idOrObject.isObject3D) {
      target = idOrObject;
      registryId = isNonEmptyString(target.userData?.sunfallId) ? target.userData.sunfallId : null;
    }

    if (!target) return false;

    if (target.parent) {
      target.parent.remove(target);
    }

    target.traverse((node) => {
      const nodeId = node.userData?.sunfallId;
      if (isNonEmptyString(nodeId)) {
        objectRegistry.delete(nodeId);
      }
    });
    if (registryId) {
      objectRegistry.delete(registryId);
    }

    if (shouldDispose) {
      untrackAndDisposeObjectResources(target, forceDisposeShared);
    }

    return true;
  }

  function clearGroup(groupName, options = {}) {
    const group = groups.get(groupName);
    if (!group) return 0;

    const children = Array.from(group.children);
    for (const child of children) {
      removeObject(child, options);
    }
    return children.length;
  }

  function clearScene(options = {}) {
    if (!scene) return;
    for (const groupName of Array.from(groups.keys())) {
      clearGroup(groupName, options);
    }
  }

  function setBackground(background) {
    if (!scene) init();
    if (typeof background === 'number' || typeof background === 'string') {
      scene.background = new THREE.Color(background);
    } else {
      scene.background = background || null;
    }
  }

  function setFog(fog) {
    if (!scene) init();
    scene.fog = fog || null;
  }

  function getStats() {
    let meshCount = 0;
    let objectCount = 0;
    if (scene) {
      scene.traverse((obj) => {
        objectCount += 1;
        if (obj.isMesh || obj.isPoints || obj.isLine) {
          meshCount += 1;
        }
      });
    }
    return {
      groupCount: groups.size,
      registeredObjects: objectRegistry.size,
      totalNodes: objectCount,
      renderables: meshCount,
      trackedGeometries: geometryRefs.size,
      trackedMaterials: materialRefs.size,
      trackedTextures: textureRefs.size,
    };
  }

  function dispose() {
    clearScene({ dispose: true, forceDisposeShared: true });
    if (scene) {
      if (scene.background && typeof scene.background.dispose === 'function') {
        scene.background.dispose();
      }
      scene.background = null;
      scene.fog = null;
      scene.clear();
      scene = null;
    }
    groups.clear();
    objectRegistry.clear();
    geometryRefs.clear();
    materialRefs.clear();
    textureRefs.clear();
  }

  return Object.freeze({
    init,
    getScene: () => scene,
    getGroup: (name) => groups.get(name) || null,
    ensureGroup,
    addObject,
    removeObject,
    getObjectById: (id) => (isNonEmptyString(id) ? objectRegistry.get(id.trim()) || null : null),
    hasObject: (id) => (isNonEmptyString(id) ? objectRegistry.has(id.trim()) : false),
    clearGroup,
    clearScene,
    setBackground,
    setFog,
    getStats,
    dispose,
  });
}
