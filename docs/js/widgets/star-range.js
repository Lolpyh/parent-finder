/**
 * Star range slider: two handles on one track, for "from X to Y stars".
 *
 * It is made of two ordinary range inputs laid on top of each other (style.css
 * makes their tracks invisible so only the handles show), a coloured bar
 * between the handles, and clickable star labels under the track.
 */

import { createElement } from "../shared/dom.js";

/**
 * @param {number} maxStars 9 (inheritance) or 3 (main parent)
 * @param {object} rule the rule row; its minStars and maxStars are updated
 * @param {string} colour "blue", "pink", "green" or "white"
 * @param {Function} onChange called after every change
 */
export function starRange(maxStars, rule, colour, onChange) {
  const lowInput = createElement("input", {
    class: "star-range-low", type: "range", min: 1, max: maxStars, step: 1,
    value: rule.minStars || 1,
  });
  const highInput = createElement("input", {
    class: "star-range-high", type: "range", min: 1, max: maxStars, step: 1,
    value: rule.maxStars || maxStars,
  });
  const fillBar = createElement("div", { class: "star-range-fill" });
  const starLabels = [];
  for (let stars = 1; stars <= maxStars; stars++) {
    starLabels.push(createElement("span", { "data-stars": stars }, stars + "★"));
  }
  const labelRow = createElement("div", { class: "star-range-labels" }, starLabels);
  const slider = createElement("div", { class: "star-range star-range-" + colour },
    createElement("div", { class: "star-range-track" }, fillBar),
    lowInput,
    highInput,
    labelRow);

  /** Position of a star value along the track, in percent. */
  function percentOf(stars) {
    if (maxStars === 1) {
      return 0;
    }
    return ((stars - 1) / (maxStars - 1)) * 100;
  }

  function showCurrentRange() {
    const low = Number(lowInput.value);
    const high = Number(highInput.value);
    // The bar's position comes from two CSS variables (see .star-range-fill in style.css).
    slider.style.setProperty("--range-start", percentOf(low) + "%");
    slider.style.setProperty("--range-end", percentOf(high) + "%");
    starLabels.forEach((label, index) => {
      const stars = index + 1;
      label.classList.toggle("in-range", stars >= low && stars <= high);
    });
    // When both handles sit at the far right end, only the low handle can still
    // move (to the left), so it must be the one on top to be grabbed.
    const bothAtMaximum = low === high && high === maxStars;
    slider.classList.toggle("low-handle-on-top", bothAtMaximum);
  }

  function saveAndReport() {
    rule.minStars = Number(lowInput.value);
    rule.maxStars = Number(highInput.value);
    showCurrentRange();
    onChange();
  }

  function onLowMoved() {
    // the low handle pushes the high one along
    if (Number(lowInput.value) > Number(highInput.value)) {
      highInput.value = lowInput.value;
    }
    saveAndReport();
  }

  function onHighMoved() {
    if (Number(highInput.value) < Number(lowInput.value)) {
      lowInput.value = highInput.value;
    }
    saveAndReport();
  }

  /**
   * Clicking a star label:
   *   outside the range  -> the range grows to it
   *   on either end      -> exactly that many stars
   *   inside the range   -> the nearer end moves to it
   */
  function onLabelClicked(event) {
    const clickedStars = Number(event.target.dataset.stars);
    if (!clickedStars) {
      return;   // the click hit the row, not a label
    }
    const low = Number(lowInput.value);
    const high = Number(highInput.value);
    if (clickedStars < low) {
      lowInput.value = clickedStars;
    } else if (clickedStars > high) {
      highInput.value = clickedStars;
    } else if (clickedStars === low || clickedStars === high) {
      lowInput.value = clickedStars;
      highInput.value = clickedStars;
    } else if (clickedStars - low <= high - clickedStars) {
      lowInput.value = clickedStars;
    } else {
      highInput.value = clickedStars;
    }
    saveAndReport();
  }

  lowInput.addEventListener("input", onLowMoved);
  highInput.addEventListener("input", onHighMoved);
  labelRow.addEventListener("click", onLabelClicked);
  showCurrentRange();
  return slider;
}
