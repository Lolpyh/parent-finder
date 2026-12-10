/**
 * Character pictures and favourite icons.
 *
 * data/generated/image-list.js (written by tools/fetch_images.py) says which
 * pictures exist; for the others the page shows initials or a number.
 */

import { IMAGE_LIST } from "../data/generated/image-list.js";
import { createElement } from "../shared/dom.js";

// Folders relative to this file (docs/js/widgets/), so any page finds them, the test pages too.
const CHARACTER_IMAGE_FOLDER = new URL("../../img/characters/", import.meta.url);
const FAVOURITE_ICON_FOLDER = new URL("../../img/favourite-icons/", import.meta.url);

const cardsWithImage = new Set(IMAGE_LIST.characterCardIds);
const favouriteIconsWithImage = new Set(IMAGE_LIST.favouriteIconIds);

export function hasCharacterImage(cardId) {
  return cardsWithImage.has(cardId);
}

function initialsOf(name) {
  const words = name.split(/\s+/).filter(Boolean);
  const firstTwoWords = words.slice(0, 2);
  return firstTwoWords.map((word) => word[0]).join("").toUpperCase();
}

/**
 * A round character picture, zoomed on the face. Without a picture: initials.
 * @param {number} cardId
 * @param {string} name shown as a tooltip
 * @param {"small"|"medium"|"large"} size see the .avatar rules in style.css
 */
export function characterAvatar(cardId, name, size) {
  const sizeClass = "avatar avatar-" + size;
  if (!cardId || !hasCharacterImage(cardId)) {
    return createElement("span", { class: sizeClass + " avatar-initials", title: name }, initialsOf(name || "?"));
  }
  const imageUrl = new URL(cardId + ".png", CHARACTER_IMAGE_FOLDER);
  return createElement("span", { class: sizeClass, title: name },
    createElement("img", { src: imageUrl.href, alt: name }));
}

/**
 * The game stores the favourite icon as 0-14, its position in the game's icon
 * grid. People see it as #1-#15.
 */
export function favouriteIconNumber(iconValue) {
  return "#" + (iconValue + 1);
}

/** A favourite icon picture: "–" for no icon, the number when the picture is missing. */
export function favouriteIconImage(iconValue) {
  if (iconValue === null) {
    return createElement("span", { class: "favourite-icon favourite-icon-missing" }, "–");
  }
  if (!favouriteIconsWithImage.has(iconValue)) {
    return createElement("span", { class: "favourite-icon favourite-icon-missing" }, favouriteIconNumber(iconValue));
  }
  const imageUrl = new URL(iconValue + ".png", FAVOURITE_ICON_FOLDER);
  return createElement("img", {
    class: "favourite-icon",
    src: imageUrl.href,
    alt: "icon " + favouriteIconNumber(iconValue),
  });
}
