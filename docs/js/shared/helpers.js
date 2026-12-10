/**
 * General helpers that have nothing to do with the page or the game.
 */

export function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** A full independent copy of plain data (objects, arrays, numbers, text). */
export function deepCopy(value) {
  return JSON.parse(JSON.stringify(value));
}

/**
 * Saved settings laid over defaults: every key of `defaults` is present in the
 * result, taken from `saved` when it has a usable value. Keys added to the
 * defaults in a newer version of the page so get their default value.
 */
export function mergeWithDefaults(defaults, saved) {
  if (!isPlainObject(saved)) {
    return deepCopy(defaults);
  }
  const merged = {};
  for (const key of Object.keys(defaults)) {
    const defaultValue = defaults[key];
    const savedValue = saved[key];
    if (!(key in saved)) {
      merged[key] = deepCopy(defaultValue);
    } else if (isPlainObject(defaultValue)) {
      merged[key] = mergeWithDefaults(defaultValue, savedValue);
    } else if (Array.isArray(defaultValue) && !Array.isArray(savedValue)) {
      merged[key] = deepCopy(defaultValue);
    } else {
      merged[key] = savedValue;
    }
  }
  return merged;
}

/** Add the value to the list, or remove it if it is already there. */
export function toggleInList(list, value) {
  const position = list.indexOf(value);
  if (position >= 0) {
    list.splice(position, 1);
  } else {
    list.push(value);
  }
}

/** A whole number from user input, kept between min and max. */
export function wholeNumberBetween(text, min, max) {
  const number = parseInt(text, 10) || 0;
  return Math.min(max, Math.max(min, number));
}
