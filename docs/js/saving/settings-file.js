/**
 * Export and import of the user's settings (presets, skill sets, icon names)
 * as a JSON file: for a backup, or to move them to another browser.
 */

import { customSkillSetsForExport, importCustomSkillSets } from "../search/skill-sets.js";
import { askForFile, downloadTextFile } from "../shared/dom.js";
import { isPlainObject } from "../shared/helpers.js";
import { presetsFromSaved, redrawEverything, saveIconNames, savePresets, state } from "./state.js";

const SETTINGS_FILE_NAME = "parent-finder-settings.json";

export function exportSettings() {
  const settings = {
    presets: state.presets,
    iconNames: state.iconNames,
    skillSets: customSkillSetsForExport(),
  };
  downloadTextFile(SETTINGS_FILE_NAME, JSON.stringify(settings, null, 2));
}

export function importSettings() {
  askForFile(".json,application/json", importSettingsFile);
}

async function importSettingsFile(file) {
  let settings;
  try {
    settings = JSON.parse(await file.text());
  } catch (error) {
    alert("Not a valid JSON file: " + error.message);
    return;
  }

  const hasPresets = isPlainObject(settings) && isPlainObject(settings.presets);
  const hasSkillSets = isPlainObject(settings) && isPlainObject(settings.skillSets);
  const hasIconNames = isPlainObject(settings) && isPlainObject(settings.iconNames);
  if (!hasPresets && !hasSkillSets && !hasIconNames) {
    alert("No settings found in the file. (Veteran data is loaded with the Load JSON button.)");
    return;
  }

  const importedParts = [];
  if (hasPresets) {
    const importedPresets = presetsFromSaved(settings.presets);
    Object.assign(state.presets, importedPresets);
    savePresets();
    importedParts.push(Object.keys(importedPresets).length + " preset(s)");
  }
  if (hasSkillSets) {
    const setCount = importCustomSkillSets(settings.skillSets);
    importedParts.push(setCount + " skill set(s)");
  }
  if (hasIconNames) {
    for (const [iconValue, name] of Object.entries(settings.iconNames)) {
      if (typeof name === "string") {
        state.iconNames[iconValue] = name;
      }
    }
    saveIconNames();
    importedParts.push("icon names");
  }
  alert("Imported " + importedParts.join(", ") + ".");
  redrawEverything();
}
