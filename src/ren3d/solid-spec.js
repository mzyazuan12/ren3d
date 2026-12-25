// Ren 3D solids, the written side: reads the "ops" of a shape:"solid" part as
// a language model writes them (many spellings, slips, missing fields) into one
// plain form, and names its regions ("heart.aorta"). No geometry here: the
// field and the mesh are in solid.js. Shared by the spec normalizer in Node and
// the browser. A bad op is dropped with a note, never an error.
// The contract is docs/SOLID-SPEC.md.
(function initSolidSpec(root, factory) {
  "use strict";
  const api = factory();
  Object.defineProperty(api, "source", { get: () => factory.toString() }); // (solid.js runs a copy in a worker)
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RenSolidSpec = api;
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  "use strict";

  const LIMITS = Object.freeze({ ops: 80, copies: 400, path: 64, outline: 480, hull: 24, names: 400 });
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const isNum = (value) => typeof value === "number" && Number.isFinite(value);
  const keyOf = (value) => String(value == null ? "" : value).trim().toLowerCase().replace(/[\s-]+/g, "_");
  const round5 = (value) => Number(value.toFixed(5));

  const VERBS = ["add", "cut", "keep", "paint", "shell"];
  const VERB_ALIASES = {
    union: "add", fuse: "add", join: "add", merge: "add", plus: "add",
    subtract: "cut", hole: "cut", difference: "cut", remove: "cut", minus: "cut", carve: "cut", drill: "cut", cavity: "cut",
    intersect: "keep", intersection: "keep", clip: "keep",
    colour: "paint", tint: "paint", mark: "paint", patch: "paint", region: "paint",
    hollow: "shell",
  };
  const PRIMS = ["ellipsoid", "box", "cylinder", "capsule", "torus", "tube", "helix", "extrude", "lathe", "hull", "gear", "half"];
  const PRIM_ALIASES = {
    sphere: "ellipsoid", ball: "ellipsoid", orb: "ellipsoid", egg: "ellipsoid", oval: "ellipsoid", blob: "ellipsoid",
    cube: "box", cuboid: "box", block: "box", slab: "box", plate: "box", rounded_box: "box", roundedbox: "box",
    cone: "cylinder", frustum: "cylinder", prism: "cylinder", pyramid: "cylinder", disc: "cylinder", disk: "cylinder", rod: "cylinder", hex: "cylinder", pipe: "cylinder", ring: "torus", cyl: "cylinder",
    pill: "capsule", limb: "capsule", bone: "capsule", stick: "capsule",
    donut: "torus", doughnut: "torus",
    sweep: "tube", path: "tube", vessel: "tube", curve: "tube", spline: "tube", wire: "tube", hose: "tube", horn: "tube", strap: "tube",
    spring: "helix", coil: "helix", thread: "helix", screw_thread: "helix", spiral: "helix",
    extrusion: "extrude", polygon: "extrude", outline: "extrude", shape2d: "extrude",
    revolve: "lathe", revolution: "lathe", profile: "lathe", vase: "lathe",
    convex: "hull", convex_hull: "hull", wedge: "hull", polyhedron: "hull", points: "hull",
    cog: "gear", sprocket: "gear",
    plane: "half", halfspace: "half", half_space: "half",
  };
  const sideKey = (value) => String(value == null ? "" : value).trim().toLowerCase(); // (keeps the sign of "-y")
  const SIDES = { top: "+y", up: "+y", bottom: "-y", down: "-y", right: "+x", left: "-x", front: "+z", back: "-z", "+y": "+y", "-y": "-y", "+x": "+x", "-x": "-x", "+z": "+z", "-z": "-z", x: "+x", y: "+y", z: "+z" };

  // ------------------------------------------------------------ reading values
  function json(value) {
    if (typeof value !== "string") return value;
    const text = value.trim();
    if (!/^[[{]/.test(text)) return value;
    try { return JSON.parse(text.replace(/,\s*([\]}])/g, "$1")); } catch { return value; }
  }
  // A number, or a plain number (or simple product such as "2*3") in a string.
  function number(value) {
    if (isNum(value)) return value;
    if (typeof value === "string" && value.trim() !== "") {
      const n = Number(value.trim().replace(/(deg|°|mm|cm|m|px)$/i, ""));
      if (Number.isFinite(n)) return n;
    }
    return null;
  }
  function vector(raw, length = 3) {
    let value = json(raw);
    if (value && typeof value === "object" && !Array.isArray(value)) value = [value.x ?? 0, value.y ?? 0, value.z ?? 0];
    if (!Array.isArray(value)) return null;
    const list = value.slice(0, length).map(number);
    while (list.length < length) list.push(0);
    return list.every((item) => item != null) ? list : null;
  }
  function triple(raw) {
    const one = number(raw);
    if (one != null) return [one, one, one];
    const value = json(raw);
    if (!Array.isArray(value) || !value.length) return null;
    const list = value.slice(0, 3).map(number);
    if (list.some((item) => item == null)) return null;
    if (list.length === 1) return [list[0], list[0], list[0]];
    if (list.length === 2) return [list[0], list[1], list[0]];
    return list;
  }
  function points(raw, width, max) {
    const value = json(raw);
    if (!Array.isArray(value)) return null;
    const out = [];
    for (const item of value.slice(0, max)) {
      const row = Array.isArray(item) ? item : item && typeof item === "object" ? (width === 3 ? [item.x, item.y, item.z ?? 0] : [item.x ?? item.r, item.y]) : null;
      if (!row) continue;
      const list = row.slice(0, width).map(number);
      while (list.length < width) list.push(0);
      if (list.every((n) => n != null)) out.push(list);
    }
    return out;
  }
  function axisOf(raw, fallback) {
    const text = keyOf(raw).replace(/^[+-]/, "");
    if (text === "x" || text === "y" || text === "z") return text;
    if (text === "vertical" || text === "up") return "y";
    if (text === "horizontal") return "x";
    if (text === "depth" || text === "forward") return "z";
    return fallback;
  }
  function normalOf(raw) {
    const named = SIDES[sideKey(raw)];
    if (named) { const s = named[0] === "-" ? -1 : 1; return [named[1] === "x" ? s : 0, named[1] === "y" ? s : 0, named[1] === "z" ? s : 0]; }
    const v = vector(raw);
    const length = v ? Math.hypot(v[0], v[1], v[2]) : 0;
    return length > 1e-9 ? v.map((n) => round5(n / length)) : null;
  }
  function color(raw) {
    if (raw == null || raw === "") return null;
    if (isNum(raw)) return `#${clamp(Math.round(raw), 0, 0xffffff).toString(16).padStart(6, "0")}`;
    const text = String(raw).trim().slice(0, 40);
    return /^0x[0-9a-f]{6}$/i.test(text) ? `#${text.slice(2)}` : text || null;
  }
  const truthy = (value) => !(value == null || value === false || value === 0 || ["false", "no", "off", "none"].includes(keyOf(value)));

  // ------------------------------------------------------------ names
  // "Left ventricle" → id "Left_ventricle"; compared by letters and digits only,
  // so "heart.left-ventricle" and "heart.LeftVentricle" are the same region.
  function regionId(name) {
    return String(name == null ? "" : name).normalize("NFC").trim().replace(/[^\p{L}\p{N}_-]+/gu, "_").replace(/^_+|_+$/g, "").slice(0, 48);
  }
  function regionKey(name) {
    return String(name == null ? "" : name).normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
  }

  // ------------------------------------------------------------ deformations
  function bumpsOf(raw) {
    const value = json(raw);
    const n = number(value);
    if (n != null) return n !== 0 ? { amount: Math.abs(n) } : null;
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const amount = number(value.amount ?? value.height ?? value.depth);
    if (!(Math.abs(amount) > 0)) return null;
    const out = { amount: Math.abs(amount) };
    const size = number(value.size ?? value.scale ?? value.width);
    if (size > 0) out.size = size;
    const seed = number(value.seed);
    if (seed != null) out.seed = Math.round(seed);
    return out;
  }
  function warpsInto(out, raw) {
    const taper = number(Array.isArray(raw.taper) ? raw.taper[raw.taper.length - 1] : raw.taper);
    if (taper != null && taper !== 1) out.taper = clamp(taper, 0.02, 20);
    const twist = number(raw.twist);
    if (twist) out.twist = clamp(twist, -1440, 1440);
    const bend = number(raw.bend);
    if (bend) out.bend = clamp(bend, -330, 330);
    const bumps = bumpsOf(raw.bumps ?? raw.noise ?? raw.roughness_amount);
    if (bumps) out.bumps = bumps;
  }

  function repeatOf(raw, note) {
    const value = json(raw);
    if (value == null || value === false) return null;
    const n = number(value);
    if (n != null) { note("repeat needs an offset or a radial count; drawn once"); return null; }
    if (typeof value !== "object" || Array.isArray(value)) return null;
    const radial = number(value.radial ?? value.around ?? (value.axis != null && value.offset == null ? value.count ?? value.n : null));
    if (radial != null) {
      const out = { radial: clamp(Math.round(radial), 1, LIMITS.copies), axis: axisOf(value.axis, "y") };
      const center = vector(value.center ?? value.centre);
      if (center) out.center = center;
      const arc = number(value.arc ?? value.angle);
      if (arc && Math.abs(arc) < 360) out.arc = arc;
      return out.radial > 1 ? out : null;
    }
    const count = number(value.count ?? value.n ?? value.times);
    const offset = vector(value.offset ?? value.step ?? value.by);
    if (!(count >= 2) || !offset || !Math.hypot(...offset)) { note("repeat needs {count, offset:[x,y,z]} or {radial, axis}; drawn once"); return null; }
    const out = { count: clamp(Math.round(count), 2, LIMITS.copies), offset };
    const rotate = vector(value.rotate);
    if (rotate && rotate.some(Boolean)) out.rotate = rotate;
    return out;
  }

  function openOf(raw, hollowEnds) {
    if (raw == null || raw === "") return hollowEnds ? ["+y", "-y"] : [];
    if (raw === true) return ["+y", "-y"];
    if (raw === false) return [];
    const list = Array.isArray(json(raw)) ? json(raw) : String(raw).split(/[\s,+&]+(?![xyz]$)/);
    const out = [];
    for (const item of list) {
      const key = sideKey(item);
      if (key === "both" || key === "ends" || key === "all") out.push("+y", "-y");
      else if (key === "start" || key === "from") out.push("-y");
      else if (key === "end" || key === "to") out.push("+y");
      else if (SIDES[key]) out.push(SIDES[key]);
    }
    return [...new Set(out)];
  }

  // A closed or open run of points made smooth (Catmull-Rom through them).
  function smooth2(list, closed) {
    const n = list.length;
    if (n < 3) return list;
    const at = (i) => (closed ? list[((i % n) + n) % n] : list[clamp(i, 0, n - 1)]);
    const spans = closed ? n : n - 1; const per = 20;
    const fine = [];
    for (let i = 0; i < spans; i += 1) {
      const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let k = 0; k < per; k += 1) {
        const t = k / per; const t2 = t * t; const t3 = t2 * t;
        fine.push([0, 1].map((c) => round5(0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t3))));
      }
    }
    fine.push(closed ? fine[0] : list[n - 1]);
    // Close together where it turns, far apart where it runs straight.
    const total = (step) => {
      const out = [fine[0]]; let turned = 0; let way = null; let left = 0;
      for (let i = 1; i < fine.length - 1; i += 1) {
        const dx = fine[i + 1][0] - fine[i][0]; const dy = fine[i + 1][1] - fine[i][1];
        if (!dx && !dy) continue;
        const a = Math.atan2(dy, dx); const from = way ?? Math.atan2(fine[i][1] - fine[i - 1][1], fine[i][0] - fine[i - 1][0]);
        let d = a - from; if (d > Math.PI) d -= 2 * Math.PI; else if (d < -Math.PI) d += 2 * Math.PI;
        way = a; turned += Math.abs(d); left += 1;
        if (turned > step || left >= per) { out.push(fine[i]); turned = 0; left = 0; }
      }
      if (!closed) out.push(fine[fine.length - 1]);
      return out;
    };
    let step = 0.07; let out = total(step);
    while (out.length > LIMITS.outline - 60 && step < 1) { step *= 1.5; out = total(step); }
    return out;
  }

  // ------------------------------------------------------------ primitives
  // Returns the primitive's own fields, or null when it cannot be drawn.
  function primitive(shape, word, raw, note) {
    const pick = (...keys) => { for (const key of keys) { const n = number(raw[key]); if (n != null) return n; } return null; };
    let radius = pick("radius", "r");
    if (radius == null) { const d = pick("diameter", "d"); if (d != null) radius = d / 2; }
    const height = pick("height", "h", "length", "len", "depth", "thickness");
    const out = { shape };
    const positive = (value, fallback) => (value != null && Math.abs(value) > 1e-6 ? Math.abs(value) : fallback);
    const size = raw.size ?? raw.dimensions ?? raw.dims;
    const round = positive(pick("round", "rounding", "corner", "edge_radius"), 0);
    switch (shape) {
      case "ellipsoid": {
        const halves = triple(raw.radii) || (Array.isArray(json(raw.radius)) ? triple(raw.radius) : null);
        let full = halves ? halves.map((v) => v * 2) : triple(size);
        if (!full && (raw.width != null || raw.height != null)) full = [pick("width", "w") ?? pick("height", "h"), pick("height", "h") ?? pick("width", "w"), pick("depth", "width", "w") ?? pick("height", "h")];
        if (!full) { const r = positive(radius, 0.5); full = [2 * r, 2 * r, 2 * r]; }
        out.size = full.map((v) => positive(v, 0.01));
        break;
      }
      case "box": {
        const full = triple(size) || [pick("width", "w") ?? 1, pick("height", "h") ?? 1, pick("depth", "d", "length") ?? 1];
        out.size = full.map((v) => positive(v, 0.01));
        if (round || radius) out.round = Math.min(round || positive(radius, 0), Math.min(...out.size) / 2);
        break;
      }
      case "cylinder": {
        const full = radius == null && size != null ? triple(size) : null;
        const r = positive(radius, full ? full[0] / 2 : 0.5);
        const flat = word === "disc" || word === "disk";
        out.radius = positive(pick("radiusBottom", "radius_bottom", "bottom"), r);
        const top = pick("radiusTop", "radius_top", "top", "radiusTo", "radius2");
        if (top != null) out.radiusTop = Math.max(0, top);
        else if (word === "cone" || word === "pyramid") out.radiusTop = 0;
        out.height = positive(height, full ? full[1] : flat ? r * 0.2 : 1);
        const sides = pick("sides", "segments") ?? (word === "pyramid" ? 4 : word === "hex" ? 6 : word === "prism" ? 6 : null);
        if (sides >= 3 && sides <= 24) out.sides = Math.round(sides);
        if (round) out.round = Math.min(round, out.height / 2, Math.max(out.radius, out.radiusTop ?? 0));
        if (word === "pipe" && raw.wall == null) out.wall = r * 0.2;
        break;
      }
      case "capsule": {
        const r = positive(radius, 0.25);
        const from = vector(raw.from ?? raw.start ?? raw.a); const to = vector(raw.to ?? raw.end ?? raw.b);
        if (from && to) { out.from = from; out.to = to; } else { const half = positive(height, r * 4) / 2; out.from = [0, -half, 0]; out.to = [0, half, 0]; out.along = true; }
        out.radius = r;
        const to2 = pick("radiusTo", "radius_to", "radiusTop", "radius2", "radiusEnd");
        if (to2 != null) out.radiusTo = Math.max(1e-4, Math.abs(to2));
        break;
      }
      case "torus": {
        out.radius = positive(radius, 1);
        out.tube = positive(pick("tube", "thickness", "minor", "tubeRadius"), out.radius * 0.25);
        const inner = pick("inner"); const outer = pick("outer");
        if (inner > 0 && outer > inner) { out.radius = (inner + outer) / 2; out.tube = (outer - inner) / 2; }
        const arc = pick("arc");
        if (arc && Math.abs(arc) < 360) out.arc = clamp(Math.abs(arc), 2, 359);
        break;
      }
      case "tube": {
        let path = points(raw.path ?? raw.points ?? raw.route ?? (raw.from != null && raw.to != null ? [raw.from, raw.to] : null), 3, LIMITS.path);
        if (path) path = path.filter((p, i) => i === 0 || Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1], p[2] - path[i - 1][2]) > 1e-6);
        if (!path || path.length < 2) { note('needs "path": [[x,y,z], …] with at least 2 points'); return null; }
        out.path = path;
        const list = json(raw.radii ?? (Array.isArray(json(raw.radius)) ? raw.radius : null) ?? (Array.isArray(json(raw.r)) ? raw.r : null));
        if (Array.isArray(list) && list.length) {
          const read = (item) => { const n = number(item); if (n != null) return Math.max(1e-4, Math.abs(n)); const pair = Array.isArray(item) ? item.slice(0, 2).map(number) : null; return pair && pair.length === 2 && pair.every((v) => v != null) ? pair.map((v) => Math.max(1e-4, Math.abs(v))) : null; };
          // One pair for the whole tube ([0.3, 0.1] on a path of other length) is a flat strap.
          const radii = list.map(read).filter((item) => item != null);
          if (radii.length) out.radius = radii.length === 1 && isNum(radii[0]) ? radii[0] : radii;
        }
        if (out.radius == null) out.radius = positive(radius, pick("width") != null ? pick("width") / 2 : 0.1);
        if (truthy(raw.closed ?? raw.loop)) out.closed = true;
        if (raw.smooth === false || keyOf(raw.smooth) === "false") out.smooth = false;
        if (["flat", "square", "cut"].includes(keyOf(raw.ends ?? raw.caps ?? raw.end_style))) out.ends = "flat";
        break;
      }
      case "helix":
        out.radius = positive(radius, 0.5);
        out.height = positive(height, 1);
        out.turns = clamp(positive(pick("turns", "coils", "count") ?? (pick("pitch") ? out.height / pick("pitch") : null), 5), 0.25, 40);
        out.tube = positive(pick("tube", "wire", "thickness", "wireRadius"), Math.min(out.radius * 0.18, (out.height / out.turns) * 0.3));
        break;
      case "extrude": {
        let outline = points(raw.outline ?? raw.points ?? raw.polygon ?? raw.path ?? raw.profile, 2, LIMITS.outline);
        if (outline && outline.length > 3 && Math.hypot(outline[0][0] - outline.at(-1)[0], outline[0][1] - outline.at(-1)[1]) < 1e-6) outline.pop();
        if (!outline || outline.length < 3) { note('needs "outline": [[x,y], …] with at least 3 points'); return null; }
        const curved = truthy(raw.smooth) && raw.resampled !== true;
        if (curved) outline = smooth2(outline, true, outline.length > 40 ? 2 : outline.length > 20 ? 3 : 6);
        out.outline = outline;
        const holes = json(raw.holes);
        if (Array.isArray(holes) && holes.length) {
          const read = (Array.isArray(holes[0]) && Array.isArray(holes[0][0]) ? holes : [holes]).slice(0, 24).map((hole) => points(hole, 2, LIMITS.outline)).filter((hole) => hole && hole.length >= 3);
          if (read.length) out.holes = curved ? read.map((hole) => smooth2(hole, true, 4)) : read;
        }
        out.depth = positive(pick("depth", "thickness", "height", "h", "length"), 0.2);
        if (round) out.round = Math.min(round, out.depth / 2);
        break;
      }
      case "lathe": {
        let profile = points(raw.profile ?? raw.points ?? raw.outline ?? raw.path, 2, LIMITS.outline);
        if (!profile || profile.length < 2) { note('needs "profile": [[radius, y], …] with at least 2 points'); return null; }
        profile = profile.map(([r, y]) => [Math.abs(r), y]);
        let ring = profile.length > 3 && Math.hypot(profile[0][0] - profile.at(-1)[0], profile[0][1] - profile.at(-1)[1]) < 1e-6;
        if (ring) profile.pop(); else if (truthy(raw.closed ?? raw.ring)) ring = true;
        if (truthy(raw.smooth) && raw.resampled !== true) profile = smooth2(profile, ring, profile.length > 30 ? 3 : 6).map(([r, y]) => [Math.max(0, r), y]);
        out.profile = profile;
        if (ring) out.ring = true;
        if (round) out.round = round;
        break;
      }
      case "hull": {
        let list = points(raw.points ?? raw.vertices ?? raw.corners, 3, LIMITS.hull);
        if ((!list || list.length < 4) && size != null) {
          // A wedge by its size: a ramp rising toward -z... the back edge stays high.
          const s = triple(size);
          if (s) { const [x, y, z] = s.map((v) => Math.abs(v) / 2); list = [[-x, -y, -z], [x, -y, -z], [-x, -y, z], [x, -y, z], [-x, y, -z], [x, y, -z]]; }
        }
        if (!list || list.length < 4) { note('needs "points": [[x,y,z], …] with at least 4 points'); return null; }
        out.points = list;
        if (round) out.round = round;
        break;
      }
      case "gear": {
        out.teeth = clamp(Math.round(positive(pick("teeth", "count", "n"), 18)), 5, 120);
        out.radius = positive(radius, 1);
        out.height = positive(pick("height", "thickness", "width", "depth", "h"), out.radius * 0.25);
        const bore = pick("bore", "hole", "inner");
        if (bore > 0) out.bore = Math.min(bore, out.radius * 0.8);
        if (round) out.round = round;
        break;
      }
      case "half": {
        const normal = normalOf(raw.normal ?? raw.side ?? raw.direction ?? raw.dir ?? raw.axis ?? "+y");
        out.normal = normal || [0, 1, 0];
        break;
      }
      default: return null;
    }
    return out;
  }

  // ------------------------------------------------------------ one op
  function normalizeOp(rawInput, index, note) {
    const raw = json(rawInput);
    const where = `op ${index + 1}`;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) { note(`${where} is not an object; dropped`); return null; }
    // {"add":"box"} or {"op":"add","shape":"box"} (the plain form).
    let verb = keyOf(raw.op ?? raw.operation ?? raw.verb ?? raw.mode);
    verb = VERBS.includes(verb) ? verb : VERB_ALIASES[verb] || null;
    let word = raw.shape ?? raw.primitive ?? raw.type ?? raw.prim ?? raw.kind ?? null;
    let nested = null;
    if (!verb) {
      for (const key of Object.keys(raw)) {
        const name = keyOf(key);
        const found = VERBS.includes(name) ? name : VERB_ALIASES[name];
        if (!found) continue;
        // ("patch", "region", "hollow" may be plain fields: only a primitive's name makes them a verb.)
        const value = json(raw[key]);
        if (found !== "shell" && !(typeof value === "string" && (PRIMS.includes(keyOf(value)) || PRIM_ALIASES[keyOf(value)])) && !(value && typeof value === "object" && !Array.isArray(value))) continue;
        verb = found;
        if (value && typeof value === "object" && !Array.isArray(value)) nested = value; else if (found !== "shell") word = value;
        break;
      }
    }
    const item = nested ? { ...raw, ...nested } : raw;
    if (nested) word = nested.shape ?? nested.primitive ?? nested.type ?? word;
    if (!verb) verb = "add";
    const out = { op: verb };
    const text = (value) => String(value).replace(/\s+/g, " ").trim().slice(0, 60);
    const name = item.name ?? item.id ?? null;
    if (name != null && name !== "" && regionKey(name)) out.name = text(name);
    const css = color(item.color ?? item.colour);
    if (css) out.color = css;
    const inside = color(item.inside ?? item.inner_color ?? item.inside_color);
    if (inside) out.inside = inside;
    const label = item.label ?? item.caption;
    if (label === true) { if (out.name) out.label = { text: out.name }; } else if (label && typeof label === "object" && !Array.isArray(label) && label.text) out.label = { text: text(label.text), ...(label.full ? { full: String(label.full).slice(0, 240) } : {}), ...(label.side ? { side: String(label.side) } : {}) };
    else if (typeof label === "string" && label.trim()) out.label = { text: text(label) };
    if (out.label && !out.name && regionKey(out.label.text)) out.name = out.label.text;

    if (verb === "shell") {
      const given = json(raw.shell ?? raw.hollow);
      const wall = number(item.thickness ?? item.wall ?? (typeof given === "object" ? null : given) ?? item.amount);
      if (!(Math.abs(wall) > 0)) { note(`${where} (shell) needs a wall thickness; dropped`); return null; }
      out.wall = Math.abs(wall);
      out.open = openOf(item.open, false);
      if (!out.open.length) delete out.open;
      return out;
    }
    const shapeWord = keyOf(word);
    let shape = PRIMS.includes(shapeWord) ? shapeWord : PRIM_ALIASES[shapeWord] || null;
    if (!shape && !shapeWord) shape = item.path ? "tube" : item.outline ? "extrude" : item.profile ? "lathe" : item.points ? "hull" : item.normal ? "half" : item.teeth ? "gear" : item.size ? (Array.isArray(json(item.size)) ? "box" : "ellipsoid") : item.height != null && item.radius != null ? "cylinder" : item.radius != null || item.radii != null ? "ellipsoid" : null;
    if (!shape && shapeWord) {
      shape = item.path ? "tube" : item.outline ? "extrude" : item.profile ? "lathe" : item.points ? "hull" : item.radius != null && (item.height != null || item.length != null) ? "cylinder" : item.size != null ? "box" : item.radius != null ? "ellipsoid" : null;
      if (shape) note(`${where}: "${shapeWord}" is not a primitive; read as ${shape}`);
    }
    if (!shape) { note(`${where}${shapeWord ? ` ("${shapeWord}")` : ""} has no usable primitive (${PRIMS.join(", ")}); dropped`); return null; }
    const fields = primitive(shape, shapeWord, item, (message) => note(`${where} (${shape}) ${message}; dropped`));
    if (!fields) return null;
    Object.assign(out, fields);
    // Place.
    const at = vector(item.at ?? item.position ?? item.pos ?? item.center ?? item.centre);
    if (at && at.some(Boolean)) out.at = at;
    const rotate = vector(item.rotate ?? item.rotation ?? item.rot);
    if (rotate && rotate.some(Boolean)) out.rotate = rotate;
    const scale = triple(item.scale);
    if (scale && scale.some((v) => v !== 1)) out.scale = scale.map((v) => (Math.abs(v) < 1e-3 ? 1e-3 : Math.abs(v)));
    const axisDefault = shape === "extrude" || shape === "gear" ? "z" : "y";
    if (shape !== "half" && shape !== "tube" && shape !== "hull" && shape !== "ellipsoid" && shape !== "box") {
      const axis = axisOf(item.axis, axisDefault);
      if (axis !== axisDefault) out.axis = axis;
    } else if (item.axis != null && (item.taper != null || item.twist != null || item.bend != null)) { const axis = axisOf(item.axis, "y"); if (axis !== "y") out.warpAxis = axis; }
    if (item.warpAxis) out.warpAxis = axisOf(item.warpAxis, "y");
    delete out.along;
    const blend = number(item.blend ?? item.fillet ?? (isNum(item.smooth) ? item.smooth : null) ?? item.smoothness ?? item.blend_radius);
    if (blend != null) out.blend = Math.max(0, blend);
    else if (["auto", "soft", "organic", "true"].includes(keyOf(item.blend))) out.blend = "auto";
    warpsInto(out, item);
    const wall = number(item.wall ?? item.hollow ?? item.wall_thickness);
    if (verb === "add" && wall > 0 && shape !== "half") out.wall = wall;
    else if (verb === "add" && (item.wall === true || item.hollow === true || keyOf(item.wall) === "auto")) out.wall = "auto";
    if (verb !== "add") delete out.wall;
    if (out.wall != null) {
      const open = openOf(item.open, shape === "tube" || shape === "cylinder" || shape === "helix");
      out.open = open;
    }
    if (verb === "cut" && truthy(item.section ?? item.cutaway ?? item.opens)) out.section = true;
    const repeat = repeatOf(item.repeat ?? item.array ?? item.pattern, (message) => note(`${where}: ${message}`));
    if (repeat) out.repeat = repeat;
    // (two planes at once: "xz" or ["x","z"] makes four)
    const mirror = ["x", "y", "z"].filter((axis) => new RegExp(`(^|[^a-z])[xyz]*${axis}`).test(Array.isArray(json(item.mirror)) ? json(item.mirror).join(" ").toLowerCase() : String(item.mirror ?? "").toLowerCase())).join("");
    if (mirror) out.mirror = mirror;
    else if (item.mirror === true) out.mirror = "x";
    const names = json(item.names);
    if (Array.isArray(names) && names.length) {
      out.names = names.slice(0, LIMITS.names).map((value) => (value == null ? "" : text(value)));
      // One flag per named copy, unless the op was given one text for all.
    }
    const colors = json(item.colors ?? item.colours);
    if (Array.isArray(colors) && colors.length) out.colors = colors.slice(0, LIMITS.names).map(color);
    return out;
  }

  function copiesOf(op) {
    return (op.repeat ? op.repeat.radial || op.repeat.count || 1 : 1) * 2 ** (op.mirror || "").length;
  }

  // The part's solid fields in the plain form. note(text) collects what was
  // changed or dropped. Reading its own output gives the same output.
  function normalize(raw, note = () => {}) {
    const out = {};
    let list = json(raw.ops ?? raw.operations ?? raw.steps ?? raw.shapes ?? raw.features);
    if (list && !Array.isArray(list) && typeof list === "object") list = list.op || VERBS.some((verb) => list[verb] != null) ? [list] : Object.entries(list).map(([name, value]) => ({ name, ...(value && typeof value === "object" ? value : {}) }));
    if (!Array.isArray(list)) list = [];
    if (list.length > LIMITS.ops) note(`only the first ${LIMITS.ops} ops are used`);
    const ops = [];
    let copies = 0;
    list.slice(0, LIMITS.ops).forEach((item, index) => {
      const op = normalizeOp(item, index, note);
      if (!op) return;
      const n = copiesOf(op);
      if (copies + n > LIMITS.copies) { note(`op ${index + 1} makes more than ${LIMITS.copies} copies in all; drawn once`); delete op.repeat; delete op.mirror; }
      copies += copiesOf(op);
      ops.push(op);
    });
    out.ops = ops;
    const blend = number(raw.blend ?? raw.smoothness);
    if (blend != null && blend > 0) out.blend = blend;
    else if (["auto", "soft", "organic", "true"].includes(keyOf(raw.blend))) out.blend = "auto";
    const shell = number(raw.shell ?? raw.hollow ?? raw.wall);
    if (shell > 0) out.shell = shell;
    const inside = color(raw.inside);
    if (inside) out.inside = inside;
    warpsInto(out, raw);
    const axis = axisOf(raw.axis, "y");
    if (axis !== "y") out.axis = axis;
    const detail = number(raw.detail);
    if (detail != null && detail !== 1) out.detail = clamp(detail, 0.35, 2.5);
    const face = keyOf(raw.cutFace ?? raw.cut_face);
    if (face === "flesh" || face === "hatch") out.cutFace = face;
    else if (face === "plain" || face === "section") out.cutFace = "flesh";
    return out;
  }

  // ------------------------------------------------------------ regions
  // Every copy's name: names[] first, then the op's own name.
  function nameOfCopy(op, copy) {
    const given = op.names && op.names[copy];
    return given || op.name || null;
  }

  // The regions of a solid, in the order they are first named:
  // [{ id, key, name, label, kind }]. Same names join into one region.
  function regions(part) {
    const out = new Map();
    for (const op of part?.ops || []) {
      const n = Math.min(op.names ? copiesOf(op) : 1, LIMITS.copies);
      for (let i = 0; i < n; i += 1) {
        const name = nameOfCopy(op, i);
        const key = regionKey(name);
        if (!key) continue;
        let region = out.get(key);
        if (!region) { region = { id: regionId(name), key, name, label: null, kind: op.op }; out.set(key, region); }
        if (!region.label && op.label) {
          // (copies named apart each carry their own name, not one text twice)
          const own = op.names && op.names[i];
          region.label = own ? { ...op.label, text: name } : op.label;
        }
      }
    }
    return [...out.values()];
  }

  // "heart.Left ventricle" → "heart.left_ventricle" as that solid spells it;
  // null when there is no such part or region. partsById: Map id → part.
  function resolve(ref, partsById) {
    const text = String(ref == null ? "" : ref).trim();
    const dot = text.indexOf(".");
    const find = (part, name) => { const key = regionKey(name); return key ? regions(part).find((region) => region.key === key) || null : null; };
    if (dot > 0) {
      const id = text.slice(0, dot).trim();
      const part = partsById.get(id) || partsById.get(id.replace(/[^A-Za-z0-9_\-]/g, ""));
      if (!part || part.shape !== "solid") return null;
      const region = find(part, text.slice(dot + 1));
      return region ? { id: `${part.id}.${region.id}`, part, region } : null;
    }
    if (partsById.has(text)) return null;
    const hits = [];
    for (const part of partsById.values()) if (part.shape === "solid") { const region = find(part, text); if (region) hits.push({ id: `${part.id}.${region.id}`, part, region }); }
    return hits.length === 1 ? hits[0] : null;
  }

  return { LIMITS, VERBS, PRIMS, PRIM_ALIASES, normalize, normalizeOp, regions, regionId, regionKey, nameOfCopy, copiesOf, resolve, smooth2 };
});
