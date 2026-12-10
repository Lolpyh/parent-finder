/**
 * Saving to the browser (localStorage). Everything is stored as JSON text
 * under a key that starts with a common prefix.
 *
 * The test pages use their own prefix, so they never touch your real saved
 * filters and presets.
 */

export const DEFAULT_STORAGE_PREFIX = "umaFinder.v1.";

export const STORAGE_KEY = {
  FILTERS_AND_VIEW: "state2",   // last used filters + view settings
  PRESETS: "presets",           // saved filter presets by name
  ICON_NAMES: "iconNames",      // your own names for the favourite icons
  SKILL_SETS: "skillSets",      // your own versions of the skill sets
  VETERANS: "veterans2",        // the loaded veteran file, in the compact form
};

// Veterans saved by the first version of the page, in an older compact form.
// They cannot be converted, so the file has to be loaded again once.
const OLD_VETERANS_KEY = "veterans";

let keyPrefix = DEFAULT_STORAGE_PREFIX;

export function setStoragePrefix(prefix) {
  keyPrefix = prefix;
}

/** Read a saved value, or `fallback` when nothing (readable) is saved. */
export function loadSaved(key, fallback) {
  try {
    const text = localStorage.getItem(keyPrefix + key);
    return text ? JSON.parse(text) : fallback;
  } catch (error) {
    // storage blocked (private window) or the saved text is broken
    return fallback;
  }
}

/** Save a value. Returns false when the browser refused (storage full or blocked). */
export function save(key, value) {
  try {
    localStorage.setItem(keyPrefix + key, JSON.stringify(value));
    return true;
  } catch (error) {
    return false;
  }
}

/** True when the browser has veterans saved by the first version of the page. */
export function hasOldSavedVeterans() {
  try {
    return localStorage.getItem(keyPrefix + OLD_VETERANS_KEY) !== null;
  } catch (error) {
    return false;
  }
}

export function removeOldSavedVeterans() {
  try {
    localStorage.removeItem(keyPrefix + OLD_VETERANS_KEY);
  } catch (error) {
    // nothing to do: blocked storage has nothing saved either
  }
}
