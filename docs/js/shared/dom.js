/**
 * Small helpers for building the page out of elements.
 *
 * The page is drawn by JavaScript: each part is a function that creates its
 * elements with createElement() and puts them in place with replaceContent().
 * When something changes, the part is simply drawn again.
 */

// Properties set directly on the element (they are live state, not just attributes).
const DIRECT_PROPERTIES = ["value", "checked", "selected", "disabled", "hidden"];

/**
 * Create an element with its properties and children in one call.
 *
 *   createElement("button", { class: "small", onclick: saveFilters }, "Save")
 *
 * @param {string} tagName like "div" or "button"
 * @param {object|null} properties
 *   class          CSS class names
 *   onclick, ...   "on" + event name: a function to run on that event
 *   value, checked, selected, disabled, hidden: set as element properties
 *   anything else  set as an HTML attribute (title, type, placeholder...)
 *   A null, undefined or false value is skipped.
 * @param {...*} children elements, text or numbers, or arrays of them.
 *   null, undefined and false are skipped, so optional parts can be written
 *   as `condition ? element : null`.
 * @returns {HTMLElement}
 */
export function createElement(tagName, properties, ...children) {
  const element = document.createElement(tagName);
  for (const [name, value] of Object.entries(properties || {})) {
    setProperty(element, name, value);
  }
  appendChildren(element, children);
  return element;
}

function setProperty(element, name, value) {
  if (value === null || value === undefined || value === false) {
    return;
  }
  const isEventHandler = name.startsWith("on") && typeof value === "function";
  if (name === "class") {
    element.className = value;
  } else if (isEventHandler) {
    const eventName = name.slice(2);
    element.addEventListener(eventName, value);
  } else if (DIRECT_PROPERTIES.includes(name)) {
    element[name] = value;
  } else if (value === true) {
    element.setAttribute(name, "");
  } else {
    element.setAttribute(name, value);
  }
}

function appendChildren(element, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) {
      continue;
    }
    if (child instanceof Node) {
      element.append(child);
    } else {
      element.append(document.createTextNode(String(child)));
    }
  }
}

/**
 * Replace everything inside a container. Like container.replaceChildren(),
 * but skips null and false instead of writing them as text.
 */
export function replaceContent(container, ...children) {
  const kept = children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false);
  container.replaceChildren(...kept);
}

/**
 * Wrap a function so it runs only after calls have stopped for `waitMs`.
 * Used for text boxes: search once the user pauses typing, not on every key.
 */
export function debounce(callback, waitMs) {
  let timerId = null;
  return function debounced(...callArguments) {
    clearTimeout(timerId);
    timerId = setTimeout(() => callback(...callArguments), waitMs);
  };
}

/** Let the user pick a file. Calls onFile(file) when a file was chosen. */
export function askForFile(accept, onFile) {
  const fileInput = createElement("input", { type: "file", accept });
  fileInput.addEventListener("change", () => {
    const file = fileInput.files && fileInput.files[0];
    if (file) {
      onFile(file);
    }
  });
  fileInput.click();
}

/** Offer text as a file download. */
export function downloadTextFile(fileName, text) {
  const blob = new Blob([text], { type: "application/json" });
  const link = createElement("a", { href: URL.createObjectURL(blob), download: fileName });
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(link.href);
}
