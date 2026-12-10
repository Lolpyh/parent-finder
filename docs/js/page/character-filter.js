/**
 * The "Include / exclude umas" panel: which characters the veteran itself
 * (main parent) and its two parents (great parents) may or may not be.
 */

import { characterName, collection, hasVeterans, pictureCardOfCharacter } from "../data/collection.js";
import { filtersChanged, state } from "../saving/state.js";
import { createElement, replaceContent } from "../shared/dom.js";
import { toggleInList } from "../shared/helpers.js";
import { characterAvatar } from "../widgets/images.js";
import { searchDropdown } from "../widgets/search-dropdown.js";

export function drawCharacterFilter() {
  const section = document.getElementById("character-filter");
  const toggleButton = document.getElementById("character-filter-toggle");
  if (!hasVeterans()) {
    section.replaceChildren();
    toggleButton.hidden = true;
    return;
  }
  const general = state.filters.general;
  const chosenCount = general.mainParentInclude.length + general.mainParentExclude.length
    + general.parentsInclude.length + general.parentsExclude.length;
  toggleButton.hidden = false;
  toggleButton.classList.toggle("collapsed", !state.view.charactersOpen);
  toggleButton.querySelector(".section-toggle-count").textContent = chosenCount ? `(${chosenCount})` : "";
  section.hidden = !state.view.charactersOpen;

  replaceContent(section,
    createElement("div", { class: "panel character-filter-columns" },
      mainParentColumn(general),
      greatParentColumn(general)));
}

function mainParentColumn(general) {
  return createElement("div", { class: "character-column" },
    createElement("h3", null, "Main parent",
      createElement("span", { class: "hint-text" }, "the veteran itself")),
    createElement("div", { class: "include-label" }, "Include"),
    characterPicker(general.mainParentInclude, "mainParentCount", "include"),
    createElement("div", { class: "exclude-label" }, "Exclude",
      createElement("span", { class: "hint-text" }, "e.g. your trainee")),
    characterPicker(general.mainParentExclude, "mainParentCount", "exclude"));
}

function greatParentColumn(general) {
  return createElement("div", { class: "character-column" },
    createElement("h3", null, "Great parents",
      createElement("span", { class: "hint-text" }, "the veteran's two parents")),
    createElement("div", { class: "include-label" }, "Include",
      createElement("span", { class: "hint-text" }, "either parent is one of these")),
    characterPicker(general.parentsInclude, "parentCount", "include"),
    createElement("div", { class: "exclude-label" }, "Exclude",
      createElement("span", { class: "hint-text" }, "neither parent is one of these")),
    characterPicker(general.parentsExclude, "parentCount", "exclude"));
}

/**
 * Chosen characters as removable chips, plus a box to add more.
 * @param {number[]} chosenIds the filter list, changed in place
 * @param {string} countField "mainParentCount" or "parentCount": offer only characters that appear there
 * @param {string} mode "include" or "exclude" (only the colour differs)
 */
function characterPicker(chosenIds, countField, mode) {
  const offeredCharacters = collection.characters.filter((character) => character[countField] > 0);
  const items = offeredCharacters.map((character) => ({
    id: character.id,
    name: character.name,
    cardId: character.cardId,
    count: character[countField],
  }));

  function addCharacter(item) {
    if (!chosenIds.includes(item.id)) {
      chosenIds.push(item.id);
    }
    filtersChanged({ redrawPanels: true });
  }

  function chosenChip(characterId) {
    const name = characterName(characterId);
    function removeCharacter() {
      toggleInList(chosenIds, characterId);
      filtersChanged({ redrawPanels: true });
    }
    return createElement("span", { class: "chosen-character" },
      characterAvatar(pictureCardOfCharacter(characterId), name, "small"),
      name,
      createElement("button", { title: "Remove", onclick: removeCharacter }, "✕"));
  }

  return createElement("div", { class: "character-picker character-picker-" + mode },
    chosenIds.map(chosenChip),
    createElement("div", { class: "character-picker-add" },
      searchDropdown(items, {
        placeholder: "+ Add character",
        isTaken: (characterId) => chosenIds.includes(characterId),
        onPick: addCharacter,
      })));
}
