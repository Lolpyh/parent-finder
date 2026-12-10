/**
 * A text box with a list under it that narrows as you type. Used to pick
 * sparks and characters. Arrow keys move in the list, Enter picks.
 */

import { createElement } from "../shared/dom.js";
import { sparkDot } from "./controls.js";
import { characterAvatar } from "./images.js";

// Long lists are cut here: typing narrows them down anyway.
const MAX_ITEMS_SHOWN = 80;

/**
 * @param {object[]} items { id, name, kind?, cardId?, detail?, count? }
 *   kind: spark kind, shown as a coloured dot; cardId: character picture instead
 *   detail and count: grey text on the right
 * @param {object} options
 *   placeholder        text in the empty box
 *   shownText          the current choice, shown when not typing (rule rows)
 *   onPick(item)       called when an item is picked
 *   isTaken(id)        items already chosen are greyed out
 *   keepOpenAfterPick  stay open to pick several (preferred list)
 */
export function searchDropdown(items, options) {
  const shownText = options.shownText || "";
  const textBox = createElement("input", {
    type: "text",
    placeholder: options.placeholder || "Search…",
    value: shownText,
  });
  const list = createElement("div", { class: "search-dropdown-list", hidden: true });
  const dropdown = createElement("div", { class: "search-dropdown" }, textBox, list);
  let highlightedIndex = 0;
  let matchingItems = [];

  function findMatchingItems() {
    // While the box only shows the current choice, list everything.
    const isTyping = textBox.value !== shownText || shownText === "";
    if (!isTyping) {
      return items.slice(0, MAX_ITEMS_SHOWN);
    }
    const words = textBox.value.toLowerCase().split(/\s+/).filter(Boolean);
    const matches = items.filter((item) => {
      const name = item.name.toLowerCase();
      return words.every((word) => name.includes(word));
    });
    return matches.slice(0, MAX_ITEMS_SHOWN);
  }

  function listRow(item, index) {
    let rowClass = "search-dropdown-item";
    if (index === highlightedIndex) {
      rowClass += " highlighted";
    }
    if (options.isTaken && options.isTaken(item.id)) {
      rowClass += " already-chosen";
    }
    let picture = null;
    if (item.cardId !== undefined) {
      picture = characterAvatar(item.cardId, item.name, "small");
    } else if (item.kind) {
      picture = sparkDot(item.kind);
    }
    function pickOnMouseDown(event) {
      event.preventDefault();   // keep the focus in the text box
      pick(item);
    }
    return createElement("div", { class: rowClass, onmousedown: pickOnMouseDown },
      picture,
      createElement("span", { class: "search-dropdown-name" }, item.name),
      item.detail ? createElement("span", { class: "search-dropdown-count" }, item.detail) : null,
      item.count !== undefined ? createElement("span", { class: "search-dropdown-count" }, item.count) : null);
  }

  function drawList() {
    matchingItems = findMatchingItems();
    if (matchingItems.length === 0) {
      list.replaceChildren(createElement("div", { class: "search-dropdown-empty" }, "No matches"));
      return;
    }
    list.replaceChildren(...matchingItems.map(listRow));
  }

  function openList() {
    highlightedIndex = 0;
    drawList();
    list.hidden = false;
  }

  function closeList() {
    list.hidden = true;
  }

  function pick(item) {
    options.onPick(item);
    if (options.keepOpenAfterPick) {
      textBox.value = "";
      drawList();
      textBox.focus();
    } else {
      textBox.value = shownText;
      closeList();
      textBox.blur();
    }
  }

  function onFocus() {
    if (shownText) {
      textBox.select();   // typing replaces the current choice
    }
    openList();
  }

  function onBlur() {
    closeList();
    textBox.value = shownText;
  }

  function onKeyDown(event) {
    if (event.key === "ArrowDown") {
      highlightedIndex = Math.min(highlightedIndex + 1, matchingItems.length - 1);
      drawList();
      event.preventDefault();
    } else if (event.key === "ArrowUp") {
      highlightedIndex = Math.max(highlightedIndex - 1, 0);
      drawList();
      event.preventDefault();
    } else if (event.key === "Enter") {
      if (matchingItems[highlightedIndex]) {
        pick(matchingItems[highlightedIndex]);
      }
      event.preventDefault();
    } else if (event.key === "Escape") {
      textBox.blur();
    }
    const highlightedRow = list.children[highlightedIndex];
    if (highlightedRow) {
      highlightedRow.scrollIntoView({ block: "nearest" });
    }
  }

  textBox.addEventListener("focus", onFocus);
  textBox.addEventListener("input", openList);
  textBox.addEventListener("blur", onBlur);
  textBox.addEventListener("keydown", onKeyDown);
  return dropdown;
}
