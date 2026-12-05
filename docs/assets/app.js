/* Parent Finder UI.
 * Needs master.js (window.UMA_MASTER), engine.js, loader.js, and optionally img/index.js (window.UMA_IMAGES). */
(function () {
  "use strict";

  // Show script errors on the page itself: easier to report than a console message.
  window.addEventListener("error", (e) => {
    const box = document.createElement("div");
    box.className = "js-error";
    box.textContent = "Error: " + e.message + " (" + (e.filename || "").split("/").pop() + ":" + e.lineno + ")";
    document.body.append(box);
  });

  const E = window.UmaEngine;
  const L = window.UmaLoader;
  const M = window.UMA_MASTER;
  const IMAGES = window.UMA_IMAGES || { chara: [], fav: [] };
  const ASSET_BASE = window.UMA_ASSET_BASE || "assets/"; // test pages live in another folder
  const FT = E.FT;

  // ================================================================ helpers

  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === "class") el.className = v;
        else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
        else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
        else if (k === "value" || k === "checked" || k === "selected" || k === "disabled") el[k] = v;
        else el.setAttribute(k, v === true ? "" : v);
      }
    }
    for (const c of children.flat(Infinity)) {
      if (c == null || c === false) continue;
      el.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return el;
  }

  /** el.replaceChildren without the "null" text it would make of skipped (null/false) parts. */
  function fill(el, ...kids) {
    el.replaceChildren(...kids.flat(Infinity).filter((k) => k != null && k !== false));
  }

  function debounce(fn, ms) {
    let t;
    return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  }

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const isObj = (o) => o && typeof o === "object" && !Array.isArray(o);

  /** Saved values over defaults, recursively: new filter keys get their default. */
  function mergeDefaults(def, saved) {
    if (!isObj(saved)) return clone(def);
    const out = {};
    for (const k of Object.keys(def)) {
      if (!(k in saved)) out[k] = clone(def[k]);
      else if (isObj(def[k])) out[k] = mergeDefaults(def[k], saved[k]);
      else if (Array.isArray(def[k]) && !Array.isArray(saved[k])) out[k] = clone(def[k]);
      else out[k] = saved[k];
    }
    return out;
  }

  function toggleIn(arr, v) {
    const i = arr.indexOf(v);
    if (i >= 0) arr.splice(i, 1); else arr.push(v);
  }

  // ================================================================ labels

  const APT = ["", "G", "F", "E", "D", "C", "B", "A", "S"];
  const APT_KEYS = ["Turf", "Dirt", "Sprt", "Mile", "Med", "Long", "Frnt", "Pace", "Late", "End"];
  const STAT_KEYS = ["Spd", "Sta", "Pow", "Gut", "Wit"];
  const RANKS = (() => {
    const r = ["", "G", "G+", "F", "F+", "E", "E+", "D", "D+", "C", "C+", "B", "B+", "A", "A+", "S", "S+", "SS", "SS+"];
    for (const L2 of ["G", "F", "E", "D", "C", "B", "A", "S"]) {
      r.push("U" + L2);
      for (let i = 1; i <= 9; i++) r.push("U" + L2 + i);
    }
    return r;
  })();
  const rankLabel = (n) => RANKS[n] || "#" + n;

  // skill_data.tag_id meanings (style/distance/ground are certain, the rest inferred from skill names)
  const TAGS = {
    101: ["Front Runner", "style"], 102: ["Pace Chaser", "style"], 103: ["Late Surger", "style"], 104: ["End Closer", "style"],
    201: ["Sprint", "dist"], 202: ["Mile", "dist"], 203: ["Medium", "dist"], 204: ["Long", "dist"],
    301: ["Early race", "phase"], 302: ["Mid race", "phase"], 303: ["Late race", "phase"],
    401: ["Speed", "eff"], 402: ["Recovery", "eff"], 403: ["Acceleration", "eff"], 404: ["Passive", "eff"],
    405: ["Other", "eff"], 406: ["Debuff", "eff"], 407: ["Gate", "eff"],
    501: ["Turf", "ground"], 502: ["Dirt", "ground"],
  };
  const STYLE_TAGS = [101, 102, 103, 104];
  const DIST_TAGS = [201, 202, 203, 204];
  const GROUND_TAGS = [501, 502];
  const EFFECT_TAGS = [401, 403, 402, 406, 404, 405, 407];
  const PINK_ORDER = [11, 12, 31, 32, 33, 34, 21, 22, 23, 24];

  // Skill sets. Default = the white skill sparks with the set's tag, then:
  // 1. drop recovery (402) and debuff (406) skills, unless they also give speed (401) or acceleration (403)
  // 2. drop the set's `remove` list, 3. add SET_COMMON_ADD and the set's `add` list.
  // `keep` overrides step 1. Numbers are spark group ids (stable across game updates, names are not).
  // The user can customise each set; "Reset to default" comes back here.
  const SET_COMMON_ADD = [
    20033, // Corner Adept ○
    20036, // Straightaway Adept
    20161, // Tail Held High
    20166, // Playtime's Over!
    20165, // Slipstream
    21009, 21015, // Racing Spirit: Stamina, Stamina +
    21010, 21016, // Racing Spirit: Power, Power +
  ];
  const SET_DEFS = [
    { key: "front", label: "Front Runner", tag: 101,
      add: [20160 /* Groundwork */, 20045 /* Prudent Positioning */, 21005 /* Ignited Spirit WIT */, 21025 /* Ignited Spirit: Wit + */] },
    { key: "pace", label: "Pace Chaser", tag: 102, add: [20159 /* Uma Stan */],
      remove: [20134 /* Straight Descent */, 20153 /* Pace Chaser Savvy ○ */, 20241 /* Aspire */, 20136 /* Tactical Tweak */] },
    { key: "late", label: "Late Surger", tag: 103, add: [20159 /* Uma Stan */],
      remove: [20154 /* Late Surger Savvy ○ */, 20140 /* Fighter */] },
    { key: "end", label: "End Closer", tag: 104, add: [20159 /* Uma Stan */],
      remove: [20155 /* End Closer Savvy ○ */, 20147 /* I Can See Right Through You */, 20150 /* Strategist */] },
    { key: "sprint", label: "Sprint", tag: 201, remove: [20066 /* Wait-and-See */] },
    { key: "mile", label: "Mile", tag: 202, keep: [20108 /* Speed Eater */] },
    { key: "medium", label: "Medium", tag: 203,
      remove: [20113 /* Thunderbolt Step */, 20112 /* Hawkeye */] },
    { key: "long", label: "Long", tag: 204 },
    { key: "dirt", label: "Dirt", tag: 502 },
  ];
  const setDef = (key) => SET_DEFS.find((d) => d.key === key);

  // ================================================================ storage

  // file:// pages share one localStorage in Chrome, so tests use their own prefix.
  const LS_PREFIX = window.UMA_STORAGE_PREFIX || "umaFinder.v1.";
  const LS_STATE = LS_PREFIX + "state2";
  const LS_PRESETS = LS_PREFIX + "presets";
  const LS_ICONS = LS_PREFIX + "iconNames";
  const LS_SETS = LS_PREFIX + "skillSets";
  const LS_VETS = LS_PREFIX + "veterans";
  // #demo / #skills are screenshot hooks: never save their filters over the user's.
  const DEMO = location.hash.startsWith("#demo") || location.hash.startsWith("#skills");

  function loadJSON(key, fallback) {
    try {
      const s = localStorage.getItem(key);
      return s ? JSON.parse(s) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  /** Returns false when the browser refused (storage full or blocked). */
  function saveJSON(key, val) {
    if (DEMO) return true;
    try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; }
  }

  // ================================================================ data

  const skillOf = (g) => (g && g.skill ? M.skills[g.skill] : null);
  const tagsOf = (g) => { const s = skillOf(g); return s ? s.tags : []; };
  const charaName = (id) => M.charas[id] || "#" + id;
  const imgChara = new Set(IMAGES.chara || []);
  const imgFav = new Set(IMAGES.fav || []);

  let vetData = null;   // { name, loaded, veterans }
  let db = null;        // engine database
  let owners = {};      // group id -> { main, inh } veteran counts
  let groups = {};
  let blueGroups = [], pinkGroups = [], greenGroups = [], whiteGroups = [], skillGroupsAll = [];
  let charaList = [];   // charas in the collection: { id, name, main, gp, card }

  function own(gid, scope) { return owners[gid] ? owners[gid][scope] : 0; }

  function rebuild() {
    db = vetData ? E.prepare(M, vetData.veterans) : E.prepare(M, []);
    groups = db.groups;
    owners = {};
    for (const v of db.vets) {
      for (const g of v.maps.main.keys()) (owners[g] = owners[g] || { main: 0, inh: 0 }).main++;
      for (const g of v.maps.inh.keys()) (owners[g] = owners[g] || { main: 0, inh: 0 }).inh++;
    }
    const byId = (a, b) => a.id - b.id;
    blueGroups = (db.byType[FT.BLUE] || []).slice().sort(byId);
    pinkGroups = (db.byType[FT.PINK] || []).slice().sort(
      (a, b) => (PINK_ORDER.indexOf(a.id) + 1 || 99) - (PINK_ORDER.indexOf(b.id) + 1 || 99));
    greenGroups = db.byType[FT.GREEN] || [];
    whiteGroups = [FT.WHITE, FT.RACE, FT.SCENARIO, FT.OTHER]
      .flatMap((t) => db.byType[t] || [])
      .sort((a, b) => a.name.localeCompare(b.name));
    skillGroupsAll = (db.byType[FT.WHITE] || []).filter((g) => g.skill && M.skills[g.skill]);

    const m = new Map();
    const touch = (c, card, field) => {
      if (!c) return;
      if (!m.has(c)) m.set(c, { id: c, name: charaName(c), main: 0, gp: 0, card: 0 });
      const e = m.get(c);
      e[field]++;
      if (!e.card || (!imgChara.has(e.card) && imgChara.has(card))) e.card = card;
    };
    for (const v of db.vets) {
      touch(v.chara, v.card, "main");
      v.parents.forEach((p) => touch(p.c, p.card, "gp"));
    }
    charaList = [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  function charaCard(id) {
    const e = charaList.find((c) => c.id === id);
    if (e) return e.card;
    for (const [cid, c] of Object.entries(M.cards)) if (c.c === id && imgChara.has(+cid)) return +cid;
    return 0;
  }

  // ================================================================ state

  const DEFAULT_UI = { focus: "inh", filtersOpen: true, charsOpen: true, preset: "", hideRaces: false, setPrio: 0 };
  const savedState = loadJSON(LS_STATE, {});
  const state = {
    filters: mergeDefaults(E.defaultFilters(), savedState.filters),
    ui: mergeDefaults(DEFAULT_UI, savedState.ui),
    shown: 40,
  };
  let presets = loadJSON(LS_PRESETS, {});
  let iconNames = loadJSON(LS_ICONS, {});
  let customSets = loadJSON(LS_SETS, {});
  const cardScope = new Map(); // per-card scope override, not saved

  function persist() {
    saveJSON(LS_STATE, { filters: state.filters, ui: state.ui });
  }

  /** Call after any filter change. structural = rows added/removed, so panels re-render. */
  function changed(structural) {
    state.shown = 40;
    persist();
    if (structural) { renderChars(); renderFilters(); }
    renderResults();
  }

  function getSet(key) {
    if (Array.isArray(customSets[key])) return customSets[key];
    return defaultSet(key);
  }

  function defaultSet(key) {
    const d = setDef(key);
    const keep = new Set(d.keep || []), remove = new Set(d.remove || []);
    const wanted = (g) => {
      const t = tagsOf(g);
      if (!t.includes(d.tag) || remove.has(g.id)) return false;
      if (keep.has(g.id)) return true;
      const weak = t.includes(402) || t.includes(406);   // recovery / debuff
      return !weak || t.includes(401) || t.includes(403);
    };
    const ids = skillGroupsAll.filter(wanted).map((g) => g.id);
    const known = new Set(skillGroupsAll.map((g) => g.id));
    for (const id of SET_COMMON_ADD.concat(d.add || [])) {
      if (known.has(id) && !ids.includes(id)) ids.push(id);
    }
    return ids;
  }

  // ================================================================ images

  function initials(name) {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  }

  function avatar(card, name, size, cls) {
    const st = { width: size + "px", height: size + "px" };
    if (card && imgChara.has(card)) {
      // Background image, zoomed on the face (the source is an upper-body picture).
      return h("span", {
        class: "avatar img " + (cls || ""), title: name, role: "img", "aria-label": name,
        style: Object.assign({ backgroundImage: "url('" + ASSET_BASE + "img/chara/" + card + ".png')" }, st),
      });
    }
    return h("span", { class: "avatar fb " + (cls || ""), title: name, style: Object.assign({ fontSize: Math.round(size * 0.36) + "px" }, st) }, initials(name || "?"));
  }

  // Favourite icons: the game stores 0-14 (position in its icon grid). Shown to people as #1-#15.
  const favNo = (id) => "#" + (id + 1);

  function favIcon(id, size) {
    if (id == null) return h("span", { class: "fav none", style: { width: size + "px", height: size + "px" } }, "–");
    if (imgFav.has(id)) {
      return h("img", { class: "fav", src: ASSET_BASE + "img/fav/" + id + ".png", alt: "icon " + favNo(id), style: { width: size + "px", height: size + "px" } });
    }
    return h("span", { class: "fav none", style: { width: size + "px", height: size + "px" } }, favNo(id));
  }

  function favLabel(id) {
    return id == null ? "No icon" : (iconNames[id] || "");
  }

  // ================================================================ widgets

  function dualRange(N, rule, cls, onChange) {
    const lo = h("input", { type: "range", min: 1, max: N, step: 1, value: rule.min || 1 });
    const hi = h("input", { type: "range", min: 1, max: N, step: 1, value: rule.max == null ? N : rule.max });
    const fill = h("div", { class: "fill" });
    const ticks = [];
    for (let i = 1; i <= N; i++) ticks.push(h("span", { "data-v": i }, i + "★"));
    const tickRow = h("div", { class: "ticks" }, ticks);
    const el = h("div", { class: "range " + cls }, h("div", { class: "track" }, fill), lo, hi, tickRow);

    function update() {
      const a = +lo.value, b = +hi.value;
      const pct = (x) => (N === 1 ? 0 : ((x - 1) / (N - 1)) * 100);
      fill.style.left = pct(a) + "%";
      fill.style.right = 100 - pct(b) + "%";
      ticks.forEach((t, i) => t.classList.toggle("in", i + 1 >= a && i + 1 <= b));
      // When the thumbs meet, keep the one that can still move on top.
      const loTop = a === b && b === N;
      lo.style.zIndex = loTop ? 3 : 1;
      hi.style.zIndex = loTop ? 1 : 2;
    }
    function emit() {
      rule.min = +lo.value;
      rule.max = +hi.value;
      update();
      onChange();
    }
    lo.addEventListener("input", () => { if (+lo.value > +hi.value) hi.value = lo.value; emit(); });
    hi.addEventListener("input", () => { if (+hi.value < +lo.value) lo.value = hi.value; emit(); });
    tickRow.addEventListener("click", (e) => {
      const k = +(e.target.getAttribute && e.target.getAttribute("data-v"));
      if (!k) return;
      const a = +lo.value, b = +hi.value;
      if (k < a) lo.value = k;
      else if (k > b) hi.value = k;
      else if (k === a || k === b) { lo.value = k; hi.value = k; } // click an end: exactly that value
      else if (k - a <= b - k) lo.value = k;
      else hi.value = k;
      emit();
    });
    update();
    return el;
  }

  /**
   * Searchable list. items: [{id, name, type?, count?, sub?, card?}].
   * opts: placeholder, value (shown text), onPick(item), taken(id) -> bool, keepOpen
   */
  function combo(items, opts) {
    const input = h("input", { type: "text", placeholder: opts.placeholder || "Search…", value: opts.value || "" });
    const list = h("div", { class: "combo-list", style: { display: "none" } });
    const el = h("div", { class: "combo" }, input, list);
    let active = 0;
    let shown = [];

    function render() {
      const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
      const typing = opts.value ? input.value !== opts.value : true;
      shown = items.filter((it) => !typing || words.every((w) => it.name.toLowerCase().includes(w))).slice(0, 80);
      list.replaceChildren();
      if (!shown.length) list.append(h("div", { class: "combo-empty" }, "No matches"));
      shown.forEach((it, i) => {
        list.append(h("div", {
          class: "combo-item" + (i === active ? " active" : "") + (opts.taken && opts.taken(it.id) ? " taken" : ""),
          onmousedown: (e) => { e.preventDefault(); pick(it); },
        },
          it.card !== undefined ? avatar(it.card, it.name, 22) : it.type ? h("span", { class: "dot t" + it.type }) : null,
          h("span", { class: "nm" }, it.name),
          it.sub ? h("span", { class: "ct" }, it.sub) : null,
          it.count != null ? h("span", { class: "ct" }, it.count) : null));
      });
    }
    function open() { active = 0; render(); list.style.display = ""; }
    function close() { list.style.display = "none"; }
    function pick(it) {
      opts.onPick(it);
      if (opts.keepOpen) { input.value = ""; render(); input.focus(); }
      else { input.value = opts.value || ""; close(); input.blur(); }
    }
    input.addEventListener("focus", () => { if (opts.value) input.select(); open(); });
    input.addEventListener("input", () => { active = 0; render(); list.style.display = ""; });
    input.addEventListener("blur", () => { close(); if (opts.value) input.value = opts.value; });
    input.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown") { active = Math.min(active + 1, shown.length - 1); render(); e.preventDefault(); }
      else if (e.key === "ArrowUp") { active = Math.max(active - 1, 0); render(); e.preventDefault(); }
      else if (e.key === "Enter") { if (shown[active]) pick(shown[active]); e.preventDefault(); }
      else if (e.key === "Escape") { input.blur(); }
      const a = list.children[active];
      if (a && a.scrollIntoView) a.scrollIntoView({ block: "nearest" });
    });
    return el;
  }

  /** Combo items for spark groups that at least one veteran has in this scope. */
  function groupItems(list, scope) {
    return list.filter((g) => own(g.id, scope) > 0).map((g) => ({
      id: g.id,
      name: g.name,
      type: g.type,
      sub: tagsOf(g).filter((t) => TAGS[t] && (TAGS[t][1] === "style" || TAGS[t][1] === "dist")).map((t) => TAGS[t][0]).join(", "),
      count: own(g.id, scope),
    }));
  }

  function tagChips(g, kinds) {
    return tagsOf(g)
      .filter((t) => TAGS[t] && (!kinds || kinds.includes(TAGS[t][1])))
      .map((t) => h("span", { class: "tag " + TAGS[t][1] }, TAGS[t][0]));
  }

  function opToggle(rule) {
    const mk = (op) => h("button", {
      class: (rule.op || "and") === op ? "on" : "",
      onclick: () => { rule.op = op; changed(true); },
    }, op.toUpperCase());
    return h("span", { class: "op" }, mk("and"), mk("or"));
  }

  function numField(label, obj, key, cls) {
    return h("div", { class: "field" },
      h("label", { class: cls || "" }, label),
      h("input", {
        type: "number", min: 0, value: obj[key] || 0,
        oninput: (e) => { obj[key] = Math.max(0, parseInt(e.target.value, 10) || 0); changed(false); },
      }));
  }

  function chipToggle(label, count, on, onclick, title) {
    return h("button", { class: "chip-btn" + (on ? " on" : ""), onclick, title },
      label, count != null ? h("span", { class: "ct" }, count) : null);
  }

  // ================================================================ loading veterans

  function readFile(file) {
    if (!file) return;
    const status = document.getElementById("load-status");
    const say = (msg, bad) => { if (status) { status.textContent = msg; status.className = "load-status" + (bad ? " bad" : ""); } };
    say("Reading " + file.name + "…");
    file.text().then((txt) => {
      let raw;
      try { raw = JSON.parse(txt); } catch (e) { say("That file is not valid JSON: " + e.message, true); return; }
      let res;
      try { res = L.parseVeterans(raw, M); } catch (e) { say(e.message, true); return; }
      vetData = { name: file.name, loaded: new Date().toISOString().slice(0, 16).replace("T", " "), veterans: res.veterans };
      const stored = saveJSON(LS_VETS, vetData);
      const notes = res.warnings.slice();
      if (!stored) notes.push("The browser did not let the page save the data, so you need to load the file again next time.");
      cardScope.clear();
      rebuild();
      renderAll();
      if (notes.length) alert("Loaded " + res.veterans.length + " veterans.\n\n" + notes.join("\n"));
    }, (e) => say("Could not read the file: " + e.message, true));
  }

  function pickFile() {
    const inp = h("input", { type: "file", accept: ".json,application/json" });
    inp.addEventListener("change", () => readFile(inp.files && inp.files[0]));
    inp.click();
  }

  document.addEventListener("dragover", (e) => { e.preventDefault(); document.body.classList.add("dragging"); });
  document.addEventListener("dragleave", (e) => { if (!e.relatedTarget) document.body.classList.remove("dragging"); });
  document.addEventListener("drop", (e) => {
    e.preventDefault();
    document.body.classList.remove("dragging");
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) readFile(f);
  });

  function welcome() {
    return h("div", { class: "welcome" },
      h("h2", null, "Load your veterans"),
      h("p", null, "Choose your veteran export file (", h("code", null, "trained_chara_data.json"),
        "), or drag it onto this page. It is read in your browser only: nothing is uploaded anywhere."),
      h("p", null, "No file yet? Run UmaDump and take ", h("code", null, "trained_chara_data.json"),
        " from its output."),
      h("p", null, "The page remembers the data in this browser. Load a new file whenever your veterans change."),
      h("button", { class: "primary big", onclick: pickFile }, "Choose JSON file…"),
      h("div", { id: "load-status", class: "load-status" }));
  }

  // ================================================================ header

  function renderTop() {
    const top = document.getElementById("top");
    const presetSel = h("select", {
      onchange: (e) => {
        const name = e.target.value;
        if (!name || !presets[name]) return;
        state.filters = mergeDefaults(E.defaultFilters(), presets[name]);
        state.ui.preset = name;
        renderTop();
        changed(true);
      },
    },
      h("option", { value: "" }, "Presets…"),
      Object.keys(presets).sort().map((n) => h("option", { value: n, selected: n === state.ui.preset }, n)));

    const search = h("input", {
      type: "search",
      placeholder: "Search name, outfit, memo or spark…",
      value: state.filters.gen.text,
      oninput: debounce((e) => { state.filters.gen.text = e.target.value; changed(false); }, 150),
    });

    const meta = vetData
      ? h("div", { class: "meta", title: "Loaded " + vetData.loaded },
        db.vets.length + " veterans · " + vetData.name)
      : h("div", { class: "meta" }, "No veterans loaded");

    fill(top,
      h("h1", null, "Parent Finder"),
      meta,
      h("button", { class: "small", onclick: pickFile, title: "Load a new veteran JSON (replaces the current one)" }, "Load JSON…"),
      vetData ? h("div", { class: "search" }, search) : h("div", { class: "spacer" }),
      vetData ? h("div", { class: "presets" },
        presetSel,
        h("button", { onclick: savePreset, title: "Save current filters as a preset" }, "Save"),
        h("button", {
          class: "ghost", title: "Delete the selected preset",
          onclick: () => {
            const n = state.ui.preset;
            if (!n || !presets[n] || !confirm('Delete preset "' + n + '"?')) return;
            delete presets[n];
            saveJSON(LS_PRESETS, presets);
            state.ui.preset = "";
            persist();
            renderTop();
          },
        }, "Delete"),
        h("button", { class: "ghost", onclick: exportSettings, title: "Download presets, skill sets and icon names as a file" }, "Export"),
        h("button", { class: "ghost", onclick: importSettings, title: "Load presets, skill sets and icon names from an exported file" }, "Import")) : null,
      vetData ? h("button", { onclick: () => openSkillBrowser({}) }, "Skill browser") : null,
      vetData ? h("button", {
        class: "danger",
        onclick: () => {
          state.filters = E.defaultFilters();
          state.ui.preset = "";
          renderTop();
          changed(true);
        },
      }, "Reset filters") : null,
    );
  }

  function savePreset() {
    const name = (prompt("Preset name:", state.ui.preset || "") || "").trim();
    if (!name) return;
    if (presets[name] && name !== state.ui.preset && !confirm('Overwrite preset "' + name + '"?')) return;
    presets[name] = clone(state.filters);
    saveJSON(LS_PRESETS, presets);
    state.ui.preset = name;
    persist();
    renderTop();
  }

  function exportSettings() {
    const blob = new Blob([JSON.stringify({ presets, iconNames, skillSets: customSets }, null, 2)], { type: "application/json" });
    const a = h("a", { href: URL.createObjectURL(blob), download: "veteran-finder-settings.json" });
    document.body.append(a);
    a.click();
    a.remove();
  }

  function importSettings() {
    const inp = h("input", { type: "file", accept: ".json,application/json" });
    inp.addEventListener("change", () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      file.text().then((txt) => {
        let obj;
        try { obj = JSON.parse(txt); } catch (e) { alert("Not a valid JSON file."); return; }
        if (!isObj(obj) || !(isObj(obj.presets) || isObj(obj.skillSets) || isObj(obj.iconNames))) {
          alert("No settings found in the file. (Veteran data is loaded with the Load JSON button.)");
          return;
        }
        const parts = [];
        if (isObj(obj.presets)) {
          let n = 0;
          for (const [k, v] of Object.entries(obj.presets)) if (isObj(v)) { presets[k] = v; n++; }
          parts.push(n + " preset(s)");
        }
        if (isObj(obj.skillSets)) {
          let n = 0;
          for (const [k, v] of Object.entries(obj.skillSets)) {
            if (setDef(k) && Array.isArray(v)) { customSets[k] = v.filter((x) => typeof x === "number"); n++; }
          }
          parts.push(n + " skill set(s)");
        }
        if (isObj(obj.iconNames)) {
          for (const [k, v] of Object.entries(obj.iconNames)) if (typeof v === "string") iconNames[k] = v;
          parts.push("icon names");
        }
        saveJSON(LS_PRESETS, presets);
        saveJSON(LS_SETS, customSets);
        saveJSON(LS_ICONS, iconNames);
        alert("Imported " + parts.join(", ") + ".");
        renderAll();
      });
    });
    inp.click();
  }

  // ================================================================ characters panel

  function renderChars() {
    const el = document.getElementById("chars");
    const title = document.getElementById("chars-toggle");
    if (!vetData) { el.replaceChildren(); title.style.display = "none"; return; }
    title.style.display = "";
    const gen = state.filters.gen;
    title.classList.toggle("collapsed", !state.ui.charsOpen);
    el.classList.toggle("collapsed", !state.ui.charsOpen);
    const n = gen.charsIn.length + gen.charsOut.length + gen.gpIn.length + gen.gpOut.length;
    title.querySelector(".cnt").textContent = n ? "(" + n + ")" : "";

    const picker = (arr, field, cls) => {
      const items = charaList
        .filter((c) => c[field] > 0)
        .map((c) => ({ id: c.id, name: c.name, card: c.card, count: c[field] }));
      return h("div", { class: "charpick " + cls },
        arr.map((id) => h("span", { class: "selchip" }, avatar(charaCard(id), charaName(id), 24), charaName(id),
          h("button", { title: "Remove", onclick: () => { toggleIn(arr, id); changed(true); } }, "✕"))),
        h("div", { class: "charadd" }, combo(items, {
          placeholder: "+ Add character",
          taken: (id) => arr.includes(id),
          onPick: (it) => { if (!arr.includes(it.id)) arr.push(it.id); changed(true); },
        })));
    };

    fill(el, h("div", { class: "panel chars-grid" },
      h("div", { class: "chars-col" },
        h("h3", null, "Main parent", h("span", { class: "sub" }, "the veteran itself")),
        h("div", { class: "lbl inc" }, "Include", gen.charsIn.length ? " " + gen.charsIn.length : ""),
        picker(gen.charsIn, "main", "inc"),
        h("div", { class: "lbl exc" }, "Exclude", h("span", { class: "sub" }, " e.g. your trainee")),
        picker(gen.charsOut, "main", "exc")),
      h("div", { class: "chars-col" },
        h("h3", null, "Great parents", h("span", { class: "sub" }, "the veteran's two parents")),
        h("div", { class: "lbl inc" }, "Include", h("span", { class: "sub" }, " either parent is one of these")),
        picker(gen.gpIn, "gp", "inc"),
        h("div", { class: "lbl exc" }, "Exclude", h("span", { class: "sub" }, " neither parent is one of these")),
        picker(gen.gpOut, "gp", "exc"))));
  }

  // ================================================================ filter panels

  const KIND_INFO = {
    blue: { title: "Blue Factors (Stats)", cls: "blue", add: "Add Blue Factor" },
    pink: { title: "Pink Factors (Aptitude)", cls: "pink", add: "Add Pink Factor" },
    green: { title: "Green Factors (Unique)", cls: "green", add: "Add Green Factor" },
    white: { title: "White Factors – Required (Skills/Races)", cls: "white", add: "Add White Factor" },
  };

  function reqCount(n) {
    return n ? n + " requirement" + (n > 1 ? "s" : "") : "No requirements";
  }

  function ruleRow(scopeKey, kind, idx, rule, N) {
    const list = state.filters[scopeKey][kind];
    let selector;
    if (kind === "blue" || kind === "pink") {
      const gl = kind === "blue" ? blueGroups : pinkGroups;
      selector = h("select", {
        onchange: (e) => { rule.g = e.target.value === "any" ? "any" : +e.target.value; changed(false); },
      },
        h("option", { value: "any", selected: rule.g === "any" }, "Any"),
        gl.map((g) => h("option", { value: g.id, selected: rule.g === g.id }, g.name)));
    } else {
      const gl = kind === "green" ? greenGroups : whiteGroups;
      const cur = groups[rule.g];
      selector = combo(groupItems(gl, scopeKey), {
        placeholder: kind === "green" ? "Find unique spark…" : "Find skill / race spark…",
        value: cur ? cur.name : "",
        onPick: (it) => { rule.g = it.id; changed(true); },
      });
    }
    return h("div", { class: "rule" },
      h("div", { class: "rule-line" },
        idx === 0 ? h("span", { class: "op-match" }, "MATCH") : opToggle(rule),
        selector,
        h("button", {
          class: "ghost danger small", title: "Remove",
          onclick: () => { list.splice(idx, 1); changed(true); },
        }, "✕")),
      dualRange(N, rule, KIND_INFO[kind].cls, () => changed(false)));
  }

  function kindSection(scopeKey, kind, N) {
    const info = KIND_INFO[kind];
    const list = state.filters[scopeKey][kind];
    return h("div", { class: "kind " + info.cls },
      h("div", { class: "kind-head" }, info.title, h("span", { class: "sub" }, reqCount(list.length))),
      list.map((r, i) => ruleRow(scopeKey, kind, i, r, N)),
      h("div", { class: "add-row" },
        h("button", {
          onclick: () => {
            const blank = kind === "blue" || kind === "pink" ? "any" : "";
            list.push({ g: blank, min: 1, max: N, op: "and" });
            changed(true);
            if (blank === "") {
              // Focus the new row's search box.
              const rows = document.querySelectorAll("#panel-" + scopeKey + " .kind." + info.cls + " .rule input[type=text]");
              const last = rows[rows.length - 1];
              if (last) last.focus();
            }
          },
        }, h("span", { class: "plus" }, "+"), info.add)));
  }

  /** Add a skill set's sparks (the ones someone in this scope has) to the preferred list. */
  function addSetToPref(scopeKey, key) {
    const list = state.filters[scopeKey].pref;
    const have = new Set(list.map((p) => Number(p.g)));
    let n = 0;
    for (const gid of getSet(key)) {
      if (!have.has(gid) && own(gid, scopeKey) > 0) { list.push({ g: gid, p: state.ui.setPrio || 0 }); n++; }
    }
    changed(true);
    return n;
  }

  function prefSection(scopeKey) {
    const list = state.filters[scopeKey].pref;
    const has = (gid) => list.some((p) => Number(p.g) === gid);
    const nextP = list.length ? Math.max(...list.map((p) => p.p || 0)) : 0;
    const setBtn = (d) => {
      const ids = getSet(d.key);
      const usable = ids.filter((g) => own(g, scopeKey) > 0).length;
      return h("button", {
        class: "small setbtn" + (Array.isArray(customSets[d.key]) ? " custom" : ""),
        title: "Add the " + d.label + " skill set to preferred at P" + (state.ui.setPrio || 0) + ": " + usable +
          " of its " + ids.length + " skills are in your veterans" + (Array.isArray(customSets[d.key]) ? " (custom set)" : " (default set)"),
        onclick: () => addSetToPref(scopeKey, d.key),
      }, d.label, h("span", { class: "ct" }, usable));
    };
    return h("div", { class: "kind pref" },
      h("div", { class: "kind-head" }, "Preferred White Factors",
        h("span", { class: "sub" }, "sort only: priority group, then match count"),
        h("span", { class: "spacer" }),
        list.length ? h("button", {
          class: "ghost small", onclick: () => { if (confirm("Clear the preferred list?")) { list.length = 0; changed(true); } },
        }, "Clear") : null),
      combo(groupItems(whiteGroups, scopeKey), {
        placeholder: "Find white factors to prefer…",
        keepOpen: true,
        taken: has,
        onPick: (it) => { if (!has(it.id)) { list.push({ g: it.id, p: nextP }); changed(true); } },
      }),
      h("div", { class: "pref-tools" },
        h("span", { class: "lbl" }, "Skill sets"),
        h("span", { class: "prio" }, "add at ", h("b", null, "P"),
          h("input", {
            type: "number", min: 0, max: 9, value: state.ui.setPrio || 0, title: "Priority given to skills added from a set",
            oninput: (e) => { state.ui.setPrio = Math.min(9, Math.max(0, parseInt(e.target.value, 10) || 0)); persist(); },
          })),
        h("span", { class: "spacer" }),
        h("button", { class: "ghost small", title: "Choose which skills each set contains", onclick: () => openSkillBrowser({ mode: "set", setKey: "end" }) }, "✎ Edit sets")),
      h("div", { class: "setrow" }, SET_DEFS.slice(0, 4).map(setBtn)),
      h("div", { class: "setrow" }, SET_DEFS.slice(4).map(setBtn)),
      list.map((p, i) => {
        const g = groups[p.g];
        return h("div", { class: "pref-row" },
          h("span", { class: "nm" },
            h("span", { class: "dot t" + (g ? g.type : 4) }),
            h("span", { class: "t" }, g ? g.name : "#" + p.g),
            g ? tagChips(g, ["style", "dist"]) : null),
          h("span", { class: "ct", title: scopeKey === "main" ? "veterans with this spark on main" : "veterans with this spark in main or parents" },
            own(p.g, scopeKey) + " have"),
          h("span", { class: "prio" }, h("b", null, "P"),
            h("input", {
              type: "number", min: 0, max: 9, value: p.p || 0, title: "Priority group: P0 counts before P1, and so on",
              oninput: (e) => { p.p = Math.min(9, Math.max(0, parseInt(e.target.value, 10) || 0)); changed(false); },
            })),
          h("button", { class: "ghost danger small", title: "Remove", onclick: () => { list.splice(i, 1); changed(true); } }, "✕"));
      }));
  }

  function scopePanel(scopeKey) {
    const N = scopeKey === "inh" ? 9 : 3;
    const title = scopeKey === "inh" ? "Inheritance factors" : "Main parent factors";
    const hint = scopeKey === "inh"
      ? "Veteran + its two parents, stars summed (1–9). This is what counts when you use the veteran as a parent. Rows are required together; OR accepts either adjacent row."
      : "The veteran's own sparks only (1–3). When the veteran is a grandparent, only these pass on.";
    return h("div", { class: "panel", id: "panel-" + scopeKey },
      h("h2", null, title),
      h("div", { class: "hint" }, hint),
      ["blue", "pink", "green", "white"].map((k) => kindSection(scopeKey, k, N)),
      prefSection(scopeKey));
  }

  function generalPanel() {
    const gen = state.filters.gen;
    const scenCounts = {};
    const iconCounts = new Map();   // a Map, not an object: "no icon" is null and must stay null
    for (const v of db.vets) {
      scenCounts[v.raw.scen] = (scenCounts[v.raw.scen] || 0) + 1;
      iconCounts.set(v.raw.icon, (iconCounts.get(v.raw.icon) || 0) + 1);
    }
    const iconIds = [...iconCounts.keys()].sort((a, b) => (a ?? -1) - (b ?? -1));
    const scenIds = Object.keys(scenCounts).map(Number).sort((a, b) => a - b);

    return h("div", { class: "panel", id: "panel-gen" },
      h("h2", null, "General criteria"),

      h("div", { class: "subhead" }, "Training scenario"),
      h("div", { class: "chips" },
        scenIds.map((s) =>
          chipToggle(M.scenarios[s] || "Scenario " + s, scenCounts[s] || 0, gen.scen.includes(s), () => { toggleIn(gen.scen, s); changed(true); }))),

      h("div", { class: "subhead" }, "In-game favourite icon",
        h("button", {
          class: "ghost small", style: { marginLeft: "6px" }, title: "Give the icons your own names (optional)",
          onclick: () => {
            for (const id of iconIds) {
              if (id == null) continue;
              const nv = prompt("Name for favourite icon " + favNo(id) + " (empty = icon only):", iconNames[id] || "");
              if (nv === null) break;
              if (nv.trim()) iconNames[id] = nv.trim(); else delete iconNames[id];
            }
            saveJSON(LS_ICONS, iconNames);
            renderFilters();
            renderResults();
          },
        }, "✎ name icons")),
      h("div", { class: "chips" },
        iconIds.map((id) => h("button", {
          class: "chip-btn favchip" + (gen.icons.includes(id) ? " on" : ""),
          title: id != null ? "Favourite icon " + favNo(id) + (iconNames[id] ? ": " + iconNames[id] : "") : "Veterans without an icon",
          onclick: () => { toggleIn(gen.icons, id); changed(true); },
        }, favIcon(id, 22), favLabel(id) ? h("span", null, favLabel(id)) : null, h("span", { class: "ct" }, iconCounts.get(id))))),

      h("div", { class: "subhead" }, "Minimums"),
      h("div", { class: "grid2" },
        numField("Min G1 wins", gen, "minG1"),
        numField("Min wins", gen, "minWins"),
        numField("Min rank score", gen, "minScore"),
        numField("Min white spark count", gen, "minWhiteCount")),

      h("div", { class: "subhead" }, "Total star count (inheritance)"),
      h("div", { class: "grid2" },
        numField("Total Blue ★", gen.tot, "blue", "blue"),
        numField("Total Pink ★", gen.tot, "pink", "pink"),
        numField("Total Green ★", gen.tot, "green", "green"),
        numField("Total White ★", gen.tot, "white")));
  }

  function renderFilters() {
    const el = document.getElementById("filters");
    const title = document.getElementById("filters-toggle");
    if (!vetData) { el.replaceChildren(); title.style.display = "none"; return; }
    title.style.display = "";
    // Keep the scroll position: panels are rebuilt from scratch.
    const y = window.scrollY;
    fill(el, scopePanel("inh"), scopePanel("main"), generalPanel());
    el.classList.toggle("collapsed", !state.ui.filtersOpen);
    title.classList.toggle("collapsed", !state.ui.filtersOpen);
    window.scrollTo(0, y);
  }

  // ================================================================ results

  function sparkRows(v, scope, hl) {
    const map = v.maps[scope];
    const mainMap = v.maps.main;
    const byRow = { blue: [], pink: [], green: [], scen: [], white: [], race: [], other: [] };
    const rowOf = { 1: "blue", 2: "pink", 3: "green", 4: "white", 5: "race", 6: "scen", 7: "other" };
    for (const [gid, stars] of map) {
      const g = groups[gid];
      if (!g) continue;
      byRow[rowOf[g.type] || "other"].push({ g, stars });
    }
    byRow.blue.sort((a, b) => a.g.id - b.g.id);
    byRow.pink.sort((a, b) => PINK_ORDER.indexOf(a.g.id) - PINK_ORDER.indexOf(b.g.id));
    for (const k of ["green", "scen", "white", "race", "other"]) {
      byRow[k].sort((a, b) => b.stars - a.stars || a.g.name.localeCompare(b.g.name));
    }

    const chip = ({ g, stars }, cls) => {
      const req = hl.req.has(g.id) || hl.anyTypes.has(g.type);
      const pr = hl.prio.get(g.id);
      const mainStars = scope === "inh" ? mainMap.get(g.id) || 0 : 0;
      const tip = [g.name];
      const tags = tagsOf(g).filter((t) => TAGS[t]).map((t) => TAGS[t][0]);
      if (tags.length) tip.push(tags.join(", "));
      if (scope === "inh") tip.push("main " + mainStars + "★ of " + stars + "★");
      return h("span", { class: "spark " + cls + (req ? " hit" : pr != null ? " pref" : ""), title: tip.join(" · ") },
        pr != null ? h("span", { class: "pb" }, "P" + pr) : null,
        stars + " ★ " + g.name,
        mainStars ? h("span", { class: "mn", title: "stars on the main parent" }, "(" + mainStars + "★)") : null);
    };

    const rows = [];
    const add = (key, cls, label) => {
      if (!byRow[key].length) return;
      rows.push(h("div", { class: "srow " + cls },
        label ? h("span", { class: "lbl" }, label) : null,
        byRow[key].map((x) => chip(x, cls))));
    };
    add("blue", "blue");
    add("pink", "pink");
    add("green", "green");
    add("scen", "scen", "Scenario");
    add("white", "white", "Skills (" + byRow.white.length + ")");
    if (!state.ui.hideRaces) add("race", "race", "Races (" + byRow.race.length + ")");
    add("other", "white", "Other");
    if (!rows.length) rows.push(h("div", { class: "empty-scope" }, "No sparks recorded."));
    return rows;
  }

  function aptCell(n) {
    const L2 = APT[n] || "?";
    return h("span", { class: "v " + (n >= 5 ? L2 : "lo") }, L2);
  }

  function card(x, hl, prioTotals) {
    const v = x.v;
    const r = v.raw;
    const scope = cardScope.get(v.id) || state.ui.focus;
    const redraw = (sc) => { cardScope.set(v.id, sc); el.replaceWith(card(x, hl, prioTotals)); };
    const node = (sc, role, p) => h("button", { class: "node" + (scope === sc ? " on" : ""), onclick: () => redraw(sc) },
      avatar(p.card, p.n, 34),
      h("span", { class: "txt" }, h("span", { class: "r" }, role), h("span", { class: "n" }, p.n), h("span", { class: "o" }, p.o || "")));

    let prefSum = null;
    if (prioTotals.length) {
      prefSum = h("div", { class: "pref-sum", title: "Preferred matches per priority group, matched stars" },
        prioTotals.map((tot, p) => tot ? h("span", { class: x.pref.counts[p] ? "" : "z" }, "P" + p + " " + (x.pref.counts[p] || 0) + "/" + tot + "  ") : null),
        h("span", null, "★" + x.pref.stars));
    }

    const learned = r.sk.map(([sid, lvl]) => {
      const s = M.skills[sid];
      return h("span", { title: s ? s.tags.filter((t) => TAGS[t]).map((t) => TAGS[t][0]).join(", ") : "" },
        (s ? s.n : "#" + sid) + (lvl > 1 ? " Lv" + lvl : ""));
    });

    const el = h("div", { class: "card" },
      h("div", { class: "card-head" },
        avatar(v.card, v.name, 56, "big"),
        h("div", { class: "who" },
          h("div", { class: "nm" }, v.name),
          h("div", { class: "of" }, v.outfit),
          h("div", { class: "sc" }, (M.scenarios[r.scen] || "") + " · " + (r.created || "").slice(0, 10))),
        h("div", { class: "badge rank", title: "Rank " + rankLabel(r.rank) }, h("b", null, rankLabel(r.rank)), h("span", null, r.score.toLocaleString("en-US"))),
        h("div", { class: "badge" }, h("b", null, r.g1), h("span", null, "G1 wins")),
        h("div", { class: "badge", title: "White sparks on the veteran and its parents" },
          h("b", null, v.totals.inh.whiteCount), h("span", null, "white")),
        h("div", { class: "stats" },
          STAT_KEYS.map((k) => h("span", { class: "k" }, k)),
          r.st.map((s) => h("span", null, s))),
        h("div", { class: "apt" },
          APT_KEYS.map((k) => h("span", { class: "k" }, k)),
          r.apt.map(aptCell)),
        h("div", { class: "notes" },
          r.icon != null ? h("span", { class: "icon-label", title: "Favourite icon " + favNo(r.icon) }, favIcon(r.icon, 22), iconNames[r.icon] || null) : null,
          r.memo ? h("div", { class: "memo" }, "✎ " + r.memo) : null),
        h("div", { class: "spacer" }),
        prefSum),
      h("div", { class: "card-body" },
        h("div", { class: "tree" },
          h("button", { class: "allbtn" + (scope === "inh" ? " on" : ""), onclick: () => redraw("inh") }, "All sparks (inheritance)"),
          node("main", "Main", { card: v.card, n: v.name, o: v.outfit }),
          h("div", { class: "kids" }, node("p1", "Parent 1", v.parents[0]), node("p2", "Parent 2", v.parents[1]))),
        h("div", null,
          h("div", { class: "sparks" }, sparkRows(v, scope, hl)),
          h("details", { class: "learned" },
            h("summary", null, "Learned skills (" + r.sk.length + ")"),
            h("div", { class: "chips" }, learned)))));
    return el;
  }

  function renderResults() {
    const res = document.getElementById("results");
    if (!vetData) { fill(res, welcome()); return; }
    const f = state.filters;
    const list = E.evaluate(db, f);

    const hlSets = E.highlightSets(f);
    const hl = {
      req: new Set([...hlSets.inh.req, ...hlSets.main.req]),
      anyTypes: new Set([...hlSets.inh.anyTypes, ...hlSets.main.anyTypes]),
      prio: new Map(),
    };
    const prioTotals = [];
    for (const sk of ["inh", "main"]) {
      for (const p of f[sk].pref) {
        const pr = p.p || 0;
        const g = Number(p.g);
        if (!hl.prio.has(g) || hl.prio.get(g) > pr) hl.prio.set(g, pr);
        prioTotals[pr] = (prioTotals[pr] || 0) + 1;
      }
    }
    for (let i = 0; i < prioTotals.length; i++) prioTotals[i] = prioTotals[i] || 0;

    const sortSel = h("select", {
      onchange: (e) => { f.sort.key = e.target.value; changed(false); },
    }, Object.entries(E.SORTS).map(([k, s]) => h("option", { value: k, selected: f.sort.key === k }, s.label)));

    const focusSeg = h("div", { class: "seg" },
      [["inh", "All sparks"], ["main", "Main"], ["p1", "Parent 1"], ["p2", "Parent 2"]].map(([k, label]) =>
        h("button", {
          class: state.ui.focus === k ? "on" : "",
          onclick: () => { state.ui.focus = k; cardScope.clear(); persist(); renderResults(); },
        }, label)));

    const hasPref = prioTotals.length > 0;
    const sortName = (E.SORTS[f.sort.key] || E.SORTS.g1).label.toLowerCase();
    const sortText = (hasPref ? "Sorted by preferred matches (P0, then P1…)" + (f.sort.starTiebreak ? ", then matched stars" : "") + ", then " : "Sorted by ")
      + sortName + (f.sort.dir === "asc" ? " (ascending)." : " (descending).");

    const shown = list.slice(0, state.shown);
    fill(res,
      h("div", { class: "results-head" },
        h("h2", null, "Results"),
        h("span", { class: "count" }, list.length + " of " + db.vets.length + " veterans"),
        h("span", { class: "spacer" })),
      h("div", { class: "toolbar" },
        h("div", { class: "grp" }, h("span", null, "Default focus"), focusSeg),
        h("div", { class: "grp" }, h("span", null, "Sort by"),
          h("div", { style: { display: "flex", gap: "4px" } }, sortSel,
            h("button", {
              title: "Toggle ascending / descending",
              onclick: () => { f.sort.dir = f.sort.dir === "asc" ? "desc" : "asc"; changed(false); },
            }, f.sort.dir === "asc" ? "↑" : "↓"))),
        h("label", { class: "chk", title: "Within the same preferred match counts, more matched stars rank higher" },
          h("input", { type: "checkbox", checked: !!f.sort.starTiebreak, onchange: (e) => { f.sort.starTiebreak = e.target.checked; changed(false); } }),
          "Tiebreak by preferred stars"),
        h("label", { class: "chk" },
          h("input", { type: "checkbox", checked: !!state.ui.hideRaces, onchange: (e) => { state.ui.hideRaces = e.target.checked; persist(); renderResults(); } }),
          "Hide race sparks")),
      h("div", { class: "info-bar" }, sortText, " Gold border = required filter, P# = preferred priority, ",
        h("span", { class: "mn-sample" }, "(n★)"), " = stars on the main parent."),
      h("div", { class: "cards" },
        shown.length ? shown.map((x) => card(x, hl, prioTotals)) : h("div", { class: "no-results" }, "No veterans match these filters.")),
      list.length > state.shown ? h("div", { class: "more" },
        h("button", { onclick: () => { state.shown += 40; renderResults(); } }, "Show more (" + (list.length - state.shown) + " left)")) : null);
  }

  // ================================================================ skill browser

  const sb = {
    mode: "filters", setKey: "end", text: "", styles: [], dists: [], grounds: [], effects: [],
    target: "inh", prio: 0, sort: "inh", ownedOnly: true,
  };

  function openSkillBrowser(opts) {
    sb.mode = opts.mode || "filters";
    if (opts.setKey) sb.setKey = opts.setKey;
    sb.styles = opts.styles ? opts.styles.slice() : [];
    sb.dists = [];
    sb.grounds = [];
    sb.effects = [];
    sb.text = "";
    sb.ownedOnly = sb.mode !== "set";
    if (opts.target) sb.target = opts.target;
    const pl = state.filters[sb.target].pref;
    sb.prio = pl.length ? Math.max(...pl.map((p) => p.p || 0)) : 0;
    renderSkillBrowser();
  }

  function closeSkillBrowser() {
    document.getElementById("modal-root").replaceChildren();
    document.removeEventListener("keydown", sbKey);
  }
  function sbKey(e) { if (e.key === "Escape") closeSkillBrowser(); }

  function sbFiltered() {
    const words = sb.text.toLowerCase().split(/\s+/).filter(Boolean);
    const passTagSet = (tags, chosen, all) => {
      if (!chosen.length) return true;
      if (chosen.includes(0) && !tags.some((t) => all.includes(t))) return true;
      return tags.some((t) => chosen.includes(t));
    };
    const list = skillGroupsAll.filter((g) => {
      const tags = tagsOf(g);
      if (sb.ownedOnly && !own(g.id, "inh")) return false;
      if (words.length && !words.every((w) => g.name.toLowerCase().includes(w))) return false;
      if (!passTagSet(tags, sb.styles, STYLE_TAGS)) return false;
      if (!passTagSet(tags, sb.dists, DIST_TAGS)) return false;
      if (!passTagSet(tags, sb.grounds, GROUND_TAGS)) return false;
      if (sb.effects.length && !tags.some((t) => sb.effects.includes(t))) return false;
      return true;
    });
    const key = sb.sort;
    list.sort((a, b) => key === "name" ? a.name.localeCompare(b.name) : own(b.id, key) - own(a.id, key) || a.name.localeCompare(b.name));
    return list;
  }

  function editSet(fn) {
    const cur = new Set(getSet(sb.setKey));
    fn(cur);
    customSets[sb.setKey] = [...cur];
    saveJSON(LS_SETS, customSets);
  }

  function renderSkillBrowser() {
    const root = document.getElementById("modal-root");
    const target = sb.target;
    const pref = state.filters[target].pref;
    const req = state.filters[target].white;
    const inPref = (gid) => pref.some((p) => Number(p.g) === gid);
    const inReq = (gid) => req.some((r) => Number(r.g) === gid);
    const list = sbFiltered();
    const N = target === "inh" ? 9 : 3;
    const setMode = sb.mode === "set";
    const setIds = setMode ? new Set(getSet(sb.setKey)) : null;
    const isCustom = Array.isArray(customSets[sb.setKey]);

    const rerender = () => {
      const active = document.activeElement;
      const wasSearch = active && active.classList && active.classList.contains("sb-search");
      const pos = wasSearch ? active.selectionStart : 0;
      const scroll = document.querySelector(".modal .mbody");
      const top = scroll ? scroll.scrollTop : 0;
      renderSkillBrowser();
      const ns = document.querySelector(".modal .mbody");
      if (ns) ns.scrollTop = top;
      if (wasSearch) {
        const s = document.querySelector(".sb-search");
        s.focus();
        s.setSelectionRange(pos, pos);
      }
    };
    const after = () => { changed(true); rerender(); };
    const afterSet = () => { renderFilters(); rerender(); };

    const tagLine = (label, tags, arr, noneLabel) => h("div", { class: "line" },
      h("span", null, label),
      tags.map((t) => chipToggle(TAGS[t][0], null, arr.includes(t), () => { toggleIn(arr, t); rerender(); })),
      noneLabel ? chipToggle(noneLabel, null, arr.includes(0), () => { toggleIn(arr, 0); rerender(); },
        "Skills without any " + label.toLowerCase() + " tag") : null);

    const th = (label, key, cls) => h("th", {
      class: "sortable " + (cls || ""),
      onclick: () => { sb.sort = key; rerender(); },
    }, label + (sb.sort === key ? " ▾" : ""));

    const modeLine = h("div", { class: "line" },
      h("span", null, "Mode"),
      h("div", { class: "seg" },
        h("button", { class: !setMode ? "on" : "", onclick: () => { sb.mode = "filters"; sb.ownedOnly = true; rerender(); } }, "Add to filters"),
        h("button", { class: setMode ? "on" : "", onclick: () => { sb.mode = "set"; sb.ownedOnly = false; rerender(); } }, "Edit skill sets")),
      setMode ? h("div", { class: "seg" },
        SET_DEFS.map((d) => h("button", {
          class: (sb.setKey === d.key ? "on" : "") + (Array.isArray(customSets[d.key]) ? " custom" : ""),
          onclick: () => { sb.setKey = d.key; rerender(); },
        }, d.label))) : null);

    const targetLine = setMode
      ? h("div", { class: "line setinfo" },
        h("span", null, "Set"),
        h("b", null, setDef(sb.setKey).label + ": " + setIds.size + " skills"),
        h("span", { class: isCustom ? "custom-flag" : "muted" }, isCustom ? "custom" : "default (game tag " + TAGS[setDef(sb.setKey).tag][0] + ")"),
        isCustom ? h("button", {
          class: "small",
          onclick: () => {
            if (!confirm("Reset the " + setDef(sb.setKey).label + " set to the default skills?")) return;
            delete customSets[sb.setKey];
            saveJSON(LS_SETS, customSets);
            afterSet();
          },
        }, "Reset to default") : null,
        h("button", {
          class: "small", title: "Show only the skills in this set",
          onclick: () => { sb.styles = []; sb.dists = []; sb.grounds = []; sb.effects = []; sb.text = ""; sb.onlySet = !sb.onlySet; rerender(); },
        }, sb.onlySet ? "Show all skills" : "Show only this set"))
      : h("div", { class: "line" },
        h("span", null, "Target"),
        h("div", { class: "seg" },
          [["inh", "Inheritance"], ["main", "Main parent"]].map(([k, l]) => h("button", {
            class: target === k ? "on" : "", onclick: () => { sb.target = k; rerender(); },
          }, l))),
        h("span", { class: "muted" }, "Priority for new preferred:"),
        h("input", {
          type: "number", min: 0, max: 9, value: sb.prio, style: { width: "60px" },
          oninput: (e) => { sb.prio = Math.min(9, Math.max(0, parseInt(e.target.value, 10) || 0)); },
        }));

    const rows = (setMode && sb.onlySet ? list.filter((g) => setIds.has(g.id)) : list);

    const actions = (g) => {
      if (setMode) {
        const inSet = setIds.has(g.id);
        return h("button", {
          class: "small" + (inSet ? " on" : ""),
          onclick: () => { editSet((s) => (inSet ? s.delete(g.id) : s.add(g.id))); afterSet(); },
        }, inSet ? "✓ In set" : "+ Add to set");
      }
      const p = inPref(g.id), rq = inReq(g.id);
      return [
        h("button", {
          class: "small" + (p ? " on" : ""),
          title: p ? "Remove from preferred" : "Add to preferred (" + (target === "inh" ? "inheritance" : "main") + ")",
          onclick: () => {
            if (p) state.filters[target].pref = pref.filter((x) => Number(x.g) !== g.id);
            else pref.push({ g: g.id, p: sb.prio });
            after();
          },
        }, p ? "✓ Preferred" : "+ Preferred"),
        h("button", {
          class: "small" + (rq ? " on" : ""),
          title: rq ? "Remove from required" : "Add as required (1★ or more)",
          onclick: () => {
            if (rq) state.filters[target].white = req.filter((x) => Number(x.g) !== g.id);
            else req.push({ g: g.id, min: 1, max: N, op: "and" });
            after();
          },
        }, rq ? "✓ Required" : "+ Required"),
      ];
    };

    const foot = setMode
      ? [
        h("button", { class: "primary", onclick: () => { editSet((s) => rows.forEach((g) => s.add(g.id))); afterSet(); } }, "Add all shown to set"),
        h("button", { onclick: () => { editSet((s) => rows.forEach((g) => s.delete(g.id))); afterSet(); } }, "Remove shown from set"),
        h("span", { style: { flex: "1" } }),
        h("span", { class: "muted" }, "Sets are saved in this browser. Export saves them to a file."),
      ]
      : [
        h("button", {
          class: "primary",
          onclick: () => {
            let n = 0;
            for (const g of rows) if (!inPref(g.id)) { pref.push({ g: g.id, p: sb.prio }); n++; }
            if (n) after();
          },
        }, "Add all shown to preferred (P" + sb.prio + ")"),
        h("button", {
          onclick: () => {
            const ids = new Set(rows.map((g) => g.id));
            state.filters[target].pref = pref.filter((x) => !ids.has(Number(x.g)));
            after();
          },
        }, "Remove shown from preferred"),
        h("span", { style: { flex: "1" } }),
        h("span", { class: "muted" }, "Style tags come from the game data: general skills that also suit a style have no style tag."),
      ];

    const modal = h("div", { class: "modal" },
      h("header", null,
        h("h2", null, setMode ? "Skill sets" : "Skill browser – white skill sparks"),
        h("button", { onclick: closeSkillBrowser }, "Close")),
      h("div", { class: "mfilters" },
        modeLine,
        h("div", { class: "line" },
          h("span", null, "Search"),
          h("input", {
            type: "text", class: "sb-search", placeholder: "Skill name…", value: sb.text, style: { flex: "1" },
            oninput: debounce((e) => { sb.text = e.target.value; rerender(); }, 120),
          }),
          h("label", { class: "chk" },
            h("input", { type: "checkbox", checked: sb.ownedOnly, onchange: (e) => { sb.ownedOnly = e.target.checked; rerender(); } }),
            "Only skills my veterans have")),
        tagLine("Style", STYLE_TAGS, sb.styles, "No style"),
        tagLine("Distance", DIST_TAGS, sb.dists, "No distance"),
        tagLine("Ground", GROUND_TAGS, sb.grounds, "No ground"),
        tagLine("Effect", EFFECT_TAGS, sb.effects, null),
        targetLine),
      h("div", { class: "mbody" },
        h("table", { class: "skills" },
          h("thead", null, h("tr", null,
            th("Skill", "name"), h("th", null, "Tags"),
            th("Main", "main", "num"), th("Inh.", "inh", "num"), h("th", null, ""))),
          h("tbody", null, rows.map((g) => {
            const marked = setMode ? setIds.has(g.id) : inPref(g.id) || inReq(g.id);
            return h("tr", { class: (marked ? "added" : "") + (own(g.id, "inh") ? "" : " unowned") },
              h("td", null, g.name),
              h("td", null, tagChips(g)),
              h("td", { class: "num", title: "veterans with this spark on main" }, own(g.id, "main")),
              h("td", { class: "num", title: "veterans with this spark in main or parents" }, own(g.id, "inh")),
              h("td", { class: "act" }, actions(g)));
          })))),
      h("div", { class: "mfoot" }, rows.length + " skills shown.", foot));

    const bg = h("div", { class: "modal-bg", onmousedown: (e) => { if (e.target === bg) closeSkillBrowser(); } }, modal);
    fill(root, bg);
    document.removeEventListener("keydown", sbKey);
    document.addEventListener("keydown", sbKey);
  }

  // ================================================================ boot

  function renderAll() {
    renderTop();
    renderChars();
    renderFilters();
    renderResults();
  }

  document.getElementById("filters-toggle").addEventListener("click", () => {
    state.ui.filtersOpen = !state.ui.filtersOpen;
    persist();
    renderFilters();
  });
  document.getElementById("chars-toggle").addEventListener("click", () => {
    state.ui.charsOpen = !state.ui.charsOpen;
    persist();
    renderChars();
  });

  if (!M) {
    document.getElementById("results").innerHTML =
      '<div class="no-results">assets/master.js is missing: the page files are incomplete.</div>';
    return;
  }

  // Veteran data: tests can inject a raw dump, otherwise use what this browser saved.
  if (window.UMA_TEST_RAW) {
    vetData = { name: "test data", loaded: "", veterans: L.parseVeterans(window.UMA_TEST_RAW, M).veterans };
  } else {
    const saved = loadJSON(LS_VETS, null);
    if (saved && Array.isArray(saved.veterans) && saved.veterans.length) vetData = saved;
  }
  rebuild();

  // Screenshot hooks.
  if (location.hash.startsWith("#demo")) {
    if (location.hash.includes("closed")) state.ui.filtersOpen = false;
    if (location.hash.includes("main")) state.ui.focus = "main";
    const f = E.defaultFilters();
    f.inh.blue.push({ g: 2, min: 3, max: 9, op: "and" }, { g: 3, min: 3, max: 9, op: "or" });
    f.inh.pink.push({ g: 24, min: 2, max: 9, op: "and" });
    if (location.hash.includes("gp")) f.gen.gpIn.push(1007);
    for (const gid of getSet("end")) if (own(gid, "inh")) f.inh.pref.push({ g: gid, p: 0 });
    state.filters = f;
  } else if (location.hash.startsWith("#skills")) {
    setTimeout(() => openSkillBrowser(location.hash.includes("set") ? { mode: "set", setKey: "end" } : { styles: [104], target: "inh" }), 0);
  }

  renderAll();
})();
