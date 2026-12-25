// Ren 3D assembly checks: the rules a model-authored figure must pass to read
// on its own, for any subject. Pure and deterministic, shared by the spec
// normalizer in Node and the browser (ren-3d.js):
// - spec level (normalizeModelSpec): discs and rotors take the axis of the
//   casing or shaft they sit on (a concentric mate), a cut-open part is drawn
//   solid (the cut already shows the inside), a crank-driven slider with no
//   bore gets a cut-open bore around its stroke;
// - box level (ren-3d.js, on the built meshes' world boxes): which parts touch
//   the main assembly and which float, how far to move a floating cluster so
//   it touches, and how much a labelled part too small to read should grow.
(function initAssembly(root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.RenAssembly = api;
})(typeof globalThis !== "undefined" ? globalThis : this, () => {
  "use strict";

  const isNum = (value) => typeof value === "number" && Number.isFinite(value);
  const num = (value, fallback = 0) => (isNum(value) ? value : fallback);
  const AXES = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
  const axisOf = (value) => (typeof value === "string" && AXES[value.replace(/^[+-]/, "").toLowerCase()] ? value.replace(/^[+-]/, "").toLowerCase() : null);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const vec = (value) => (Array.isArray(value) && value.length >= 3 && value.slice(0, 3).every(isNum) ? value.slice(0, 3) : [0, 0, 0]);
  const unturned = (part) => !Array.isArray(part.rotate) || part.rotate.every((v) => v === 0);

  // ------------------------------------------------------------ spec level
  // The axis a part is built along when it gives none (the engine's and the
  // kits' own defaults).
  const DEFAULT_AXIS = {
    rotor: "y", bearing: "y", piston: "y", valve: "y", shaft: "y", cylinder: "y", cone: "y", disc: "y", ring: "y", torus: "y", capsule: "y", helix: "y",
    crank: "x", cam: "x", motor: "x", shell: "x", nozzle: "x", loft: "x", fuselage: "x", gear: "z", wheel: "z",
  };
  // Flat round parts that sit across an axis (a stage on a shaft, a wheel on
  // an axle, a bearing in a housing).
  const DISCS = new Set(["rotor", "bearing", "gear", "wheel", "disc", "ring", "torus"]);
  // Parts with a long axis something can sit on or in.
  const CONTAINERS = new Set(["shell", "nozzle", "shaft", "cylinder", "crank", "cam", "motor", "loft", "fuselage"]);

  function radiusOf(part) {
    return Math.max(num(part.radius), num(part.outer), 0);
  }
  // A container's axis line: centre, unit direction, half length and radius.
  function containerLine(part) {
    if (!CONTAINERS.has(part.shape) || !unturned(part)) return null;
    const axis = axisOf(part.axis) || DEFAULT_AXIS[part.shape];
    if (!axis) return null;
    const u = AXES[axis];
    const at = vec(part.at);
    let half = 0; let radius = 0; let centre = at;
    if ((part.shape === "shell") && Array.isArray(part.profile) && part.profile.length >= 2) {
      const xs = part.profile.map((q) => num(q?.[0])); const rs = part.profile.map((q) => Math.abs(num(q?.[1])));
      const lo = Math.min(...xs); const hi = Math.max(...xs);
      half = (hi - lo) / 2; radius = Math.max(...rs);
      centre = [at[0] + u[0] * (lo + hi) / 2, at[1] + u[1] * (lo + hi) / 2, at[2] + u[2] * (lo + hi) / 2];
    } else if (part.shape === "loft" && Array.isArray(part.stations) && part.stations.length >= 2) {
      const xs = part.stations.map((q) => num(q?.[0])); const ws = part.stations.map((q) => Math.max(num(q?.[1]), num(q?.[2])) / 2);
      const lo = Math.min(...xs); const hi = Math.max(...xs);
      half = (hi - lo) / 2; radius = Math.max(...ws);
      centre = [at[0] + u[0] * (lo + hi) / 2, at[1] + u[1] * (lo + hi) / 2, at[2] + u[2] * (lo + hi) / 2];
    } else {
      const length = part.shape === "cylinder" ? num(part.height, 1) : num(part.length, part.shape === "fuselage" ? 10 : 2);
      half = length / 2;
      radius = part.shape === "fuselage" ? Math.max(num(part.width), num(part.height)) / 2 : radiusOf(part) || (part.shape === "shaft" ? 0.1 : 0.5);
      // A plain cylinder is an axle only when it is long for its width.
      if (part.shape === "cylinder" && !(half * 2 >= radius * 3) && !part.hollow) return null;
    }
    if (!(half > 0) || !(radius > 0)) return null;
    return { id: part.id, axis, u, centre, half, radius };
  }

  // Discs and rotors with no axis of their own, centred on a casing's or
  // shaft's axis line, turn to share it (a fan stage across a jet casing,
  // not lying flat in it). Returns [{id, axis, container}].
  function alignAxes(parts) {
    const repairs = [];
    const lines = parts.map(containerLine).filter(Boolean);
    if (!lines.length) return repairs;
    const frame = (part) => `${part.parent || ""}|${part.on || ""}`;
    const frames = new Map(parts.map((part) => [part.id, frame(part)]));
    for (const part of parts) {
      if (!DISCS.has(part.shape) || part.axis != null || !unturned(part) || part.on) continue;
      const own = DEFAULT_AXIS[part.shape];
      const c = vec(part.at);
      const r = radiusOf(part);
      let best = null;
      for (const line of lines) {
        if (line.id === part.id || frames.get(line.id) !== frames.get(part.id)) continue;
        const d = sub(c, line.centre);
        const t = dot(d, line.u);
        const radial = len([d[0] - t * line.u[0], d[1] - t * line.u[1], d[2] - t * line.u[2]]);
        // Concentric: on the axis line (within a fifth of the larger radius), within its length.
        if (radial > 0.2 * Math.max(r, line.radius) + 1e-9 || Math.abs(t) > line.half + Math.max(r * 0.5, line.half * 0.05)) continue;
        if (!best || radial < best.radial) best = { line, radial };
      }
      if (!best || best.line.axis === own) continue;
      part.axis = best.line.axis;
      repairs.push({ id: part.id, axis: best.line.axis, container: best.line.id });
    }
    return repairs;
  }

  // A part opened as a cutaway and also made see-through draws as faint
  // planes; the cut already shows its inside, so it is drawn solid.
  function solidCutaways(parts) {
    const fixed = [];
    for (const part of parts) {
      if (!part.cutaway || part.material === "glass") continue;
      const ghost = part.material === "ghost" || part.material === "wire";
      const faint = isNum(part.opacity) && part.opacity < 1;
      if (!ghost && !faint) continue;
      if (ghost) delete part.material;
      if (faint) delete part.opacity;
      fixed.push(part.id);
    }
    return fixed;
  }

  // Hollow parts something can slide inside.
  const HOLLOW = (part) => (part.shape === "cylinder" && part.hollow) || ["shell", "vessel", "tube"].includes(part.shape) || part.shape === "pipe";
  // A slider driven by a crank (a piston) with nothing hollow around its
  // stroke gets a bore: a cut-open sleeve along the stroke, in its frame.
  // Returns the new parts (the caller adds them).
  function sliderBores(parts, links) {
    const byId = new Map(parts.map((part) => [part.id, part]));
    const out = [];
    for (const link of links || []) {
      if (!link || link.kind !== "crank") continue;
      const slider = byId.get(link.follower);
      const crank = byId.get(link.driver);
      if (!slider || !crank || byId.has(`${slider.id}_bore`) || slider.parent !== crank.parent) continue;
      const r = num(slider.radius, Array.isArray(slider.size) ? Math.min(num(slider.size[0], 1), num(slider.size[2] ?? slider.size[0], 1)) / 2 : 0);
      const h = num(slider.height, num(slider.length, Array.isArray(slider.size) ? num(slider.size[1], r) : r * 1.2));
      if (!(r > 0) || !(h > 0)) continue;
      const p = vec(slider.at); const c = vec(crank.at);
      // The stroke runs from the crank toward the slider: its main axis.
      const d = sub(p, c);
      const k = [0, 1, 2].reduce((best, i) => (Math.abs(d[i]) > Math.abs(d[best]) ? i : best), 1);
      const sign = d[k] < 0 ? -1 : 1;
      const axis = "xyz"[k];
      // Already in something hollow on that line?
      const inBore = parts.some((other) => {
        if (other === slider || !HOLLOW(other) || other.parent !== slider.parent) return false;
        const line = other.shape === "cylinder" ? containerLine({ ...other, hollow: true }) : containerLine(other);
        if (!line) return other.shape === "vessel" || other.shape === "tube";
        const q = sub(p, line.centre); const t = dot(q, line.u);
        const radial = len([q[0] - t * line.u[0], q[1] - t * line.u[1], q[2] - t * line.u[2]]);
        return radial < line.radius && Math.abs(t) <= line.half + h && line.radius >= r * 0.9;
      });
      if (inBore) continue;
      const throwLen = num(link.throw, num(crank.throw, num(crank.radius, h * 0.6)));
      const stroke = 2 * throwLen;
      // Placed at the top of its stroke: the bore reaches a little above it
      // and down past the bottom of the stroke.
      const top = p[k] + sign * (h / 2 + h * 0.08);
      const bottom = p[k] - sign * (h / 2 + stroke + h * 0.1);
      const at = p.slice();
      at[k] = (top + bottom) / 2;
      const bore = {
        id: `${slider.id}_bore`.slice(0, 48), shape: "cylinder", radius: Number((r * 1.12).toFixed(4)), hollow: Number((r * 1.02).toFixed(4)), height: Number(Math.abs(top - bottom).toFixed(4)),
        axis, at: at.map((v) => Number(v.toFixed(4))), material: "metal", color: "#a9b0b9", cutaway: true, auto: "bore",
      };
      if (slider.parent) bore.parent = slider.parent;
      out.push(bore);
    }
    return out;
  }

  // A part's rough reach from its own middle (the spec alone).
  // A fused solid's own box (its operations say how big it is, not a size field).
  const solidBoxes = new WeakMap();
  function solidBox(part) {
    if (part?.shape !== "solid" || !Array.isArray(part.ops)) return null;
    if (!solidBoxes.has(part.ops)) {
      let box = null;
      try { const kernel = typeof module === "object" && module.exports ? require("./solid.js") : globalThis.RenSolid; box = kernel?.roughBox(part) || null; } catch { box = null; }
      solidBoxes.set(part.ops, box);
    }
    return solidBoxes.get(part.ops);
  }
  function roughRadius(part) {
    const solid = solidBox(part);
    if (solid) return Math.max(...solid.min.map(Math.abs), ...solid.max.map(Math.abs));
    let r = Math.max(num(part.radius), num(part.outer), num(part.height) / 2, num(part.length) / 2, num(part.span),
      ...(Array.isArray(part.size) ? part.size.map((v) => num(v) / 2) : [num(part.size) / 2]));
    if (Array.isArray(part.profile)) for (const q of part.profile) r = Math.max(r, Math.abs(num(q?.[1])), Math.abs(num(q?.[0])));
    if (Array.isArray(part.stations)) for (const q of part.stations) r = Math.max(r, Math.abs(num(q?.[0])), num(q?.[1]) / 2, num(q?.[2]) / 2);
    return r > 0 ? r : 0.5;
  }
  // Its rough half extents along x, y, z in its own frame (round parts along their axis).
  const ROUND = new Set(["cylinder", "cone", "shaft", "capsule", "rotor", "bearing", "gear", "wheel", "disc", "ring", "torus", "piston", "valve", "crank", "cam", "motor", "helix"]);
  function roughHalf(part) {
    const solid = solidBox(part);
    if (solid) return [0, 1, 2].map((k) => Math.max(Math.abs(solid.min[k]), Math.abs(solid.max[k])));
    if (Array.isArray(part.size) && part.size.length >= 2 && part.size.slice(0, 3).every(isNum) && !["pcb", "chip"].includes(part.shape)) {
      const [w, h, d] = part.size.length === 2 ? [part.size[0], part.size[1], part.size[1]] : part.size;
      return [w / 2, h / 2, d / 2];
    }
    if (ROUND.has(part.shape)) {
      const r = Math.max(num(part.radius), num(part.outer), num(part.throw) * 1.3) || 0.5;
      const along = (num(part.height) || num(part.length) || num(part.width) || r * 0.5) / 2;
      const axis = axisOf(part.axis) || DEFAULT_AXIS[part.shape] || "y";
      return axis === "x" ? [along, r, r] : axis === "z" ? [r, r, along] : [r, along, r];
    }
    const r = roughRadius(part);
    return [r, r, r];
  }
  // How far apart two boxes are (0 when they touch or overlap), centres c and half sizes h.
  const boxGap = (c1, h1, c2, h2) => Math.hypot(...[0, 1, 2].map((k) => Math.max(0, Math.abs(c1[k] - c2[k]) - h1[k] - h2[k])));
  const PATHLIKE = new Set(["flow", "link", "arrow", "line", "curve", "text", "group"]);
  const numericAt = (part) => part.at == null || (Array.isArray(part.at) && part.at.length >= 3 && part.at.slice(0, 3).every(isNum));
  // A child placed in its parent's frame ("parent": id makes "at" relative
  // to the parent) but written in the figure's own coordinates lands far from
  // the parent, while read as figure coordinates it sits on it: a nacelle
  // "at":[1,83,0] under a tower whose middle is at y 41.5 floats 40 m up.
  // Such a child is moved into the parent's frame (at − the parent's place).
  // Only for unturned, unscaled chains with numbers. Returns [{id, from, to}].
  function parentFrames(parts) {
    const byId = new Map(parts.map((part) => [part.id, part]));
    const world = new Map();
    const placeOf = (part, seen = new Set()) => {
      if (world.has(part.id)) return world.get(part.id);
      if (seen.has(part.id) || !unturned(part) || part.scale != null || part.on || !numericAt(part)) { world.set(part.id, null); return null; }
      seen.add(part.id);
      const own = vec(part.at);
      let out = own;
      if (part.parent) {
        const parent = byId.get(part.parent);
        const base = parent ? placeOf(parent, seen) : null;
        out = base ? [base[0] + own[0], base[1] + own[1], base[2] + own[2]] : null;
      }
      world.set(part.id, out);
      return out;
    };
    const fixes = [];
    // Parents before children, so a moved parent is where it was meant to be.
    const depth = (part) => { let d = 0; for (let p = part; p?.parent && d < 20; p = byId.get(p.parent)) d += 1; return d; };
    for (const part of parts.slice().sort((a, b) => depth(a) - depth(b))) {
      const parent = part.parent ? byId.get(part.parent) : null;
      if (!parent || part.on || !unturned(part)) continue;
      const base = placeOf(parent);
      if (!base) continue;
      const path = Array.isArray(part.path) && part.path.length && part.path.every((p) => Array.isArray(p) && p.slice(0, 3).every(isNum)) ? part.path : null;
      if (!path && (part.at == null || !numericAt(part))) continue;
      const reach = roughRadius(parent) + (path ? 0 : roughRadius(part) * 0.5);
      if (path) {
        // A path: every point lies within the parent read as figure
        // coordinates, fewer than half do read in the parent's frame.
        const inWorld = path.filter((p) => len(sub(vec(p), base)) <= reach).length;
        const inLocal = path.filter((p) => len(vec(p)) <= reach).length;
        if (!(inWorld === path.length && inLocal < path.length / 2)) continue;
      } else {
        if (PATHLIKE.has(part.shape)) continue;
        // A place: far from the parent's middle in its frame (1.5 reaches),
        // on it in figure coordinates; or, by boxes, apart from the parent in
        // its frame and touching it in figure coordinates (a contact laid on a
        // thin layer, a plate on a plate).
        const local = vec(part.at);
        const ph = roughHalf(parent); const ch = roughHalf(part);
        const scale = Math.max(...ph) + Math.max(...ch);
        const bySphere = len(local) > 1.5 * reach && len(sub(local, base)) <= reach;
        const byBox = boxGap(local, ch, [0, 0, 0], ph) > 0.15 * scale && boxGap(sub(local, base), ch, [0, 0, 0], ph) <= 0.02 * scale;
        if (!bySphere && !byBox) continue;
      }
      if (path) part.path = path.map((p) => p.map((v, k) => (k < 3 ? Number((v - base[k]).toFixed(4)) : v)));
      else part.at = vec(part.at).map((v, k) => Number((v - base[k]).toFixed(4)));
      world.delete(part.id);
      fixes.push({ id: part.id, parent: parent.id });
    }
    return fixes;
  }

  // A rough spread of hand-built parts from the spec alone (placements and
  // biggest sizes; path points for tubes and vessels).
  const SKIP_SPREAD = new Set(["flow", "link", "arrow", "line", "curve", "text", "group", "axes", "grid", "dna", "molecule", "protein", "lattice", "atom", "orbital", "planet", "surface", "parametric", "field_lines", "model"]);
  function roughSpread(parts) {
    const min = [Infinity, Infinity, Infinity]; const max = [-Infinity, -Infinity, -Infinity];
    let count = 0;
    for (const part of parts) {
      if (!part || SKIP_SPREAD.has(part.shape) || part.parent || part.on) continue;
      const r = Math.max(num(part.radius), num(part.outer), num(part.height) / 2, num(part.length) / 2, num(part.span),
        ...(Array.isArray(part.size) ? part.size.map((v) => num(v) / 2) : [num(part.size) / 2]), part.shape === "solid" ? roughRadius(part) : 0);
      const points = Array.isArray(part.path) && part.path.length ? part.path : [part.at || [0, 0, 0]];
      for (const point of points) {
        const p = vec(point);
        for (let k = 0; k < 3; k += 1) { min[k] = Math.min(min[k], p[k] - r); max[k] = Math.max(max[k], p[k] + r); }
      }
      count += 1;
    }
    return count >= 2 ? len(sub(max, min)) : 0;
  }
  // Generators built in ångström (a DNA helix 20 Å across) placed among
  // hand-built parts with no units given: when the helix would dwarf the
  // parts around it (2.5x their whole spread), it is drawn in nm, the unit
  // those parts were evidently written in. Returns [{id, scale}].
  function generatorScales(parts, units = "") {
    if (String(units || "").trim()) return [];
    const spread = roughSpread(parts);
    if (!(spread > 0)) return [];
    const out = [];
    for (const part of parts) {
      let natural = 0;
      if (part.shape === "dna") natural = Math.max(20, (num(part.pairs, 21) - 1) * 3.38);
      else if ((part.shape === "molecule" || part.shape === "protein") && Array.isArray(part.atoms) && part.atoms.length > 1) {
        const pts = part.atoms.map((atom) => vec(atom.at));
        const lo = [0, 1, 2].map((k) => Math.min(...pts.map((p) => p[k]))); const hi = [0, 1, 2].map((k) => Math.max(...pts.map((p) => p[k])));
        natural = len(sub(hi, lo));
      }
      if (!(natural > 2.5 * spread) || part.unitScale != null) continue;
      part.unitScale = 0.1;
      out.push({ id: part.id, scale: 0.1 });
    }
    return out;
  }

  // ------------------------------------------------------------ box level
  // Boxes: [{ id, min: [x, y, z], max: [x, y, z] }] in one (world) frame.
  // The move that brings box a into contact with box b (zero on axes where
  // they already overlap).
  function separation(a, b) {
    const out = [0, 0, 0];
    for (let k = 0; k < 3; k += 1) {
      if (a.max[k] < b.min[k]) out[k] = b.min[k] - a.max[k];
      else if (a.min[k] > b.max[k]) out[k] = b.max[k] - a.min[k];
    }
    return out;
  }
  const gap = (a, b) => len(separation(a, b));
  const diagonal = (box) => len(sub(box.max, box.min));
  function union(boxes) {
    const out = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (const box of boxes) for (let k = 0; k < 3; k += 1) { out.min[k] = Math.min(out.min[k], box.min[k]); out.max[k] = Math.max(out.max[k], box.max[k]); }
    return out;
  }

  // Groups of boxes that touch (within tol), biggest first.
  function components(boxes, tol) {
    const parent = boxes.map((_, i) => i);
    const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) {
      if (gap(boxes[i], boxes[j]) <= tol) parent[find(i)] = find(j);
    }
    const groups = new Map();
    boxes.forEach((_, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r).push(i); });
    const size = (list) => list.reduce((sum, i) => sum + diagonal(boxes[i]), 0);
    return [...groups.values()].sort((a, b) => b.length - a.length || size(b) - size(a));
  }

  // Which parts touch the main assembly, which float, and which labelled
  // ones are too small to read. tol and the tiny floor are fractions of the
  // whole figure's diagonal.
  function report(boxes, { tol = 0.012, tiny = 0.03, labelled = null } = {}) {
    if (!boxes.length) return { parts: 0, touching: 0, floating: [], clusters: 0, tiny: [], diagonal: 0 };
    const whole = diagonal(union(boxes));
    const groups = components(boxes, tol * whole);
    const main = new Set(groups[0]);
    const floating = boxes.filter((_, i) => !main.has(i)).map((box) => box.id);
    const small = boxes.filter((box) => (!labelled || labelled.has(box.id)) && diagonal(box) < tiny * whole).map((box) => box.id);
    return { parts: boxes.length, touching: main.size, floating, clusters: groups.length - 1, tiny: small, diagonal: whole };
  }

  // Moves that bring each floating cluster into contact with the main
  // assembly, unless floating is the figure's idea (a third or more of its
  // parts apart with real gaps between them: planets, an exploded view) or
  // the gap is wide (a second object set beside the first). A small figure
  // whose strays all sit just off it (contacts beside a chip) is still
  // closed up. The cluster ends up overlapping its nearest neighbour by a
  // little, so curved surfaces meet too.
  function snapPlan(boxes, { tol = 0.012, maxGap = 0.2, maxShare = 0.34, slip = 0.06, bite = 0.12 } = {}) {
    if (boxes.length < 3) return [];
    const whole = diagonal(union(boxes));
    const groups = components(boxes, tol * whole);
    const apart = boxes.length - groups[0].length;
    const main = groups[0].map((i) => boxes[i]);
    const nearest = groups.slice(1).map((group) => {
      let best = null;
      for (const i of group) for (const other of main) {
        const g = gap(boxes[i], other);
        if (!best || g < best.g) best = { g, from: boxes[i], to: other };
      }
      return { group, best };
    });
    if (apart / boxes.length >= maxShare && (groups[0].length < apart || nearest.some((item) => item.best.g > slip * whole))) return [];
    const plan = [];
    for (const { group, best } of nearest) {
      if (!best || best.g > maxGap * whole) continue;
      const delta = separation(best.from, best.to);
      // Bite: along the move, overlap by a share of the smaller part's depth.
      const n = len(delta) || 1;
      for (let k = 0; k < 3; k += 1) {
        if (!delta[k]) continue;
        const depth = Math.min(best.from.max[k] - best.from.min[k], best.to.max[k] - best.to.min[k]);
        delta[k] += Math.sign(delta[k]) * depth * bite * Math.abs(delta[k]) / n;
      }
      plan.push({ ids: group.map((i) => boxes[i].id), to: best.to.id, gap: best.g, delta });
    }
    return plan;
  }

  // How much a labelled part should grow to be readable: to `floor` of the
  // figure's diagonal, at most `cap` times.
  function readableScale(size, whole, { floor = 0.03, cap = 2.5 } = {}) {
    if (!(size > 0) || !(whole > 0)) return 1;
    const want = (floor * whole) / size;
    return want > 1 ? Math.min(cap, want) : 1;
  }

  return { alignAxes, solidCutaways, sliderBores, generatorScales, parentFrames, roughRadius, roughHalf, roughSpread, containerLine, separation, gap, union, diagonal, components, report, snapPlan, readableScale, DEFAULT_AXIS };
});
