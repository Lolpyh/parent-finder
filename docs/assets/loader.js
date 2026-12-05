/* Turns the game's veteran dump (trained_chara_data.json) into the compact form
 * the engine uses. Runs in the browser; needs master.js (window.UMA_MASTER). */
(function (global) {
  "use strict";

  const PARENT_POSITIONS = [10, 20]; // succession_chara_array.position_id of the veteran's own parents

  /** Find the veteran list: the dump itself, or the first array of veterans inside an object. */
  function findList(raw) {
    const looksLikeVet = (x) => x && typeof x === "object" && "trained_chara_id" in x && "card_id" in x;
    if (Array.isArray(raw)) return raw.some(looksLikeVet) ? raw : null;
    if (raw && typeof raw === "object") {
      for (const v of Object.values(raw)) {
        const found = findList(v);
        if (found) return found;
      }
    }
    return null;
  }

  const num = (x, d = 0) => (typeof x === "number" && isFinite(x) ? x : d);
  const fids = (arr) => (Array.isArray(arr) ? arr.map((f) => f && f.factor_id).filter((x) => typeof x === "number") : []);

  /**
   * raw: parsed JSON. Returns { veterans, warnings: [text] }.
   * Throws Error with a readable message when the file is not a veteran dump.
   */
  function parseVeterans(raw, master) {
    const list = findList(raw);
    if (!list) throw new Error("This file has no veterans in it. Pick the trained_chara_data.json dump.");

    const g1 = new Set(master.g1Saddles || []);
    const unknownFactors = new Set();
    const unknownCards = new Set();
    let skipped = 0;
    let missingParents = 0;
    const veterans = [];

    for (const v of list) {
      if (!v || typeof v !== "object" || typeof v.trained_chara_id !== "number") { skipped++; continue; }
      const parents = {};
      for (const p of Array.isArray(v.succession_chara_array) ? v.succession_chara_array : []) {
        if (p && typeof p === "object") parents[p.position_id] = p;
      }
      const members = [fids(v.factor_info_array)];
      const parentCards = [];
      for (const pos of PARENT_POSITIONS) {
        const p = parents[pos];
        if (!p) { missingParents++; members.push([]); parentCards.push(0); continue; }
        members.push(fids(p.factor_info_array));
        parentCards.push(num(p.card_id));
      }
      for (const m of members) for (const f of m) if (!master.factors[f]) unknownFactors.add(f);
      for (const c of [v.card_id, ...parentCards]) if (c && !master.cards[c]) unknownCards.add(c);

      const saddles = Array.isArray(v.win_saddle_id_array) ? v.win_saddle_id_array : [];
      veterans.push({
        id: v.trained_chara_id,
        card: num(v.card_id),
        st: [num(v.speed), num(v.stamina), num(v.power), num(v.guts), num(v.wiz)],
        // turf, dirt, sprint, mile, medium, long, front, pace, late, end
        apt: [
          v.proper_ground_turf, v.proper_ground_dirt,
          v.proper_distance_short, v.proper_distance_mile, v.proper_distance_middle, v.proper_distance_long,
          v.proper_running_style_nige, v.proper_running_style_senko, v.proper_running_style_sashi, v.proper_running_style_oikomi,
        ].map((x) => num(x)),
        rank: num(v.rank),
        score: num(v.rank_score),
        scen: num(v.scenario_id),
        // 0-14 = position in the game's icon grid. The icon is the lock: an unlocked veteran
        // has none, and its icon_type is a leftover 0 (would show as the first icon, carrot).
        icon: v.is_locked === 0 ? null : num(v.icon_type, null),
        memo: typeof v.memo === "string" ? v.memo : "",
        wins: num(v.wins),
        g1: saddles.filter((s) => g1.has(s)).length,
        created: typeof v.create_time === "string" ? v.create_time : "",
        f: members,
        p: parentCards,
        sk: (Array.isArray(v.skill_array) ? v.skill_array : [])
          .filter((s) => s && typeof s.skill_id === "number")
          .map((s) => [s.skill_id, num(s.level, 1)]),
      });
    }

    const warnings = [];
    if (skipped) warnings.push(skipped + " entries were not veterans and were skipped.");
    if (missingParents) warnings.push(missingParents + " parent slots were missing.");
    if (unknownFactors.size || unknownCards.size) {
      warnings.push("Some sparks or characters are newer than this page's game data (" +
        (unknownFactors.size + unknownCards.size) + " unknown ids). Ask for an updated version of the page.");
    }
    if (!veterans.length) throw new Error("No veterans found in this file.");
    return { veterans, warnings };
  }

  global.UmaLoader = { parseVeterans, findList };
})(typeof window !== "undefined" ? window : globalThis);
