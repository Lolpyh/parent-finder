/* Filtering and sorting engine. No DOM access: index.html and tests.html both use it.
 *
 * Scopes:
 *   "inh"  = inheritance: the veteran (main) + its two parents, stars summed (1–9)
 *   "main" = the veteran's own sparks only (1–3). When a veteran is used as a
 *            grandparent, only these count.
 *
 * Rule lists (per scope and spark kind) are rows; row.op ("and"/"or") joins a row
 * to the row above it. OR binds adjacent rows into a group, groups are ANDed:
 *   A, OR B, AND C, OR D   ==   (A or B) and (C or D)
 */
(function (global) {
  "use strict";

  const FT = { BLUE: 1, PINK: 2, GREEN: 3, WHITE: 4, RACE: 5, SCENARIO: 6, OTHER: 7 };
  const WHITE_TYPES = new Set([FT.WHITE, FT.RACE, FT.SCENARIO, FT.OTHER]);
  const MEMBERS = ["main", "p1", "p2"];

  // ---------------------------------------------------------------- prepare

  /** master: window.UMA_MASTER, veterans: UmaLoader.parseVeterans(...).veterans */
  function prepare(master, veterans) {
    const groups = {};
    for (const [gid, g] of Object.entries(master.groups)) {
      groups[gid] = { id: Number(gid), name: g.n, type: g.t, skill: g.sk || 0 };
    }
    const factor = (fid) => {
      const f = master.factors[fid];
      return f ? { gid: f[0], stars: f[1] } : null;
    };
    const cardInfo = (cid) => {
      const c = master.cards[cid];
      if (!c) return { n: cid ? "Card " + cid : "-", o: "", c: 0, card: cid };
      return { n: master.charas[c.c] || "Chara " + c.c, o: c.o, c: c.c, card: cid };
    };

    const vets = veterans.map((v) => {
      const members = v.f.map((fids) => {
        const m = new Map();
        for (const fid of fids) {
          const f = factor(fid);
          if (!f) continue;
          m.set(f.gid, (m.get(f.gid) || 0) + f.stars);
        }
        return m;
      });
      const inh = new Map();
      for (const m of members) for (const [g, s] of m) inh.set(g, (inh.get(g) || 0) + s);

      const card = cardInfo(v.card);
      const pc = v.p.map(cardInfo);
      const out = {
        raw: v,
        id: v.id,
        name: card.n,
        outfit: card.o,
        chara: card.c,
        card: v.card,
        parents: pc,
        parentCharas: pc.map((p) => p.c),
        members,
        maps: { main: members[0], inh, p1: members[1], p2: members[2] },
        statTotal: v.st.reduce((a, b) => a + b, 0),
      };
      out.totals = {};
      for (const scope of ["main", "inh", "p1", "p2"]) out.totals[scope] = totalsOf(out.maps[scope], groups);
      out.search = [
        card.n, card.o, v.memo, ...pc.map((p) => p.n),
        ...[...inh.keys()].map((g) => (groups[g] ? groups[g].name : "")),
      ].join(" | ").toLowerCase();
      return out;
    });

    const byType = {};
    for (const g of Object.values(groups)) (byType[g.type] = byType[g.type] || []).push(g);
    for (const list of Object.values(byType)) list.sort((a, b) => a.name.localeCompare(b.name));

    return { master, groups, vets, byType };
  }

  function totalsOf(map, groups) {
    const t = { blue: 0, pink: 0, green: 0, white: 0, whiteCount: 0, common: 0, race: 0, scenario: 0 };
    for (const [gid, s] of map) {
      const g = groups[gid];
      if (!g) continue;
      if (g.type === FT.BLUE) t.blue += s;
      else if (g.type === FT.PINK) t.pink += s;
      else if (g.type === FT.GREEN) t.green += s;
      if (WHITE_TYPES.has(g.type)) {
        t.white += s;
        t.whiteCount += 1;
        if (g.type === FT.WHITE) t.common += s;
        else if (g.type === FT.RACE) t.race += s;
        else if (g.type === FT.SCENARIO) t.scenario += s;
      }
    }
    return t;
  }

  // ---------------------------------------------------------------- filters

  function emptyScope() {
    return { blue: [], pink: [], green: [], white: [], pref: [] };
  }

  function defaultFilters() {
    return {
      inh: emptyScope(),
      main: emptyScope(),
      gen: {
        text: "",
        scen: [],          // scenario ids, empty = any
        icons: [],         // favourite icon ids, empty = any
        charsIn: [],       // chara ids the veteran (main parent) must be
        charsOut: [],      // chara ids the veteran must not be (e.g. the trainee)
        gpIn: [],          // the veteran's parents must include one of these
        gpOut: [],         // the veteran's parents must include none of these
        minWins: 0,
        minG1: 0,
        minScore: 0,
        minWhiteCount: 0,  // white spark count in inheritance scope
        tot: { blue: 0, pink: 0, green: 0, white: 0 },   // inheritance scope star totals
      },
      sort: { key: "g1", dir: "desc", starTiebreak: false },
    };
  }

  const TYPE_OF_KIND = { blue: FT.BLUE, pink: FT.PINK, green: FT.GREEN };

  function ruleMatches(map, rule, kind, groups) {
    const min = rule.min || 0;
    const max = rule.max == null || rule.max === "" ? Infinity : rule.max;
    if (rule.g === "any") {
      const type = TYPE_OF_KIND[kind];
      for (const [gid, s] of map) {
        const g = groups[gid];
        if (g && g.type === type && s >= min && s <= max) return true;
      }
      return min <= 0;
    }
    if (rule.g == null || rule.g === "") return true; // unfinished row: ignore
    const s = map.get(Number(rule.g)) || 0;
    return s >= min && s <= max;
  }

  /** (A or B) and (C or D) evaluation of a row list. Empty list = pass. */
  function rulesPass(map, rules, kind, groups) {
    let groupOk = null;
    let allOk = true;
    rules.forEach((r, i) => {
      const ok = ruleMatches(map, r, kind, groups);
      if (i === 0 || r.op !== "or") {
        if (groupOk !== null) allOk = allOk && groupOk;
        groupOk = ok;
      } else {
        groupOk = groupOk || ok;
      }
    });
    if (groupOk !== null) allOk = allOk && groupOk;
    return allOk;
  }

  function scopePass(v, scopeKey, sf, groups) {
    const map = v.maps[scopeKey];
    for (const kind of ["blue", "pink", "green", "white"]) {
      if (sf[kind].length && !rulesPass(map, sf[kind], kind, groups)) return false;
    }
    return true;
  }

  function generalPass(v, gen) {
    const r = v.raw;
    if (gen.text) {
      const words = gen.text.toLowerCase().split(/\s+/).filter(Boolean);
      for (const w of words) if (!v.search.includes(w)) return false;
    }
    if (gen.scen.length && !gen.scen.includes(r.scen)) return false;
    if (gen.icons.length && !gen.icons.includes(r.icon)) return false;
    if (gen.charsIn.length && !gen.charsIn.includes(v.chara)) return false;
    if (gen.charsOut.length && gen.charsOut.includes(v.chara)) return false;
    if (gen.gpIn.length && !v.parentCharas.some((c) => gen.gpIn.includes(c))) return false;
    if (gen.gpOut.length && v.parentCharas.some((c) => gen.gpOut.includes(c))) return false;
    if (r.wins < (gen.minWins || 0)) return false;
    if (r.g1 < (gen.minG1 || 0)) return false;
    if (r.score < (gen.minScore || 0)) return false;
    if (v.totals.inh.whiteCount < (gen.minWhiteCount || 0)) return false;
    for (const k of ["blue", "pink", "green", "white"]) {
      if (v.totals.inh[k] < (gen.tot[k] || 0)) return false;
    }
    return true;
  }

  // ---------------------------------------------------------------- preferred

  /** Per-priority match counts across both preferred lists, plus matched stars. */
  function prefScore(v, filters) {
    const counts = [];
    let stars = 0;
    const matched = { inh: new Set(), main: new Set() };
    for (const scopeKey of ["inh", "main"]) {
      const map = v.maps[scopeKey];
      for (const p of filters[scopeKey].pref) {
        const s = map.get(Number(p.g)) || 0;
        if (s > 0) {
          const pr = p.p || 0;
          counts[pr] = (counts[pr] || 0) + 1;
          stars += s;
          matched[scopeKey].add(Number(p.g));
        }
      }
    }
    for (let i = 0; i < counts.length; i++) counts[i] = counts[i] || 0;
    return { counts, stars, matched };
  }

  function comparePref(a, b) {
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
      const d = (b[i] || 0) - (a[i] || 0);
      if (d) return d;
    }
    return 0;
  }

  // ---------------------------------------------------------------- sorting

  const SORTS = {
    g1: { label: "G1 wins", get: (v) => v.raw.g1 },
    score: { label: "Rank score", get: (v) => v.raw.score },
    prefStars: { label: "Preferred stars", get: (v, x) => x.pref.stars },
    whiteInh: { label: "White sparks", get: (v) => v.totals.inh.whiteCount },
    blueInh: { label: "Blue stars (inheritance)", get: (v) => v.totals.inh.blue },
    pinkInh: { label: "Pink stars (inheritance)", get: (v) => v.totals.inh.pink },
    blueMain: { label: "Blue stars (main)", get: (v) => v.totals.main.blue },
    pinkMain: { label: "Pink stars (main)", get: (v) => v.totals.main.pink },
    starsInh: { label: "All stars (inheritance)", get: (v) => v.totals.inh.blue + v.totals.inh.pink + v.totals.inh.green + v.totals.inh.white },
    wins: { label: "Wins", get: (v) => v.raw.wins },
    stats: { label: "Total stats", get: (v) => v.statTotal },
    created: { label: "Created", get: (v) => v.raw.created },
    name: { label: "Name", get: (v) => v.name + " " + v.outfit },
  };

  function compareValues(a, b) {
    if (typeof a === "string" || typeof b === "string") return String(a).localeCompare(String(b));
    return a - b;
  }

  // ---------------------------------------------------------------- evaluate

  function evaluate(db, filters) {
    const groups = db.groups;
    const out = [];
    for (const v of db.vets) {
      if (!generalPass(v, filters.gen)) continue;
      if (!scopePass(v, "inh", filters.inh, groups)) continue;
      if (!scopePass(v, "main", filters.main, groups)) continue;
      out.push({ v, pref: prefScore(v, filters) });
    }
    const sort = SORTS[filters.sort.key] || SORTS.g1;
    const dir = filters.sort.dir === "asc" ? 1 : -1;
    out.sort((a, b) => {
      const p = comparePref(a.pref.counts, b.pref.counts);
      if (p) return p;
      if (filters.sort.starTiebreak && a.pref.stars !== b.pref.stars) return b.pref.stars - a.pref.stars;
      const d = compareValues(sort.get(a.v, a), sort.get(b.v, b)) * dir;
      if (d) return d;
      return a.v.id - b.v.id;
    });
    return out;
  }

  /** Group ids named by any rule or preference, per scope, for highlighting. */
  function highlightSets(filters) {
    const res = { inh: { req: new Set(), pref: new Set(), anyTypes: new Set() }, main: { req: new Set(), pref: new Set(), anyTypes: new Set() } };
    for (const scopeKey of ["inh", "main"]) {
      const sf = filters[scopeKey];
      for (const kind of ["blue", "pink", "green", "white"]) {
        for (const r of sf[kind]) {
          if (r.g === "any") res[scopeKey].anyTypes.add(TYPE_OF_KIND[kind]);
          else if (r.g !== "" && r.g != null) res[scopeKey].req.add(Number(r.g));
        }
      }
      for (const p of sf.pref) res[scopeKey].pref.add(Number(p.g));
    }
    return res;
  }

  global.UmaEngine = {
    FT, MEMBERS, SORTS, prepare, defaultFilters, emptyScope, evaluate,
    rulesPass, ruleMatches, prefScore, comparePref, highlightSets,
  };
})(typeof window !== "undefined" ? window : globalThis);
